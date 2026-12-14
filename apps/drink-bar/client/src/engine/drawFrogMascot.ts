import { DRINK_BAR_PALETTE, FROG_MASCOT } from '@shared/config';
import type { FrogMascotMode } from '@shared/frogMascot';
import type { ThemeCharacterHatVariant, ThemeCharacterNeckVariant } from '@shared/themes';
import type { GiftTier } from '@shared/types';
import { drawSunglasses } from './drawDanceEffects';
import type { FrogCheerFrame, FrogCupidHitFrame } from './frogMascotState';
import {
  drawRoyalCrownGraphic,
  drawThemeCharacterHat,
  drawThemeCharacterNeck,
  type RoyalOwnerSkinTier,
} from './themeDecorRegistry';

const OUTLINE_WIDTH = 2.5;
const TAU = Math.PI * 2;
const FROG_SHADES = {
  OFFSET_Y: -7.0,
  SCALE: 0.54,
} as const;

const FROG_ROYAL_CROWN_SPECS = {
  OFFSET_Y: -20.5,
  DIMS: {
    HONORARY: { width: 19, height: 10.5 },
    OWNER: { width: 22, height: 12 },
  },
} as const;

function drawFrogHeadgear(
  ctx: CanvasRenderingContext2D,
  hatVariant: ThemeCharacterHatVariant,
  ownerTier: RoyalOwnerSkinTier,
  target: 'frog_standing' | 'frog_swoon',
  hx: number,
  hy: number,
  swayPhase: number,
  extraTiltRad = 0
): void {
  if (ownerTier !== 'NONE') {
    const dim = FROG_ROYAL_CROWN_SPECS.DIMS[ownerTier];
    drawRoyalCrownGraphic(ctx, hx, hy + FROG_ROYAL_CROWN_SPECS.OFFSET_Y, ownerTier, {
      width: dim.width,
      height: dim.height,
      tiltRad: extraTiltRad,
      sparklePhase: swayPhase,
      showSparkles: false,
    });
    return;
  }
  drawThemeCharacterHat(ctx, hatVariant, target, hx, hy, swayPhase, null, extraTiltRad);
}

const FROG_COLORS = {
  SKIN: '#9BD67A',
  SKIN_SHADE: '#7DBE5E',
  SHIRT: '#7FB2E5',
  SHIRT_SHADE: '#6198D0',
  PETAL: '#FFD84D',
  PETAL_CORE: '#F4B63A',
  EYE_WHITE: '#FFFDF6',
  PUPIL: '#3B2820',
  MOUTH: '#F28B5B',
  CHEEK: 'rgba(255, 143, 163, 0.45)',
  MOTION_WHITE: '#FFFFFF',
  MOTION_BLUE: '#7CC4FF',
  SWEAT: '#8FD3FF',
  SPARK: '#FFE27A',
  HEART_EYE: '#FF4F7B',
  STAR_EYE: '#FFD43B',
  OPEN_MOUTH: '#8A2F3B',
  TONGUE: '#FF8FA3',
  CHEEK_BRIGHT: 'rgba(255, 110, 145, 0.75)',
  GLOW: '#FFF3A6',
  ARROW_SHAFT: '#FFE6A8',
  ARROW_FLETCH: '#FF8FA3',
  IMPACT_RING: '#FF7EA8',
} as const;

const SWOON_HEART_X: readonly number[] = [-18, 22, -4, 34, 10, -28];
const SWOON_HEART_COLORS: readonly string[] = ['#FF5E7E', '#FF8FA3', '#FF6F91', '#FFB3C6', '#FF4F7B', '#FF99B8'];

interface CupidSwoonPose {
  angle: number;
  shiftX: number;
  dropY: number;
  swoonBlend: number;
  arrowAlpha: number;
  arrowWobble: number;
  legLift: number;
}

const reusableSwoonPose: CupidSwoonPose = {
  angle: 0,
  shiftX: 0,
  dropY: 0,
  swoonBlend: 0,
  arrowAlpha: 0,
  arrowWobble: 0,
  legLift: 0,
};

function easeOutBackSoft(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  const c1 = 1.45;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

function resolveCupidSwoonPose(hit: FrogCupidHitFrame, elapsedSec: number): CupidSwoonPose {
  const C = FROG_MASCOT.CUPID_HIT;
  const ms = hit.elapsedMs;
  const fallEndMs = C.IMPACT_MS + C.FALL_MS;
  const recoverStartMs = hit.durationMs - C.RECOVER_MS;

  if (ms < C.IMPACT_MS) {
    const u = smoothstep01(ms / C.IMPACT_MS);
    reusableSwoonPose.angle = C.RECOIL_ANGLE_RAD * u;
    reusableSwoonPose.shiftX = -4 * u;
    reusableSwoonPose.dropY = -C.RECOIL_HOP_PX * Math.sin(u * Math.PI);
    reusableSwoonPose.swoonBlend = u * 0.45;
    reusableSwoonPose.arrowAlpha = 1;
    reusableSwoonPose.arrowWobble = Math.sin(ms * 0.09) * 0.22;
    reusableSwoonPose.legLift = u * 0.6;
    return reusableSwoonPose;
  }

  if (ms < fallEndMs) {
    const rawT = (ms - C.IMPACT_MS) / C.FALL_MS;
    const eased = easeOutBackSoft(rawT);
    const smooth = smoothstep01(rawT);
    reusableSwoonPose.angle = C.RECOIL_ANGLE_RAD + (C.SWOON_ANGLE_RAD - C.RECOIL_ANGLE_RAD) * eased;
    reusableSwoonPose.shiftX = -4 + (C.SWOON_SHIFT_X + 4) * smooth;
    reusableSwoonPose.dropY = C.SWOON_DROP_Y * smooth;
    reusableSwoonPose.swoonBlend = 0.45 + smooth * 0.55;
    reusableSwoonPose.arrowAlpha = 1;
    reusableSwoonPose.arrowWobble = Math.sin(ms * 0.065) * 0.14 * (1 - rawT);
    reusableSwoonPose.legLift = 0.6 + smooth * 0.4;
    return reusableSwoonPose;
  }

  if (ms < recoverStartMs) {
    const sway = Math.sin(elapsedSec * 3.4) * 0.038;
    reusableSwoonPose.angle = C.SWOON_ANGLE_RAD + sway;
    reusableSwoonPose.shiftX = C.SWOON_SHIFT_X;
    reusableSwoonPose.dropY = C.SWOON_DROP_Y + Math.sin(elapsedSec * 3.4) * 1.2;
    reusableSwoonPose.swoonBlend = 1;
    reusableSwoonPose.arrowAlpha = 1;
    reusableSwoonPose.arrowWobble = Math.sin(elapsedSec * 4) * 0.025;
    reusableSwoonPose.legLift = 1;
    return reusableSwoonPose;
  }

  const recT = smoothstep01((ms - recoverStartMs) / C.RECOVER_MS);
  const inv = 1 - recT;
  reusableSwoonPose.angle = C.SWOON_ANGLE_RAD * inv;
  reusableSwoonPose.shiftX = C.SWOON_SHIFT_X * inv;
  reusableSwoonPose.dropY = C.SWOON_DROP_Y * inv;
  reusableSwoonPose.swoonBlend = inv;
  reusableSwoonPose.arrowAlpha = Math.max(0, 1 - recT * 1.4);
  reusableSwoonPose.arrowWobble = 0;
  reusableSwoonPose.legLift = inv;
  return reusableSwoonPose;
}

/** Cute mini Cupid arrow playfully stuck in the frog's sunflower hood after getting struck. */
function drawStuckCupidArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wobble: number,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  // Tilted up-left in head-local space so when the head leans right it points cleanly into open pink space
  ctx.rotate(-1.05 + wobble);
  ctx.lineCap = 'round';

  // Shaft sticking cleanly out of the top sunflower hood
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(24, -10);
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = FROG_COLORS.ARROW_SHAFT;
  ctx.stroke();

  // Pink tail feathers (fletching)
  ctx.beginPath();
  ctx.moveTo(20, -8);
  ctx.lineTo(29, -16);
  ctx.lineTo(25, -9);
  ctx.lineTo(31, -7);
  ctx.lineTo(21, -6);
  ctx.closePath();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  fillAndOutline(ctx, FROG_COLORS.ARROW_FLETCH);

  // Small pink heart tucked at the hood edge (well clear of both eyes)
  ctx.lineWidth = 1.6;
  traceHeart(ctx, -1, 1, 4.8);
  fillAndOutline(ctx, FROG_COLORS.HEART_EYE);
  ctx.restore();
}

/** Expanding comic starburst flash, double shockwave rings & hearts/stars right when the Cupid arrow hits. */
function drawCupidImpactBurst(ctx: CanvasRenderingContext2D, x: number, y: number, elapsedMs: number): void {
  const ringMs = FROG_MASCOT.CUPID_HIT.IMPACT_RING_MS;
  if (elapsedMs >= ringMs) return;
  const t = elapsedMs / ringMs;
  const ease = 1 - (1 - t) * (1 - t);
  const radius = 12 + ease * 40;
  ctx.save();

  // Crisp comic starburst flash right on impact (first 40% of burst)
  if (t < 0.42) {
    const flashT = t / 0.42;
    const outerR = 16 + flashT * 18;
    const innerR = outerR * 0.48;
    ctx.save();
    ctx.globalAlpha *= (1 - flashT) * 0.95;
    ctx.beginPath();
    for (let i = 0; i < 16; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 8 + flashT * 0.25;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#FFF7C2';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = FROG_COLORS.HEART_EYE;
    ctx.stroke();
    ctx.restore();
  }

  // Outer pink shockwave ring + inner gold ring
  ctx.globalAlpha *= (1 - t) * 0.95;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.lineWidth = 3.6 * (1 - t * 0.5);
  ctx.strokeStyle = FROG_COLORS.IMPACT_RING;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, radius * 0.68, 0, TAU);
  ctx.lineWidth = 2.2 * (1 - t * 0.5);
  ctx.strokeStyle = FROG_COLORS.SPARK;
  ctx.stroke();

  // 8 radiating hearts and golden sparkles bursting outward
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  for (let i = 0; i < 8; i += 1) {
    const a = -Math.PI * 0.85 + i * (TAU / 8) + t * 0.35;
    const dist = radius * (i % 2 === 0 ? 1.05 : 0.82);
    const px = x + Math.cos(a) * dist;
    const py = y + Math.sin(a) * dist;
    const scale = 1 - t * 0.35;
    if (i % 2 === 0) {
      traceHeart(ctx, px, py, 4.6 * scale);
      fillAndOutline(ctx, FROG_COLORS.HEART_EYE);
    } else {
      traceSparkle(ctx, px, py, 5.8 * scale);
      fillAndOutline(ctx, FROG_COLORS.SPARK);
    }
  }
  ctx.restore();
}

/** Cute little pink-tinted heart-soul wisp drifting upward when the frog gets KO'd by Cupid's arrow. */
function drawCupidSoulWisp(ctx: CanvasRenderingContext2D, x: number, y: number, alpha: number): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.arc(x, y, 6.5, Math.PI, 0, false);
  ctx.lineTo(x + 6.5, y + 6.5);
  ctx.quadraticCurveTo(x + 3.2, y + 10, x + 1, y + 6.5);
  ctx.quadraticCurveTo(x - 2, y + 10.5, x - 4.2, y + 6.5);
  ctx.quadraticCurveTo(x - 6.5, y + 8.5, x - 6.5, y + 4.5);
  ctx.closePath();
  ctx.fillStyle = '#FFE8F0';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  traceHeart(ctx, x, y + 0.5, 2.8);
  ctx.fillStyle = FROG_COLORS.HEART_EYE;
  ctx.fill();
  ctx.restore();
}

/** Dreamy rising hearts, soul wisp and twinkles drifting upward while the frog swoons on top of the shaker. */
function drawCupidSwoonHearts(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  blend: number,
  hitSec: number
): void {
  const { HEART_COUNT, HEART_CYCLE_SEC, HEART_RISE_PX } = FROG_MASCOT.CUPID_HIT;
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  for (let i = 0; i < HEART_COUNT; i += 1) {
    const startSec = (i * HEART_CYCLE_SEC) / HEART_COUNT;
    const t = ((hitSec + startSec) % HEART_CYCLE_SEC) / HEART_CYCLE_SEC;
    const fade = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
    const x = originX + SWOON_HEART_X[i] + Math.sin(t * TAU + i * 1.3) * 5;
    const y = originY - 10 - t * HEART_RISE_PX;
    ctx.globalAlpha = blend * fade;
    traceHeart(ctx, x, y, 4.4 + t * 2.8);
    fillAndOutline(ctx, SWOON_HEART_COLORS[i]);
  }
  const soulT = (hitSec * 0.55) % 1;
  const soulFade = soulT < 0.15 ? soulT / 0.15 : 1 - (soulT - 0.15) / 0.85;
  drawCupidSoulWisp(
    ctx,
    originX + 4 + Math.sin(soulT * TAU) * 5,
    originY - 12 - soulT * 42,
    blend * soulFade * 0.92
  );
  for (let i = 0; i < 2; i += 1) {
    const twinkle = Math.abs(Math.sin(hitSec * TAU * 1.3 + i * 1.9));
    ctx.globalAlpha = blend * (0.35 + twinkle * 0.65);
    traceSparkle(ctx, originX + (i === 0 ? -18 : 28), originY - 26 + i * 10, 3 + twinkle * 3.8);
    fillAndOutline(ctx, FROG_COLORS.SPARK);
  }
  ctx.restore();
}

/** Floating hearts during a gift cheer: x offsets from the head and colors (index-matched, no allocation). */
const CHEER_HEART_X: readonly number[] = [-30, 27, -15, 37, 8];
const CHEER_HEART_COLORS: readonly string[] = ['#FF6F91', '#FF4F7B', '#FFA3BE', '#FF6F91', '#FF89A8'];
/** Confetti burst for big gifts: launch angles (up = -PI/2), colors and spin speeds. */
const CONFETTI_ANGLES: readonly number[] = [
  -3.0, -2.75, -2.5, -2.25, -2.0, -1.75, -1.4, -1.15, -0.9, -0.65, -0.4, -0.15,
];
const CONFETTI_COLORS: readonly string[] = ['#FF6F91', '#FFD43B', '#7CC4FF', '#9BD67A', '#C792EA', '#FFA94D'];
const CONFETTI_SPIN: readonly number[] = [7, -9, 6, -8, 10, -6, 8, -7, 9, -10, 6, -8];

function isBigCheerTier(tier: GiftTier): boolean {
  return tier === 'LARGE' || tier === 'SUPER';
}

function smoothstep01(x: number): number {
  const t = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return t * t * (3 - 2 * t);
}

/** 0 -> 1 as the cheer starts, back to 0 as it ends (arms blend between the shaker grip and raised). */
function resolveCheerBlend(cheer: FrogCheerFrame): number {
  const { RAMP_IN_MS, RAMP_OUT_MS } = FROG_MASCOT.CHEER;
  const rampIn = smoothstep01(cheer.elapsedMs / RAMP_IN_MS);
  const rampOut = smoothstep01((cheer.durationMs - cheer.elapsedMs) / RAMP_OUT_MS);
  return Math.min(rampIn, rampOut);
}

/** Heart path centered on (x, y), `s` = about half its width. */
function traceHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.45, y - s * 0.1, x - s * 0.6, y - s * 1.15, x, y - s * 0.38);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.15, x + s * 1.45, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

/** Four-point twinkle path. */
function traceSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
}

/** Five-point star path. */
function traceStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rot: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Body layout (px, origin = seat center on the machine top, y up is negative). */
const FROG_LAYOUT = {
  HIP_X: 13,
  HIP_Y: -4,
  LEG_WIDTH: 7,
  FOOT_R: 5.5,
  BODY_Y: -16,
  BODY_RX: 19,
  BODY_RY: 16,
  SHOULDER_X: 14,
  SHOULDER_Y: -22,
  ARM_WIDTH: 5.5,
  HAND_R: 4.2,
  HEAD_Y: -46,
  HEAD_RX: 18,
  HEAD_RY: 15,
  PETAL_COUNT: 8,
  PETAL_RING_X: 23,
  PETAL_RING_Y: 20,
  PETAL_RX: 8,
  PETAL_RY: 6,
  HOOD_R: 19,
  EYE_X: 7,
  EYE_Y: -4,
  EYE_RX: 5.5,
  EYE_RY: 4.5,
  MOTION_ARC_X: 25,
  MOTION_ARC_Y: -30,
  MOTION_ARC_R: 15,
} as const;

/** Thick limb: outline stroke under a colored stroke (one path, two strokes). */
function strokeLimb(ctx: CanvasRenderingContext2D, width: number, color: string): void {
  ctx.lineWidth = width + OUTLINE_WIDTH * 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
}

function fillAndOutline(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

/** Long leg hanging down one side of the machine; optional hip override keeps it attached while swooning. */
function drawLeg(
  ctx: CanvasRenderingContext2D,
  side: -1 | 1,
  swingPx: number,
  liftPx = 0,
  hipXOverride?: number,
  hipYOverride?: number
): void {
  const L = FROG_LAYOUT;
  const hipX = hipXOverride ?? side * L.HIP_X;
  const hipY = hipYOverride ?? L.HIP_Y;
  const footX = side * (FROG_MASCOT.LEG_HANG_X + liftPx * 0.28) + swingPx;
  const footY = FROG_MASCOT.LEG_FOOT_Y - liftPx;
  const kneeX = side * (FROG_MASCOT.LEG_HANG_X + 1 + liftPx * 0.2);
  const kneeY = Math.min(hipY, L.HIP_Y) - 2 - liftPx * 0.22;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(kneeX, kneeY, footX, footY);
  strokeLimb(ctx, L.LEG_WIDTH, FROG_COLORS.SKIN);
  ctx.beginPath();
  ctx.ellipse(footX + side * 1.5, footY + 1, L.FOOT_R + 1, L.FOOT_R, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);
}

/** Arm from the shoulder to a hand point. */
function drawArm(
  ctx: CanvasRenderingContext2D,
  side: -1 | 1,
  bodyDx: number,
  bodyDy: number,
  handX: number,
  handY: number
): void {
  const L = FROG_LAYOUT;
  const shoulderX = side * L.SHOULDER_X + bodyDx;
  const shoulderY = L.SHOULDER_Y + bodyDy;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.quadraticCurveTo(side * (L.SHOULDER_X + 9) + bodyDx, (shoulderY + handY) * 0.5, handX, handY);
  strokeLimb(ctx, L.ARM_WIDTH, FROG_COLORS.SKIN);
}

function drawHand(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, FROG_LAYOUT.HAND_R, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);
}

/** Speed streaks on both sides of the shaking body. */
function drawMotionArcs(ctx: CanvasRenderingContext2D, cx: number, cy: number, phase: number): void {
  const L = FROG_LAYOUT;
  const sweep = 0.5 + Math.abs(Math.sin(phase)) * 0.35;
  ctx.save();
  ctx.globalAlpha = FROG_MASCOT.SHAKING.MOTION_ARC_ALPHA;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const base = side > 0 ? 0 : Math.PI;
    const ax = cx + side * L.MOTION_ARC_X;
    const ay = cy + L.MOTION_ARC_Y;
    ctx.lineWidth = 3;
    ctx.strokeStyle = FROG_COLORS.MOTION_WHITE;
    ctx.beginPath();
    ctx.arc(ax - side * 12, ay, L.MOTION_ARC_R, base - sweep, base + sweep * 0.3);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = FROG_COLORS.MOTION_BLUE;
    ctx.beginPath();
    ctx.arc(ax - side * 12, ay, L.MOTION_ARC_R + 5, base - sweep * 0.3, base + sweep);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSleepyEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lookDx = 0,
  lookDy = 0
): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX, L.EYE_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.EYE_WHITE);
  // Pupil sits low, the heavy lid covers the top half ("chill" look), tracking optional stage target
  ctx.beginPath();
  ctx.arc(x + 0.5 + lookDx, y + 1.4 + lookDy, 2, 0, TAU);
  ctx.fillStyle = FROG_COLORS.PUPIL;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX, L.EYE_RY, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fillStyle = FROG_COLORS.SKIN_SHADE;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - L.EYE_RX, y);
  ctx.lineTo(x + L.EYE_RX, y);
  ctx.stroke();
}

function drawSurprisedFrogEye(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX + 0.6, L.EYE_RY + 1.1, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.EYE_WHITE);
  ctx.beginPath();
  ctx.arc(x, y, 1.8, 0, TAU);
  ctx.fillStyle = FROG_COLORS.PUPIL;
  ctx.fill();
}

/** Dizzy swirl eye (@_@). */
function drawDizzyEye(ctx: CanvasRenderingContext2D, x: number, y: number, spin: number): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(x, y, L.EYE_RX, L.EYE_RY + 0.8, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.EYE_WHITE);
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, spin, spin + Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 1.6, spin + Math.PI, spin + Math.PI * 2.4);
  ctx.stroke();
  ctx.restore();
}

function drawSunflowerHood(ctx: CanvasRenderingContext2D, hx: number, hy: number, spin: number): void {
  const L = FROG_LAYOUT;
  for (let i = 0; i < L.PETAL_COUNT; i += 1) {
    const angle = (i / L.PETAL_COUNT) * TAU + spin;
    ctx.beginPath();
    ctx.ellipse(
      hx + Math.cos(angle) * L.PETAL_RING_X,
      hy + Math.sin(angle) * L.PETAL_RING_Y,
      L.PETAL_RX,
      L.PETAL_RY,
      angle,
      0,
      TAU
    );
    fillAndOutline(ctx, FROG_COLORS.PETAL);
  }
  ctx.beginPath();
  ctx.arc(hx, hy, L.HOOD_R, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.PETAL_CORE);
}

/** Gift-cheer eye: a pulsing heart (small gifts) or a twinkling gold star (big gifts). */
function drawCheerEye(ctx: CanvasRenderingContext2D, x: number, y: number, isStar: boolean, pulse: number): void {
  ctx.save();
  ctx.lineWidth = 1.6;
  if (isStar) {
    traceStar(ctx, x, y, 6.2 + pulse * 0.9, 2.8, pulse * 0.25);
    fillAndOutline(ctx, FROG_COLORS.STAR_EYE);
  } else {
    traceHeart(ctx, x, y, 5 + pulse * 0.8);
    fillAndOutline(ctx, FROG_COLORS.HEART_EYE);
  }
  // Tiny shine
  ctx.beginPath();
  ctx.arc(x - 1.6, y - 1.6, 1.1, 0, TAU);
  ctx.fillStyle = FROG_COLORS.EYE_WHITE;
  ctx.fill();
  ctx.restore();
}

/** Struck / KO'd face when Cupid's arrow hits: startled "> <" on impact, then cute "X X" KO eyes & tongue out. */
function drawCupidHitHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  elapsedMs: number,
  eyePulse: number
): void {
  const L = FROG_LAYOUT;
  const isImpactMoment = elapsedMs < FROG_MASCOT.CUPID_HIT.IMPACT_MS;

  ctx.beginPath();
  ctx.ellipse(hx, hy + 1, L.HEAD_RX, L.HEAD_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);

  // Rosy cheeks
  ctx.fillStyle = FROG_COLORS.CHEEK_BRIGHT;
  ctx.beginPath();
  ctx.ellipse(hx - 12, hy + 4.5, 3.8, 2.5, 0, 0, TAU);
  ctx.ellipse(hx + 12, hy + 4.5, 3.8, 2.5, 0, 0, TAU);
  ctx.fill();

  const leftEyeX = hx - L.EYE_X;
  const rightEyeX = hx + L.EYE_X;
  const eyeY = hy + L.EYE_Y;

  if (isImpactMoment) {
    // Tightly squeezed "> <" wince eyes + shocked "O" mouth right at impact
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 3.8, eyeY - 3.4);
    ctx.lineTo(leftEyeX + 3.2, eyeY);
    ctx.lineTo(leftEyeX - 3.8, eyeY + 3.4);
    ctx.moveTo(rightEyeX + 3.8, eyeY - 3.4);
    ctx.lineTo(rightEyeX - 3.2, eyeY);
    ctx.lineTo(rightEyeX + 3.8, eyeY + 3.4);
    ctx.stroke();

    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(hx, hy + 8.2, 3.6, 4.4, 0, 0, TAU);
    fillAndOutline(ctx, FROG_COLORS.OPEN_MOUTH);
    ctx.lineWidth = OUTLINE_WIDTH;
    return;
  }

  // Cute comic KO'd "X X" eyes inside white eye ovals
  const crossR = 3.1 + eyePulse * 0.45;
  for (const ex of [leftEyeX, rightEyeX]) {
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, L.EYE_RX, L.EYE_RY + 0.4, 0, 0, TAU);
    fillAndOutline(ctx, FROG_COLORS.EYE_WHITE);

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = FROG_COLORS.HEART_EYE;
    ctx.beginPath();
    ctx.moveTo(ex - crossR, eyeY - crossR);
    ctx.lineTo(ex + crossR, eyeY + crossR);
    ctx.moveTo(ex + crossR, eyeY - crossR);
    ctx.lineTo(ex - crossR, eyeY + crossR);
    ctx.stroke();
  }

  // Wobbly fainted "~" mouth with a cute little pink tongue poking out on the side
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(hx - 6.5, hy + 7.5);
  ctx.quadraticCurveTo(hx - 3.2, hy + 4.8, hx, hy + 7.5);
  ctx.quadraticCurveTo(hx + 3.2, hy + 10.2, hx + 6.5, hy + 7.2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(hx + 4.2, hy + 9.2, 2.7, -0.15, Math.PI * 1.05, false);
  ctx.closePath();
  ctx.lineWidth = 1.6;
  fillAndOutline(ctx, FROG_COLORS.TONGUE);
  ctx.lineWidth = OUTLINE_WIDTH;
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  mode: FrogMascotMode,
  spin: number,
  isStarEyes: boolean,
  eyePulse: number,
  hasShades = false,
  lookDx = 0,
  lookDy = 0,
  isPowerFlicker = false
): void {
  const L = FROG_LAYOUT;
  ctx.beginPath();
  ctx.ellipse(hx, hy + 1, L.HEAD_RX, L.HEAD_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SKIN);

  if (hasShades) {
    ctx.save();
    ctx.translate(hx, hy + FROG_SHADES.OFFSET_Y);
    drawSunglasses(ctx, FROG_SHADES.SCALE);
    ctx.restore();
  } else if (isPowerFlicker) {
    drawSurprisedFrogEye(ctx, hx - L.EYE_X, hy + L.EYE_Y);
    drawSurprisedFrogEye(ctx, hx + L.EYE_X, hy + L.EYE_Y);
  } else if (mode === 'CHEER') {
    drawCheerEye(ctx, hx - L.EYE_X, hy + L.EYE_Y, isStarEyes, eyePulse);
    drawCheerEye(ctx, hx + L.EYE_X, hy + L.EYE_Y, isStarEyes, eyePulse);
  } else if (mode === 'FRANTIC') {
    drawDizzyEye(ctx, hx - L.EYE_X, hy + L.EYE_Y, spin);
    drawDizzyEye(ctx, hx + L.EYE_X, hy + L.EYE_Y, -spin);
  } else {
    drawSleepyEye(ctx, hx - L.EYE_X, hy + L.EYE_Y, lookDx, lookDy);
    drawSleepyEye(ctx, hx + L.EYE_X, hy + L.EYE_Y, lookDx, lookDy);
  }

  ctx.fillStyle = mode === 'CHEER' ? FROG_COLORS.CHEEK_BRIGHT : FROG_COLORS.CHEEK;
  ctx.beginPath();
  ctx.ellipse(hx - 12, hy + 4, 3.4, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + 12, hy + 4, 3.4, 2.2, 0, 0, TAU);
  ctx.fill();

  // Small coral smile (a round "oh!" when frantic, a big open grin with tongue when cheering)
  ctx.lineWidth = 2;
  if (mode === 'CHEER') {
    ctx.beginPath();
    ctx.moveTo(hx - 7.5, hy + 5);
    ctx.quadraticCurveTo(hx, hy + 17, hx + 7.5, hy + 5);
    ctx.closePath();
    fillAndOutline(ctx, FROG_COLORS.OPEN_MOUTH);
    ctx.beginPath();
    ctx.ellipse(hx, hy + 10.6, 3.6, 2.3, 0, 0, TAU);
    ctx.fillStyle = FROG_COLORS.TONGUE;
    ctx.fill();
    ctx.lineWidth = OUTLINE_WIDTH;
    return;
  }
  ctx.beginPath();
  if (mode === 'FRANTIC') {
    ctx.ellipse(hx, hy + 8, 3.4, 4, 0, 0, TAU);
  } else {
    ctx.moveTo(hx - 6, hy + 6);
    ctx.quadraticCurveTo(hx, hy + 12, hx + 6, hy + 6);
    ctx.quadraticCurveTo(hx, hy + 8.4, hx - 6, hy + 6);
    ctx.closePath();
  }
  fillAndOutline(ctx, FROG_COLORS.MOUTH);
  ctx.lineWidth = OUTLINE_WIDTH;
}

/** Two sweat drops and a star flying off the head while frantic (looping, no allocation). */
function drawFranticExtras(ctx: CanvasRenderingContext2D, hx: number, hy: number, elapsedSec: number): void {
  const { SWEAT_CYCLE_SEC, SPARK_CYCLE_SEC } = FROG_MASCOT.FRANTIC;
  ctx.save();
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const t = ((elapsedSec + i * SWEAT_CYCLE_SEC * 0.5) % SWEAT_CYCLE_SEC) / SWEAT_CYCLE_SEC;
    const x = hx + side * (22 + t * 10);
    const y = hy - 10 + t * 8 - Math.sin(t * Math.PI) * 6;
    ctx.globalAlpha = 1 - t * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.quadraticCurveTo(x + 5, y, x, y + 4.5);
    ctx.quadraticCurveTo(x - 5, y, x, y - 7);
    ctx.fillStyle = FROG_COLORS.SWEAT;
    ctx.fill();
    ctx.stroke();
  }
  const s = (elapsedSec % SPARK_CYCLE_SEC) / SPARK_CYCLE_SEC;
  const sx = hx + 26 + s * 8;
  const sy = hy - 26 - s * 10;
  const r = 7 * (1 - s * 0.4);
  ctx.globalAlpha = 1 - s * 0.7;
  traceSparkle(ctx, sx, sy, r);
  ctx.fillStyle = FROG_COLORS.SPARK;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Soft gold halo behind the sunflower hood (big gifts). */
function drawCheerGlow(ctx: CanvasRenderingContext2D, hx: number, hy: number, blend: number, cheerSec: number): void {
  const pulse = 0.75 + Math.sin(cheerSec * TAU * 1.4) * 0.25;
  ctx.save();
  ctx.fillStyle = FROG_COLORS.GLOW;
  ctx.globalAlpha = FROG_MASCOT.CHEER.GLOW_RING_ALPHA * blend * pulse;
  ctx.beginPath();
  ctx.arc(hx, hy, 44, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = FROG_MASCOT.CHEER.GLOW_RING_ALPHA * 1.6 * blend * pulse;
  ctx.beginPath();
  ctx.arc(hx, hy, 36, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Hearts rising from the head one after another, plus twinkles at the hood for medium+ gifts. */
function drawCheerHearts(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  blend: number,
  cheerSec: number,
  tier: GiftTier
): void {
  const { HEART_COUNT, HEART_CYCLE_SEC, HEART_RISE_PX } = FROG_MASCOT.CHEER;
  ctx.save();
  ctx.lineWidth = 1.5;
  for (let i = 0; i < HEART_COUNT; i += 1) {
    const startSec = (i * HEART_CYCLE_SEC) / HEART_COUNT;
    if (cheerSec < startSec) continue;
    const t = ((cheerSec - startSec) % HEART_CYCLE_SEC) / HEART_CYCLE_SEC;
    const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    const x = hx + CHEER_HEART_X[i] + Math.sin(t * TAU + i) * 4;
    const y = hy - 16 - t * HEART_RISE_PX;
    ctx.globalAlpha = blend * fade;
    traceHeart(ctx, x, y, 4.6 + t * 2.6);
    fillAndOutline(ctx, CHEER_HEART_COLORS[i]);
  }
  if (tier !== 'SMALL') {
    for (let i = 0; i < 2; i += 1) {
      const side = i === 0 ? -1 : 1;
      const twinkle = Math.abs(Math.sin(cheerSec * TAU * 1.2 + i * 1.7));
      ctx.globalAlpha = blend * (0.35 + twinkle * 0.65);
      traceSparkle(ctx, hx + side * 30, hy - 30 + i * 6, 3 + twinkle * 4);
      fillAndOutline(ctx, FROG_COLORS.SPARK);
    }
  }
  ctx.restore();
}

/** One confetti burst out of the hood at the start of a big-gift cheer (falls back down as it fades). */
function drawCheerConfetti(ctx: CanvasRenderingContext2D, hx: number, hy: number, cheerSec: number): void {
  const { CONFETTI_BURST_SEC, CONFETTI_RADIUS_PX } = FROG_MASCOT.CHEER;
  const t = cheerSec / CONFETTI_BURST_SEC;
  if (t >= 1) return;
  const travel = 1 - (1 - t) * (1 - t);
  ctx.save();
  ctx.globalAlpha = 1 - t * t;
  for (let i = 0; i < CONFETTI_ANGLES.length; i += 1) {
    const angle = CONFETTI_ANGLES[i];
    const reach = CONFETTI_RADIUS_PX * (0.75 + (i % 3) * 0.15) * travel;
    const x = hx + Math.cos(angle) * reach;
    const y = hy - 6 + Math.sin(angle) * reach + t * t * 34;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(cheerSec * CONFETTI_SPIN[i]);
    ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    ctx.fillRect(-3.2, -1.9, 6.4, 3.8);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Sunflower frog sitting on top of the tea shaker machine, legs hanging down its sides, hands gripping the
 * left clamp and the shaker cap. IDLE sits perfectly still. SHAKING follows the machine's shaker
 * (`shakerDy` = the shaker's current vertical offset, `shakePhase` = its oscillator phase) so frog and
 * bottle move in sync; FRANTIC (turbo / mishap) doubles the body jolt, spins the petals and goes dizzy.
 * CHEER (a viewer's gift) lets go of the shakers, waves both arms overhead, hops, and shows heart eyes with
 * floating hearts; big gifts get star eyes, a gold halo, spinning petals and a confetti burst.
 */
export function drawFrogMascot(
  ctx: CanvasRenderingContext2D,
  seatX: number,
  seatBaseY: number,
  mode: FrogMascotMode,
  elapsedSec: number,
  shakerDy: number,
  shakePhase: number,
  cheer: FrogCheerFrame | null,
  cupidHit: FrogCupidHitFrame | null = null,
  hatVariant: ThemeCharacterHatVariant = 'none',
  neckVariant: ThemeCharacterNeckVariant = 'none',
  hasShades = false,
  ownerTier: RoyalOwnerSkinTier = 'NONE',
  lookDx = 0,
  lookDy = 0,
  isHighFive = false,
  isPowerFlicker = false
): void {
  const L = FROG_LAYOUT;
  const { SHAKING, FRANTIC, CHEER } = FROG_MASCOT;
  const isCupidSwoon = cupidHit !== null;
  // A cheer with no frame left (e.g. the mascot was just hidden) falls back to sitting still
  const activeMode: FrogMascotMode = mode === 'CHEER' && !cheer ? 'IDLE' : mode;
  const isShaking = !isCupidSwoon && (activeMode === 'SHAKING' || activeMode === 'FRANTIC');
  const ampMult = activeMode === 'FRANTIC' ? FRANTIC.AMP_MULT : 1;
  const cheerBlend = !isCupidSwoon && activeMode === 'CHEER' && cheer ? resolveCheerBlend(cheer) : 0;
  const cheerSec = cheer ? cheer.elapsedMs / 1000 : 0;
  const isBigCheer = cheer !== null && isBigCheerTier(cheer.tier);

  if (cupidHit) {
    const swoon = resolveCupidSwoonPose(cupidHit, elapsedSec);
    const hitSec = cupidHit.elapsedMs / 1000;
    const eyePulse = Math.abs(Math.sin(hitSec * TAU * 1.8));
    const leftLift = swoon.legLift * (14 + Math.sin(hitSec * 8) * 3);
    const rightLift = swoon.legLift * (6 + Math.cos(hitSec * 7) * 2.5);
    const pivotX = swoon.shiftX;
    const pivotY = -4 + swoon.dropY;
    const cosA = Math.cos(swoon.angle);
    const sinA = Math.sin(swoon.angle);
    // Exact rotated hip anchor points inside the blue shirt so both legs stay 100% attached
    const hipLocalX = L.HIP_X - 2;
    const hipRelY = -1;
    const leftHipX = pivotX - hipLocalX * cosA - hipRelY * sinA;
    const leftHipY = pivotY - hipLocalX * sinA + hipRelY * cosA;
    const rightHipX = pivotX + hipLocalX * cosA - hipRelY * sinA;
    const rightHipY = pivotY + hipLocalX * sinA + hipRelY * cosA;

    ctx.save();
    ctx.translate(seatX, seatBaseY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = OUTLINE_WIDTH;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

    // Legs stay glued to the rotated blue-shirt hips while kicking playfully on the shaker sides
    drawLeg(ctx, -1, -swoon.legLift * 4, leftLift, leftHipX, leftHipY);
    drawLeg(ctx, 1, swoon.legLift * 3, rightLift, rightHipX, rightHipY);

    // Upper body pivots from the hips and swoons sideways-right (stays fully inside the 720px frame)
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(swoon.angle);
    ctx.translate(0, 4);

    const hx = 0;
    const hy = L.HEAD_Y;

    // Round blue T-shirt body
    ctx.beginPath();
    ctx.ellipse(0, L.BODY_Y, L.BODY_RX, L.BODY_RY, 0, 0, TAU);
    fillAndOutline(ctx, FROG_COLORS.SHIRT);
    ctx.beginPath();
    ctx.arc(0, L.BODY_Y - L.BODY_RY + 2, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = FROG_COLORS.SHIRT_SHADE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = OUTLINE_WIDTH;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

    const petalSpin = Math.sin(hitSec * 4.5) * 0.24 * swoon.swoonBlend;
    drawSunflowerHood(ctx, hx, hy, petalSpin);
    drawCupidHitHead(ctx, hx, hy, cupidHit.elapsedMs, eyePulse);
    drawThemeCharacterNeck(ctx, neckVariant, 'frog_swoon', 0, L.BODY_Y - L.BODY_RY, elapsedSec * 3.4);
    drawFrogHeadgear(ctx, hatVariant, ownerTier, 'frog_swoon', hx, hy, elapsedSec * 3.8);

    // Stuck Cupid arrow on the upper sunflower hood (clear of both heart eyes)
    drawStuckCupidArrow(ctx, hx - 2, hy - 22, swoon.arrowWobble, swoon.arrowAlpha);

    // Classic lovestruck fainting pose: left hand dramatically on forehead/hood, right hand clutched over heart
    const armSway = Math.sin(hitSec * 4.2) * 2.0;
    drawArm(ctx, -1, 0, 0, -14 + armSway * 0.4, -46 + armSway * 0.5);
    drawHand(ctx, -14 + armSway * 0.4, -46 + armSway * 0.5);
    drawArm(ctx, 1, 0, 0, 4 + armSway * 0.3, -18 + Math.abs(armSway) * 0.4);
    drawHand(ctx, 4 + armSway * 0.3, -18 + Math.abs(armSway) * 0.4);

    ctx.restore();

    // World-upright impact burst & dreamy hearts floating upward above the swooning frog
    const swoonHeadWorldX = pivotX + Math.sin(swoon.angle) * (-L.HEAD_Y - 4);
    const swoonHeadWorldY = pivotY - Math.cos(swoon.angle) * (-L.HEAD_Y - 4);
    drawCupidImpactBurst(ctx, FROG_MASCOT.CUPID_HIT.ARROW_HIT_OFFSET_X, FROG_MASCOT.CUPID_HIT.ARROW_HIT_OFFSET_Y, cupidHit.elapsedMs);
    if (swoon.swoonBlend > 0.05) {
      drawCupidSwoonHearts(ctx, swoonHeadWorldX, swoonHeadWorldY - 14, swoon.swoonBlend, hitSec);
    }

    ctx.restore();
    return;
  }

  // Body follows the shaker in phase; the head lags a little (inertia). Cheering hops on beat while dancing.
  const danceBeatPhase = cheer && cheer.beatPhase !== null ? cheer.beatPhase : null;
  const hopPulse =
    cheer && cheer.beatPulse !== null ? cheer.beatPulse : Math.abs(Math.sin(cheerSec * Math.PI * CHEER.HOP_HZ));
  const hop = cheerBlend * hopPulse * CHEER.HOP_PX;
  const bodyDy = (isShaking ? shakerDy * SHAKING.BODY_FOLLOW * ampMult : 0) - hop;
  const bodyDx = isShaking ? Math.cos(shakePhase) * SHAKING.BODY_SWAY_PX * ampMult : 0;
  const headDy = isShaking ? Math.sin(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.HEAD_JOLT_PX * ampMult : 0;
  const headDx = isShaking
    ? Math.cos(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.HEAD_JOLT_PX * 0.5 * ampMult
    : (danceBeatPhase !== null ? Math.sin(danceBeatPhase * 0.5) * 2.5 : Math.sin(cheerSec * TAU * 1.1) * 2) * cheerBlend;
  const legSwing = isShaking
    ? Math.sin(shakePhase * 0.5) * SHAKING.LEG_SWING_PX * ampMult
    : (danceBeatPhase !== null ? Math.sin(danceBeatPhase) : Math.sin(cheerSec * Math.PI * CHEER.HOP_HZ)) *
      CHEER.LEG_KICK_PX *
      cheerBlend;
  const frogHeadTiltRad = isShaking
    ? Math.sin(shakePhase) * 0.08
    : danceBeatPhase !== null
      ? Math.sin(danceBeatPhase * 0.5) * 0.09 * cheerBlend
      : 0;
  let petalSpin = 0;
  if (activeMode === 'FRANTIC') petalSpin = elapsedSec * FRANTIC.PETAL_SPIN_RAD_PER_SEC;
  else if (isShaking) petalSpin = Math.sin(shakePhase - SHAKING.HEAD_LAG_RAD) * SHAKING.PETAL_JITTER_RAD;
  else if (cheerBlend > 0) {
    petalSpin = isBigCheer
      ? cheerSec * CHEER.PETAL_SPIN_RAD_PER_SEC * cheerBlend
      : Math.sin(cheerSec * TAU * 1.5) * CHEER.PETAL_WOBBLE_RAD * cheerBlend;
  }

  ctx.save();
  ctx.translate(seatX, seatBaseY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const hx = bodyDx + headDx;
  const hy = L.HEAD_Y + bodyDy + headDy;
  // Halo sits behind the whole frog so it never washes out the shirt
  if (isBigCheer && cheerBlend > 0) drawCheerGlow(ctx, hx, hy, cheerBlend, cheerSec);

  drawLeg(ctx, -1, legSwing);
  drawLeg(ctx, 1, -legSwing);

  // Round blue T-shirt body
  ctx.beginPath();
  ctx.ellipse(bodyDx, L.BODY_Y + bodyDy, L.BODY_RX, L.BODY_RY, 0, 0, TAU);
  fillAndOutline(ctx, FROG_COLORS.SHIRT);
  ctx.beginPath();
  ctx.arc(bodyDx, L.BODY_Y + bodyDy - L.BODY_RY + 2, 6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = FROG_COLORS.SHIRT_SHADE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Rotate the frog's sunflower hood, head & theme hat together around (hx, hy) so Noel Santa hat stays glued to the head
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(frogHeadTiltRad);
  drawSunflowerHood(ctx, 0, 0, petalSpin);
  const eyePulse = danceBeatPhase !== null ? Math.abs(Math.cos(danceBeatPhase)) : Math.abs(Math.sin(cheerSec * TAU * 1.6));
  drawHead(ctx, 0, 0, activeMode, elapsedSec * 6, isBigCheer, eyePulse, hasShades, lookDx, lookDy, isPowerFlicker);
  const hatSwayPhase = danceBeatPhase !== null ? danceBeatPhase * 0.5 : elapsedSec * 3.8;
  const hatExtraTilt = danceBeatPhase !== null ? Math.sin(danceBeatPhase * 0.5) * 0.04 * cheerBlend : 0;
  drawFrogHeadgear(ctx, hatVariant, ownerTier, 'frog_standing', 0, 0, hatSwayPhase, hatExtraTilt);
  ctx.restore();
  drawThemeCharacterNeck(ctx, neckVariant, 'frog_standing', bodyDx, L.BODY_Y + bodyDy - L.BODY_RY, elapsedSec * 3.4);

  if (isShaking) drawMotionArcs(ctx, bodyDx, bodyDy, shakePhase);

  // Hands hold the shaker caps and move with them; a cheer lifts them overhead and waves them in turn
  for (let i = 0; i < 2; i += 1) {
    const side: -1 | 1 = i === 0 ? -1 : 1;
    const gripX = side < 0 ? FROG_MASCOT.LEFT_GRIP_X : FROG_MASCOT.RIGHT_GRIP_X;
    const gripY = (side < 0 ? FROG_MASCOT.LEFT_GRIP_Y : FROG_MASCOT.RIGHT_GRIP_Y) + shakerDy;
    let handX = gripX;
    let handY = gripY;
    if (cheerBlend > 0) {
      const wavePhase = danceBeatPhase !== null ? danceBeatPhase : cheerSec * TAU * CHEER.WAVE_HZ;
      const wave = wavePhase + (side > 0 ? Math.PI : 0);
      const raisedX = side * CHEER.HAND_RAISE_X + Math.sin(wave) * CHEER.WAVE_PX + bodyDx;
      const raisedY = CHEER.HAND_RAISE_Y + Math.cos(wave) * 2.5 + bodyDy;
      handX = gripX + (raisedX - gripX) * cheerBlend;
      handY = gripY + (raisedY - gripY) * cheerBlend;
    } else if (isHighFive && side > 0 && !isShaking) {
      // Frog raises its right paw cleanly to high-five the barista at world (102, 508)
      const highFiveWave = Math.sin(elapsedSec * 4.6) * 4;
      handX = 46 + bodyDx;
      handY = -68 + bodyDy - Math.max(0, highFiveWave);
    }
    drawArm(ctx, side, bodyDx, bodyDy, handX, handY);
    drawHand(ctx, handX, handY);
  }

  if (activeMode === 'FRANTIC') drawFranticExtras(ctx, hx, hy, elapsedSec);
  if (cheerBlend > 0 && cheer) {
    drawCheerHearts(ctx, hx, hy, cheerBlend, cheerSec, cheer.tier);
    if (isBigCheer) drawCheerConfetti(ctx, hx, hy, cheerSec);
  }

  ctx.restore();
}
