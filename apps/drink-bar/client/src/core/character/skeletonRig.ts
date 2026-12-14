import {
  composeTransformTRS,
  createTransform,
  limbAngleBetween,
  limbDirX,
  limbDirY,
  setTransformTRS,
  transformPoint,
  transformRotation,
} from './transform2d';
import type {
  ArmChainPose,
  BoneName,
  BoneSockets,
  CharacterBlueprint,
  LegChainPose,
  RigAnchor,
  SkeletonPose,
  Vec2,
  WorldTransform,
} from './types';

/** Accessories are authored for the Classic Barista head; bigger heads scale them by width. */
export const ACCESSORY_REFERENCE_HEAD_RADIUS_X = 37;
/** `head.nod = 1` drops the head this share of the neck-to-head distance (Classic: the 22 px doze drop). */
const HEAD_NOD_DROP_SHARE = 0.73;
/** A spin never squashes the body thinner than this (keeps the outline readable). */
const MIN_TURN_SCALE_X = 0.35;
const IK_REACH_EPSILON = 0.001;
/**
 * Soft arm reach (cartoon rubber-hose): a hand target closer to the shoulder than this share of the full arm
 * shortens both bones instead of folding the elbow far out, down to the minimum bone scale.
 */
const ARM_SOFT_REACH_SHARE = 0.8;
const ARM_MIN_BONE_SCALE = 0.6;
/** Full `ikStretch`: the hand sits at this share of the (stretched) arm, bones lengthen up to ARM_MAX_BONE_SCALE. */
const ARM_STRETCH_REACH_SHARE = 0.8;
const ARM_MAX_BONE_SCALE = 1.3;

/** IK bend side that pushes a joint toward screen-left / screen-right for a limb pointing down. */
export const IK_BEND_SCREEN_LEFT = 1;
export const IK_BEND_SCREEN_RIGHT = -1;

const BONE_NAMES: readonly BoneName[] = [
  'headTop',
  'headBack',
  'faceMask',
  'neck',
  'torsoFront',
  'torsoBack',
  'leftUpperArm',
  'rightUpperArm',
  'leftForearm',
  'rightForearm',
  'leftHand',
  'rightHand',
  'pelvis',
  'leftThigh',
  'rightThigh',
  'leftFoot',
  'rightFoot',
];

export interface RigJoints {
  waist: Vec2;
  neck: Vec2;
  headCenter: Vec2;
  leftShoulder: Vec2;
  leftElbow: Vec2;
  leftWrist: Vec2;
  rightShoulder: Vec2;
  rightElbow: Vec2;
  rightWrist: Vec2;
  leftHip: Vec2;
  leftKnee: Vec2;
  leftAnkle: Vec2;
  rightHip: Vec2;
  rightKnee: Vec2;
  rightAnkle: Vec2;
}

/** Everything the renderer needs from one skeleton evaluation (all objects reused frame to frame). */
export interface RigFrame {
  root: WorldTransform;
  /** Waist pivot: skirt and hip sockets (with hip shift and roll). */
  pelvis: WorldTransform;
  /** Waist pivot with the torso lean; the neck is at (0, -torsoHeight). */
  torso: WorldTransform;
  /** Torso-top space (origin at the neck): shirt, apron and chest accessories. */
  torsoTop: WorldTransform;
  /** Head center (tilt, nod, squash). */
  head: WorldTransform;
  sockets: BoneSockets;
  joints: RigJoints;
  /** Head width / reference head width: scale for hats and face accessories. */
  headScale: number;
  bodyScale: number;
  /** 1 = facing the camera, -1 = back view. */
  facing: number;
  leftForearmAngle: number;
  rightForearmAngle: number;
  leftShinAngle: number;
  rightShinAngle: number;
}

export interface TwoBoneIkResult {
  jointX: number;
  jointY: number;
  endX: number;
  endY: number;
  /** distance to the target / full limb length (> 1 = the target was out of reach and got clamped). */
  reachRatio: number;
}

const sharedIkResult: TwoBoneIkResult = { jointX: 0, jointY: 0, endX: 0, endY: 0, reachRatio: 0 };
const scratchPoint: Vec2 = { x: 0, y: 0 };
const scratchRoot: Vec2 = { x: 0, y: 0 };
const scratchTarget: Vec2 = { x: 0, y: 0 };

function createVec(): Vec2 {
  return { x: 0, y: 0 };
}

function createArmChainPose(): ArmChainPose {
  return {
    shoulderAngle: 0,
    elbowAngle: 0,
    wristAngle: 0,
    handSprite: 'open',
    armLayer: 'front',
    handTarget: null,
    ikBendDir: 1,
    ikStretch: 0,
    elbowTarget: null,
    elbowTargetWeight: 0,
    curveCp1: null,
    curveCp2: null,
    handPop: 0,
  };
}

function createLegChainPose(): LegChainPose {
  return { hipAngle: 0, kneeAngle: 0, ankleAngle: 0, footOffsetY: 0, footTarget: null, ikBendDir: 1 };
}

export function createSkeletonPose(): SkeletonPose {
  const pose: SkeletonPose = {
    pelvis: { offsetX: 0, offsetY: 0, roll: 0, hipShiftX: 0, squashX: 1, squashY: 1 },
    torso: { lean: 0, breatheScale: 1 },
    head: { tilt: 0, nod: 0, squashX: 1, squashY: 1 },
    leftArm: createArmChainPose(),
    rightArm: createArmChainPose(),
    leftLeg: createLegChainPose(),
    rightLeg: createLegChainPose(),
  };
  resetSkeletonPose(pose);
  return pose;
}

/** Rest pose: standing straight, arms hanging slightly out, legs straight. */
export function resetSkeletonPose(pose: SkeletonPose): void {
  const p = pose.pelvis;
  p.offsetX = 0;
  p.offsetY = 0;
  p.roll = 0;
  p.hipShiftX = 0;
  p.squashX = 1;
  p.squashY = 1;
  pose.torso.lean = 0;
  pose.torso.breatheScale = 1;
  const h = pose.head;
  h.tilt = 0;
  h.nod = 0;
  h.squashX = 1;
  h.squashY = 1;
  resetArm(pose.leftArm, 0.18, IK_BEND_SCREEN_LEFT);
  resetArm(pose.rightArm, -0.18, IK_BEND_SCREEN_RIGHT);
  resetLeg(pose.leftLeg, IK_BEND_SCREEN_LEFT);
  resetLeg(pose.rightLeg, IK_BEND_SCREEN_RIGHT);
}

function resetArm(arm: ArmChainPose, shoulderAngle: number, bendDir: number): void {
  arm.shoulderAngle = shoulderAngle;
  arm.elbowAngle = -shoulderAngle * 0.6;
  arm.wristAngle = 0;
  arm.handSprite = 'open';
  arm.armLayer = 'front';
  arm.handTarget = null;
  arm.ikBendDir = bendDir;
  arm.ikStretch = 0;
  arm.elbowTarget = null;
  arm.elbowTargetWeight = 0;
  arm.curveCp1 = null;
  arm.curveCp2 = null;
  arm.handPop = 0;
}

function resetLeg(leg: LegChainPose, bendDir: number): void {
  leg.hipAngle = 0;
  leg.kneeAngle = 0;
  leg.ankleAngle = 0;
  leg.footOffsetY = 0;
  leg.footTarget = null;
  leg.ikBendDir = bendDir;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let delta = b - a;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return a + delta * t;
}

function blendArm(from: ArmChainPose, to: ArmChainPose, t: number, out: ArmChainPose): void {
  out.shoulderAngle = lerp(from.shoulderAngle, to.shoulderAngle, t);
  out.elbowAngle = lerp(from.elbowAngle, to.elbowAngle, t);
  out.wristAngle = lerpAngle(from.wristAngle, to.wristAngle, t);
  out.handPop = lerp(from.handPop, to.handPop, t);
  out.handSprite = t < 0.5 ? from.handSprite : to.handSprite;
  out.armLayer = t < 0.5 ? from.armLayer : to.armLayer;
  out.ikBendDir = lerp(from.ikBendDir, to.ikBendDir, t);
  out.ikStretch = lerp(from.ikStretch, to.ikStretch, t);
  out.elbowTargetWeight = lerp(from.elbowTargetWeight, to.elbowTargetWeight, t);
  out.elbowTarget = t < 0.5 ? from.elbowTarget : to.elbowTarget;
  // IK targets are stage points owned by the caller: keep the one of the pose that currently wins
  out.handTarget = t < 0.5 ? from.handTarget : to.handTarget;
  out.curveCp1 = t < 0.5 ? from.curveCp1 : to.curveCp1;
  out.curveCp2 = t < 0.5 ? from.curveCp2 : to.curveCp2;
}

function blendLeg(from: LegChainPose, to: LegChainPose, t: number, out: LegChainPose): void {
  out.hipAngle = lerp(from.hipAngle, to.hipAngle, t);
  out.kneeAngle = lerp(from.kneeAngle, to.kneeAngle, t);
  out.ankleAngle = lerp(from.ankleAngle, to.ankleAngle, t);
  out.footOffsetY = lerp(from.footOffsetY, to.footOffsetY, t);
  out.ikBendDir = lerp(from.ikBendDir, to.ikBendDir, t);
  out.footTarget = t < 0.5 ? from.footTarget : to.footTarget;
}

/** out = from + (to - from)·t for every channel (`out` may alias `to`). */
export function blendSkeletonPose(from: SkeletonPose, to: SkeletonPose, t: number, out: SkeletonPose): void {
  out.pelvis.offsetX = lerp(from.pelvis.offsetX, to.pelvis.offsetX, t);
  out.pelvis.offsetY = lerp(from.pelvis.offsetY, to.pelvis.offsetY, t);
  out.pelvis.roll = lerp(from.pelvis.roll, to.pelvis.roll, t);
  out.pelvis.hipShiftX = lerp(from.pelvis.hipShiftX, to.pelvis.hipShiftX, t);
  out.pelvis.squashX = lerp(from.pelvis.squashX, to.pelvis.squashX, t);
  out.pelvis.squashY = lerp(from.pelvis.squashY, to.pelvis.squashY, t);
  out.torso.lean = lerp(from.torso.lean, to.torso.lean, t);
  out.torso.breatheScale = lerp(from.torso.breatheScale, to.torso.breatheScale, t);
  out.head.tilt = lerp(from.head.tilt, to.head.tilt, t);
  out.head.nod = lerp(from.head.nod, to.head.nod, t);
  out.head.squashX = lerp(from.head.squashX, to.head.squashX, t);
  out.head.squashY = lerp(from.head.squashY, to.head.squashY, t);
  blendArm(from.leftArm, to.leftArm, t, out.leftArm);
  blendArm(from.rightArm, to.rightArm, t, out.rightArm);
  blendLeg(from.leftLeg, to.leftLeg, t, out.leftLeg);
  blendLeg(from.rightLeg, to.rightLeg, t, out.rightLeg);
}

export function copySkeletonPose(src: SkeletonPose, out: SkeletonPose): void {
  blendSkeletonPose(src, src, 0, out);
}

export function createRigFrame(): RigFrame {
  const sockets = {} as BoneSockets;
  for (let i = 0; i < BONE_NAMES.length; i += 1) sockets[BONE_NAMES[i]] = createTransform();
  return {
    root: createTransform(),
    pelvis: createTransform(),
    torso: createTransform(),
    torsoTop: createTransform(),
    head: createTransform(),
    sockets,
    joints: {
      waist: createVec(),
      neck: createVec(),
      headCenter: createVec(),
      leftShoulder: createVec(),
      leftElbow: createVec(),
      leftWrist: createVec(),
      rightShoulder: createVec(),
      rightElbow: createVec(),
      rightWrist: createVec(),
      leftHip: createVec(),
      leftKnee: createVec(),
      leftAnkle: createVec(),
      rightHip: createVec(),
      rightKnee: createVec(),
      rightAnkle: createVec(),
    },
    headScale: 1,
    bodyScale: 1,
    facing: 1,
    leftForearmAngle: 0,
    rightForearmAngle: 0,
    leftShinAngle: 0,
    rightShinAngle: 0,
  };
}

/**
 * Two-bone IK (shoulder -> elbow -> wrist, hip -> knee -> ankle). Places the middle joint so both bones keep
 * their length and the end lands on `targetPos`; an out-of-reach target is clamped onto the reach circle.
 * `bendDir` +1 bends the middle joint to the left of the root -> target direction (screen-left for a limb
 * pointing down), -1 to the right; in between, the joint bends partly toward the camera (front view: it is
 * drawn closer to the root -> target line, 0 = on the line). Returns `out` (a shared scratch result unless one
 * is passed).
 */
export function solveTwoBoneIK(
  shoulderPos: Readonly<Vec2>,
  targetPos: Readonly<Vec2>,
  upperLen: number,
  forearmLen: number,
  bendDir: number,
  out: TwoBoneIkResult = sharedIkResult
): TwoBoneIkResult {
  const dx = targetPos.x - shoulderPos.x;
  const dy = targetPos.y - shoulderPos.y;
  const rawDist = Math.hypot(dx, dy);
  const ux = rawDist > IK_REACH_EPSILON ? dx / rawDist : 0;
  const uy = rawDist > IK_REACH_EPSILON ? dy / rawDist : 1;
  const maxReach = upperLen + forearmLen - IK_REACH_EPSILON;
  const minReach = Math.abs(upperLen - forearmLen) + IK_REACH_EPSILON;
  const dist = Math.min(maxReach, Math.max(minReach, rawDist));
  const along = (upperLen * upperLen - forearmLen * forearmLen + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, upperLen * upperLen - along * along));
  const side = Math.max(-1, Math.min(1, bendDir));
  out.endX = shoulderPos.x + ux * dist;
  out.endY = shoulderPos.y + uy * dist;
  out.jointX = shoulderPos.x + ux * along + -uy * height * side;
  out.jointY = shoulderPos.y + uy * along + ux * height * side;
  out.reachRatio = rawDist / (upperLen + forearmLen);
  return out;
}

function solveArm(
  arm: ArmChainPose,
  shoulder: Vec2,
  elbow: Vec2,
  wrist: Vec2,
  torsoRot: number,
  upperLen: number,
  forearmLen: number,
  scaleX: number,
  scaleY: number
): number {
  if (arm.handTarget && arm.curveCp1 && arm.curveCp2) {
    // Curve arm: the hand lands on its target; the "elbow" is the last control point (end tangent = hand angle)
    elbow.x = arm.curveCp2.x;
    elbow.y = arm.curveCp2.y;
    wrist.x = arm.handTarget.x;
    wrist.y = arm.handTarget.y;
  } else if (arm.handTarget) {
    const fullReach = (upperLen + forearmLen) * scaleY;
    const reach = Math.hypot(arm.handTarget.x - shoulder.x, arm.handTarget.y - shoulder.y);
    const stretchShare = 1 - Math.max(0, Math.min(1, arm.ikStretch)) * (1 - ARM_STRETCH_REACH_SHARE);
    const stretch = Math.min(ARM_MAX_BONE_SCALE, Math.max(1, reach / (fullReach * stretchShare)));
    const soft = Math.max(ARM_MIN_BONE_SCALE, Math.min(1, reach / (fullReach * ARM_SOFT_REACH_SHARE)));
    const boneScale = stretch * soft * scaleY;
    const ik = solveTwoBoneIK(shoulder, arm.handTarget, upperLen * boneScale, forearmLen * boneScale, arm.ikBendDir);
    elbow.x = ik.jointX;
    elbow.y = ik.jointY;
    wrist.x = ik.endX;
    wrist.y = ik.endY;
    const pull = arm.elbowTarget ? Math.max(0, Math.min(1, arm.elbowTargetWeight)) : 0;
    if (arm.elbowTarget && pull > 0) {
      elbow.x += (arm.elbowTarget.x - elbow.x) * pull;
      elbow.y += (arm.elbowTarget.y - elbow.y) * pull;
    }
  } else {
    const upperAngle = torsoRot + arm.shoulderAngle;
    const foreAngle = upperAngle + arm.elbowAngle;
    elbow.x = shoulder.x + limbDirX(upperAngle) * upperLen * scaleX;
    elbow.y = shoulder.y + limbDirY(upperAngle) * upperLen * scaleY;
    wrist.x = elbow.x + limbDirX(foreAngle) * forearmLen * scaleX;
    wrist.y = elbow.y + limbDirY(foreAngle) * forearmLen * scaleY;
  }
  return limbAngleBetween(elbow.x, elbow.y, wrist.x, wrist.y);
}

function solveLeg(
  leg: LegChainPose,
  hip: Vec2,
  knee: Vec2,
  ankle: Vec2,
  pelvisRot: number,
  thighLen: number,
  shinLen: number,
  scaleX: number,
  scaleY: number
): number {
  let target: Readonly<Vec2> | null = leg.footTarget ?? null;
  if (!target) {
    const thighAngle = pelvisRot + leg.hipAngle;
    const shinAngle = thighAngle + leg.kneeAngle;
    knee.x = hip.x + limbDirX(thighAngle) * thighLen * scaleX;
    knee.y = hip.y + limbDirY(thighAngle) * thighLen * scaleY;
    ankle.x = knee.x + limbDirX(shinAngle) * shinLen * scaleX;
    ankle.y = knee.y + limbDirY(shinAngle) * shinLen * scaleY;
    if (leg.footOffsetY === 0) return shinAngle;
    scratchTarget.x = ankle.x;
    scratchTarget.y = ankle.y + leg.footOffsetY * scaleY;
    target = scratchTarget;
  }
  const ik = solveTwoBoneIK(hip, target, thighLen * scaleY, shinLen * scaleY, leg.ikBendDir);
  knee.x = ik.jointX;
  knee.y = ik.jointY;
  ankle.x = ik.endX;
  ankle.y = ik.endY;
  return limbAngleBetween(knee.x, knee.y, ankle.x, ankle.y);
}

/**
 * Forward kinematics from the pelvis root down to every joint (IK where a hand / foot target is set), then the
 * world transform of every attachment socket. Allocation-free: writes into `out`.
 */
export function computeRigFrame(
  blueprint: Readonly<CharacterBlueprint>,
  pose: Readonly<SkeletonPose>,
  anchor: Readonly<RigAnchor>,
  out: RigFrame
): RigFrame {
  const P = blueprint.proportions;
  const s = anchor.scale;
  const turnAbs = Math.max(MIN_TURN_SCALE_X, Math.min(1, Math.abs(anchor.turnScaleX)));
  const scaleX = s * turnAbs;
  const { pelvis: pp, torso: tp, head: hp } = pose;
  out.bodyScale = s;
  out.facing = anchor.turnScaleX < 0 ? -1 : 1;
  out.headScale = P.headRadiusX / ACCESSORY_REFERENCE_HEAD_RADIUS_X;

  setTransformTRS(out.root, anchor.x, anchor.y + P.torsoHeight * s, 0, scaleX, s);
  composeTransformTRS(out.root, pp.offsetX + pp.hipShiftX, pp.offsetY, pp.roll, pp.squashX, pp.squashY, out.pelvis);
  composeTransformTRS(
    out.root,
    pp.offsetX,
    pp.offsetY,
    tp.lean,
    pp.squashX,
    pp.squashY * tp.breatheScale,
    out.torso
  );
  composeTransformTRS(out.torso, 0, -P.torsoHeight, 0, 1, 1, out.torsoTop);
  const headY = -P.torsoHeight - P.neckToHeadCenter * (1 - hp.nod * HEAD_NOD_DROP_SHARE);
  composeTransformTRS(out.torso, 0, headY, hp.tilt, hp.squashX, hp.squashY, out.head);

  const j = out.joints;
  transformPoint(out.torso, 0, 0, j.waist);
  transformPoint(out.torso, 0, -P.torsoHeight, j.neck);
  transformPoint(out.head, 0, 0, j.headCenter);
  const shoulderY = -P.torsoHeight + P.shoulderDrop;
  transformPoint(out.torso, -P.shoulderHalfSpan, shoulderY, j.leftShoulder);
  transformPoint(out.torso, P.shoulderHalfSpan, shoulderY, j.rightShoulder);
  transformPoint(out.pelvis, -P.hipHalfSpan, P.hipDrop, j.leftHip);
  transformPoint(out.pelvis, P.hipHalfSpan, P.hipDrop, j.rightHip);

  const torsoRot = transformRotation(out.torso);
  const pelvisRot = transformRotation(out.pelvis);
  out.leftForearmAngle = solveArm(
    pose.leftArm, j.leftShoulder, j.leftElbow, j.leftWrist, torsoRot, P.upperArmLength, P.forearmLength, scaleX, s
  );
  out.rightForearmAngle = solveArm(
    pose.rightArm, j.rightShoulder, j.rightElbow, j.rightWrist, torsoRot, P.upperArmLength, P.forearmLength, scaleX, s
  );
  out.leftShinAngle = solveLeg(
    pose.leftLeg, j.leftHip, j.leftKnee, j.leftAnkle, pelvisRot, P.thighLength, P.shinLength, scaleX, s
  );
  out.rightShinAngle = solveLeg(
    pose.rightLeg, j.rightHip, j.rightKnee, j.rightAnkle, pelvisRot, P.thighLength, P.shinLength, scaleX, s
  );
  writeSockets(blueprint, pose, out);
  return out;
}

function setLimbSocket(out: WorldTransform, from: Vec2, to: Vec2, scale: number): void {
  setTransformTRS(out, from.x, from.y, limbAngleBetween(from.x, from.y, to.x, to.y), scale, scale);
}

function writeSockets(blueprint: Readonly<CharacterBlueprint>, pose: Readonly<SkeletonPose>, out: RigFrame): void {
  const P = blueprint.proportions;
  const k = out.sockets;
  const j = out.joints;
  const s = out.bodyScale;
  const hs = out.headScale;
  composeTransformTRS(out.head, 0, -P.headRadiusY, 0, hs, hs, k.headTop);
  composeTransformTRS(out.head, 0, 0, 0, hs, hs, k.headBack);
  composeTransformTRS(out.head, 0, 0, 0, hs, hs, k.faceMask);
  composeTransformTRS(out.torsoTop, 0, 0, 0, 1, 1, k.neck);
  composeTransformTRS(out.torsoTop, 0, 0, 0, 1, 1, k.torsoFront);
  composeTransformTRS(out.torsoTop, 0, 0, 0, 1, 1, k.torsoBack);
  composeTransformTRS(out.pelvis, 0, 0, 0, 1, 1, k.pelvis);
  setLimbSocket(k.leftUpperArm, j.leftShoulder, j.leftElbow, s);
  setLimbSocket(k.rightUpperArm, j.rightShoulder, j.rightElbow, s);
  setLimbSocket(k.leftForearm, j.leftElbow, j.leftWrist, s);
  setLimbSocket(k.rightForearm, j.rightElbow, j.rightWrist, s);
  setTransformTRS(k.leftHand, j.leftWrist.x, j.leftWrist.y, out.leftForearmAngle + pose.leftArm.wristAngle, s, s);
  setTransformTRS(k.rightHand, j.rightWrist.x, j.rightWrist.y, out.rightForearmAngle + pose.rightArm.wristAngle, s, s);
  setLimbSocket(k.leftThigh, j.leftHip, j.leftKnee, s);
  setLimbSocket(k.rightThigh, j.rightHip, j.rightKnee, s);
  setTransformTRS(k.leftFoot, j.leftAnkle.x, j.leftAnkle.y, out.leftShinAngle + pose.leftLeg.ankleAngle, s, s);
  setTransformTRS(k.rightFoot, j.rightAnkle.x, j.rightAnkle.y, out.rightShinAngle + pose.rightLeg.ankleAngle, s, s);
}

/** Stage point of a socket's local (x, y) (shared scratch result). */
export function socketPoint(t: Readonly<WorldTransform>, x: number, y: number): Readonly<Vec2> {
  return transformPoint(t, x, y, scratchPoint);
}

/** Stage-space shoulder of one arm (shared scratch result): IK targets are usually built around it. */
export function shoulderPointOf(frame: Readonly<RigFrame>, side: -1 | 1): Readonly<Vec2> {
  const src = side < 0 ? frame.joints.leftShoulder : frame.joints.rightShoulder;
  scratchRoot.x = src.x;
  scratchRoot.y = src.y;
  return scratchRoot;
}
