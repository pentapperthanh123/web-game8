import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { asmrAudio } from '../core/asmrAudioEngine';
import { qaTelemetry } from '../core/qaTelemetry';

export const LOCOMOTION_SPEEDS = {
  CURVE_MPS: 0.65,
  STRAIGHT_MPS: 1.05,
  NORMAL_MPS: 1.05,
  TO_STATION_MPS: 1.45,
} as const;

const MIN_MOVE_SPEED = 0.03;
const STRIDE_RAD_PER_M = 9.5;
const WALK_WEIGHT_DECAY_S = 0.2;
const WALK_WEIGHT_RAMP_S = 0.14;
const HIP_BOB_M = 0.024;
const BAKED_ROLL_RAD = 0.015;
const BAKED_PITCH_RAD = 0.025;
const PROCEDURAL_ROLL_RAD = 0.048;
const PROCEDURAL_PITCH_RAD = 0.055;
const ARM_SWING_RAD = 0.22;
const WALK_MIN_TIMESCALE = 0.4;
const WALK_MAX_TIMESCALE = 1.5;
const YAW_DAMP_LAMBDA = 10;
/** Turning never exceeds this rate, so a sudden heading change becomes a quick turn, not a snap. */
const MAX_TURN_SPEED_RAD_S = 6.5;
/**
 * The walk heading only follows moves longer than this per frame: separation nudges and collision
 * slides of a few millimetres used to swing the body left and right.
 */
const HEADING_UPDATE_MIN_STEP_M = 0.004;
const SEAT_ALIGN_RADIUS_M = 0.35;

export interface LocomotionState {
  stridePhase: number;
  walkWeight: number;
  facingY: number;
  prevSinSign: number;
  appliedHipBob: number;
  footFloorError: number;
  /** Sign of the last fast turn and seconds since it (QA head-shake counters). */
  lastTurnSign: number;
  sinceLastTurnS: number;
  /** Walk heading, kept from the last frame that really moved. */
  moveYaw: number;
}

export interface LocomotionBoneRefs {
  upperArmL: THREE.Object3D | null;
  upperArmR: THREE.Object3D | null;
  pelvis: THREE.Object3D | null;
  head: THREE.Object3D | null;
}

export interface LocomotionStepOptions {
  displacementM: number;
  deltaS: number;
  moveDirX: number;
  moveDirZ: number;
  distanceRemainingM: number;
  targetFacingY: number;
  lookAheadX?: number;
  lookAheadZ?: number;
  isHoldingTool?: boolean;
  worldX: number;
  worldZ: number;
  bones?: LocomotionBoneRefs;
  walkAction?: THREE.AnimationAction | null;
  /** Raises the visual root while seated (feet leave the floor), in metres. */
  seatLiftM?: number;
}

export function createLocomotionState(initialFacingY = 0): LocomotionState {
  return {
    stridePhase: 0,
    walkWeight: 0,
    facingY: initialFacingY,
    prevSinSign: 1,
    appliedHipBob: 0,
    footFloorError: 0,
    lastTurnSign: 0,
    sinceLastTurnS: 0,
    moveYaw: initialFacingY,
  };
}

export function findArmBones(root: THREE.Object3D | null): LocomotionBoneRefs {
  if (!root) return { upperArmL: null, upperArmR: null, pelvis: null, head: null };
  return {
    upperArmL: root.getObjectByName('UpperArm.L') ?? root.getObjectByName('UpperArm_L') ?? null,
    upperArmR: root.getObjectByName('UpperArm.R') ?? root.getObjectByName('UpperArm_R') ?? null,
    pelvis: root.getObjectByName('Pelvis') ?? root.getObjectByName('Spine') ?? null,
    head: root.getObjectByName('Head') ?? null,
  };
}

/** Shortest signed angle from `from` to `to`, in [-PI, PI). */
function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/** Wraps an angle into [-PI, PI) so facing never drifts into large values. */
function wrapAngle(angle: number): number {
  return shortestAngleDelta(0, angle);
}

/** Frame-rate independent shortest-arc angle damping, capped at `maxRate` rad/s. */
export function dampAngle(current: number, target: number, lambda: number, delta: number, maxRate = Infinity): number {
  const diff = shortestAngleDelta(current, target);
  const maxTurn = maxRate * delta;
  const turn = THREE.MathUtils.clamp(diff * (1 - Math.exp(-lambda * delta)), -maxTurn, maxTurn);
  return wrapAngle(current + turn);
}

/** QA: a walking agent whose fast turns keep flipping left / right is shaking its head and body. */
const QA_TURN_RATE_RAD_S = 1;
/** Opposite fast turns closer together than this are shaking, not an S-bend in the path. */
const QA_SHAKE_WINDOW_S = 0.5;

function recordTurn(loco: LocomotionState, turnRate: number, isMoving: boolean, delta: number): void {
  loco.sinceLastTurnS += delta;
  if (!isMoving || Math.abs(turnRate) < QA_TURN_RATE_RAD_S) return;
  const sign = Math.sign(turnRate);
  if (loco.lastTurnSign !== 0 && sign !== loco.lastTurnSign) {
    qaTelemetry.recordYawJitterFlip(loco.sinceLastTurnS < QA_SHAKE_WINDOW_S);
  }
  loco.lastTurnSign = sign;
  loco.sinceLastTurnS = 0;
}

// ---- Lightweight Instanced Pastel Footstep Dust Pool (30 FPS safe) --------

interface DustPuff {
  x: number;
  z: number;
  age: number;
  active: boolean;
}

const MAX_DUST_PUFFS = 16;
const DUST_LIFETIME_S = 0.38;
const dustPuffs: DustPuff[] = Array.from({ length: MAX_DUST_PUFFS }, () => ({ x: 0, z: 0, age: 0, active: false }));
let dustCursor = 0;

export function spawnFootstepDust(x: number, z: number): void {
  const slot = dustPuffs[dustCursor];
  slot.x = x;
  slot.z = z;
  slot.age = 0;
  slot.active = true;
  dustCursor = (dustCursor + 1) % MAX_DUST_PUFFS;
}

/**
 * Velocity-synced Chibi walk controller shared across CustomerAvatar, WaitingCustomers, and TechnicianAvatar:
 * locks outer visualRoot.position.y = 0 so feet remain grounded on floor (footFloorError < 0.015m),
 * drives 0..0.024m bounce exclusively on Pelvis bone, aligns head/eyes along 0.6m Look-Ahead target,
 * synchronizes walkAction.timeScale with speed, and triggers footstep dust + wood tap SFX on heel strike.
 */
export function stepLocomotion(
  loco: LocomotionState,
  characterVisualRoot: THREE.Object3D | null,
  headingGroup: THREE.Object3D,
  options: LocomotionStepOptions
): number {
  const safeDelta = Math.max(0.001, Math.min(0.1, options.deltaS));
  const currentSpeed = options.displacementM / safeDelta;
  const isMoving = currentSpeed > MIN_MOVE_SPEED;

  if (isMoving) {
    loco.stridePhase += currentSpeed * STRIDE_RAD_PER_M * safeDelta;
    loco.walkWeight = Math.min(1, loco.walkWeight + safeDelta / WALK_WEIGHT_RAMP_S);
  } else {
    loco.walkWeight = Math.max(0, loco.walkWeight - safeDelta / WALK_WEIGHT_DECAY_S);
  }

  if (options.walkAction) {
    const speedRatio = currentSpeed / LOCOMOTION_SPEEDS.STRAIGHT_MPS;
    options.walkAction.setEffectiveWeight(1);
    options.walkAction.timeScale = isMoving ? THREE.MathUtils.clamp(speedRatio, WALK_MIN_TIMESCALE, WALK_MAX_TIMESCALE) : 1;
  }

  // Collisions are resolved by the path follower before this runs; doing it again here fought the
  // follower's position and made walkers step back and forth.
  // Walk heading: the 0.6 m look-ahead (or the move direction), refreshed only on real steps
  if (options.displacementM > HEADING_UPDATE_MIN_STEP_M) {
    const lookX = options.lookAheadX ?? 0;
    const lookZ = options.lookAheadZ ?? 0;
    if (lookX * lookX + lookZ * lookZ > 1e-4) {
      loco.moveYaw = Math.atan2(lookX, lookZ);
    } else if (options.moveDirX * options.moveDirX + options.moveDirZ * options.moveDirZ > 1e-6) {
      loco.moveYaw = Math.atan2(options.moveDirX, options.moveDirZ);
    }
  }
  // Settle onto the exact target yaw within 0.35 m of the goal; a walker briefly held up by the
  // crowd keeps its walk heading instead of turning to the far-away target yaw and back
  const wantsFinalYaw = options.distanceRemainingM < SEAT_ALIGN_RADIUS_M;
  const desiredYaw = wantsFinalYaw ? options.targetFacingY : loco.moveYaw;
  const prevFacingY = loco.facingY;
  loco.facingY = dampAngle(loco.facingY, desiredYaw, YAW_DAMP_LAMBDA, safeDelta, MAX_TURN_SPEED_RAD_S);
  recordTurn(loco, shortestAngleDelta(prevFacingY, loco.facingY) / safeDelta, isMoving, safeDelta);
  headingGroup.rotation.y = loco.facingY;

  const sinStride = Math.sin(loco.stridePhase);
  const w = loco.walkWeight;
  const hasBakedWalk = Boolean(options.walkAction);

  // Heel strike trigger when sin(stridePhase) flips sign while walking
  const currentSign = sinStride >= 0 ? 1 : -1;
  if (isMoving && w > 0.25 && currentSign !== loco.prevSinSign) {
    spawnFootstepDust(options.worldX, options.worldZ);
    asmrAudio.playFootstep();
  }
  loco.prevSinSign = currentSign;

  // Keep feet anchored on floor (position.y = 0); let baked walk_cycle drive bones without fighting keyframes
  if (characterVisualRoot) {
    characterVisualRoot.position.y = options.seatLiftM ?? 0;
    const rollAmp = hasBakedWalk ? BAKED_ROLL_RAD : PROCEDURAL_ROLL_RAD;
    const pitchAmp = hasBakedWalk ? BAKED_PITCH_RAD : PROCEDURAL_PITCH_RAD;
    characterVisualRoot.rotation.z = sinStride * rollAmp * w;
    characterVisualRoot.rotation.x = pitchAmp * w;
  }

  if (!hasBakedWalk) {
    // Procedural fallback only when no baked walk_cycle clip is bound
    const hipBob = Math.abs(sinStride) * HIP_BOB_M * w;
    if (options.bones?.pelvis) {
      options.bones.pelvis.position.y -= loco.appliedHipBob;
      options.bones.pelvis.position.y += hipBob;
    }
    loco.appliedHipBob = hipBob;

    if (options.bones && !options.isHoldingTool && w > 0.01) {
      const swing = sinStride * ARM_SWING_RAD * w;
      if (options.bones.upperArmL) options.bones.upperArmL.rotation.x += swing;
      if (options.bones.upperArmR) options.bones.upperArmR.rotation.x -= swing;
    }
  } else {
    loco.appliedHipBob = 0;
  }
  loco.footFloorError = Math.abs(headingGroup.position.y);

  return currentSpeed;
}

/** Instanced pastel footstep ring layer mounted once inside SpaCanvas. */
export const FootstepDustLayer: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    let dirty = false;

    for (let i = 0; i < MAX_DUST_PUFFS; i += 1) {
      const puff = dustPuffs[i];
      if (!puff.active) {
        dummy.position.set(0, -10, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      dirty = true;
      puff.age += delta;
      if (puff.age >= DUST_LIFETIME_S) {
        puff.active = false;
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const progress = puff.age / DUST_LIFETIME_S;
      const scale = 0.025 + progress * 0.075;
      dummy.position.set(puff.x, 0.012, puff.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.setScalar(scale * (1 - progress * 0.35));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    if (dirty || mesh.count > 0) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_DUST_PUFFS]} frustumCulled={false}>
      <ringGeometry args={[0.55, 1, 14]} />
      <meshBasicMaterial color="#FFE3EE" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
};
