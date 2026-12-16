import * as THREE from 'three';
import { RIG_NODE_NAMES, type ToolName } from '@shared/constants/scene';
import { liveServiceTargets } from '../core/liveTargets';
import { CHARACTER_COLLISION_RADIUS_M, resolveCircleBoxCollisions } from '../core/salonNavigation';
import type { ServiceStepId } from '@shared/core/types';
import { findRigNode } from '../core/rigNames';
import { resolveToolTipWorldPosition } from './characters/ToolSocketRig';

const D2R = Math.PI / 180;
const SPINE_BOW_RAD = 12 * D2R;
const NECK_BOW_RAD = 10 * D2R;
/** Close enough for the chibi arm (~0.28 m) to reach a face beside the bed plinth. */
const MIN_TECH_DIST_M = 0.2;
const MAX_TECH_DIST_M = 0.82;
const COLLIDER_MARGIN_M = CHARACTER_COLLISION_RADIUS_M;
const EPSILON = 1e-4;

const DUAL_HAND_STEPS = new Set<ServiceStepId>([
  'hairFoam',
  'herbalOpen',
  'herbalAcupressure',
  'herbalTowel',
  'faceMassage',
]);

interface TwoBoneArm {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  hand: THREE.Object3D;
  savedUpper: THREE.Quaternion;
  savedLower: THREE.Quaternion;
}

export interface TechnicianActionSolver {
  spine: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  rightArm: TwoBoneArm | null;
  leftArm: TwoBoneArm | null;
  savedSpineX: number;
  savedNeckX: number;
  hasSavedPose: boolean;
  lastContactErrorM: number;
}

function buildArm(root: THREE.Object3D, upperName: string, lowerName: string, handName: string): TwoBoneArm | null {
  const upper = findRigNode(root, upperName);
  const lower = findRigNode(root, lowerName);
  const hand = findRigNode(root, handName);
  if (!upper || !lower || !hand) return null;
  return {
    upper,
    lower,
    hand,
    savedUpper: new THREE.Quaternion(),
    savedLower: new THREE.Quaternion(),
  };
}

export function createTechnicianActionSolver(root: THREE.Object3D): TechnicianActionSolver {
  return {
    spine: findRigNode(root, 'Spine') ?? findRigNode(root, 'Chest'),
    neck: findRigNode(root, 'Neck') ?? findRigNode(root, RIG_NODE_NAMES.HEAD),
    rightArm: buildArm(root, RIG_NODE_NAMES.UPPER_ARM_R, RIG_NODE_NAMES.FOREARM_R, RIG_NODE_NAMES.HAND_R),
    leftArm: buildArm(root, 'UpperArm.L', 'Forearm.L', 'Hand.L'),
    savedSpineX: 0,
    savedNeckX: 0,
    hasSavedPose: false,
    lastContactErrorM: 0,
  };
}

export function restoreSolverPose(solver: TechnicianActionSolver): void {
  if (!solver.hasSavedPose) return;
  if (solver.spine) solver.spine.rotation.x = solver.savedSpineX;
  if (solver.neck) solver.neck.rotation.x = solver.savedNeckX;
  if (solver.rightArm) {
    solver.rightArm.upper.quaternion.copy(solver.rightArm.savedUpper);
    solver.rightArm.lower.quaternion.copy(solver.rightArm.savedLower);
  }
  if (solver.leftArm) {
    solver.leftArm.upper.quaternion.copy(solver.leftArm.savedUpper);
    solver.leftArm.lower.quaternion.copy(solver.leftArm.savedLower);
  }
  solver.hasSavedPose = false;
}

const s = {
  target: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  biTangent: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  down: new THREE.Vector3(0, -1, 0),
  right: new THREE.Vector3(),
  forward: new THREE.Vector3(),
  poleDir: new THREE.Vector3(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  c: new THREE.Vector3(),
  tip: new THREE.Vector3(),
  handGoal: new THREE.Vector3(),
  atVec: new THREE.Vector3(),
  atDir: new THREE.Vector3(),
  bendDir: new THREE.Vector3(),
  elbowTarget: new THREE.Vector3(),
  curDir: new THREE.Vector3(),
  desDir: new THREE.Vector3(),
  worldQuat: new THREE.Quaternion(),
  parentQuat: new THREE.Quaternion(),
  deltaQuat: new THREE.Quaternion(),
  upperBefore: new THREE.Quaternion(),
  lowerBefore: new THREE.Quaternion(),
  verifyTip: new THREE.Vector3(),
};

function aimBoneWorldVector(
  bone: THREE.Object3D,
  currentDirWorld: THREE.Vector3,
  desiredDirWorld: THREE.Vector3
): void {
  if (currentDirWorld.lengthSq() < EPSILON || desiredDirWorld.lengthSq() < EPSILON) return;
  s.curDir.copy(currentDirWorld).normalize();
  s.desDir.copy(desiredDirWorld).normalize();
  s.deltaQuat.setFromUnitVectors(s.curDir, s.desDir);
  bone.getWorldQuaternion(s.worldQuat);
  s.worldQuat.premultiply(s.deltaQuat);
  if (bone.parent) {
    bone.parent.getWorldQuaternion(s.parentQuat).invert();
    s.worldQuat.premultiply(s.parentQuat);
  }
  bone.quaternion.copy(s.worldQuat);
  bone.updateWorldMatrix(false, true);
}

/**
 * Direct vector-to-vector Two-Bone Analytical IK with outward + downward Pole Vector:
 * computes exact world elbow target from (A, handGoal, poleDir, lab, lbc), aims upper & lower
 * via parent-space world quaternions, and runs a 2nd refinement pass to cancel tool-tip rotation drift.
 */
function solveArmWithPole(
  arm: TwoBoneArm,
  goalWorld: THREE.Vector3,
  poleDirWorld: THREE.Vector3,
  weight: number,
  toolObj: THREE.Object3D | null,
  toolName: ToolName | null
): void {
  if (weight <= EPSILON) return;
  const { upper, lower, hand } = arm;
  upper.parent?.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  s.upperBefore.copy(upper.quaternion);
  s.lowerBefore.copy(lower.quaternion);

  upper.getWorldPosition(s.a);
  lower.getWorldPosition(s.b);
  hand.getWorldPosition(s.c);
  const lab = s.a.distanceTo(s.b);
  const lbc = s.b.distanceTo(s.c);
  if (lab < EPSILON || lbc < EPSILON) return;

  for (let pass = 0; pass < 2; pass += 1) {
    upper.getWorldPosition(s.a);
    lower.getWorldPosition(s.b);
    hand.getWorldPosition(s.c);

    s.handGoal.copy(goalWorld);
    if (toolObj && toolName) {
      resolveToolTipWorldPosition(toolObj, toolName, hand, s.tip);
      s.handGoal.sub(s.tip.sub(s.c));
    }

    s.atVec.subVectors(s.handGoal, s.a);
    const rawDist = s.atVec.length();
    if (rawDist < EPSILON) break;
    const minReach = Math.abs(lab - lbc) + 0.015;
    const maxReach = Math.max(minReach, lab + lbc - 0.004);
    const lat = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
    s.atDir.copy(s.atVec).divideScalar(rawDist);

    const cosAlpha = THREE.MathUtils.clamp((lab * lab + lat * lat - lbc * lbc) / (2 * lab * lat), -1, 1);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

    // Orthogonalize desired outward+downward Pole Vector relative to shoulder->goal axis
    s.bendDir.copy(poleDirWorld).addScaledVector(s.atDir, -poleDirWorld.dot(s.atDir));
    if (s.bendDir.lengthSq() < EPSILON) {
      s.bendDir.crossVectors(s.atDir, s.up);
      if (s.bendDir.lengthSq() < EPSILON) s.bendDir.set(1, 0, 0);
    }
    s.bendDir.normalize();

    // Compute exact world elbow target E = A + atDir*(lab*cosAlpha) + bendDir*(lab*sinAlpha)
    s.elbowTarget
      .copy(s.a)
      .addScaledVector(s.atDir, lab * cosAlpha)
      .addScaledVector(s.bendDir, lab * sinAlpha);

    // Rotate upper arm so (A->B) aligns directly with (A->E)
    aimBoneWorldVector(upper, s.b.clone().sub(s.a), s.elbowTarget.clone().sub(s.a));

    // Re-read new elbow B & hand C, then aim lower arm so (B->C) aligns directly with (B->handGoal)
    lower.getWorldPosition(s.b);
    hand.getWorldPosition(s.c);
    aimBoneWorldVector(lower, s.c.clone().sub(s.b), s.handGoal.clone().sub(s.b));
  }

  if (weight < 1) {
    upper.quaternion.copy(s.upperBefore.slerp(upper.quaternion, weight));
    lower.quaternion.copy(s.lowerBefore.slerp(lower.quaternion, weight));
    upper.updateWorldMatrix(false, true);
  }
}

/**
 * Computes exact live world target with step micro-motions (0.008m-0.015m tool gap,
 * +0.11m shower arc, +0.012m scalp massage, +0.022m facial clearance).
 */
function computeMicroTarget(stepId: ServiceStepId, elapsed: number, baseWorld: THREE.Vector3, normalWorld: THREE.Vector3, out: THREE.Vector3): void {
  out.copy(baseWorld);
  // Build local orthonormal tangent frame on the customer surface
  if (Math.abs(normalWorld.y) < 0.9) s.tangent.crossVectors(s.up, normalWorld).normalize();
  else s.tangent.crossVectors(new THREE.Vector3(0, 0, 1), normalWorld).normalize();
  s.biTangent.crossVectors(normalWorld, s.tangent).normalize();

  switch (stepId) {
    case 'nailFile':
    case 'pediScrub':
      out.addScaledVector(normalWorld, 0.01);
      out.addScaledVector(s.tangent, Math.sin(elapsed * 11) * 0.015);
      return;
    case 'nailPaint':
    case 'nailCharm':
    case 'pediPaint':
      out.addScaledVector(normalWorld, 0.011);
      out.addScaledVector(s.biTangent, Math.sin(elapsed * 7) * 0.009);
      return;
    case 'nailPrep':
    case 'nailCure':
    case 'nailShowcase':
    case 'pediSoak':
      out.addScaledVector(normalWorld, 0.014);
      return;
    case 'hairWet':
    case 'hairRinse':
    case 'herbalHalo':
      out.addScaledVector(normalWorld, 0.11);
      out.addScaledVector(s.tangent, Math.cos(elapsed * 2.5) * 0.055);
      out.addScaledVector(s.biTangent, Math.sin(elapsed * 2.5) * 0.04);
      return;
    case 'hairDry':
    case 'herbalFinish':
      out.addScaledVector(normalWorld, 0.1);
      out.addScaledVector(s.tangent, Math.sin(elapsed * 4.5) * 0.05);
      return;
    case 'hairFoam':
    case 'herbalOpen':
    case 'herbalAcupressure':
      out.addScaledVector(normalWorld, 0.012);
      out.addScaledVector(s.tangent, Math.cos(elapsed * 4.5) * 0.025);
      out.addScaledVector(s.biTangent, Math.sin(elapsed * 4.5) * 0.025);
      return;
    case 'herbalTowel':
    case 'faceMask':
    case 'faceGlow':
      out.addScaledVector(normalWorld, 0.025);
      return;
    case 'faceSteam':
      out.addScaledVector(normalWorld, 0.09);
      return;
    case 'faceMassage':
    case 'pediMassage':
      out.addScaledVector(normalWorld, 0.012);
      out.addScaledVector(s.biTangent, Math.sin(elapsed * 3.8) * 0.028);
      return;
  }
}

/**
 * Full real-time service action solver:
 * 1) Keeps technician standing within 0.46m-0.54m of live targetPos and computes lookAt yaw
 * 2) Applies natural Spine 8 deg + Neck 10 deg lean toward the work
 * 3) Solves Right (+ optional Left) Two-Bone Analytical IK with outward/downward Pole Vector
 * 4) Computes actual contact distance error (tool tip / hand -> live target) for QA telemetry
 */
export function solveTechnicianServiceAction(
  solver: TechnicianActionSolver,
  techGroup: THREE.Object3D,
  weight: number,
  elapsedS: number,
  toolObj: THREE.Object3D | null,
  toolName: ToolName | null,
  isStandingWork: boolean
): number | null {
  if (!liveServiceTargets.isActive || weight <= EPSILON) {
    solver.lastContactErrorM = 0;
    return null;
  }

  const baseTarget = liveServiceTargets.primaryTargetWorld;
  const normal = liveServiceTargets.targetNormalWorld;

  // 1) Keep technician comfortably close along the bed/table edge outside colliders
  const dx = techGroup.position.x - baseTarget.x;
  const dz = techGroup.position.z - baseTarget.z;
  const distXZ = Math.hypot(dx, dz);
  if (isStandingWork && distXZ > 0.05 && (distXZ < MIN_TECH_DIST_M || distXZ > MAX_TECH_DIST_M)) {
    const clampedDist = THREE.MathUtils.clamp(distXZ, MIN_TECH_DIST_M, MAX_TECH_DIST_M);
    const blendDist = distXZ + (clampedDist - distXZ) * Math.min(1, weight * 0.35);
    techGroup.position.x = baseTarget.x + (dx / distXZ) * blendDist;
    techGroup.position.z = baseTarget.z + (dz / distXZ) * blendDist;
    resolveCircleBoxCollisions(techGroup.position, COLLIDER_MARGIN_M);
  }
  const desiredFacingY = Math.atan2(baseTarget.x - techGroup.position.x, baseTarget.z - techGroup.position.z);

  // Save clip rotations cleanly before overlay
  solver.hasSavedPose = true;
  if (solver.spine) solver.savedSpineX = solver.spine.rotation.x;
  if (solver.neck) solver.savedNeckX = solver.neck.rotation.x;
  if (solver.rightArm) {
    solver.rightArm.savedUpper.copy(solver.rightArm.upper.quaternion);
    solver.rightArm.savedLower.copy(solver.rightArm.lower.quaternion);
  }
  if (solver.leftArm) {
    solver.leftArm.savedUpper.copy(solver.leftArm.upper.quaternion);
    solver.leftArm.savedLower.copy(solver.leftArm.lower.quaternion);
  }

  // 2) Natural Spine (8 deg) + Neck (10 deg) bow looking down at hands/head/face
  if (solver.spine) solver.spine.rotation.x += SPINE_BOW_RAD * weight;
  if (solver.neck) solver.neck.rotation.x += NECK_BOW_RAD * weight;

  // Derive technician world basis for outward + downward elbow pole vectors
  const yaw = techGroup.rotation.y;
  s.forward.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  s.right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

  // 3) Right Arm IK with Pole Vector pointing outward-right and downward
  computeMicroTarget(liveServiceTargets.stepId, elapsedS, baseTarget, normal, s.target);
  if (solver.rightArm) {
    s.poleDir
      .copy(s.right)
      .multiplyScalar(0.5)
      .addScaledVector(s.down, 0.58)
      .addScaledVector(s.forward, -0.2)
      .normalize();
    solveArmWithPole(solver.rightArm, s.target, s.poleDir, weight, toolObj, toolName);

    resolveToolTipWorldPosition(toolObj, toolName, solver.rightArm.hand, s.verifyTip);
    solver.lastContactErrorM = s.verifyTip.distanceTo(s.target);
  }

  // 4) Optional symmetric Left Arm IK for massage / acupressure / warm towel
  if (solver.leftArm && DUAL_HAND_STEPS.has(liveServiceTargets.stepId)) {
    const leftTarget = liveServiceTargets.secondaryTargetWorld;
    computeMicroTarget(liveServiceTargets.stepId, elapsedS + 1.5, leftTarget, normal, s.handGoal);
    s.poleDir
      .copy(s.right)
      .multiplyScalar(-0.5)
      .addScaledVector(s.down, 0.58)
      .addScaledVector(s.forward, -0.2)
      .normalize();
    solveArmWithPole(solver.leftArm, s.handGoal, s.poleDir, weight, null, null);
  }

  return desiredFacingY;
}
