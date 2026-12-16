import * as THREE from 'three';
import { MODEL_NODE_NAMES, RIG_NODE_NAMES, type ToolName } from '@shared/constants/scene';
import { findRigNode } from '../../core/rigNames';

/**
 * Two-bone IK for the technician's right arm (UpperArm.R → Forearm.R → Hand.R), applied on top
 * of the animation clip so the working end of the held tool lands exactly on a target
 * (e.g. the nail being painted), lifted by NORMAL_OFFSET along the surface normal.
 */

export const IK_NORMAL_OFFSET = 0.012;
const EPSILON = 1e-4;

/** Working end of each hand tool in its own frame (see spaPropsModel.ts). */
const TOOL_TIP_LOCAL: Partial<Record<ToolName, THREE.Vector3>> = {
  [MODEL_NODE_NAMES.NAIL_BRUSH]: new THREE.Vector3(0, 0, -0.068),
  [MODEL_NODE_NAMES.NAIL_FILE]: new THREE.Vector3(0, 0, -0.05),
};

/**
 * Written by a station every frame (world space): whether it wants the hand on a target,
 * the surface point and its normal. Read by the technician after her clip is evaluated.
 */
export const handIkRequest = {
  isActive: false,
  point: new THREE.Vector3(),
  normal: new THREE.Vector3(0, 1, 0),
};

export interface ArmIkChain {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  hand: THREE.Object3D;
  /** Clip pose saved before the last solve, restored before the next mixer update. */
  clipUpper: THREE.Quaternion;
  clipLower: THREE.Quaternion;
  isModified: boolean;
}

export function createArmIkChain(root: THREE.Object3D): ArmIkChain | null {
  const upper = findRigNode(root, RIG_NODE_NAMES.UPPER_ARM_R);
  const lower = findRigNode(root, RIG_NODE_NAMES.FOREARM_R);
  const hand = findRigNode(root, RIG_NODE_NAMES.HAND_R);
  if (!upper || !lower || !hand) return null;
  return { upper, lower, hand, clipUpper: new THREE.Quaternion(), clipLower: new THREE.Quaternion(), isModified: false };
}

/**
 * Puts back the clip pose from before the last solve. Call before the mixer update: a clip
 * without tracks on these bones would otherwise keep (and compound) the IK rotation.
 */
export function restoreArmIk(chain: ArmIkChain): void {
  if (!chain.isModified) return;
  chain.upper.quaternion.copy(chain.clipUpper);
  chain.lower.quaternion.copy(chain.clipLower);
  chain.isModified = false;
}

// Scratch objects: the solver runs every frame and must not allocate
const scratch = {
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  c: new THREE.Vector3(),
  target: new THREE.Vector3(),
  tip: new THREE.Vector3(),
  ac: new THREE.Vector3(),
  ab: new THREE.Vector3(),
  ba: new THREE.Vector3(),
  bc: new THREE.Vector3(),
  at: new THREE.Vector3(),
  axis0: new THREE.Vector3(),
  axis1: new THREE.Vector3(),
  localAxis: new THREE.Vector3(),
  inverse: new THREE.Quaternion(),
  r0: new THREE.Quaternion(),
  r1: new THREE.Quaternion(),
  r2: new THREE.Quaternion(),
  upperStart: new THREE.Quaternion(),
  lowerStart: new THREE.Quaternion(),
  worldQuat: new THREE.Quaternion(),
};

function clampedAngle(cosine: number): number {
  return Math.acos(THREE.MathUtils.clamp(cosine, -1, 1));
}

/** Rotation of `angle` around a world-space axis, expressed in a bone's local frame. */
function localAxisAngle(out: THREE.Quaternion, bone: THREE.Object3D, worldAxis: THREE.Vector3, angle: number): THREE.Quaternion {
  bone.getWorldQuaternion(scratch.worldQuat);
  scratch.inverse.copy(scratch.worldQuat).invert();
  scratch.localAxis.copy(worldAxis).applyQuaternion(scratch.inverse);
  return out.setFromAxisAngle(scratch.localAxis, angle);
}

/**
 * Moves the arm so the tool tip (or the hand, without a tool) reaches the request point.
 * `weight` 0..1 blends from the clip pose to the solved pose. Keeps the clip's elbow direction.
 */
export function applyArmIk(chain: ArmIkChain, tool: THREE.Object3D | null, toolName: ToolName | null, weight: number): void {
  if (weight <= EPSILON) return;
  const { upper, lower, hand } = chain;
  const { a, b, c, target, tip, ac, ab, ba, bc, at, axis0, axis1 } = scratch;
  upper.parent?.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  hand.getWorldPosition(c);

  // Where the hand must go so the tool tip lands on the lifted surface point
  target.copy(handIkRequest.normal).multiplyScalar(IK_NORMAL_OFFSET).add(handIkRequest.point);
  const tipLocal = toolName ? TOOL_TIP_LOCAL[toolName] : undefined;
  if (tool && tipLocal) {
    tool.localToWorld(tip.copy(tipLocal));
    target.sub(tip.sub(c));
  }

  const lab = a.distanceTo(b);
  const lcb = b.distanceTo(c);
  const lat = THREE.MathUtils.clamp(a.distanceTo(target), EPSILON, lab + lcb - EPSILON);
  ac.subVectors(c, a).normalize();
  ab.subVectors(b, a).normalize();
  ba.subVectors(a, b).normalize();
  bc.subVectors(c, b).normalize();
  at.subVectors(target, a).normalize();
  axis0.crossVectors(ac, ab);
  axis1.crossVectors(ac, at);
  if (axis0.lengthSq() < EPSILON || lab < EPSILON || lcb < EPSILON) return;
  axis0.normalize();

  const acAb0 = clampedAngle(ac.dot(ab));
  const baBc0 = clampedAngle(ba.dot(bc));
  const acAt0 = clampedAngle(ac.dot(at));
  const acAb1 = clampedAngle((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat));
  const baBc1 = clampedAngle((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));

  scratch.upperStart.copy(upper.quaternion);
  scratch.lowerStart.copy(lower.quaternion);
  chain.clipUpper.copy(upper.quaternion);
  chain.clipLower.copy(lower.quaternion);
  chain.isModified = true;
  localAxisAngle(scratch.r0, upper, axis0, acAb1 - acAb0);
  localAxisAngle(scratch.r1, lower, axis0, baBc1 - baBc0);
  if (axis1.lengthSq() > EPSILON) {
    localAxisAngle(scratch.r2, upper, axis1.normalize(), acAt0);
  } else {
    scratch.r2.identity();
  }
  upper.quaternion.multiply(scratch.r0).multiply(scratch.r2);
  lower.quaternion.multiply(scratch.r1);
  if (weight < 1) {
    // slerp from the clip pose towards the solved pose (copy first: slerp overwrites `this`)
    upper.quaternion.copy(scratch.upperStart.slerp(upper.quaternion, weight));
    lower.quaternion.copy(scratch.lowerStart.slerp(lower.quaternion, weight));
  }
  upper.updateWorldMatrix(false, true);
}
