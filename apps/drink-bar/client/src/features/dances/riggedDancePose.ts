import { CHARACTER_RIG, DANCE_LEG_RIG } from '@shared/config';
import { easeSnapBeat } from '../../core/character/rigAnimator';
import {
  IK_BEND_SCREEN_LEFT,
  IK_BEND_SCREEN_RIGHT,
  solveTwoBoneIK,
  type RigFrame,
} from '../../core/character/skeletonRig';
import { applyTransform } from '../../core/character/transform2d';
import type { ArmChainPose, FaceState, HandSprite, LegChainPose, SkeletonPose, Vec2 } from '../../core/character/types';
import type { DanceHandShape, DanceMotion } from '../../engine/danceChoreography';
import { drawSunglasses } from '../../engine/drawDanceEffects';
import {
  drawChibiHand,
  drawDanceHand,
  drawDanceSparkleStar,
  drawFloatingHeart,
  drawRisingFingerHearts,
} from '../../engine/drawDanceHands';
import type { RiggedDanceEnv, RiggedDanceSpec } from './types';

/**
 * Turns the beat choreography of any dance (DanceMotion: stage hand targets, elbow bias, legs, sway, bounce,
 * hip shake, faces) into a skeleton pose: two-bone IK hands, legs planted by the dance's leg frame (beat dances)
 * or on a fixed stance with one foot lifted on the hop (key-pose dances), bass dip + squash on the beat. Dance hands keep their legacy shapes and props (bow, light sticks,
 * V-sign, finger hearts) drawn at the rig wrists, so every routine reads exactly as before on the new body.
 */

/** Legs: `beat` = feet planted by the dance's leg frame (knees bend by IK); `hop` = feet on a fixed stance, knees flex with
 * the bounce, the beat hop lifts one foot. */
export type RiggedLegMode = 'beat' | 'hop';

export interface RiggedDanceOptions {
  legMode: RiggedLegMode;
  /** Rig hand sprite per dance hand shape; omitted = legacy dance hands / props drawn at the wrists. */
  resolveHandSprite?(shape: DanceHandShape, handY: number, shoulderY: number): HandSprite;
  /** 0..1 progress of a big arm snap this frame (snapBeat overshoot along the swing). */
  resolveSnap?(dance: Readonly<DanceMotion>): number;
  /** Arms trail behind the body (drawn on the back layer). */
  isTrailingArms?(dance: Readonly<DanceMotion>): boolean;
  /**
   * Archer pose (Cupid): screen side of the string arm, or 0 for none. Its elbow folds out behind the hand in
   * line with the arrow; the other (bow) arm straightens.
   */
  resolveArcherDrawArm?(dance: Readonly<DanceMotion>): -1 | 0 | 1;
  /** Last word on the face after the dance face is applied. */
  tweakFace?(dance: Readonly<DanceMotion>, face: FaceState): void;
}

const POSE = {
  HIP_SHIFT_SHARE: 0.6,
  HIP_ROLL_SHARE: 0.7,
  HEAD_SQUASH_SHARE: 0.5,
  /** Peak overshoot of easeSnapBeat (≈7 %), used to normalize the hand lead. */
  SNAP_PEAK_OVERSHOOT: 0.07,
  KNEE_UP_FOOT_SHARE: 0.5,
  ELBOW_FALLBACK_OUT: 1,
  ELBOW_FALLBACK_DOWN: 0.5,
  /** Legacy shoulder line below the torso top and its half span (the choreography's hand targets use them). */
  SHOULDER_DY: 22,
  SHOULDER_HALF_SPAN_PX: 36,
  /** Hop legs: foot lift per px of the legacy leg beat offset. */
  HOP_LIFT_SHARE: 1,
  /** Hop legs stand on the floor: feet this far from the center line (hip width + a little), knees flex on the bounce. */
  HOP_STANCE_HALF_PX: 17,
  /** Feet follow this share of the body sway (the rest leans the legs). */
  HOP_STANCE_SWAY_SHARE: 0.4,
  /** Small outward knee offset: the knees flex mostly toward the camera, a little apart. */
  HOP_KNEE_OUT_PX: 3,
  /** Stance narrows with the spin turn, never below this share. */
  MIN_TURN_SHARE: 0.35,
  /** Hands never travel faster than this (px / s): a big pose jump glides over 2-3 frames instead of popping. */
  HAND_MAX_SPEED_PX_PER_SEC: 900,
  /** Frame step used for the hand speed limit when the clock stalls or jumps. */
  FALLBACK_DT_SEC: 1 / 30,
  MAX_DT_SEC: 0.1,
  /**
   * Elbow side (ikBendDir -1..1) and around-the-head stretch change at most this much per second: a pose that
   * wants the elbow on the other side straightens the arm through the camera over ~0.3 s instead of flipping it.
   */
  ELBOW_BEND_RATE_PER_SEC: 6,
  ARM_STRETCH_RATE_PER_SEC: 5,
  ARM_FOLD_RATE_PER_SEC: 5,
  /** Archer string arm: the elbow sits this far behind the hand along the arrow, raised a little. */
  ARCHER_FOREARM_PX: 40,
  ARCHER_ELBOW_UP_PX: 4,
  /** Forearm lock (DanceMotion.leftForearmX): the elbow sits this far behind the hand along the forearm. */
  LOCKED_FOREARM_PX: 42,
  /** Locks weaker than this leave the elbow to the IK bias. */
  MIN_FOREARM_LOCK: 0.02,
  /** Elbow bias shorter than this blends the arm toward straight (a (0, 0) bias = straight arm). */
  STRAIGHT_BIAS_PX: 4,
  /** Overhead-heart curve arms grow out of / back into the two-bone arm over ~0.2 s. */
  ARCH_BLEND_RATE_PER_SEC: 5,
  /** Classic Barista bone lengths, to place the elbow the curve arms start from. */
  UPPER_ARM_PX: 50,
  FOREARM_PX: 48,
  /** Overhead heart: the center heart sits this far above the head center. */
  CROWN_HEART_DY: 34,
  CROWN_HEART_PX: 13.5,
  CROWN_STAR_DY: 22,
  CROWN_STAR_PX: 6.5,
  CROWN_STAR_COLOR: '#FFD166',
  /** Elbow side: |sin(shoulder->hand, elbow bias)| above 1 / gain bends fully; near-parallel bias = straight arm (no flip). */
  ELBOW_BEND_GAIN: 3,
  /** Face keep-out: head center above the torso top and its radii (Classic Barista head). */
  HEAD_CENTER_DY: 30,
  FACE_RX: 37,
  FACE_RY: 33,
  /** Band of the face (share of the head radius around its center) where hands are pushed to the cheeks. */
  FACE_BAND_TOP: -0.45,
  FACE_BAND_BOTTOM: 0.8,
  /** Lower chin zone where intentionally joined / crossed hands (seal, X-guard) are not pushed outward. */
  UNDER_CHIN_BAND_K: 0.52,
  /** Horizontal cross margin (px past body center) identifying crossed forearms. */
  CROSSED_HAND_MARGIN_PX: 4,
  /** Hand center sits this far outside the head outline (hands touch the cheeks / temples, not cover the eyes). */
  FACE_HAND_GAP_PX: 3,
  /** Back view: a dance hand shows only above this share of the head radius over the head center, or outside the body. */
  BACK_VIEW_HAND_ABOVE_HEAD_SHARE: 0.5,
  BACK_VIEW_BODY_HALF_WIDTH_PX: 46,
} as const;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * IK bend from the choreography's elbow bias: toward screen-left (+) when the bias lies left of the shoulder ->
 * hand line. Graded by the angle between them, so an arm sweeping past its bias straightens instead of flipping
 * the elbow to the other side in one frame.
 */
function resolveArmBend(dx: number, dy: number, biasX: number, biasY: number, side: -1 | 1): number {
  let bx = biasX;
  let by = biasY;
  const reach = Math.hypot(dx, dy);
  if (reach < 1e-3) return side < 0 ? IK_BEND_SCREEN_LEFT : IK_BEND_SCREEN_RIGHT;
  if (Math.abs(dx * by - dy * bx) < 1e-3) {
    bx = side * POSE.ELBOW_FALLBACK_OUT;
    by = POSE.ELBOW_FALLBACK_DOWN;
  }
  const biasLen = Math.hypot(biasX, biasY);
  const sin = (dx * by - dy * bx) / (reach * Math.hypot(bx, by));
  // A vanishing bias (authored (0, 0)) straightens the arm: the elbow lies on the shoulder -> hand line
  const straighten = clamp(biasLen / POSE.STRAIGHT_BIAS_PX, 0, 1);
  return clamp(sin * POSE.ELBOW_BEND_GAIN, -1, 1) * straighten * IK_BEND_SCREEN_LEFT;
}

/**
 * Arm raised over the head (hand above the face, within the head's width): stays in front,
 * but the bones stretch a little and the elbow bends out past the head, so the arm wraps around it instead of
 * cutting across the face.
 */
function bendArmAroundHead(
  arm: ArmChainPose,
  target: Readonly<Vec2>,
  shoulderX: number,
  shoulderY: number,
  headX: number,
  headY: number,
  side: -1 | 1
): void {
  const isAboveFace = target.y < headY + POSE.FACE_BAND_TOP * POSE.FACE_RY;
  if (!isAboveFace || Math.abs(target.x - headX) >= POSE.FACE_RX + POSE.FACE_HAND_GAP_PX) return;
  // The joint moves to x sign (-dirY * bendDir) for a shoulder -> hand direction (dirX, dirY): pick the bend
  // that puts the elbow on the arm's own side
  const dirY = target.y - shoulderY;
  const dirX = target.x - shoulderX;
  arm.ikBendDir = Math.abs(dirY) > Math.abs(dirX) * 0.2 ? (dirY < 0 ? side : -side) : arm.ikBendDir;
  arm.ikStretch = 1;
}

/**
 * Archer string arm: the elbow point behind the hand, away from the other (bow) hand along the arrow line, so
 * the forearm lines up with the arrow (written into `out`).
 */
function placeArcherElbow(out: Vec2, hand: Readonly<Vec2>, otherHand: Readonly<Vec2>, side: -1 | 1): void {
  const dx = hand.x - otherHand.x;
  const dy = hand.y - otherHand.y;
  const len = Math.hypot(dx, dy);
  const ux = len > 1e-3 ? dx / len : side;
  const uy = len > 1e-3 ? dy / len : 0;
  out.x = hand.x + ux * POSE.ARCHER_FOREARM_PX;
  out.y = hand.y + uy * POSE.ARCHER_FOREARM_PX - POSE.ARCHER_ELBOW_UP_PX;
}

/**
 * Forearm lock: puts the elbow point behind the hand along the authored forearm direction and returns the lock
 * weight (0 = no lock; `out` untouched).
 */
function placeLockedElbow(out: Vec2, hand: Readonly<Vec2>, foreX: number, foreY: number): number {
  const lock = Math.hypot(foreX, foreY);
  if (lock < POSE.MIN_FOREARM_LOCK) return 0;
  out.x = hand.x - (foreX / lock) * POSE.LOCKED_FOREARM_PX;
  out.y = hand.y - (foreY / lock) * POSE.LOCKED_FOREARM_PX;
  return Math.min(1, lock);
}

/** Shoulder point for the curve arms' elbow solve (reused every frame). */
const scratchShoulder: Vec2 = { x: 0, y: 0 };

function approach(from: number, to: number, maxStep: number): number {
  return from < to ? Math.min(to, from + maxStep) : Math.max(to, from - maxStep);
}

/**
 * Overhead heart arm: one cubic curve through the arch control points (stage space). While blending in / out
 * (`k` < 1) both control points slide from the two-bone arm's elbow, so the bent arm morphs into the arch.
 */
function setCurveArm(
  arm: ArmChainPose,
  cp1: Vec2,
  cp2: Vec2,
  arch: Readonly<{ cp1x: number; cp1y: number; cp2x: number; cp2y: number }>,
  shoulderX: number,
  shoulderY: number,
  hand: Readonly<Vec2>,
  k: number
): void {
  scratchShoulder.x = shoulderX;
  scratchShoulder.y = shoulderY;
  const elbow = solveTwoBoneIK(
    scratchShoulder,
    hand,
    POSE.UPPER_ARM_PX,
    POSE.FOREARM_PX,
    arm.ikBendDir
  );
  cp1.x = elbow.jointX + (arch.cp1x - elbow.jointX) * k;
  cp1.y = elbow.jointY + (arch.cp1y - elbow.jointY) * k;
  cp2.x = elbow.jointX + (arch.cp2x - elbow.jointX) * k;
  cp2.y = elbow.jointY + (arch.cp2y - elbow.jointY) * k;
  arm.curveCp1 = cp1;
  arm.curveCp2 = cp2;
}

/**
 * Pushes a hand that would cover the eyes/cheeks out to the side (stage space, in place).
 * Hands intentionally joined or crossed under the chin (e.g. ninja prayer seal, X-guard) are preserved.
 */
function keepHandOffFace(
  target: Vec2,
  headX: number,
  headY: number,
  side: -1 | 1,
  allowUnderChinCenter: boolean
): void {
  const k = (target.y - headY) / POSE.FACE_RY;
  if (k < POSE.FACE_BAND_TOP || k > POSE.FACE_BAND_BOTTOM) return;
  if (allowUnderChinCenter && k >= POSE.UNDER_CHIN_BAND_K) return;
  const halfWidth = POSE.FACE_RX * Math.sqrt(Math.max(0, 1 - k * k)) + POSE.FACE_HAND_GAP_PX;
  const dx = target.x - headX;
  if (Math.abs(dx) >= halfWidth) return;
  const towards = dx > 0 ? 1 : dx < 0 ? -1 : side;
  target.x = headX + towards * halfWidth;
}

/** Per-dance pose state (targets the pose points at + last hands for the snap direction). */
interface PoseState {
  leftHand: Vec2;
  rightHand: Vec2;
  leftFoot: Vec2;
  rightFoot: Vec2;
  leftCp1: Vec2;
  leftCp2: Vec2;
  /** Archer string-arm elbow points (stage space). */
  leftElbow: Vec2;
  rightElbow: Vec2;
  rightCp1: Vec2;
  rightCp2: Vec2;
  prevLx: number;
  prevLy: number;
  prevRx: number;
  prevRy: number;
  hasPrev: boolean;
  /** Hand points actually drawn last frame (speed-limited) and the clock of that frame. */
  drawnLx: number;
  drawnLy: number;
  drawnRx: number;
  drawnRy: number;
  lastSec: number;
  /** Smoothed elbow side and stretch actually used last frame. */
  bendL: number;
  bendR: number;
  stretchL: number;
  stretchR: number;
  foldL: number;
  foldR: number;
  /** 0..1 share of the overhead-heart curve arms, and their last arch control points (kept while blending out). */
  archBlend: number;
  archL: { cp1x: number; cp1y: number; cp2x: number; cp2y: number };
  archR: { cp1x: number; cp1y: number; cp2x: number; cp2y: number };
}

function writeArm(
  arm: ArmChainPose,
  target: Vec2,
  handX: number,
  handY: number,
  prevX: number,
  prevY: number,
  biasX: number,
  biasY: number,
  sprite: HandSprite,
  pop: number,
  side: -1 | 1,
  shoulderX: number,
  shoulderY: number,
  snapLead: number,
  isTrailing: boolean
): void {
  target.x = handX;
  target.y = handY;
  if (snapLead > 0) {
    const vx = handX - prevX;
    const vy = handY - prevY;
    const speed = Math.hypot(vx, vy);
    if (speed > 0.5) {
      target.x += (vx / speed) * snapLead;
      target.y += (vy / speed) * snapLead;
    }
  }
  arm.handTarget = target;
  arm.ikBendDir = resolveArmBend(handX - shoulderX, handY - shoulderY, biasX, biasY, side);
  arm.ikStretch = 0;
  arm.elbowTarget = null;
  arm.elbowTargetWeight = 0;
  arm.curveCp1 = null;
  arm.curveCp2 = null;
  arm.handSprite = sprite;
  arm.handPop = pop;
  arm.wristAngle = 0;
  arm.armLayer = isTrailing ? 'back' : 'front';
}

function writePlantedLeg(
  leg: LegChainPose,
  target: Vec2,
  footX: number,
  floorY: number,
  lift: number,
  kneeUp: number,
  kneeOut: number,
  side: -1 | 1
): void {
  target.x = footX;
  target.y = floorY - lift - kneeUp * POSE.KNEE_UP_FOOT_SHARE;
  leg.footTarget = target;
  leg.footOffsetY = 0;
  leg.ankleAngle = 0;
  // Knee out = away from the body; a small offset bends the knee mostly toward the camera (legacy BEND_DIR_PX)
  const lateral = clamp(kneeOut / DANCE_LEG_RIG.BEND_DIR_PX, -1, 1);
  leg.ikBendDir = lateral * (side < 0 ? IK_BEND_SCREEN_LEFT : IK_BEND_SCREEN_RIGHT);
}

/** Moves `target` at most `maxStep` px from the last drawn point; returns nothing, writes the drawn point back. */
function limitHandStep(target: Vec2, lastX: number, lastY: number, maxStep: number): void {
  const dx = target.x - lastX;
  const dy = target.y - lastY;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxStep) return;
  const k = maxStep / dist;
  target.x = lastX + dx * k;
  target.y = lastY + dy * k;
}

/** Back view: a hand in front of the body is hidden by it; one above the head or out to the side shows. */
function isHandVisibleFromBehind(wrist: Readonly<Vec2>, rig: Readonly<RigFrame>): boolean {
  const j = rig.joints;
  const aboveHeadY = j.headCenter.y - POSE.FACE_RY * POSE.BACK_VIEW_HAND_ABOVE_HEAD_SHARE * rig.headScale;
  return wrist.y < aboveHeadY || Math.abs(wrist.x - j.waist.x) > POSE.BACK_VIEW_BODY_HALF_WIDTH_PX * rig.bodyScale;
}

/** Legacy hands / props at the rig wrists, finger hearts, the overhead heart and sunglasses (stage space). */
export function drawLegacyDanceProps(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, rig: Readonly<RigFrame>): void {
  const j = rig.joints;
  const leftAngle = Math.atan2(j.leftWrist.y - j.leftElbow.y, j.leftWrist.x - j.leftElbow.x);
  const rightAngle = Math.atan2(j.rightWrist.y - j.rightElbow.y, j.rightWrist.x - j.rightElbow.x);
  const isBackView = rig.facing < 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const isArch = dance.heartArchCubic.enabled;
  if (isArch) {
    // Overhead heart: plain chibi hands at the curve ends (the original look)
    drawChibiHand(ctx, j.leftWrist.x, j.leftWrist.y, leftAngle, -1);
    drawChibiHand(ctx, j.rightWrist.x, j.rightWrist.y, rightAngle, 1);
  }
  if (!isArch && (!isBackView || isHandVisibleFromBehind(j.leftWrist, rig))) {
    drawDanceHand(ctx, dance.leftHandShape, j.leftWrist.x, j.leftWrist.y, leftAngle, -1, dance.leftHandPop);
    if (dance.leftHandShape === 'finger_heart') {
      drawRisingFingerHearts(ctx, j.leftWrist.x, j.leftWrist.y, -1, dance.beatPhase, 1);
    }
  }
  if (!isArch && (!isBackView || isHandVisibleFromBehind(j.rightWrist, rig))) {
    drawDanceHand(ctx, dance.rightHandShape, j.rightWrist.x, j.rightWrist.y, rightAngle, 1, dance.rightHandPop);
    if (dance.rightHandShape === 'finger_heart') {
      drawRisingFingerHearts(ctx, j.rightWrist.x, j.rightWrist.y, 1, dance.beatPhase + Math.PI, 1);
    }
  }
  if (dance.heartArchCubic.enabled && dance.showCenterHeart) {
    const crownY = j.headCenter.y - POSE.CROWN_HEART_DY * rig.headScale;
    drawFloatingHeart(ctx, j.headCenter.x, crownY, POSE.CROWN_HEART_PX * dance.heartPulseScale);
    if (dance.style === 'super_spin') {
      drawDanceSparkleStar(ctx, j.headCenter.x, crownY - POSE.CROWN_STAR_DY, POSE.CROWN_STAR_PX * dance.heartPulseScale, POSE.CROWN_STAR_COLOR);
    }
  }
  if (dance.face === 'shades' && rig.facing > 0) {
    ctx.save();
    applyTransform(ctx, rig.sockets.faceMask);
    drawSunglasses(ctx);
    ctx.restore();
  }
  ctx.restore();
}

/** Builds the rig hooks of a dance from its options (one pose state per dance, created once). */
export function createRiggedDanceSpec(options: RiggedDanceOptions): RiggedDanceSpec {
  const state: PoseState = {
    leftHand: { x: 0, y: 0 },
    rightHand: { x: 0, y: 0 },
    leftFoot: { x: 0, y: 0 },
    rightFoot: { x: 0, y: 0 },
    leftCp1: { x: 0, y: 0 },
    leftCp2: { x: 0, y: 0 },
    leftElbow: { x: 0, y: 0 },
    rightElbow: { x: 0, y: 0 },
    rightCp1: { x: 0, y: 0 },
    rightCp2: { x: 0, y: 0 },
    prevLx: 0,
    prevLy: 0,
    prevRx: 0,
    prevRy: 0,
    hasPrev: false,
    drawnLx: 0,
    drawnLy: 0,
    drawnRx: 0,
    drawnRy: 0,
    lastSec: 0,
    bendL: IK_BEND_SCREEN_LEFT,
    bendR: IK_BEND_SCREEN_RIGHT,
    stretchL: 0,
    stretchR: 0,
    foldL: 0,
    foldR: 0,
    archBlend: 0,
    archL: { cp1x: 0, cp1y: 0, cp2x: 0, cp2y: 0 },
    archR: { cp1x: 0, cp1y: 0, cp2x: 0, cp2y: 0 },
  };

  const applyPose = (
    dance: Readonly<DanceMotion>,
    env: Readonly<RiggedDanceEnv>,
    pose: SkeletonPose,
    face: FaceState
  ): void => {
    const R = CHARACTER_RIG;
    const pulse = clamp(dance.beatPulse, 0, 1);
    const p = pose.pelvis;
    p.offsetX = dance.swayX;
    p.offsetY = dance.bounceY + pulse * R.DANCE_BASS_DIP_PX;
    p.hipShiftX = dance.hipShakeX * POSE.HIP_SHIFT_SHARE;
    p.roll = dance.hipTiltRad * POSE.HIP_ROLL_SHARE;
    p.squashX = 1 + pulse * R.DANCE_BASS_SQUASH;
    p.squashY = 1 - pulse * R.DANCE_BASS_SQUASH;
    pose.torso.lean = 0;
    pose.torso.breatheScale = 1;
    const h = pose.head;
    h.tilt = dance.headTiltRad;
    h.nod = 0;
    h.squashX = 1 + pulse * R.DANCE_BASS_SQUASH * POSE.HEAD_SQUASH_SHARE;
    h.squashY = 1 - pulse * R.DANCE_BASS_SQUASH * POSE.HEAD_SQUASH_SHARE;

    // Hands: overhead heart uses the arch end points, everything else the choreography hand targets
    const arch = dance.heartArchCubic;
    const lx = arch.enabled ? arch.endLx : dance.leftHandX;
    const ly = arch.enabled ? arch.endLy : dance.leftHandY;
    const rx = arch.enabled ? arch.endRx : dance.rightHandX;
    const ry = arch.enabled ? arch.endRy : dance.rightHandY;
    const lbx = arch.enabled ? -POSE.ELBOW_FALLBACK_OUT : dance.leftElbowBiasX;
    const lby = arch.enabled ? 0 : dance.leftElbowBiasY;
    const rbx = arch.enabled ? POSE.ELBOW_FALLBACK_OUT : dance.rightElbowBiasX;
    const rby = arch.enabled ? 0 : dance.rightElbowBiasY;
    if (!state.hasPrev) {
      state.prevLx = lx;
      state.prevLy = ly;
      state.prevRx = rx;
      state.prevRy = ry;
      state.hasPrev = true;
    }
    const snapT = options.resolveSnap?.(dance) ?? 0;
    const snapLead =
      snapT > 0 ? clamp((easeSnapBeat(snapT) - 1) / POSE.SNAP_PEAK_OVERSHOOT, 0, 1) * R.DANCE_SNAP_OVERSHOOT_PX : 0;
    const cx = env.restCenterX + dance.swayX;
    const shoulderY = env.restTorsoY + dance.bounceY + POSE.SHOULDER_DY;
    const isTrailing = options.isTrailingArms?.(dance) ?? false;
    const leftSprite = options.resolveHandSprite?.(dance.leftHandShape, ly, shoulderY) ?? 'none';
    const rightSprite = options.resolveHandSprite?.(dance.rightHandShape, ry, shoulderY) ?? 'none';
    writeArm(
      pose.leftArm, state.leftHand, lx, ly, state.prevLx, state.prevLy, lbx, lby, leftSprite, dance.leftHandPop, -1,
      cx - POSE.SHOULDER_HALF_SPAN_PX, shoulderY, snapLead, isTrailing
    );
    writeArm(
      pose.rightArm, state.rightHand, rx, ry, state.prevRx, state.prevRy, rbx, rby, rightSprite, dance.rightHandPop, 1,
      cx + POSE.SHOULDER_HALF_SPAN_PX, shoulderY, snapLead, isTrailing
    );
    const headY = env.restTorsoY + p.offsetY - POSE.HEAD_CENTER_DY;
    const isSealOrCrossedUnderChin =
      dance.leftHandShape === 'clone_seal' ||
      (lx > cx + POSE.CROSSED_HAND_MARGIN_PX && rx < cx - POSE.CROSSED_HAND_MARGIN_PX);
    keepHandOffFace(state.leftHand, cx, headY, -1, isSealOrCrossedUnderChin);
    keepHandOffFace(state.rightHand, cx, headY, 1, isSealOrCrossedUnderChin);
    const hasPrevFrame = state.lastSec > 0;
    const rawDt = env.elapsedSec - state.lastSec;
    const dt = hasPrevFrame && rawDt > 0 && rawDt <= POSE.MAX_DT_SEC ? rawDt : POSE.FALLBACK_DT_SEC;
    const leftShoulderX = cx - POSE.SHOULDER_HALF_SPAN_PX;
    const rightShoulderX = cx + POSE.SHOULDER_HALF_SPAN_PX;
    if (!arch.enabled) {
      bendArmAroundHead(pose.leftArm, state.leftHand, leftShoulderX, shoulderY, cx, headY, -1);
      bendArmAroundHead(pose.rightArm, state.rightHand, rightShoulderX, shoulderY, cx, headY, 1);
    }
    const drawSide = arch.enabled ? 0 : options.resolveArcherDrawArm?.(dance) ?? 0;
    if (drawSide !== 0) {
      // Bow arm straight out (bend 0 = elbow on the shoulder -> hand line), string arm folded behind the hand
      (drawSide < 0 ? pose.rightArm : pose.leftArm).ikBendDir = 0;
      (drawSide < 0 ? pose.leftArm : pose.rightArm).elbowTargetWeight = 1;
    }
    if (hasPrevFrame) {
      // Hands, elbow sides and stretch all glide: no part of the arm jumps between two frames
      const maxStep = POSE.HAND_MAX_SPEED_PX_PER_SEC * dt;
      limitHandStep(state.leftHand, state.drawnLx, state.drawnLy, maxStep);
      limitHandStep(state.rightHand, state.drawnRx, state.drawnRy, maxStep);
      const bendStep = POSE.ELBOW_BEND_RATE_PER_SEC * dt;
      const stretchStep = POSE.ARM_STRETCH_RATE_PER_SEC * dt;
      state.bendL = approach(state.bendL, pose.leftArm.ikBendDir, bendStep);
      state.bendR = approach(state.bendR, pose.rightArm.ikBendDir, bendStep);
      state.stretchL = approach(state.stretchL, pose.leftArm.ikStretch, stretchStep);
      state.stretchR = approach(state.stretchR, pose.rightArm.ikStretch, stretchStep);
      const foldStep = POSE.ARM_FOLD_RATE_PER_SEC * dt;
      state.foldL = approach(state.foldL, pose.leftArm.elbowTargetWeight, foldStep);
      state.foldR = approach(state.foldR, pose.rightArm.elbowTargetWeight, foldStep);
      state.archBlend = approach(state.archBlend, arch.enabled ? 1 : 0, POSE.ARCH_BLEND_RATE_PER_SEC * dt);
    } else {
      state.bendL = pose.leftArm.ikBendDir;
      state.bendR = pose.rightArm.ikBendDir;
      state.stretchL = pose.leftArm.ikStretch;
      state.stretchR = pose.rightArm.ikStretch;
      state.foldL = pose.leftArm.elbowTargetWeight;
      state.foldR = pose.rightArm.elbowTargetWeight;
      state.archBlend = arch.enabled ? 1 : 0;
    }
    pose.leftArm.ikBendDir = state.bendL;
    pose.rightArm.ikBendDir = state.bendR;
    pose.leftArm.ikStretch = state.stretchL;
    pose.rightArm.ikStretch = state.stretchR;
    // Elbow targets follow the drawn hands every frame: the archer fold (Cupid) when it is on, else the
    // authored forearm lock (Ảo thuật Ninja's flat forearms), so a fading fold glides back from where the arm is
    pose.leftArm.elbowTarget = state.leftElbow;
    pose.rightArm.elbowTarget = state.rightElbow;
    pose.leftArm.elbowTargetWeight = 0;
    pose.rightArm.elbowTargetWeight = 0;
    if (state.foldL > 0 || state.foldR > 0) {
      placeArcherElbow(state.leftElbow, state.leftHand, state.rightHand, -1);
      placeArcherElbow(state.rightElbow, state.rightHand, state.leftHand, 1);
      pose.leftArm.elbowTargetWeight = state.foldL * state.foldL * (3 - 2 * state.foldL);
      pose.rightArm.elbowTargetWeight = state.foldR * state.foldR * (3 - 2 * state.foldR);
    } else if (!arch.enabled) {
      pose.leftArm.elbowTargetWeight = placeLockedElbow(state.leftElbow, state.leftHand, dance.leftForearmX, dance.leftForearmY);
      pose.rightArm.elbowTargetWeight = placeLockedElbow(state.rightElbow, state.rightHand, dance.rightForearmX, dance.rightForearmY);
    }
    if (arch.enabled) {
      state.archL.cp1x = arch.cp1Lx;
      state.archL.cp1y = arch.cp1Ly;
      state.archL.cp2x = arch.cp2Lx;
      state.archL.cp2y = arch.cp2Ly;
      state.archR.cp1x = arch.cp1Rx;
      state.archR.cp1y = arch.cp1Ry;
      state.archR.cp2x = arch.cp2Rx;
      state.archR.cp2y = arch.cp2Ry;
    }
    if (state.archBlend > 0) {
      // Overhead heart: the original wide curved arms (out past the head, then up to meet above it)
      const k = state.archBlend * state.archBlend * (3 - 2 * state.archBlend);
      setCurveArm(pose.leftArm, state.leftCp1, state.leftCp2, state.archL, leftShoulderX, shoulderY, state.leftHand, k);
      setCurveArm(pose.rightArm, state.rightCp1, state.rightCp2, state.archR, rightShoulderX, shoulderY, state.rightHand, k);
    }
    state.drawnLx = state.leftHand.x;
    state.drawnLy = state.leftHand.y;
    state.drawnRx = state.rightHand.x;
    state.drawnRy = state.rightHand.y;
    state.lastSec = env.elapsedSec;
    state.prevLx = lx;
    state.prevLy = ly;
    state.prevRx = rx;
    state.prevRy = ry;

    const floorY = env.restTorsoY + DANCE_LEG_RIG.FLOOR_DY;
    if (options.legMode === 'beat') {
      const legs = dance.danceLegs;
      writePlantedLeg(pose.leftLeg, state.leftFoot, env.restCenterX + legs.footLX, floorY, legs.liftL, legs.kneeUpL, legs.kneeOutL, -1);
      writePlantedLeg(pose.rightLeg, state.rightFoot, env.restCenterX + legs.footRX, floorY, legs.liftR, legs.kneeUpR, legs.kneeOutR, 1);
    } else {
      // Feet stay on the floor (knees flex as the body bounces); the beat hop lifts one foot at a time
      const stanceHalf = POSE.HOP_STANCE_HALF_PX * Math.max(POSE.MIN_TURN_SHARE, Math.abs(dance.turnScaleX));
      const footCx = env.restCenterX + dance.swayX * POSE.HOP_STANCE_SWAY_SHARE;
      const liftL = Math.max(0, dance.legBeatOffset) * POSE.HOP_LIFT_SHARE;
      const liftR = Math.max(0, -dance.legBeatOffset) * POSE.HOP_LIFT_SHARE;
      writePlantedLeg(pose.leftLeg, state.leftFoot, footCx - stanceHalf, floorY, liftL, 0, POSE.HOP_KNEE_OUT_PX, -1);
      writePlantedLeg(pose.rightLeg, state.rightFoot, footCx + stanceHalf, floorY, liftR, 0, POSE.HOP_KNEE_OUT_PX, 1);
    }
    options.tweakFace?.(dance, face);
  };

  return {
    applyPose,
    drawProps: options.resolveHandSprite ? undefined : drawLegacyDanceProps,
    reset: () => {
      state.hasPrev = false;
      state.lastSec = 0;
    },
  };
}
