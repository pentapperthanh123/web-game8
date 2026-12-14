import { DRINK_BAR_PALETTE } from '@shared/config';
import type { GiftTier } from '@shared/types';
import {
  BODY_OUTLINE_W,
  drawArmElbowCrease,
  drawOpenCurvedCuff,
  drawShoulderBlendAndCrease,
  LIMB_RENDER_STYLE,
} from '../../core/character/bodyRenderer';
import type { DanceModule } from '../../features/dances';
import { type ExtraArmRenderKit } from '../bartenderExtraAnimations';
import { clamp01 } from '../brewEffects';
import { roundedRectPath } from '../drawBarScene';
import type { DanceMotion } from '../danceChoreography';
import {
  drawChibiHand,
  drawDanceHand,
  drawDanceSparkleStar,
  drawFloatingHeart,
  drawRisingFingerHearts,
} from '../drawDanceHands';
import {
  ARM_REACH_SMOOTHING,
  DANCE_COUNTER_CLEAR_Y,
  DANCE_NOTE_COLORS,
  DANCE_NOTE_SYMBOLS,
  DANCE_NOTE_X_OFFSETS,
  MAX_CHIBI_ARM_REACH,
  MAX_ELBOW_BEND_PX,
} from './baristaDanceMotion';
import {
  BARISTA_CENTER_X,
  CHIBI_REST_ARMS,
  danceOverlayText,
  fillDanceStageEnv,
  LEGACY_ARM_OUTLINE_PX,
  LEGACY_ARM_WIDTH_PX,
  legacyArmPaint,
} from './baristaOutfitAndSubsteps';
export function drawSynchronizedTikTokDanceArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  dance: DanceMotion
): void {
  const usesTurnScale = dance.style === 'party_hype' || dance.turnScaleX < 0.98;
  const shoulderSpan = 36 * (usesTurnScale ? dance.turnScaleX : 1);
  const shoulderShiftX = usesTurnScale && dance.isBackFacing ? dance.hipShakeX * 0.28 : 0;
  const shoulderAnchorX = cx + shoulderShiftX;
  const leftShoulderX = shoulderAnchorX - shoulderSpan;
  const shoulderY = torsoY + 22;
  const rightShoulderX = shoulderAnchorX + shoulderSpan;

  if (dance.heartArchCubic.enabled) {
    // Big overhead heart: both arms curve up from the shoulders and the hands meet above the head
    const c = dance.heartArchCubic;
    drawCubicBezierArm(ctx, leftShoulderX, shoulderY, c.cp1Lx, c.cp1Ly, c.cp2Lx, c.cp2Ly, c.endLx, c.endLy, -1);
    drawCubicBezierArm(ctx, rightShoulderX, shoulderY, c.cp1Rx, c.cp1Ry, c.cp2Rx, c.cp2Ry, c.endRx, c.endRy, 1);
    if (dance.showCenterHeart) {
      const crownY = headY - 34;
      drawFloatingHeart(ctx, cx, crownY, 13.5 * dance.heartPulseScale);
      if (dance.style === 'super_spin') {
        drawDanceSparkleStar(ctx, cx, crownY - 22, 6.5 * dance.heartPulseScale, '#FFD166');
      }
    }
    return;
  }

  const leftForearm = drawArticulatedDanceArm(
    ctx,
    leftShoulderX,
    shoulderY,
    dance.leftHandX,
    dance.leftHandY,
    dance.leftElbowBiasX,
    dance.leftElbowBiasY,
    -1
  );
  drawDanceHand(ctx, dance.leftHandShape, dance.leftHandX, dance.leftHandY, leftForearm, -1, dance.leftHandPop);
  if (dance.leftHandShape === 'finger_heart') {
    drawRisingFingerHearts(ctx, dance.leftHandX, dance.leftHandY, -1, dance.beatPhase, 1);
  }

  const rightForearm = drawArticulatedDanceArm(
    ctx,
    rightShoulderX,
    shoulderY,
    dance.rightHandX,
    dance.rightHandY,
    dance.rightElbowBiasX,
    dance.rightElbowBiasY,
    1
  );
  drawDanceHand(ctx, dance.rightHandShape, dance.rightHandX, dance.rightHandY, rightForearm, 1, dance.rightHandPop);
  if (dance.rightHandShape === 'finger_heart') {
    drawRisingFingerHearts(ctx, dance.rightHandX, dance.rightHandY, 1, dance.beatPhase + Math.PI, 1);
  }
}

function drawTwoPassCubicArmBody(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  cp1x: number,
  cp1y: number,
  cp2x: number,
  cp2y: number,
  hx: number,
  hy: number,
  sleeveT: number,
  side: -1 | 1
): void {
  const S = LIMB_RENDER_STYLE;
  const blendShoulder = legacyArmPaint.sleeve === legacyArmPaint.shirt;
  const roundShoulder = !blendShoulder;
  const chordLen = Math.hypot(hx - sx, hy - sy);
  const cp1Dx = cp1x - sx;
  const cp1Dy = cp1y - sy;
  const isCrossedInward = blendShoulder && side * cp1Dx < -S.CROSSED_SHOULDER_INWARD_PX && cp1Dy > S.CROSSED_SHOULDER_DOWN_PX;
  const startT = isCrossedInward && chordLen > 0.001 ? Math.min(S.SHOULDER_CURVE_INSET_MAX_T, S.CROSSED_SHOULDER_OUTLINE_INSET_PX / chordLen) : 0;
  let startX = sx;
  let startY = sy;
  let startCp1x = cp1x;
  let startCp1y = cp1y;
  let startCp2x = cp2x;
  let startCp2y = cp2y;
  if (startT > 0) {
    const q0x = sx + (cp1x - sx) * startT;
    const q0y = sy + (cp1y - sy) * startT;
    const q1x = cp1x + (cp2x - cp1x) * startT;
    const q1y = cp1y + (cp2y - cp1y) * startT;
    const q2x = cp2x + (hx - cp2x) * startT;
    const q2y = cp2y + (hy - cp2y) * startT;
    const r0x = q0x + (q1x - q0x) * startT;
    const r0y = q0y + (q1y - q0y) * startT;
    const r1x = q1x + (q2x - q1x) * startT;
    const r1y = q1y + (q2y - q1y) * startT;
    startX = r0x + (r1x - r0x) * startT;
    startY = r0y + (r1y - r0y) * startT;
    startCp1x = r1x;
    startCp1y = r1y;
    startCp2x = q2x;
    startCp2y = q2y;
  }

  // Pass 1: continuous outer stroke (`butt` at wrist prevents dark outline ring poking around hands)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(startCp1x, startCp1y, startCp2x, startCp2y, hx, hy);
  ctx.lineWidth = LEGACY_ARM_OUTLINE_PX;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_OUTLINE_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
  }

  // Pass 2: interior skin fill + butt-capped De Casteljau sleeve sub-curve
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(startCp1x, startCp1y, startCp2x, startCp2y, hx, hy);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.skin;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_WIDTH_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = legacyArmPaint.skin;
    ctx.fill();
  }

  const p01x = sx + (cp1x - sx) * sleeveT;
  const p01y = sy + (cp1y - sy) * sleeveT;
  const p12x = cp1x + (cp2x - cp1x) * sleeveT;
  const p12y = cp1y + (cp2y - cp1y) * sleeveT;
  const p23x = cp2x + (hx - cp2x) * sleeveT;
  const p23y = cp2y + (hy - cp2y) * sleeveT;
  const p012x = p01x + (p12x - p01x) * sleeveT;
  const p012y = p01y + (p12y - p01y) * sleeveT;
  const p123x = p12x + (p23x - p12x) * sleeveT;
  const p123y = p12y + (p23y - p12y) * sleeveT;
  const cuffX = p012x + (p123x - p012x) * sleeveT;
  const cuffY = p012y + (p123y - p012y) * sleeveT;

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(p01x, p01y, p012x, p012y, cuffX, cuffY);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.sleeve;
  ctx.stroke();

  if (blendShoulder) {
    drawShoulderBlendAndCrease(ctx, sx, sy, cp1x - sx, cp1y - sy, LEGACY_ARM_WIDTH_PX, legacyArmPaint.sleeve, 1);
  }
  const midX = 0.125 * sx + 0.375 * cp1x + 0.375 * cp2x + 0.125 * hx;
  const midY = 0.125 * sy + 0.375 * cp1y + 0.375 * cp2y + 0.125 * hy;
  const bendSign = drawArmElbowCrease(ctx, midX, midY, sx, sy, midX, midY, hx, hy, LEGACY_ARM_WIDTH_PX, 1);
  drawOpenCurvedCuff(
    ctx,
    cuffX,
    cuffY,
    p123x - p012x,
    p123y - p012y,
    LEGACY_ARM_WIDTH_PX,
    DRINK_BAR_PALETTE.OUTLINE,
    legacyArmPaint.sleeve,
    S.CUFF_SPAN_SCALE,
    S.CUFF_ARCH_PX,
    BODY_OUTLINE_W * S.CUFF_OUTLINE_SCALE,
    bendSign * S.CUFF_BEND_LEAN_PX
  );
  ctx.lineCap = 'round';
}

function drawTwoPassQuadraticArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  elbowX: number,
  elbowY: number,
  hx: number,
  hy: number,
  sleeveT: number,
  side: -1 | 1
): void {
  const S = LIMB_RENDER_STYLE;
  const blendShoulder = legacyArmPaint.sleeve === legacyArmPaint.shirt;
  const roundShoulder = !blendShoulder;
  const upperDx = elbowX - sx;
  const upperDy = elbowY - sy;
  const upperLen = Math.hypot(upperDx, upperDy);
  const isCrossedInward = blendShoulder && side * upperDx < -S.CROSSED_SHOULDER_INWARD_PX && upperDy > S.CROSSED_SHOULDER_DOWN_PX;
  const startT = isCrossedInward && upperLen > 0.001 ? Math.min(0.28, S.CROSSED_SHOULDER_OUTLINE_INSET_PX / upperLen) : 0;
  let startX = sx;
  let startY = sy;
  let startCtrlX = elbowX;
  let startCtrlY = elbowY;
  if (startT > 0) {
    const aX = sx + (elbowX - sx) * startT;
    const aY = sy + (elbowY - sy) * startT;
    const bX = elbowX + (hx - elbowX) * startT;
    const bY = elbowY + (hy - elbowY) * startT;
    startX = aX + (bX - aX) * startT;
    startY = aY + (bY - aY) * startT;
    startCtrlX = bX;
    startCtrlY = bY;
  }

  // Pass 1: unified outer contour across shoulder -> elbow -> wrist (`butt` at wrist prevents dark ring around hands)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(startCtrlX, startCtrlY, hx, hy);
  ctx.lineWidth = LEGACY_ARM_OUTLINE_PX;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_OUTLINE_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
  }

  // Pass 2: interior skin fill + butt-capped De Casteljau sleeve sub-curve
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(startCtrlX, startCtrlY, hx, hy);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.skin;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_WIDTH_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = legacyArmPaint.skin;
    ctx.fill();
  }

  const q0x = sx + (elbowX - sx) * sleeveT;
  const q0y = sy + (elbowY - sy) * sleeveT;
  const q1x = elbowX + (hx - elbowX) * sleeveT;
  const q1y = elbowY + (hy - elbowY) * sleeveT;
  const sleeveEndX = q0x + (q1x - q0x) * sleeveT;
  const sleeveEndY = q0y + (q1y - q0y) * sleeveT;

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(q0x, q0y, sleeveEndX, sleeveEndY);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.sleeve;
  ctx.stroke();

  if (blendShoulder) {
    drawShoulderBlendAndCrease(ctx, sx, sy, elbowX - sx, elbowY - sy, LEGACY_ARM_WIDTH_PX, legacyArmPaint.sleeve, 1);
  }
  const midX = 0.25 * sx + 0.5 * elbowX + 0.25 * hx;
  const midY = 0.25 * sy + 0.5 * elbowY + 0.25 * hy;
  const bendSign = drawArmElbowCrease(ctx, midX, midY, sx, sy, elbowX, elbowY, hx, hy, LEGACY_ARM_WIDTH_PX, 1);
  drawOpenCurvedCuff(
    ctx,
    sleeveEndX,
    sleeveEndY,
    q1x - q0x,
    q1y - q0y,
    LEGACY_ARM_WIDTH_PX,
    DRINK_BAR_PALETTE.OUTLINE,
    legacyArmPaint.sleeve,
    S.CUFF_SPAN_SCALE,
    S.CUFF_ARCH_PX,
    BODY_OUTLINE_W * S.CUFF_OUTLINE_SCALE,
    bendSign * S.CUFF_BEND_LEAN_PX
  );
  ctx.lineCap = 'round';
}

function drawCubicBezierArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  cp1x: number,
  cp1y: number,
  cp2x: number,
  cp2y: number,
  hx: number,
  hy: number,
  side: -1 | 1 = -1
): void {
  drawTwoPassCubicArmBody(ctx, sx, sy, cp1x, cp1y, cp2x, cp2y, hx, hy, 0.42, side);
  // 3. Cute chibi hand aligned to the forearm end tangent
  drawChibiHand(ctx, hx, hy, Math.atan2(hy - cp2y, hx - cp2x), side);
}

/** Draws a bent dance arm and returns the forearm direction (elbow -> wrist, radians) for the hand shape. */
export function drawArticulatedDanceArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hx: number,
  hy: number,
  elbowBiasX: number,
  elbowBiasY: number,
  side: -1 | 1
): number {
  const clampedBiasX = Math.max(-MAX_ELBOW_BEND_PX, Math.min(MAX_ELBOW_BEND_PX, elbowBiasX));
  const clampedBiasY = Math.max(-MAX_ELBOW_BEND_PX, Math.min(MAX_ELBOW_BEND_PX, elbowBiasY));
  const elbowX = (sx + hx) * 0.5 + clampedBiasX;
  const elbowY = Math.min(DANCE_COUNTER_CLEAR_Y, (sy + hy) * 0.5 + clampedBiasY);
  drawTwoPassQuadraticArm(ctx, sx, sy, elbowX, elbowY, hx, hy, 0.44, side);
  return Math.atan2(hy - elbowY, hx - elbowX);
}

export function drawTikTokDanceMusicNotesAndSparkles(
  ctx: CanvasRenderingContext2D,
  dance: DanceMotion,
  danceModule: Readonly<DanceModule>,
  tier: GiftTier,
  elapsedSec: number
): void {
  const floatA = Math.sin(elapsedSec * 5.2) * 8;
  const floatB = Math.cos(elapsedSec * 4.6) * 8;

  ctx.save();
  ctx.globalAlpha = dance.blend;

  // The dance module's own front FX (shout bubbles, hearts, leaves...) replace the default music notes
  if (danceModule.drawFrontEffects) {
    danceModule.drawFrontEffects(ctx, dance, fillDanceStageEnv(BARISTA_CENTER_X + dance.swayX, tier, elapsedSec));
    ctx.restore();
    return;
  }

  ctx.font = '900 22px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const cx = BARISTA_CENTER_X;
  for (let i = 0; i < 4; i += 1) {
    const nx = cx + DANCE_NOTE_X_OFFSETS[i] + dance.swayX * 0.35;
    let baseNoteY = 412 - floatA;
    if (i === 0) {
      baseNoteY = 414 + floatA;
    } else if (i === 1) {
      baseNoteY = 392 - floatB;
    } else if (i === 2) {
      baseNoteY = 394 + floatB;
    }
    const ny = baseNoteY + dance.bounceY * 0.35;
    ctx.strokeText(DANCE_NOTE_SYMBOLS[i], nx, ny);
    ctx.fillStyle = DANCE_NOTE_COLORS[i];
    ctx.fillText(DANCE_NOTE_SYMBOLS[i], nx, ny);
  }

  if (tier === 'SUPER') {
    drawDanceSparkleStar(ctx, cx - 84, 380 + floatB, 8.5, '#F7C95B');
    drawDanceSparkleStar(ctx, cx + 84, 382 - floatA, 8.5, '#FF7EB6');
    drawDanceSparkleStar(ctx, cx - 44, 360 - floatA, 7.0, '#70D6FF');
    drawDanceSparkleStar(ctx, cx + 44, 360 + floatB, 7.0, '#FFD166');
  } else if (tier === 'LARGE' || dance.style === 'party_hype') {
    drawDanceSparkleStar(ctx, cx - 78, 382 + floatB, 6.5, '#F7C95B');
    drawDanceSparkleStar(ctx, cx + 78, 384 - floatA, 6.5, '#F0788C');
  }
  ctx.restore();
}

export function setDanceShoutTexts(hayShout: string, aptShout: string): void {
  danceOverlayText.hayShout = hayShout;
  danceOverlayText.aptShout = aptShout;
}

/**
 * Clean anatomically-aligned quadratic Bezier arm with exact De Casteljau sleeve subdivision
 * so the white shirt sleeve lies 100.00% on the arm curve with ZERO stray strokes or floating lines.
 */
interface ArmGlideState {
  prevTargetX: number;
  prevTargetY: number;
  offsetX: number;
  offsetY: number;
  lastSec: number;
  drawnThisFrame: boolean;
}

const armGlideBySide: Record<-1 | 1, ArmGlideState> = {
  [-1]: { prevTargetX: 0, prevTargetY: 0, offsetX: 0, offsetY: 0, lastSec: -1, drawnThisFrame: false },
  [1]: { prevTargetX: 0, prevTargetY: 0, offsetX: 0, offsetY: 0, lastSec: -1, drawnThisFrame: false },
};
let armGlideFrameSec = 0;
let armGlideDtSec = 0;

/** Call once per frame before drawing arms so reach smoothing knows the frame time. */
export function beginArmGlideFrame(elapsedSec: number): void {
  armGlideDtSec = Math.max(0, Math.min(0.1, elapsedSec - armGlideFrameSec));
  armGlideFrameSec = elapsedSec;
  armGlideBySide[-1].drawnThisFrame = false;
  armGlideBySide[1].drawnThisFrame = false;
}

/** Applies jump smoothing to the first arm drawn per side each frame; extra arms on that side stay exact. */
export function glideArmTarget(side: -1 | 1, tx: number, ty: number, out: { x: number; y: number }): void {
  const glide = armGlideBySide[side];
  if (glide.drawnThisFrame) {
    out.x = tx;
    out.y = ty;
    return;
  }
  glide.drawnThisFrame = true;
  // Stale when unused for a while, or when the clock restarted (a new canvas loop)
  const isStale =
    glide.lastSec < 0 ||
    armGlideFrameSec < glide.lastSec ||
    armGlideFrameSec - glide.lastSec > ARM_REACH_SMOOTHING.STALE_SEC;
  if (isStale) {
    glide.offsetX = 0;
    glide.offsetY = 0;
  } else if (Math.hypot(tx - glide.prevTargetX, ty - glide.prevTargetY) > ARM_REACH_SMOOTHING.JUMP_PX) {
    // Keep the drawn hand where it was and glide the difference away
    glide.offsetX += glide.prevTargetX - tx;
    glide.offsetY += glide.prevTargetY - ty;
  }
  const decay = Math.exp(-ARM_REACH_SMOOTHING.GLIDE_RATE * armGlideDtSec);
  glide.offsetX *= decay;
  glide.offsetY *= decay;
  glide.prevTargetX = tx;
  glide.prevTargetY = ty;
  glide.lastSec = armGlideFrameSec;
  out.x = tx + glide.offsetX;
  out.y = ty + glide.offsetY;
}

const reusableGlideTarget = { x: 0, y: 0 };

/** Ready-to-serve stance: short chibi arms, hands resting in front of the apron's lower edge, breathing sway. */
export function drawChibiRestArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number
): void {
  const breath = Math.sin(elapsedSec * CHIBI_REST_ARMS.BREATH_SPEED) * CHIBI_REST_ARMS.BREATH_AMPLITUDE_PX;
  const handL = drawCartoonArm(
    ctx,
    leftShoulderX,
    leftShoulderY,
    cx - CHIBI_REST_ARMS.HAND_INSET_X,
    leftShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX + breath,
    -1
  );
  drawHandCircle(ctx, handL.x, handL.y);
  const handR = drawCartoonArm(
    ctx,
    rightShoulderX,
    rightShoulderY,
    cx + CHIBI_REST_ARMS.HAND_INSET_X,
    rightShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX - breath,
    1
  );
  drawHandCircle(ctx, handR.x, handR.y);
}

export function drawCartoonArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  side: -1 | 1,
  maxReach = MAX_CHIBI_ARM_REACH
): { x: number; y: number } {
  glideArmTarget(side, tx, ty, reusableGlideTarget);
  tx = reusableGlideTarget.x;
  ty = reusableGlideTarget.y;
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  let hx = tx;
  let hy = ty;
  if (dist > maxReach && dist > 0.001) {
    const scale = maxReach / dist;
    hx = sx + dx * scale;
    hy = sy + dy * scale;
  }
  const elbowX = (sx + hx) * 0.5 + side * 10;
  const elbowY = (sy + hy) * 0.5 + 10;
  const sleeveT = Math.min(0.45, Math.max(0.28, 30 / Math.max(1, dist)));
  drawTwoPassQuadraticArm(ctx, sx, sy, elbowX, elbowY, hx, hy, sleeveT, side);

  recordRecentArmEndpoint(hx, hy, Math.atan2(hy - elbowY, hx - elbowX), side);
  return { x: hx, y: hy };
}

interface RecentArmEndpoint {
  x: number;
  y: number;
  angle: number;
  side: -1 | 1;
}

/** Static 4-slot ring buffer so every `drawHandCircle` picks up its arm's forearm angle and side with zero allocations. */
const RECENT_ARM_ENDPOINTS: readonly RecentArmEndpoint[] = [
  { x: 0, y: 0, angle: Math.PI / 2, side: -1 },
  { x: 0, y: 0, angle: Math.PI / 2, side: 1 },
  { x: 0, y: 0, angle: Math.PI / 2, side: -1 },
  { x: 0, y: 0, angle: Math.PI / 2, side: 1 },
];
let recentArmCursor = 0;

function recordRecentArmEndpoint(x: number, y: number, angle: number, side: -1 | 1): void {
  const slot = RECENT_ARM_ENDPOINTS[recentArmCursor];
  slot.x = x;
  slot.y = y;
  slot.angle = angle;
  slot.side = side;
  recentArmCursor = (recentArmCursor + 1) & 3;
}

function findRecentArmEndpoint(x: number, y: number): RecentArmEndpoint | null {
  for (let i = 0; i < RECENT_ARM_ENDPOINTS.length; i += 1) {
    const slot = RECENT_ARM_ENDPOINTS[i];
    if (Math.abs(slot.x - x) < 0.05 && Math.abs(slot.y - y) < 0.05) {
      return slot;
    }
  }
  return null;
}

export function drawHandCircle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const matched = findRecentArmEndpoint(x, y);
  if (matched) {
    drawChibiHand(ctx, x, y, matched.angle, matched.side);
    return;
  }
  const fallbackSide: -1 | 1 = x < BARISTA_CENTER_X ? -1 : 1;
  drawChibiHand(ctx, x, y, Math.PI / 2, fallbackSide);
}


export const EXTRA_ARM_KIT: ExtraArmRenderKit = {
  drawArm: drawCartoonArm,
  drawHand: drawHandCircle,
  roundedRectPath,
};


export const MISHAP_ICE_FILL = '#E8F7FA';

export function easeInOut01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** Small ice cube (dropped on the counter / fished out of the cup). */
export function drawLooseIceCube(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  roundedRectPath(ctx, -4.5, -4.5, 9, 9, 2.2);
  ctx.fillStyle = MISHAP_ICE_FILL;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillRect(-2.8, -2.8, 2.2, 2.2);
  ctx.restore();
}

/** Spoon scooping a topping dollop; `flip` 0..1 tips it over the cup. */
export function drawToppingSpoon(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  flip: number,
  dollopColor: string | null
): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(-0.35 - flip * 1.5);
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-12, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-16.5, 2.6, 5, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E3E8EE';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (dollopColor) {
    ctx.beginPath();
    ctx.arc(-16.5, 0.6, 3.8, Math.PI, 0);
    ctx.fillStyle = dollopColor;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Two-beat scoop from a source point onto the cup: dip → carry → tip → return. Returns the right-hand point. */
export function resolveScoopPath(
  cycleT: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  out: { x: number; y: number; tip: number; loaded: boolean }
): void {
  if (cycleT < 0.3) {
    out.x = fromX;
    out.y = fromY + Math.sin((cycleT / 0.3) * Math.PI) * 5;
    out.tip = 0;
    out.loaded = cycleT > 0.15;
  } else if (cycleT < 0.6) {
    const u = easeInOut01((cycleT - 0.3) / 0.3);
    out.x = fromX + (toX - fromX) * u;
    out.y = fromY + (toY - fromY) * u - Math.sin(u * Math.PI) * 12;
    out.tip = 0;
    out.loaded = true;
  } else if (cycleT < 0.85) {
    out.x = toX;
    out.y = toY;
    out.tip = Math.sin(((cycleT - 0.6) / 0.25) * Math.PI);
    out.loaded = cycleT < 0.72;
  } else {
    const u = easeInOut01((cycleT - 0.85) / 0.15);
    out.x = toX + (fromX - toX) * u;
    out.y = toY + (fromY - toY) * u;
    out.tip = 0;
    out.loaded = false;
  }
}

export const reusableScoop = { x: 0, y: 0, tip: 0, loaded: false };
