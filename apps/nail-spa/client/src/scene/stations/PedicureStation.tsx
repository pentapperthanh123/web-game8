import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PEDICURE_SEATING, STATION_ANCHORS, STATION_LAYOUT } from '@shared/constants/scene';
import { STEP_EXPRESSION } from '@shared/constants/technicianAnimation';
import { clearLiveServiceTarget, publishLiveServiceTarget } from '../../core/liveTargets';
import type { ServiceStepId } from '@shared/core/types';
import { useCustomerInstance } from '../characters/useCustomerInstance';
import { NailSparkles } from './nail/NailSparkles';
import { SteamPuffs } from './SteamPuffs';
import { approach, createStationFrameState, readStationFrame } from './stationFrame';

const LAYOUT = STATION_LAYOUT.pedicure;
const ANCHORS = STATION_ANCHORS.pedicure;
/** The guest sits in the armchair facing the room (-X), feet in the basin; the furniture is salon_interior's. */
const CUSTOMER_PLACEMENT = {
  position: [ANCHORS.customer[0], PEDICURE_SEATING.CUSTOMER_LIFT_M, ANCHORS.customer[2]] as [number, number, number],
  rotationY: -Math.PI / 2,
} as const;
/**
 * Big-toe tips in station space, from the sit_wait pose measured in Blender (Toe.L tail at
 * rig (±0.045, 0.125, 0.257)), turned to face -X: they rest just under the water (0.345 m).
 */
const TOE_POINTS = [new THREE.Vector3(-0.007, 0.33, 0.045), new THREE.Vector3(-0.007, 0.33, -0.045)];
const WORK_POINT = new THREE.Vector3(-0.01, 0.36, 0);
const WATER_Y = ANCHORS.basin[1];
const PETAL_COUNT = 9;
const PETAL_RING_RADIUS = 0.11;
const PETAL_SPIN_SPEED = 0.25;
const PETAL_SIZE = 0.018;
const POLISH_RADIUS = 0.012;
const POLISH_LIFT = 0.012;
const NUDE_COLOR = '#F3D3C2';
const FADE_SPEED = 5;
const EXPRESSION_SPEED = 3;
const SPARKLE_LIFT = 0.05;
const UP = new THREE.Vector3(0, 1, 0);

/** Soak + scrub float petals on the water; the second half of the scrub is the file. */
function petalTarget(stepId: ServiceStepId): number {
  return stepId === 'pediSoak' || stepId === 'pediScrub' ? 1 : 0;
}

function steamTarget(stepId: ServiceStepId): number {
  return stepId === 'pediSoak' ? 1 : stepId === 'pediScrub' ? 0.4 : 0;
}

function polishCoverage(stepId: ServiceStepId, stepProgress: number): number {
  if (stepId === 'pediPaint') return Math.min(1, stepProgress * 1.25);
  return stepId === 'pediMassage' ? 1 : 0;
}

/** Trạm Pedicure: herbal foot soak with petals and steam, scrub + file, toe polish, foot massage. */
export const PedicureStation: React.FC = () => {
  const customer = useCustomerInstance('pose_wait_sit');
  const frameState = useMemo(() => createStationFrameState(), []);
  const guestRef = useRef<THREE.Group>(null);
  const rootRef = useRef<THREE.Group>(null);
  const petalsRef = useRef<THREE.InstancedMesh>(null);
  const polishRefs = useRef<(THREE.Mesh | null)[]>([]);
  const fade = useRef({ guest: 0, petals: 0, smile: 0, happy: 0 });
  const steam = useRef({ steam: 0 });
  const dustAmount = useRef(0);
  const sparkleAmount = useRef(0);
  const cache = useMemo(
    () => ({
      steamFrom: new THREE.Vector3(ANCHORS.basin[0], WATER_Y + 0.02, 0),
      steamTo: new THREE.Vector3(ANCHORS.basin[0] - 0.05, WATER_Y + 0.42, 0),
      dust: TOE_POINTS[0].clone(),
      sparkle: WORK_POINT.clone().setY(WORK_POINT.y + SPARKLE_LIFT),
      worldTarget: new THREE.Vector3(),
      worldNormal: new THREE.Vector3(),
      matrix: new THREE.Matrix4(),
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      scale: new THREE.Vector3(),
      polishColor: new THREE.Color(NUDE_COLOR),
      nude: new THREE.Color(NUDE_COLOR),
    }),
    []
  );
  const polishMaterial = useMemo(() => new THREE.MeshPhysicalMaterial({ color: NUDE_COLOR, roughness: 0.15, clearcoat: 1 }), []);
  const lastTicketRef = useRef<string | null>(null);
  useEffect(() => () => polishMaterial.dispose(), [polishMaterial]);

  useFrame((state, delta) => {
    const frame = readStationFrame('pedicure', Date.now(), frameState);
    const fades = fade.current;
    const stepId = frame.step.stepId;
    fades.guest = approach(fades.guest, frame.isActive ? 1 : 0, FADE_SPEED, delta);
    if (guestRef.current) {
      guestRef.current.visible = fades.guest > 0.02;
      guestRef.current.scale.setScalar(Math.max(0.001, fades.guest));
    }
    const isActive = frame.isActive;
    fades.petals = approach(fades.petals, isActive ? petalTarget(stepId) : 0, FADE_SPEED * 0.5, delta);
    steam.current.steam = approach(steam.current.steam, isActive ? steamTarget(stepId) : 0, FADE_SPEED * 0.5, delta);
    const isFiling = isActive && stepId === 'pediScrub' && frame.step.stepProgress >= 0.5;
    dustAmount.current = approach(dustAmount.current, isFiling ? 1 : 0, FADE_SPEED, delta);
    const wantsSparkle = isActive && (stepId === 'pediPaint' || stepId === 'pediMassage');
    sparkleAmount.current = approach(sparkleAmount.current, wantsSparkle ? 0.7 : 0, FADE_SPEED, delta);
    updatePetals(state.clock.elapsedTime);
    updatePolish(isActive, stepId, frame.step.stepProgress);
    updateExpression(delta);
    updateLiveTarget();
  });

  function updatePetals(elapsed: number): void {
    const mesh = petalsRef.current;
    if (!mesh) return;
    const amount = fade.current.petals;
    mesh.visible = amount > 0.02;
    if (!mesh.visible) return;
    for (let index = 0; index < PETAL_COUNT; index += 1) {
      const angle = (index / PETAL_COUNT) * Math.PI * 2 + elapsed * PETAL_SPIN_SPEED;
      const radius = PETAL_RING_RADIUS * (0.75 + 0.25 * Math.sin(index * 2.3));
      cache.position.set(ANCHORS.basin[0] + Math.cos(angle) * radius, WATER_Y + 0.004 + Math.sin(elapsed * 1.7 + index) * 0.002, Math.sin(angle) * radius);
      cache.quaternion.setFromAxisAngle(UP, angle * 1.7);
      cache.scale.set(PETAL_SIZE * amount, PETAL_SIZE * 0.25 * amount, PETAL_SIZE * 0.6 * amount);
      cache.matrix.compose(cache.position, cache.quaternion, cache.scale);
      mesh.setMatrixAt(index, cache.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function updatePolish(isActive: boolean, stepId: ServiceStepId, stepProgress: number): void {
    const coverage = isActive ? polishCoverage(stepId, stepProgress) : 0;
    if (isActive && frameState.service && frameState.ticketId !== lastTicketRef.current) {
      // New guest: parse her polish colour once, not every frame
      lastTicketRef.current = frameState.ticketId;
      cache.polishColor.set(frameState.service.colors[0] ?? NUDE_COLOR);
    }
    polishMaterial.color.copy(cache.nude).lerp(cache.polishColor, coverage);
    polishMaterial.emissive.copy(polishMaterial.color);
    polishMaterial.emissiveIntensity = coverage * 0.25;
    polishRefs.current.forEach((mesh) => {
      if (mesh) mesh.visible = isActive && coverage > 0.02 && fade.current.guest > 0.5;
    });
  }

  function updateExpression(delta: number): void {
    const fades = fade.current;
    const expression = frameState.isActive ? STEP_EXPRESSION[frameState.step.stepId] : undefined;
    fades.smile = approach(fades.smile, expression === 'face_smile' ? 1 : 0, EXPRESSION_SPEED, delta);
    fades.happy = approach(fades.happy, expression === 'face_happy' ? 1 : 0, EXPRESSION_SPEED, delta);
    customer.instance?.setExpression('face_smile', fades.smile);
    customer.instance?.setExpression('face_happy', fades.happy);
  }

  /** Publishes the toes (world space) for the technician's hand IK while she works. */
  function updateLiveTarget(): void {
    const root = rootRef.current;
    if (!root || !frameState.isActive) {
      clearLiveServiceTarget('pedicure');
      return;
    }
    root.localToWorld(cache.worldTarget.copy(WORK_POINT));
    cache.worldNormal.copy(UP);
    publishLiveServiceTarget('pedicure', frameState.step.stepId, frameState.step.stepProgress, cache.worldTarget, cache.worldNormal);
  }

  return (
    <group ref={rootRef} position={LAYOUT.position} rotation={[0, LAYOUT.rotationY, 0]}>
      <group ref={guestRef} visible={false}>
        {customer.instance && (
          <group position={CUSTOMER_PLACEMENT.position} rotation={[0, CUSTOMER_PLACEMENT.rotationY, 0]}>
            <primitive object={customer.instance.root} />
          </group>
        )}
      </group>
      {TOE_POINTS.map((point, index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            polishRefs.current[index] = mesh;
          }}
          position={[point.x, point.y + POLISH_LIFT, point.z]}
          material={polishMaterial}
          visible={false}
        >
          <sphereGeometry args={[POLISH_RADIUS, 10, 6]} />
        </mesh>
      ))}
      <instancedMesh ref={petalsRef} args={[undefined, undefined, PETAL_COUNT]} visible={false} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 4]} />
        <meshStandardMaterial color="#F7B6CB" roughness={0.6} />
      </instancedMesh>
      <SteamPuffs from={cache.steamFrom} to={cache.steamTo} amountRef={steam} size={0.06} />
      <NailSparkles kind="dust" emitter={cache.dust} amountRef={dustAmount} />
      <NailSparkles kind="sparkle" emitter={cache.sparkle} amountRef={sparkleAmount} />
    </group>
  );
};
