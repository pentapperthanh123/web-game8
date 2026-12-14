import type { TtsSubtitleFrame } from '@shared/tts/baristaTtsPlayer';
import { BARISTA_FACE_TIMING, DRINK_BAR_PALETTE, ORDER_STORM } from '@shared/config';
import { isMishapHolding, resolveMishapProgress } from '@shared/mishaps';
import { getBrewStep, isJuiceJuicingSubstep, isJuiceShakenRecipe, RECIPE_MAP } from '@shared/recipes';
import type { ActiveDrink, BaristaExpression, BartenderMood, MishapKind, RushBanterKind } from '@shared/types';
import type { FaceState } from '../core/character/types';
import type { DanceFace } from './danceChoreography';
import { drawTalkingMouth } from './talkingMouth';

export type OrderStormLevel = 0 | 1 | 2;

/** Per-frame barista face/motion snapshot. One instance lives in the canvas loop and is mutated in place. */
export interface BaristaFxFrame {
  expression: BaristaExpression;
  stormLevel: OrderStormLevel;
  /** 0..1 how far the barista is slumped over the counter (exhausted flop). */
  slump: number;
  /** Arm animation speed multiplier (order storm level 1). */
  handSpeedMul: number;
  /** Funny brewing mishap currently playing out (arms switch to its fix-up animation), else null. */
  mishapKind: MishapKind | null;
  /** 0..1 through the current mishap. */
  mishapT: number;
  /** "!" pop above the head (e.g. the barista notices a forgotten topping). */
  alertMark: boolean;
  /** 0..1 through the flan trip to the fridge, -1 when not fetching (set by the canvas loop). */
  flanFetchT: number;
  /** Lip-sync: how far the mouth opens this frame (0..1, from the voice loudness). */
  mouthOpen: number;
  /** Word-synced subtitle of the line being spoken (null = nothing playing). */
  subtitle: Readonly<TtsSubtitleFrame> | null;
}

export function createBaristaFxFrame(): BaristaFxFrame {
  return {
    expression: 'normal',
    stormLevel: 0,
    slump: 0,
    handSpeedMul: 1,
    mishapKind: null,
    mishapT: 0,
    alertMark: false,
    flanFetchT: -1,
    mouthOpen: 0,
    subtitle: null,
  };
}

/** Mishap faces: [until t, expression] steps, last entry holds to the end. */
const MISHAP_EXPRESSION_STEPS: Readonly<Record<MishapKind, readonly (readonly [number, BaristaExpression])[]>> = {
  forgot_topping: [[0.3, 'panicked'], [1, 'focused']],
  wrong_ice: [[0.25, 'focused'], [0.5, 'panicked'], [1, 'focused']],
  too_much_sugar: [[1, 'shaking']],
  shaker_overflow: [[0.4, 'panicked'], [1, 'focused']],
  dropped_ice: [[0.4, 'panicked'], [1, 'happy']],
  bonus_topping: [[1, 'happy']],
  power_flicker: [[0.25, 'panicked'], [0.84, 'focused'], [1, 'happy']],
  foam_volcano: [[0.5, 'panicked'], [1, 'happy']],
  spoon_drop: [[0.38, 'panicked'], [0.78, 'shaking'], [1, 'happy']],
};
/** forgot_topping shows the "!" pop during its freeze. */
const MISHAP_ALERT_UNTIL_T = 0.3;

function resolveMishapExpression(kind: MishapKind, t: number): BaristaExpression {
  const steps = MISHAP_EXPRESSION_STEPS[kind];
  for (const [until, expression] of steps) {
    if (t < until) return expression;
  }
  return steps[steps.length - 1][1];
}

/** Neutral frame for callers (previews, tests) that don't track expressions. */
export const NEUTRAL_BARISTA_FX: Readonly<BaristaFxFrame> = createBaristaFxFrame();

const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;
const MOUTH_FILL = '#E47B92';
const TONGUE_FILL = '#F7A1B5';
const BLUSH = 'rgba(244, 139, 163, 0.55)';
const BLUSH_HAPPY = 'rgba(240, 105, 138, 0.78)';
const BLUSH_PALE = 'rgba(244, 139, 163, 0.3)';
const SWEAT_FILL = '#9ED8EE';
const SWEAT_DROP_SCALE = 1.35;
const ANGER_RED = '#E84A6F';
const STAR_FILL = '#FFD166';
const EXHAUST_SLUMP_IN = 0.15;
const EXHAUST_SLUMP_OUT = 0.2;

/** Fixed-point helpers kept allocation-free for per-frame use. */
function smoothstep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

const DIZZY_SWAY_FREQ_X = 6;
const DIZZY_SWAY_AMP_X = 0.55;
const DIZZY_SWAY_FREQ_TILT = 4.5;
const DIZZY_SWAY_AMP_TILT = 0.02;
const DIZZY_SPIRAL_SPIN_SPEED = 3.5;
const DIZZY_STAR_ORBIT_SPEED = 2.8;

function resolveStormLevel(orderCount: number): OrderStormLevel {
  if (orderCount >= ORDER_STORM.LEVEL_2_ORDERS) return 2;
  if (orderCount >= ORDER_STORM.LEVEL_1_ORDERS) return 1;
  return 0;
}

/** Pushing the juicer / blender plunger is real effort; the shaker machine shakes on its own. */
function isPressingPlungerStep(drink: ActiveDrink): boolean {
  const recipe = RECIPE_MAP[drink.recipeId];
  const action = getBrewStep(drink.progress, drink.recipeId).action;
  if (action !== 'tool_prep' || recipe.recipeType !== 'juice_smoothie') return false;
  if (isJuiceShakenRecipe(drink.recipeId)) {
    return isJuiceJuicingSubstep(drink);
  }
  return true;
}

function resolveDefaultBrewExpression(activeDrink: ActiveDrink | null, now: number): BaristaExpression {
  if (!activeDrink || activeDrink.phase !== 'BREWING') {
    return 'normal';
  }
  // Straining at the blender plunger is a short push now and then, not the whole step
  const inEffortSlice = now % BARISTA_FACE_TIMING.EFFORT_CYCLE_MS < BARISTA_FACE_TIMING.EFFORT_SLICE_MS;
  if (inEffortSlice && isPressingPlungerStep(activeDrink)) return 'shaking';
  // The concentrating face is a short beat now and then, not the whole brew
  const inFocusSlice = now % BARISTA_FACE_TIMING.FOCUS_CYCLE_MS < BARISTA_FACE_TIMING.FOCUS_SLICE_MS;
  return inFocusSlice ? 'focused' : 'normal';
}

/**
 * Tracks the order storm across frames: storm level from the order count, the post-storm exhausted flop,
 * the recovery grin and short panic bursts. Writes the resolved expression into `fx`.
 */
export class BaristaExpressionDirector {
  private stormPeakOrders = 0;
  private prevStormLevel: OrderStormLevel = 0;
  private exhaustedStartAt = 0;
  private exhaustedUntil = 0;
  private recoverHappyUntil = 0;
  private panicBurstUntil = 0;
  private testExpression: BaristaExpression | null = null;
  private testUntil = 0;

  /** True during a one-off panic burst (storm just started / order interrupted the flop), not the level-1 cycle. */
  public isPanicBurstActive(now: number): boolean {
    return now < this.panicBurstUntil;
  }

  public startExpressionTest(expression: BaristaExpression, now: number): void {
    this.testExpression = expression;
    this.testUntil = now + BARISTA_FACE_TIMING.EXPRESSION_TEST_MS;
  }

  public update(
    fx: BaristaFxFrame,
    now: number,
    input: {
      waitingOrders: number;
      activeDrink: ActiveDrink | null;
      mood: BartenderMood;
      rushAction?: RushBanterKind;
      isDancing: boolean;
      isWaving: boolean;
      isWakingUp: boolean;
    }
  ): void {
    const { activeDrink } = input;
    const orderCount = input.waitingOrders + (activeDrink ? 1 : 0);
    const stormLevel = resolveStormLevel(orderCount);

    if (stormLevel > 0 && this.prevStormLevel === 0) {
      this.panicBurstUntil = now + ORDER_STORM.PANIC_BURST_MS;
    }
    this.prevStormLevel = stormLevel;
    if (orderCount > this.stormPeakOrders) this.stormPeakOrders = orderCount;

    const hasWork = orderCount > 0;
    if (!hasWork) {
      if (this.stormPeakOrders >= ORDER_STORM.EXHAUST_PEAK_ORDERS) {
        // Storm fully cleared: flop over the counter, then stand back up grinning
        this.exhaustedStartAt = now;
        this.exhaustedUntil = now + ORDER_STORM.EXHAUSTED_MS;
        this.recoverHappyUntil = this.exhaustedUntil + ORDER_STORM.RECOVER_HAPPY_MS;
      }
      this.stormPeakOrders = 0;
    } else if (now < this.exhaustedUntil) {
      // New order mid-flop: jump straight back to work (panicked burst, then focused)
      this.exhaustedUntil = 0;
      this.recoverHappyUntil = 0;
      this.panicBurstUntil = now + ORDER_STORM.PANIC_BURST_MS;
    }

    fx.stormLevel = stormLevel;
    fx.handSpeedMul = stormLevel === 1 ? ORDER_STORM.LEVEL_1_HAND_SPEED : 1;
    fx.slump = 0;
    fx.alertMark = false;
    const isMishap = !input.isDancing && isMishapHolding(activeDrink);
    fx.mishapKind = isMishap && activeDrink?.mishap ? activeDrink.mishap.kind : null;
    fx.mishapT = isMishap ? resolveMishapProgress(activeDrink, now) : 0;

    if (this.testExpression && now < this.testUntil) {
      fx.expression = this.testExpression;
      if (this.testExpression === 'exhausted') fx.slump = 1;
      return;
    }
    this.testExpression = null;

    if (input.isDancing) {
      fx.expression = 'happy';
      return;
    }
    if (fx.mishapKind) {
      fx.expression = resolveMishapExpression(fx.mishapKind, fx.mishapT);
      fx.alertMark =
        (fx.mishapKind === 'forgot_topping' || fx.mishapKind === 'power_flicker') &&
        fx.mishapT < MISHAP_ALERT_UNTIL_T;
      return;
    }
    if (input.isWakingUp) {
      fx.expression = 'normal';
      return;
    }
    // Dizzy expression only shows during rush fatigue when recruiting/tired; other rush banters keep their own faces
    if (input.mood === 'TIRED') {
      fx.expression = (input.rushAction ?? 'RECRUIT') === 'RECRUIT' ? 'dizzy' : 'normal';
      return;
    }
    if (now < this.exhaustedUntil) {
      fx.expression = 'exhausted';
      const t = (now - this.exhaustedStartAt) / ORDER_STORM.EXHAUSTED_MS;
      fx.slump = smoothstep01(t / EXHAUST_SLUMP_IN) * smoothstep01((1 - t) / EXHAUST_SLUMP_OUT);
      return;
    }
    if (now < this.panicBurstUntil) {
      fx.expression = 'panicked';
      return;
    }
    if (stormLevel >= 1) {
      const inPanicSlice = now % ORDER_STORM.LEVEL_1_PANIC_CYCLE_MS < ORDER_STORM.LEVEL_1_PANIC_SLICE_MS;
      if (inPanicSlice) {
        fx.expression = 'panicked';
        return;
      }
    }

    const isCelebrating =
      input.isWaving ||
      Boolean(activeDrink && (activeDrink.phase === 'SHOWCASE' || activeDrink.progress >= 94));
    if (isCelebrating || now < this.recoverHappyUntil) {
      fx.expression = 'happy';
      return;
    }
    fx.expression = resolveDefaultBrewExpression(activeDrink, now);
  }
}

const reusableMotion = { dx: 0, bob: 0, tilt: 0 };

/** Body offsets for the current expression (gentle dizzy sway, exhausted slump). Reuses one object. */
export function computeExpressionMotion(
  fx: Readonly<BaristaFxFrame>,
  elapsedSec: number
): Readonly<{ dx: number; bob: number; tilt: number }> {
  reusableMotion.dx = 0;
  reusableMotion.bob = 0;
  reusableMotion.tilt = 0;
  if (fx.expression === 'dizzy') {
    reusableMotion.dx = Math.sin(elapsedSec * DIZZY_SWAY_FREQ_X) * DIZZY_SWAY_AMP_X;
    reusableMotion.tilt = Math.sin(elapsedSec * DIZZY_SWAY_FREQ_TILT) * DIZZY_SWAY_AMP_TILT;
  } else if (fx.slump > 0) {
    reusableMotion.bob = fx.slump * (10 + Math.sin(elapsedSec * 3) * 1.2);
    reusableMotion.tilt = fx.slump * 0.13;
  }
  return reusableMotion;
}

const blinkState: { nextAt: number; endAt: number } = {
  nextAt: BARISTA_FACE_TIMING.BLINK_MIN_INTERVAL_SEC,
  endAt: 0,
};

/** Natural blink every 3–5 s (random gap) for the normal face. */
export function resolveNaturalBlink(elapsedSec: number): boolean {
  if (blinkState.nextAt - elapsedSec > BARISTA_FACE_TIMING.BLINK_MAX_INTERVAL_SEC) {
    // Loop clock restarted (new canvas loop): reset the schedule
    blinkState.nextAt = elapsedSec + BARISTA_FACE_TIMING.BLINK_MIN_INTERVAL_SEC;
    blinkState.endAt = 0;
  }
  if (elapsedSec >= blinkState.nextAt) {
    blinkState.endAt = elapsedSec + BARISTA_FACE_TIMING.BLINK_DURATION_SEC;
    const span = BARISTA_FACE_TIMING.BLINK_MAX_INTERVAL_SEC - BARISTA_FACE_TIMING.BLINK_MIN_INTERVAL_SEC;
    blinkState.nextAt = elapsedSec + BARISTA_FACE_TIMING.BLINK_MIN_INTERVAL_SEC + Math.random() * span;
  }
  return elapsedSec < blinkState.endAt;
}

function drawBlush(ctx: CanvasRenderingContext2D, fill: string, rx: number, ry: number): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(-20, 12, rx, ry, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Eyes + mouth + blush for every non-normal expression, in head-local coordinates
 * (eyes at x = ±14, y = 5; mouth around y = 14; blush at x = ±20, y = 12).
 * While the barista speaks, the mouth follows the voice instead (drawTalkingMouth).
 */
export function drawExpressionFace(
  ctx: CanvasRenderingContext2D,
  expression: BaristaExpression,
  elapsedSec: number,
  /** Voice loudness 0..1: while speaking, every expression swaps its mouth for the lip-sync one. */
  mouthOpen = 0
): void {
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = OUTLINE;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (expression) {
    case 'focused': {
      // Enthusiastic cute concentration: bright sparkly eyes looking toward the cup + playful tongue-out smile (no grumpy eyelids)
      drawBlush(ctx, BLUSH_HAPPY, 7.8, 4.4);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(-13.5, 5.2, 4.5, 0, Math.PI * 2);
      ctx.arc(14.5, 5.2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-14.9, 3.6, 1.7, 0, Math.PI * 2);
      ctx.arc(13.1, 3.6, 1.7, 0, Math.PI * 2);
      ctx.arc(-12.0, 6.4, 0.9, 0, Math.PI * 2);
      ctx.arc(16.0, 6.4, 0.9, 0, Math.PI * 2);
      ctx.fill();
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) {
        // Cheerful curved smile with playful tongue tip poking out while concentrating
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(-4.8, 13.6);
        ctx.quadraticCurveTo(0, 16.4, 4.8, 13.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(4.8, 14.5, 2.3, -0.2, Math.PI * 0.95, false);
        ctx.fillStyle = TONGUE_FILL;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      break;
    }
    case 'shaking': {
      // Effort jitter on the whole face
      ctx.translate(Math.sin(elapsedSec * 34) * 0.7, Math.cos(elapsedSec * 29) * 0.5);
      drawBlush(ctx, BLUSH_HAPPY, 7.5, 4.2);
      // > < squeezed eyes
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-19, 1.5);
      ctx.lineTo(-10, 5.5);
      ctx.lineTo(-19, 9.5);
      ctx.moveTo(19, 1.5);
      ctx.lineTo(10, 5.5);
      ctx.lineTo(19, 9.5);
      ctx.stroke();
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec, 'flustered')) {
        // Gritted "w" mouth
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(-7, 13);
        ctx.lineTo(-3.5, 16.2);
        ctx.lineTo(0, 13.4);
        ctx.lineTo(3.5, 16.2);
        ctx.lineTo(7, 13);
        ctx.stroke();
      }
      break;
    }
    case 'happy': {
      drawBlush(ctx, BLUSH_HAPPY, 8.4, 4.8);
      // ^ ^ smiling eyes
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-14, 6, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(14, 6, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
      ctx.stroke();
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) {
        // Open "D" grin with tongue
        ctx.beginPath();
        ctx.moveTo(-7, 12);
        ctx.lineTo(7, 12);
        ctx.arc(0, 12, 7, 0, Math.PI, false);
        ctx.closePath();
        ctx.fillStyle = MOUTH_FILL;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.beginPath();
        ctx.ellipse(0, 18, 4.4, 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = TONGUE_FILL;
        ctx.fill();
        ctx.restore();
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      break;
    }
    case 'panicked': {
      drawBlush(ctx, BLUSH_PALE, 7, 3.8);
      // Shock lines on the forehead
      ctx.strokeStyle = '#8FB8DE';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = -1; i <= 1; i += 1) {
        ctx.moveTo(i * 6, -7);
        ctx.lineTo(i * 6, -2);
      }
      ctx.stroke();
      ctx.strokeStyle = OUTLINE;
      // Wide white eyes with tiny trembling pupils
      ctx.beginPath();
      ctx.arc(-14, 4, 6.4, 0, Math.PI * 2);
      ctx.arc(14, 4, 6.4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-14, 4, 6.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(14, 4, 6.4, 0, Math.PI * 2);
      ctx.stroke();
      const jitterX = Math.sin(elapsedSec * 41) * 0.7;
      const jitterY = Math.cos(elapsedSec * 37) * 0.5;
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(-14 + jitterX, 4 + jitterY, 1.7, 0, Math.PI * 2);
      ctx.arc(14 + jitterX, 4 + jitterY, 1.7, 0, Math.PI * 2);
      ctx.fill();
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec, 'flustered')) {
        // "O" mouth
        ctx.beginPath();
        ctx.ellipse(0, 16, 3.4, 4.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = MOUTH_FILL;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      break;
    }
    case 'dizzy': {
      drawBlush(ctx, BLUSH, 7.5, 4.2);
      // @ @ spiral eyes, spinning in opposite directions
      ctx.lineWidth = 1.9;
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * 14;
        const spin = elapsedSec * DIZZY_SPIRAL_SPIN_SPEED * side;
        ctx.beginPath();
        for (let k = 0; k <= 26; k += 1) {
          const angle = spin + k * 0.5 * side;
          const r = 0.25 * k;
          const px = ex + Math.cos(angle) * r;
          const py = 5 + Math.sin(angle) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec, 'flustered')) {
        // Wobbly "~" mouth
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(-8, 14.5);
        ctx.quadraticCurveTo(-5.3, 11.5, -2.7, 14.5);
        ctx.quadraticCurveTo(0, 17.5, 2.7, 14.5);
        ctx.quadraticCurveTo(5.3, 11.5, 8, 14.5);
        ctx.stroke();
      }
      break;
    }
    case 'exhausted': {
      drawBlush(ctx, BLUSH_PALE, 7, 3.8);
      // x x eyes
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * 14;
        ctx.moveTo(ex - 3.8, 1.2);
        ctx.lineTo(ex + 3.8, 8.8);
        ctx.moveTo(ex + 3.8, 1.2);
        ctx.lineTo(ex - 3.8, 8.8);
      }
      ctx.stroke();
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec, 'flustered')) {
        // Panting open mouth
        const pant = Math.abs(Math.sin(elapsedSec * 6));
        ctx.beginPath();
        ctx.ellipse(0, 15.5, 3.4, 2.4 + pant * 1.8, 0, 0, Math.PI * 2);
        ctx.fillStyle = MOUTH_FILL;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      break;
    }
    case 'normal':
      break;
  }
  ctx.restore();
}

function drawSweatDrop(ctx: CanvasRenderingContext2D, x: number, y: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(SWEAT_DROP_SCALE, SWEAT_DROP_SCALE);
  ctx.translate(-x, -y);
  ctx.beginPath();
  ctx.moveTo(x, y - 5.5);
  ctx.quadraticCurveTo(x + 4.4, y + 0.5, x, y + 3.8);
  ctx.quadraticCurveTo(x - 4.4, y + 0.5, x, y - 5.5);
  ctx.fillStyle = SWEAT_FILL;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(x - 1.2, y - 0.4, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTinyStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(angle) * rr;
    const py = y + Math.sin(angle) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = STAR_FILL;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Red "!" in a white burst, popping above the head. */
function drawAlertMark(ctx: CanvasRenderingContext2D, x: number, y: number, elapsedSec: number): void {
  const pop = 1 + Math.abs(Math.sin(elapsedSec * 14)) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pop, pop);
  ctx.beginPath();
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6;
    const r = i % 2 === 0 ? 11 : 8;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = ANGER_RED;
  ctx.beginPath();
  ctx.moveTo(-1.8, -6);
  ctx.lineTo(1.8, -6);
  ctx.lineTo(1.1, 2);
  ctx.lineTo(-1.1, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 4.8, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Little ghost "soul" drifting out of the head. */
function drawSoulWisp(ctx: CanvasRenderingContext2D, x: number, y: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, 6, Math.PI, 0, false);
  ctx.lineTo(x + 6, y + 6);
  ctx.quadraticCurveTo(x + 3, y + 9, x + 1, y + 6);
  ctx.quadraticCurveTo(x - 2, y + 10, x - 4, y + 6);
  ctx.quadraticCurveTo(x - 6, y + 8, x - 6, y + 4);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(x - 2, y - 0.5, 0.9, 0, Math.PI * 2);
  ctx.arc(x + 2, y - 0.5, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Status icons around the head (head-local coordinates, cap top ≈ y -49):
 * sweat drop (storm level 1 / panicked), spinning stars + anger marks (dizzy), soul + breath puffs (exhausted).
 */
export function drawExpressionHeadIcons(
  ctx: CanvasRenderingContext2D,
  fx: Readonly<BaristaFxFrame>,
  elapsedSec: number
): void {
  const { expression } = fx;
  if (fx.alertMark) {
    drawAlertMark(ctx, -36, -58, elapsedSec);
  }
  if (expression === 'panicked') {
    const t = (elapsedSec * 0.9) % 1;
    const swing = Math.sin(elapsedSec * 7) * 1.4;
    drawSweatDrop(ctx, 29 + swing, -2 + t * 14, t > 0.8 ? (1 - t) / 0.2 : 1);
  }

  if (expression === 'dizzy') {
    // Orbiting stars above the cap + cute flustered sweat drops (no anger vein marks during busy queues)
    const orbitY = -60;
    ctx.save();
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, orbitY, 30, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 3; i += 1) {
      const angle = elapsedSec * DIZZY_STAR_ORBIT_SPEED + (i * Math.PI * 2) / 3;
      drawTinyStar(ctx, Math.cos(angle) * 30, orbitY + Math.sin(angle) * 7, 4.4);
    }
    const sweatT = (elapsedSec * 0.95) % 1;
    const sweatAlpha = sweatT > 0.8 ? (1 - sweatT) / 0.2 : 1;
    drawSweatDrop(ctx, 31, -4 + sweatT * 14, sweatAlpha);
  }

  if (expression === 'exhausted') {
    const soulT = (elapsedSec * 0.5) % 1;
    drawSoulWisp(ctx, 8 + Math.sin(soulT * Math.PI * 2) * 3, -58 - soulT * 26, (1 - soulT) * 0.9);
    // Breath puffs from the panting mouth
    for (let i = 0; i < 2; i += 1) {
      const pt = (elapsedSec * 0.9 + i * 0.5) % 1;
      ctx.save();
      ctx.globalAlpha = (1 - pt) * 0.9;
      ctx.beginPath();
      ctx.arc(10 + pt * 16, 16 - pt * 7, 2.4 + pt * 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
  }
}

// -----------------------------------------------------------------------------
// Rig adapter: the legacy face decisions written as a layered FaceState
// -----------------------------------------------------------------------------

/** Talking louder than this swaps the mouth for the lip-sync one (same rule as drawExpressionFace). */
const RIG_TALK_THRESHOLD = 0.06;
/** Resting blush of the normal face (the legacy 0.55 alpha cheeks). */
const RIG_REST_BLUSH = 0.6;

/** What the legacy face logic of drawBartender looks at, gathered once per frame (reused object). */
export interface RigFaceContext {
  fx: Readonly<BaristaFxFrame>;
  mood: BartenderMood;
  /** Rush-mode face variant while tired (pleading for a raise, self cheer, or plain tired). */
  rushAction: RushBanterKind;
  isCelebrating: boolean;
  isYawning: boolean;
  /** 0..1 open of the yawn while yawning. */
  yawnOpen: number;
  isDozingEyesClosed: boolean;
  isSipping: boolean;
  isIdleHappyEyes: boolean;
  isWaveWink: boolean;
  isStartledWake: boolean;
  isBrewFocused: boolean;
  danceFace: DanceFace | null;
  /** Small look offset (px) toward where the body is heading. */
  lookX: number;
}

export function createRigFaceContext(): RigFaceContext {
  return {
    fx: NEUTRAL_BARISTA_FX,
    mood: 'IDLE',
    rushAction: 'RECRUIT',
    isCelebrating: false,
    isYawning: false,
    yawnOpen: 0,
    isDozingEyesClosed: false,
    isSipping: false,
    isIdleHappyEyes: false,
    isWaveWink: false,
    isStartledWake: false,
    isBrewFocused: false,
    danceFace: null,
    lookX: 0,
  };
}

function resetRigFace(out: FaceState, mouthOpen: number, lookX: number): void {
  out.browPreset = 'normal';
  out.browY = 0;
  out.browTilt = 0;
  out.eyePreset = 'normal';
  out.blinkProgress = 0;
  out.lookOffset.x = lookX;
  out.lookOffset.y = 0;
  out.pupilScale = 1;
  out.mouthPreset = 'smile';
  out.mouthOpen = mouthOpen;
  out.blushIntensity = RIG_REST_BLUSH;
  out.faceSticker = 'none';
}

function applyExpressionFace(expression: BaristaExpression, out: FaceState): void {
  switch (expression) {
    case 'focused':
      // Bright eyes on the cup + playful smile
      out.eyePreset = 'sparkle';
      out.lookOffset.x += 1;
      out.lookOffset.y = 1;
      out.mouthPreset = 'grin';
      out.blushIntensity = 0.85;
      return;
    case 'shaking':
      out.eyePreset = 'happyArc';
      out.browPreset = 'happy';
      out.mouthPreset = 'grin';
      out.blushIntensity = 0.8;
      return;
    case 'happy':
      out.eyePreset = 'happyArc';
      out.mouthPreset = 'grin';
      out.blushIntensity = 0.95;
      out.faceSticker = 'sparkle';
      return;
    case 'panicked':
      out.browPreset = 'sad';
      out.pupilScale = 0.6;
      out.mouthPreset = 'oShape';
      out.mouthOpen = Math.max(out.mouthOpen, 0.5);
      out.blushIntensity = 0.3;
      out.faceSticker = 'sweat';
      return;
    case 'dizzy':
      out.eyePreset = 'closed';
      out.mouthPreset = 'oShape';
      out.mouthOpen = Math.max(out.mouthOpen, 0.2);
      out.faceSticker = 'sweat';
      return;
    case 'exhausted':
      out.eyePreset = 'closed';
      out.browPreset = 'sad';
      out.mouthPreset = 'pout';
      out.blushIntensity = 0.2;
      out.faceSticker = 'sweat';
      return;
    default:
  }
}

/** Rush-mode faces of drawBartender (drawRushModeFaceExpression) as layered face presets. */
function applyRushFace(rushAction: RushBanterKind, isSpeaking: boolean, out: FaceState): void {
  if (rushAction === 'RAISE_PAY') {
    // Pleading brows, shiny puppy eyes, cute 'w' mouth
    out.browPreset = 'sad';
    out.eyePreset = 'sparkle';
    out.mouthPreset = isSpeaking ? 'smile' : 'catMouth';
    out.blushIntensity = 0.9;
    return;
  }
  if (rushAction === 'SELF_CHEER') {
    // Determined brows, starry eyes, cheerful grin
    out.browPreset = 'focused';
    out.eyePreset = 'sparkle';
    out.mouthPreset = 'grin';
    out.blushIntensity = 0.8;
    return;
  }
  out.browPreset = 'sad';
  out.blinkProgress = 0.35;
  out.mouthPreset = isSpeaking ? 'smile' : 'pout';
  out.blushIntensity = 0.3;
  out.faceSticker = 'sweat';
}

/** Dance faces (star wink, focus gaze, giggle...) as a layered face for rigged dances. */
export function applyDanceFaceToFaceState(face: DanceFace, out: FaceState): void {
  switch (face) {
    case 'happy':
      out.eyePreset = 'happyArc';
      out.mouthPreset = 'grin';
      out.blushIntensity = 0.75;
      return;
    case 'idol':
      out.eyePreset = 'sparkle';
      out.mouthPreset = 'grin';
      out.faceSticker = 'sparkle';
      return;
    case 'wink':
      out.eyePreset = 'winkRight';
      out.mouthPreset = 'grin';
      out.blushIntensity = 0.8;
      return;
    case 'deadpan':
    case 'shades':
      out.pupilScale = 0.8;
      out.mouthPreset = 'serious';
      return;
    case 'pout':
      out.mouthPreset = 'pout';
      out.blushIntensity = 0.9;
      return;
    case 'blush':
      out.eyePreset = 'happyArc';
      out.blushIntensity = 1;
      return;
    case 'focus':
      // Ảo thuật Ninja: bright, confident dancer (open eyes, raised brows, smile), never a scowl
      out.eyePreset = 'normal';
      out.browPreset = 'happy';
      out.mouthPreset = 'smile';
      out.blushIntensity = 0.7;
      return;
    case 'kissy':
      out.eyePreset = 'closed';
      out.mouthPreset = 'pout';
      out.blushIntensity = 1;
      return;
    case 'giggle':
      out.eyePreset = 'happyArc';
      out.mouthPreset = 'grin';
      out.mouthOpen = Math.max(out.mouthOpen, 0.8);
      out.blushIntensity = 0.9;
      return;
    case 'sparkle':
      out.eyePreset = 'sparkle';
      out.mouthPreset = 'catMouth';
      out.blushIntensity = 0.85;
      return;
    default:
  }
}

/**
 * Same priorities as the legacy face (drawBartender drawCharacterFace): a stage expression first, then a dance
 * face, then tired / startled / sleepy / happy idle states, and the lip-sync mouth while speaking.
 */
export function resolveRigFaceState(c: Readonly<RigFaceContext>, out: FaceState): FaceState {
  const fx = c.fx;
  const isSpeaking = fx.mouthOpen > RIG_TALK_THRESHOLD;
  resetRigFace(out, fx.mouthOpen, c.lookX);
  if (fx.expression !== 'normal' && !(c.danceFace && fx.expression === 'happy')) {
    applyExpressionFace(fx.expression, out);
    if (isSpeaking && out.mouthPreset !== 'grin') out.mouthPreset = 'smile';
    return out;
  }
  if (c.danceFace && c.danceFace !== 'happy') {
    applyDanceFaceToFaceState(c.danceFace, out);
    return out;
  }
  const isExcited = c.mood === 'TIKTOK_DANCE' || c.isCelebrating;
  if (c.mood === 'TIRED' && !isExcited && !c.isStartledWake) {
    applyRushFace(c.rushAction, isSpeaking, out);
    return out;
  }
  if (c.isStartledWake) {
    out.browPreset = 'arched';
    out.pupilScale = 0.55;
    out.mouthPreset = 'oShape';
    out.mouthOpen = Math.max(out.mouthOpen, 0.45);
    return out;
  }
  if (isExcited || c.isIdleHappyEyes) out.eyePreset = 'happyArc';
  else if (c.isWaveWink) out.eyePreset = 'winkRight';
  else if (c.isYawning || c.isDozingEyesClosed) out.eyePreset = 'closed';

  if (c.isYawning) {
    out.mouthPreset = 'oShape';
    out.mouthOpen = c.yawnOpen;
  } else if (c.isDozingEyesClosed) {
    out.mouthPreset = 'oShape';
    out.mouthOpen = 0;
  } else if (isSpeaking) {
    out.mouthPreset = 'smile';
  } else if (isExcited) {
    out.mouthPreset = 'grin';
  } else if (c.isSipping) {
    out.mouthPreset = 'oShape';
    out.mouthOpen = 0;
  } else if (c.isBrewFocused) {
    out.mouthPreset = 'serious';
  }
  return out;
}
