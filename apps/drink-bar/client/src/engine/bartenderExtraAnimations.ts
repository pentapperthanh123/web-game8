import { DRINK_BAR_PALETTE, FROG_MASCOT, STAGE_METRICS } from '@shared/config';
import type { IdleBaristaPhase, MishapKind } from '@shared/types';
import { clamp01, CUP1_CX, CUP_TOP_Y } from './brewEffects';
import type { IdleFrame } from './idleDirector';

const TAU = Math.PI * 2;
const OUTLINE_W = 2.5;

export interface ArmEndpoint {
  x: number;
  y: number;
}

export interface ExtraArmRenderKit {
  drawArm: (
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    side: -1 | 1,
    maxReach?: number
  ) => ArmEndpoint;
  drawHand: (ctx: CanvasRenderingContext2D, x: number, y: number) => void;
  roundedRectPath: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number
  ) => void;
}

export interface ExtraIdlePoseOutput {
  bobOffset: number;
  headTilt: number;
  lookOffsetX: number;
  lookOffsetY: number;
}

export interface IdleGazeTarget {
  isActive: boolean;
  targetX: number;
  targetY: number;
  eyeDx: number;
  eyeDy: number;
}

export const EXTRA_IDLE_STAND_X = {
  CHECK_MACHINE: 446,
  LOOK_OUTSIDE: 274,
  CROUCH_SEARCH: 256,
  JUGGLE_SHAKER: 322,
  FRIDGE_PEEK: 526,
  HIGHFIVE_FROG: 196,
  TASTE_TEST: 402,
  CHASE_BUBBLE_CENTER: 356,
  CHASE_BUBBLE_RANGE: 86,
} as const;

export const EXTRA_MISHAP_STAND_X: Partial<Record<MishapKind, number>> = {
  power_flicker: 344,
  foam_volcano: 382,
  spoon_drop: 306,
};

const EXTRA_IDLE_COLORS = {
  SHAKER_BODY: '#E3E9F2',
  SHAKER_CAP: '#F4A6BE',
  BERRY_FILL: '#FF6B93',
  LEAF_FILL: '#7BC96F',
  STRAW_STRIPE: '#FF85A6',
  STRAW_CREAM: '#FFF9F2',
  FRIDGE_MIST: 'rgba(195, 238, 255, 0.36)',
  HEART_PINK: '#FF6B93',
  GOLD_SPARK: '#FFD44D',
  LEMON_YELLOW: '#FFE066',
  BUBBLE_FILL: 'rgba(182, 232, 255, 0.42)',
  BUBBLE_RIM: '#FFFFFF',
  BUBBLE_GLINT: 'rgba(255, 210, 240, 0.72)',
  PHONE_SHELL: '#FFD1E1',
  PHONE_TORCH: '#FFF5BA',
  FOAM_CREAM: '#FFF9F4',
  FOAM_PINK: '#FFE3EC',
  SPOON_SILVER: '#DCE3EC',
} as const;

const FLICKER_RULES = {
  MAX_DIM_ALPHA: 0.36,
  BEAM_INNER_R: 52,
  BEAM_OUTER_R: 280,
} as const;

const reusableBubblePos = { x: 360, y: 460, isPopped: false };
const reusableGazeTarget: IdleGazeTarget = {
  isActive: false,
  targetX: 360,
  targetY: 486,
  eyeDx: 0,
  eyeDy: 0,
};

function easeInOut(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** Lissajous-inspired non-repeating bubble flight path across the upper counter space. */
export function resolveChaseBubblePoint(
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null
): { x: number; y: number; isPopped: boolean } {
  const t = idle ? idle.phaseElapsed : elapsedSec;
  const dur = idle ? Math.max(0.5, idle.phaseDuration) : 5.2;
  const seedPhase = (idle?.dreamSeed ?? 0.3) * TAU;
  const x =
    EXTRA_IDLE_STAND_X.CHASE_BUBBLE_CENTER +
    Math.sin(t * 1.45 + seedPhase) * 68 +
    Math.cos(t * 2.65 + seedPhase * 0.5) * 32;
  const y =
    458 +
    Math.sin(t * 2.15 + seedPhase) * 32 +
    Math.cos(t * 3.4) * 16;
  const isPopped = t > dur - 0.42;
  reusableBubblePos.x = x;
  reusableBubblePos.y = y;
  reusableBubblePos.isPopped = isPopped;
  return reusableBubblePos;
}

/** Resolves wide horizontal walk destinations for idle patrol phases (null = stand center). */
export function resolveExtraIdleTargetX(
  phase: IdleBaristaPhase,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null
): number | null {
  switch (phase) {
    case 'CHECK_MACHINE':
      return EXTRA_IDLE_STAND_X.CHECK_MACHINE;
    case 'LOOK_OUTSIDE':
      return EXTRA_IDLE_STAND_X.LOOK_OUTSIDE;
    case 'CROUCH_SEARCH':
      return EXTRA_IDLE_STAND_X.CROUCH_SEARCH;
    case 'JUGGLE_SHAKER':
      return EXTRA_IDLE_STAND_X.JUGGLE_SHAKER;
    case 'FRIDGE_PEEK':
      return EXTRA_IDLE_STAND_X.FRIDGE_PEEK;
    case 'HIGHFIVE_FROG':
      return EXTRA_IDLE_STAND_X.HIGHFIVE_FROG;
    case 'TASTE_TEST':
      return EXTRA_IDLE_STAND_X.TASTE_TEST;
    case 'CHASE_BUBBLE': {
      const bubble = resolveChaseBubblePoint(elapsedSec, idle);
      const clampedX = Math.max(
        EXTRA_IDLE_STAND_X.CHASE_BUBBLE_CENTER - EXTRA_IDLE_STAND_X.CHASE_BUBBLE_RANGE,
        Math.min(
          EXTRA_IDLE_STAND_X.CHASE_BUBBLE_CENTER + EXTRA_IDLE_STAND_X.CHASE_BUBBLE_RANGE,
          bubble.x - 16
        )
      );
      return clampedX;
    }
    default:
      return null;
  }
}

/** Applies crouch/lean/hop/head-turn body overrides for the 6 extra idle poses. */
export function applyExtraIdlePoseMotion(
  idle: Readonly<IdleFrame>,
  elapsedSec: number,
  out: ExtraIdlePoseOutput
): boolean {
  const t = idle.phaseElapsed;
  const p = clamp01(t / Math.max(0.2, idle.phaseDuration));

  if (idle.phase === 'CROUCH_SEARCH') {
    // Smooth descent down behind the counter (0..0.72), then triumphant stand up (0.72..1.0)
    const crouchWindow = p < 0.72 ? Math.sin(clamp01(p / 0.72) * Math.PI) : 0;
    const riseHop = p >= 0.72 ? Math.sin(clamp01((p - 0.72) / 0.28) * Math.PI) * -5 : 0;
    out.bobOffset = crouchWindow * 38 + riseHop;
    out.headTilt = p < 0.72 ? Math.sin(t * 4.4) * 0.14 : -0.05;
    out.lookOffsetX = p < 0.72 ? Math.sin(t * 3.8) * 3.2 : 0;
    out.lookOffsetY = p < 0.72 ? 2.2 : -1.0;
    return true;
  }

  if (idle.phase === 'JUGGLE_SHAKER') {
    out.bobOffset = -Math.abs(Math.sin(t * 5.2)) * 3.2;
    out.headTilt = Math.sin(t * 2.6) * 0.1;
    out.lookOffsetX = Math.sin(t * 5.2) * 2.4;
    out.lookOffsetY = -2.8;
    return true;
  }

  if (idle.phase === 'FRIDGE_PEEK') {
    out.bobOffset = 4.5 + Math.sin(t * 2.2) * 1.4;
    out.headTilt = 0.09 + Math.sin(t * 1.9) * 0.03;
    out.lookOffsetX = 4.5;
    out.lookOffsetY = 0.6;
    return true;
  }

  if (idle.phase === 'HIGHFIVE_FROG') {
    const clapPulse = Math.max(0, Math.sin(t * 4.6));
    out.bobOffset = -clapPulse * 4.2;
    out.headTilt = -0.11 - clapPulse * 0.04;
    out.lookOffsetX = -4.2;
    out.lookOffsetY = 0.8;
    return true;
  }

  if (idle.phase === 'TASTE_TEST') {
    const isSour = idle.dreamSeed < 0.5;
    if (p < 0.45) {
      out.bobOffset = Math.sin(t * 3.0) * 1.5;
      out.headTilt = 0.06;
    } else if (isSour) {
      const shiver = Math.sin(elapsedSec * 28) * 2.2 * Math.max(0, 1 - (p - 0.45) * 1.8);
      out.bobOffset = 3.5 + Math.abs(shiver) * 0.5;
      out.headTilt = -0.08 + shiver * 0.03;
    } else {
      out.bobOffset = -Math.abs(Math.sin(t * 5.0)) * 3.5;
      out.headTilt = Math.sin(t * 2.5) * 0.08;
    }
    return true;
  }

  if (idle.phase === 'CHASE_BUBBLE') {
    const bubble = resolveChaseBubblePoint(elapsedSec, idle);
    out.bobOffset = Math.sin(t * 3.4) * -3.5;
    out.headTilt = Math.sin(t * 2.1) * 0.1;
    out.lookOffsetX = Math.max(-4.5, Math.min(4.5, (bubble.x - 360) * 0.035));
    out.lookOffsetY = Math.max(-3.0, Math.min(2.5, (bubble.y - 486) * 0.04));
    return true;
  }

  return false;
}

/** Resolves shared stage look-target for Frog & Maneki-Neko pupil synergy during idle/mishaps. */
export function resolveStageMascotGaze(
  idle: Readonly<IdleFrame> | null,
  elapsedSec: number,
  baristaX: number,
  headY: number
): Readonly<IdleGazeTarget> {
  if (idle && idle.phase === 'CHASE_BUBBLE') {
    const bubble = resolveChaseBubblePoint(elapsedSec, idle);
    reusableGazeTarget.isActive = true;
    reusableGazeTarget.targetX = bubble.x;
    reusableGazeTarget.targetY = bubble.y;
    reusableGazeTarget.eyeDx = 0;
    reusableGazeTarget.eyeDy = 0;
    return reusableGazeTarget;
  }
  if (idle && (idle.phase === 'CROUCH_SEARCH' || idle.phase === 'JUGGLE_SHAKER' || idle.phase === 'FRIDGE_PEEK')) {
    reusableGazeTarget.isActive = true;
    reusableGazeTarget.targetX = baristaX;
    reusableGazeTarget.targetY = headY - 12;
    reusableGazeTarget.eyeDx = 0;
    reusableGazeTarget.eyeDy = 0;
    return reusableGazeTarget;
  }
  reusableGazeTarget.isActive = false;
  return reusableGazeTarget;
}

function drawMiniSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius * 0.32, y - radius * 0.32);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x + radius * 0.32, y + radius * 0.32);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius * 0.32, y + radius * 0.32);
  ctx.lineTo(x - radius, y);
  ctx.lineTo(x - radius * 0.32, y - radius * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawJuggleItem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  isShakerCap: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  if (isShakerCap) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.5, 11, 0, 0, TAU);
    ctx.fillStyle = EXTRA_IDLE_COLORS.SHAKER_BODY;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -6, 6.2, 3.2, 0, 0, TAU);
    ctx.fillStyle = EXTRA_IDLE_COLORS.SHAKER_CAP;
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 2, 7.5, 0, TAU);
    ctx.fillStyle = EXTRA_IDLE_COLORS.BERRY_FILL;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(2, -6, 4.5, 2.3, -0.4, 0, TAU);
    ctx.fillStyle = EXTRA_IDLE_COLORS.LEAF_FILL;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws arms + interactive props for the 6 extra idle poses; returns true if handled. */
export function drawExtraIdlePhasePropsAndArms(
  ctx: CanvasRenderingContext2D,
  kit: ExtraArmRenderKit,
  phase: IdleBaristaPhase,
  cx: number,
  headY: number,
  torsoY: number,
  hipY: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null
): boolean {
  const t = idle?.phaseElapsed ?? elapsedSec;
  const dur = idle ? Math.max(0.5, idle.phaseDuration) : 4.8;
  const p = clamp01(t / dur);

  if (phase === 'CROUCH_SEARCH') {
    const counterRimY = STAGE_METRICS.COUNTER_TOP_Y - 2;
    if (p < 0.72) {
      const peek = Math.sin(t * 4.5) * 8;
      const handL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 24 + peek * 0.3, counterRimY, -1);
      const handR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, cx + 22 + peek * 0.3, counterRimY, 1);
      kit.drawHand(ctx, handL.x, handL.y);
      kit.drawHand(ctx, handR.x, handR.y);
      return true;
    }
    const foundHandX = cx + 26;
    const foundHandY = headY + 12;
    const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 28, hipY, -1);
    const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, foundHandX, foundHandY, 1, 122);
    kit.drawHand(ctx, armL.x, armL.y);
    // Cute sparkling striped straw rescued from under the counter!
    ctx.save();
    ctx.translate(armR.x, armR.y - 6);
    ctx.rotate(-0.28);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -16);
    ctx.lineTo(9, -21);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = EXTRA_IDLE_COLORS.STRAW_STRIPE;
    ctx.stroke();
    ctx.restore();
    kit.drawHand(ctx, armR.x, armR.y);
    drawMiniSparkle(ctx, armR.x + 12, armR.y - 26, 6.5, EXTRA_IDLE_COLORS.GOLD_SPARK);
    return true;
  }

  if (phase === 'JUGGLE_SHAKER') {
    const tossA = Math.sin(t * 4.4);
    const tossB = Math.sin(t * 4.4 + Math.PI);
    const nearMiss = p > 0.74 && p < 0.9 ? Math.sin((p - 0.74) * 28) * 14 : 0;
    const leftLift = Math.max(0, -tossA) * 14;
    const rightLift = Math.max(0, tossB) * 14;
    const handL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 32, torsoY + 26 - leftLift, -1, 118);
    const handR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, cx + 32 + nearMiss * 0.4, torsoY + 26 - rightLift, 1, 118);
    kit.drawHand(ctx, handL.x, handL.y);
    kit.drawHand(ctx, handR.x, handR.y);

    // Two airborne objects tracing clean opposite parabola arcs overhead
    const phase01 = (t * 0.7) % 1;
    const arcX1 = cx - 32 + phase01 * 64 + nearMiss * 0.6;
    const arcY1 = torsoY + 12 - Math.sin(phase01 * Math.PI) * 68;
    const phase02 = (phase01 + 0.5) % 1;
    const arcX2 = cx + 32 - phase02 * 64;
    const arcY2 = torsoY + 12 - Math.sin(phase02 * Math.PI) * 68;
    drawJuggleItem(ctx, arcX1, arcY1, t * 5.5, true);
    drawJuggleItem(ctx, arcX2, arcY2, -t * 6.0, false);
    return true;
  }

  if (phase === 'FRIDGE_PEEK') {
    const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 28, hipY + 4, -1);
    const reachY = torsoY + 14 + Math.sin(t * 3.0) * 6;
    const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, cx + 62, reachY, 1, 128);
    kit.drawHand(ctx, armL.x, armL.y);
    kit.drawHand(ctx, armR.x, armR.y);
    // Subtle cool fridge mist puff around inspection hand
    ctx.save();
    ctx.fillStyle = EXTRA_IDLE_COLORS.FRIDGE_MIST;
    const mistPulse = 0.5 + 0.5 * Math.sin(t * 2.8);
    ctx.globalAlpha = 0.45 + mistPulse * 0.35;
    ctx.beginPath();
    ctx.arc(armR.x + 12, reachY - 8, 9 + mistPulse * 3, 0, TAU);
    ctx.arc(armR.x + 20, reachY + 6, 7 + mistPulse * 2, 0, TAU);
    ctx.fill();
    ctx.restore();
    return true;
  }

  if (phase === 'HIGHFIVE_FROG') {
    const clapWave = Math.sin(t * 4.6);
    const touchWindow = clamp01((clapWave - 0.35) / 0.65);
    // Frog right high-five hand reaches (56 + 46 = 102, 576 - 68 = 508) in stage coordinates
    const targetX = 102 + (1 - touchWindow) * 14;
    const targetY = 508 + (headY - 486) * 0.4 + (1 - touchWindow) * 8;
    const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, targetX, targetY, -1, 128);
    const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, cx + 28, hipY + 2, 1);
    kit.drawHand(ctx, armL.x, armL.y);
    kit.drawHand(ctx, armR.x, armR.y);
    if (touchWindow > 0.25) {
      drawMiniSparkle(ctx, armL.x - 4, armL.y - 16, 7.5 * touchWindow, EXTRA_IDLE_COLORS.HEART_PINK);
      drawMiniSparkle(ctx, armL.x + 10, armL.y - 22, 5.5 * touchWindow, EXTRA_IDLE_COLORS.GOLD_SPARK);
    }
    return true;
  }

  if (phase === 'TASTE_TEST') {
    const cupX = cx + 10;
    const sipLift = p < 0.45 ? Math.max(0, Math.sin((p / 0.45) * Math.PI)) * 12 : 0;
    const cupY = headY + 46 - sipLift;
    const isSour = (idle?.dreamSeed ?? 0.5) < 0.5;
    const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 32, hipY + 2, -1);
    kit.drawHand(ctx, armL.x, armL.y);

    // Draw colorful mini sampler cup
    ctx.save();
    ctx.translate(cupX, cupY);
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(7, -10);
    ctx.lineTo(5, 10);
    ctx.lineTo(-5, 10);
    ctx.closePath();
    ctx.fillStyle = isSour ? EXTRA_IDLE_COLORS.LEMON_YELLOW : EXTRA_IDLE_COLORS.PHONE_SHELL;
    ctx.fill();
    ctx.lineWidth = OUTLINE_W * 0.75;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    ctx.restore();

    const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, cupX + 8, cupY + 2, 1, 114);
    kit.drawHand(ctx, armR.x, armR.y);
    if (p >= 0.48) {
      const floatUp = (p - 0.48) * 34;
      drawMiniSparkle(
        ctx,
        cx + 34,
        headY - 12 - floatUp * 0.5,
        6.2,
        isSour ? EXTRA_IDLE_COLORS.LEMON_YELLOW : EXTRA_IDLE_COLORS.HEART_PINK
      );
    }
    return true;
  }

  if (phase === 'CHASE_BUBBLE') {
    const bubble = resolveChaseBubblePoint(elapsedSec, idle);
    const reachL = Math.max(0, Math.sin(t * 4.2));
    const armL = kit.drawArm(
      ctx,
      leftShoulderX,
      leftShoulderY,
      cx - 28 + (bubble.x - cx) * 0.35 * reachL,
      torsoY + 18 - reachL * 22,
      -1,
      124
    );
    const armR = kit.drawArm(
      ctx,
      rightShoulderX,
      rightShoulderY,
      bubble.x - 4,
      bubble.y + 8,
      1,
      124
    );
    kit.drawHand(ctx, armL.x, armL.y);
    kit.drawHand(ctx, armR.x, armR.y);

    // Floating iridescent pastel bubble / pop ring
    ctx.save();
    if (!bubble.isPopped) {
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, 11.5, 0, TAU);
      ctx.fillStyle = EXTRA_IDLE_COLORS.BUBBLE_FILL;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = EXTRA_IDLE_COLORS.BUBBLE_RIM;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bubble.x - 3.8, bubble.y - 3.8, 3.2, 0, TAU);
      ctx.fillStyle = EXTRA_IDLE_COLORS.BUBBLE_GLINT;
      ctx.fill();
    } else {
      for (let i = 0; i < 5; i += 1) {
        const ang = (i / 5) * TAU + t * 2;
        drawMiniSparkle(
          ctx,
          bubble.x + Math.cos(ang) * 14,
          bubble.y + Math.sin(ang) * 14,
          3.8,
          EXTRA_IDLE_COLORS.BUBBLE_GLINT
        );
      }
    }
    ctx.restore();
    return true;
  }

  return false;
}

/** Draws foreground arms and props for theatrical mishaps (`power_flicker`, `foam_volcano`, `spoon_drop`). */
export function drawExtraMishapArmsAndProps(
  ctx: CanvasRenderingContext2D,
  kit: ExtraArmRenderKit,
  kind: MishapKind,
  t: number,
  cx: number,
  headY: number,
  torsoY: number,
  bob: number,
  elapsedSec: number
): boolean {
  const leftShoulderX = cx - 36;
  const leftShoulderY = torsoY + 24 + bob;
  const rightShoulderX = cx + 36;
  const rightShoulderY = torsoY + 24 + bob;

  if (kind === 'power_flicker') {
    // Barista steadies cup lightly with left hand and holds up a glowing pastel phone torch toward the cup!
    const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, CUP1_CX - 28, CUP_TOP_Y + 14, -1, 120);
    kit.drawHand(ctx, armL.x, armL.y);
    const phoneX = cx + 28;
    const phoneY = torsoY + 18 + Math.sin(elapsedSec * 5.5) * 2.5;
    const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, phoneX, phoneY, 1, 122);

    ctx.save();
    ctx.translate(armR.x, armR.y);
    ctx.rotate(-0.42);
    kit.roundedRectPath(ctx, -6, -11, 12, 20, 3.2);
    ctx.fillStyle = EXTRA_IDLE_COLORS.PHONE_SHELL;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    // Glowing flashlight camera LED dot
    ctx.beginPath();
    ctx.arc(-2, -7, 3.1, 0, TAU);
    ctx.fillStyle = EXTRA_IDLE_COLORS.PHONE_TORCH;
    ctx.fill();
    ctx.restore();
    kit.drawHand(ctx, armR.x, armR.y);
    return true;
  }

  if (kind === 'foam_volcano') {
    // Recoils hands in surprise (`t < 0.5`), then gently fans / puffs away excess foam crown!
    const fanWave = t >= 0.5 ? Math.sin(elapsedSec * 15) * 9 : 0;
    const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 38, torsoY + 14 + fanWave * 0.5, -1, 118);
    const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, cx + 30, torsoY + 10 - fanWave, 1, 118);
    kit.drawHand(ctx, armL.x, armL.y);
    kit.drawHand(ctx, armR.x, armR.y);

    // Tall fluffy foam volcano mound + popping bubbles overflowing CUP1_CX
    const surge = Math.sin(t * Math.PI);
    ctx.save();
    ctx.fillStyle = EXTRA_IDLE_COLORS.FOAM_CREAM;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = 2;
    const moundY = CUP_TOP_Y - 8 - surge * 14;
    ctx.beginPath();
    ctx.arc(CUP1_CX - 12, CUP_TOP_Y - 2, 10 + surge * 3, 0, TAU);
    ctx.arc(CUP1_CX + 12, CUP_TOP_Y - 2, 10 + surge * 3, 0, TAU);
    ctx.arc(CUP1_CX, moundY, 13 + surge * 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const bt = (t * 1.8 + i * 0.17) % 1;
      const bx = CUP1_CX + Math.sin(i * 2.4 + bt * 5) * (16 + i * 2);
      const by = CUP_TOP_Y - 14 - bt * 38;
      ctx.globalAlpha = Math.sin(bt * Math.PI);
      ctx.beginPath();
      ctx.arc(bx, by, 3.2 + (i % 3), 0, TAU);
      ctx.fillStyle = i % 2 === 0 ? EXTRA_IDLE_COLORS.FOAM_PINK : EXTRA_IDLE_COLORS.FOAM_CREAM;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (kind === 'spoon_drop') {
    // 0..0.42 silver spoon tumbles down + clink flash; 0.42..1 reaches right to grab fresh clean spoon!
    if (t < 0.45) {
      const dropT = clamp01(t / 0.45);
      const dropX = CUP1_CX - 14 - dropT * 26;
      const dropY = CUP_TOP_Y - 12 + dropT * dropT * 58;
      ctx.save();
      ctx.translate(dropX, dropY);
      ctx.rotate(dropT * 4.8);
      ctx.lineWidth = 2;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(11, 0, 5, 3, 0, 0, TAU);
      ctx.fillStyle = EXTRA_IDLE_COLORS.SPOON_SILVER;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (dropT > 0.72) {
        drawMiniSparkle(ctx, dropX, STAGE_METRICS.COUNTER_TOP_Y - 4, 7.5, EXTRA_IDLE_COLORS.GOLD_SPARK);
      }
      const armL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 24, torsoY + 18, -1);
      const armR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, CUP1_CX - 10, CUP_TOP_Y - 4, 1);
      kit.drawHand(ctx, armL.x, armL.y);
      kit.drawHand(ctx, armR.x, armR.y);
      return true;
    }
    const recoverT = easeInOut((t - 0.45) / 0.55);
    const handL = kit.drawArm(ctx, leftShoulderX, leftShoulderY, cx - 22, headY + 26, -1);
    const sx = CUP1_CX + 38 - recoverT * 36;
    const sy = CUP_TOP_Y - 14 - Math.sin(recoverT * Math.PI) * 14;
    const handR = kit.drawArm(ctx, rightShoulderX, rightShoulderY, sx, sy, 1, 122);
    kit.drawHand(ctx, handL.x, handL.y);
    ctx.save();
    ctx.translate(handR.x, handR.y);
    ctx.rotate(-0.45);
    ctx.lineWidth = 2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-15, 0, 4.5, 2.8, 0, 0, TAU);
    ctx.fillStyle = EXTRA_IDLE_COLORS.SPOON_SILVER;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    kit.drawHand(ctx, handR.x, handR.y);
    return true;
  }

  return false;
}

/**
 * Draws the atmospheric café brownout dim + warm flashlight spotlight over the brew cup
 * during the `power_flicker` mishap without blocking UI text or HUD readability.
 */
export function drawPowerFlickerStageOverlay(
  ctx: CanvasRenderingContext2D,
  progress: number,
  elapsedSec: number
): void {
  const envelope = Math.sin(clamp01(progress) * Math.PI);
  // Two crisp electrical flickers at start, steady brownout middle, quick snap-on at end
  const flickerPulse =
    progress < 0.16
      ? 0.35 + 0.65 * Math.abs(Math.sin(elapsedSec * 42))
      : 1;
  const dimAlpha = FLICKER_RULES.MAX_DIM_ALPHA * envelope * flickerPulse;
  if (dimAlpha <= 0.01) return;

  ctx.save();
  const beamX = CUP1_CX;
  const beamY = CUP_TOP_Y + 20;
  const grad = ctx.createRadialGradient(
    beamX,
    beamY,
    FLICKER_RULES.BEAM_INNER_R,
    beamX,
    beamY,
    FLICKER_RULES.BEAM_OUTER_R
  );
  grad.addColorStop(0, `rgba(255, 245, 200, ${(0.12 * envelope).toFixed(3)})`);
  grad.addColorStop(0.32, `rgba(24, 28, 58, ${(dimAlpha * 0.42).toFixed(3)})`);
  grad.addColorStop(1, `rgba(18, 22, 48, ${dimAlpha.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_METRICS.WIDTH, STAGE_METRICS.HEIGHT);
  ctx.restore();
}
