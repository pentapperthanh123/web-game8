import { DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import { GIFT_OVERLAY_RULES, STAGE_METRICS } from '@shared/config';
import type { DanceStyle } from '@shared/types';
import { roundedRectPath } from './drawBarScene';

/**
 * Full-screen gift particles on their own transparent canvas above the stage.
 * - Fixed pool of GIFT_OVERLAY_RULES.MAX_PARTICLES objects, swap-removed; a full pool drops new particles.
 * - One timed scene per gift (petals, notes, leaves...) emits for a few seconds.
 * - The rAF loop runs only while something is alive, then clears the canvas and sleeps.
 */

const SHAPE = {
  PETAL: 0,
  HEART: 1,
  NOTE: 2,
  LEAF: 3,
  CONFETTI: 4,
  STAR: 5,
  SPARKLE: 6,
  GLITTER: 7,
  SPARK: 8,
} as const;
type ShapeId = (typeof SHAPE)[keyof typeof SHAPE];

const OUTLINE_COLOR = '#4A3525';
const OUTLINE_PX = 1.3;
const MAX_DT_SEC = 0.05;
const FADE_IN_SHARE = 0.1;
const FADE_OUT_SHARE = 0.3;
const MAX_SCENES = 4;
/**
 * Spawn budgets by priority (live particle count a spawn may reach). Ambient gift scenes leave headroom so
 * card sparkles still show, and combo / show fireworks always find room in the pool.
 */
const SPAWN_BUDGET = {
  SCENE: 50,
  SPARKLE: 60,
  FIREWORK: GIFT_OVERLAY_RULES.MAX_PARTICLES,
} as const;
const TAU = Math.PI * 2;

const STAGE = {
  WIDTH: STAGE_METRICS.WIDTH,
  /** Particles fade out above TikTok's chat overlay and die inside it. */
  FADE_FROM_Y: STAGE_METRICS.SAFE_CHAT_START_Y - 70,
  KILL_Y: STAGE_METRICS.SAFE_CHAT_START_Y,
} as const;

/**
 * Areas that must stay readable: particles passing over them turn see-through.
 * MENU + TOPPING boards, DANCE board, and the cup on the counter with the customer's name under it.
 * Flat [left, top, right, bottom] quadruples.
 */
const READABLE_GUARDS = new Float32Array([8, 82, 200, 445, 520, 82, 712, 328, 290, 600, 430, 712]);
const READABLE_GUARD_ALPHA = 0.28;

function isInReadableGuard(x: number, y: number): boolean {
  for (let i = 0; i < READABLE_GUARDS.length; i += 4) {
    if (x > READABLE_GUARDS[i] && y > READABLE_GUARDS[i + 1] && x < READABLE_GUARDS[i + 2] && y < READABLE_GUARDS[i + 3]) {
      return true;
    }
  }
  return false;
}

const PALETTE = {
  ROSE_PETALS: ['#FF8FAB', '#FFB3C6', '#F7648A', '#FFC2D4'],
  PINK_HEARTS: ['#FF6F91', '#FF9EB5', '#FFC6D3'],
  NOTES: ['#FF8FAB', '#7FD1E8', '#FFD166', '#B8A4FF', '#8FE3B0'],
  LEAVES: ['#7BD389', '#A8E06C', '#FFE27A', '#5DBB63'],
  ENERGY: ['#FFF6B3', '#C9F7A5', '#FFFFFF'],
  CONFETTI: ['#FF8FAB', '#FFD166', '#7FD1E8', '#B8A4FF', '#8FE3B0', '#FFB38A'],
  STARS: ['#FFE27A', '#FFF3B0', '#FFD166'],
  MINI_HEARTS: ['#FF6B6B', '#FF8FAB', '#FFB547', '#FFC6D3'],
  GLITTER: ['#FFD166', '#FFFFFF', '#FFB3C6', '#C9B8FF'],
  FIREWORK: ['#FF8FAB', '#FFD166', '#7FD1E8', '#B8A4FF', '#8FE3B0', '#FFFFFF'],
  CARD_SPARKLE: ['#FFE27A', '#FFFFFF', '#FFC6D3'],
  FRAME_PULSE: ['#FF8FAB', '#7FD1E8', '#FFD166', '#B8A4FF'],
} as const;

/** How long a gift scene keeps emitting (its particles live on a little longer). */
const SCENE_EMIT_MS = 2800;
const IDOL_SCENE_EMIT_MS = 3600;
const ENVELOPE_IN_MS = 250;
const ENVELOPE_OUT_MS = 450;

const FIREWORK = { SPARKS: 14, SPEED_MIN: 140, SPEED_MAX: 230, GRAVITY: 120, DRAG: 1.3, LIFE: 1.1, SIZE_MIN: 4, SIZE_MAX: 6 } as const;
/** Combo x10 fireworks: both sides of the screen, clear of the boards' text. */
const SIDE_FIREWORK_POINTS = [
  { x: 92, y: 520 },
  { x: 628, y: 520 },
] as const;
/** Idol show: bursts in the two top corners of the open stage between the boards, alternating. */
const IDOL_FIREWORK_TIMES_MS = [150, 900, 1650, 2400, 3150] as const;
const IDOL_FIREWORK_POINTS = [
  { x: 258, y: 222 },
  { x: 462, y: 222 },
] as const;
const SPOTLIGHT = {
  ORIGIN_Y: -10,
  LEFT_X: 0,
  RIGHT_X: STAGE_METRICS.WIDTH,
  LENGTH: 1050,
  TOP_HALF_W: 14,
  BOTTOM_HALF_W: 155,
  BASE_ANGLE_RAD: 0.46,
  SWING_RAD: 0.22,
  SWING_HZ: 0.42,
  ALPHA: 0.5,
} as const;
const FRAME_PULSE = { INSET: 5, LINE_W: 9, RADIUS: 26, ALPHA: 0.55 } as const;

interface Particle {
  shape: ShapeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  rot: number;
  spin: number;
  size: number;
  age: number;
  life: number;
  color: string;
  swayX: number;
  swayY: number;
  swayHz: number;
  phase: number;
  /** Flutter (confetti / petals flip on their axis), turns per second; 0 = none. */
  flipHz: number;
  /** Beat-synced bounce (Cưỡi Ngựa hearts): beat length in ms; 0 = none. */
  beatMs: number;
  twinkle: boolean;
  outlined: boolean;
}

type SceneKind = DanceStyle;

interface Scene {
  kind: SceneKind;
  startedAt: number;
  emitMs: number;
  beatMs: number;
  carryA: number;
  carryB: number;
  fireworksFired: number;
}

function createParticle(): Particle {
  return {
    shape: SHAPE.SPARKLE, x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: 0, rot: 0, spin: 0, size: 1, age: 0, life: 1,
    color: '#FFFFFF', swayX: 0, swayY: 0, swayHz: 0, phase: 0, flipHz: 0, beatMs: 0, twinkle: false, outlined: false,
  };
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(list: readonly T[]): T {
  return list[(Math.random() * list.length) | 0];
}

/** Unit 5-point star outline, computed once. */
const STAR_POINTS = (() => {
  const pts = new Float32Array(20);
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? 1 : 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts[i * 2] = Math.cos(a) * r;
    pts[i * 2 + 1] = Math.sin(a) * r;
  }
  return pts;
})();

function traceHeart(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, 0.9);
  ctx.bezierCurveTo(-1.25, 0, -0.8, -1.05, 0, -0.35);
  ctx.bezierCurveTo(0.8, -1.05, 1.25, 0, 0, 0.9);
  ctx.closePath();
}

function traceStar(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(STAR_POINTS[0], STAR_POINTS[1]);
  for (let i = 1; i < 10; i += 1) ctx.lineTo(STAR_POINTS[i * 2], STAR_POINTS[i * 2 + 1]);
  ctx.closePath();
}

function traceSparkle(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(0.12, -0.12, 1, 0);
  ctx.quadraticCurveTo(0.12, 0.12, 0, 1);
  ctx.quadraticCurveTo(-0.12, 0.12, -1, 0);
  ctx.quadraticCurveTo(-0.12, -0.12, 0, -1);
  ctx.closePath();
}

function traceLeaf(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.quadraticCurveTo(0, -0.8, 1, 0);
  ctx.quadraticCurveTo(0, 0.8, -1, 0);
  ctx.closePath();
}

function fillAndOutline(ctx: CanvasRenderingContext2D, p: Particle): void {
  ctx.fillStyle = p.color;
  ctx.fill();
  if (!p.outlined) return;
  ctx.lineWidth = OUTLINE_PX / p.size;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();
}

function drawShape(ctx: CanvasRenderingContext2D, p: Particle): void {
  switch (p.shape) {
    case SHAPE.PETAL:
      ctx.beginPath();
      ctx.ellipse(0, 0, 1, 0.58, 0, 0, TAU);
      fillAndOutline(ctx, p);
      return;
    case SHAPE.HEART:
      traceHeart(ctx);
      fillAndOutline(ctx, p);
      return;
    case SHAPE.NOTE:
      ctx.beginPath();
      ctx.ellipse(-0.3, 0.6, 0.42, 0.32, -0.35, 0, TAU);
      fillAndOutline(ctx, p);
      ctx.beginPath();
      ctx.moveTo(0.08, 0.55);
      ctx.lineTo(0.08, -0.95);
      ctx.quadraticCurveTo(0.6, -0.75, 0.62, -0.25);
      ctx.lineWidth = 0.2;
      ctx.strokeStyle = p.color;
      ctx.stroke();
      return;
    case SHAPE.LEAF:
      traceLeaf(ctx);
      fillAndOutline(ctx, p);
      ctx.beginPath();
      ctx.moveTo(-0.8, 0);
      ctx.lineTo(0.85, 0);
      ctx.lineWidth = 0.12;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();
      return;
    case SHAPE.CONFETTI:
      ctx.fillStyle = p.color;
      ctx.fillRect(-1, -0.6, 2, 1.2);
      return;
    case SHAPE.STAR:
      traceStar(ctx);
      fillAndOutline(ctx, p);
      return;
    case SHAPE.SPARKLE:
      traceSparkle(ctx);
      ctx.fillStyle = p.color;
      ctx.fill();
      return;
    case SHAPE.GLITTER:
      ctx.fillStyle = p.color;
      ctx.fillRect(-0.35, -1, 0.7, 2);
      return;
    case SHAPE.SPARK:
      // Firework spark: small outlined star so it reads on the pastel wall
      traceStar(ctx);
      fillAndOutline(ctx, p);
      return;
  }
}

function resolveParticleAlpha(p: Particle): number {
  const t = p.age / p.life;
  let alpha = 1;
  if (t < FADE_IN_SHARE) alpha = t / FADE_IN_SHARE;
  else if (t > 1 - FADE_OUT_SHARE) alpha = (1 - t) / FADE_OUT_SHARE;
  if (p.twinkle) alpha *= 0.55 + 0.45 * Math.sin(p.age * 14 + p.phase);
  if (p.y > STAGE.FADE_FROM_Y) alpha *= Math.max(0, (STAGE.KILL_Y - p.y) / (STAGE.KILL_Y - STAGE.FADE_FROM_Y));
  if (isInReadableGuard(p.x, p.y)) alpha *= READABLE_GUARD_ALPHA;
  return alpha;
}

function resolveBeatBounce(p: Particle, nowMs: number): number {
  if (p.beatMs <= 0) return 1;
  const beatT = (nowMs % p.beatMs) / p.beatMs;
  return 1 + 0.28 * Math.max(0, 1 - beatT * 3);
}

/** 0 -> 1 -> 0 over a scene's life, so its lights fade in and out. */
function resolveEnvelope(elapsedMs: number, totalMs: number): number {
  const fadeIn = Math.min(1, elapsedMs / ENVELOPE_IN_MS);
  const fadeOut = Math.min(1, Math.max(0, (totalMs - elapsedMs) / ENVELOPE_OUT_MS));
  return Math.min(fadeIn, fadeOut);
}

export class GiftOverlayVfx {
  private readonly pool: Particle[] = Array.from({ length: GIFT_OVERLAY_RULES.MAX_PARTICLES }, createParticle);
  private liveCount = 0;
  private readonly scenes: Scene[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private spotlightGradients: [CanvasGradient, CanvasGradient] | null = null;
  private rafId = 0;
  private lastFrameMs = 0;
  private lastRenderTickMs = 0;
  /** Beat of the scene emitting right now (read by the beat-bouncing emitters). */
  private emitBeatMs = 0;

  public attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.spotlightGradients = this.ctx ? this.createSpotlightGradients(this.ctx) : null;
    if (this.liveCount > 0 || this.scenes.length > 0) this.wake();
  }

  public detach(canvas: HTMLCanvasElement): void {
    if (this.canvas !== canvas) return;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.canvas = null;
    this.ctx = null;
    this.spotlightGradients = null;
  }

  /** The particle show of one gift (by the dance it starts). A new scene is dropped while MAX_SCENES run. */
  public playGiftScene(style: DanceStyle): void {
    if (this.scenes.length >= MAX_SCENES) return;
    const isIdol = style === 'super_spin';
    this.scenes.push({
      kind: style,
      startedAt: performance.now(),
      emitMs: isIdol ? IDOL_SCENE_EMIT_MS : SCENE_EMIT_MS,
      beatMs: 60000 / DANCE_CATALOG_MAP[style].bpm,
      carryA: 0,
      carryB: 0,
      fireworksFired: 0,
    });
    this.wake();
  }

  /** Twinkles around a gift card when its combo grows: a few at first, a dense gold shower from combo x5. */
  public emitCardSparkles(cx: number, cy: number, halfW: number, halfH: number, isGlowing: boolean): void {
    const count = isGlowing ? 7 : 4;
    for (let i = 0; i < count; i += 1) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const p = this.spawn(
        SHAPE.SPARKLE,
        cx + side * rand(halfW * 0.55, halfW + 10),
        cy + rand(-halfH - 6, halfH + 6),
        side * rand(15, 45),
        rand(-50, -15),
        rand(4, isGlowing ? 8 : 6),
        rand(0.55, 0.85),
        pick(PALETTE.CARD_SPARKLE),
        SPAWN_BUDGET.SPARKLE
      );
      if (p) p.twinkle = true;
    }
    if (!isGlowing) return;
    for (let i = 0; i < 3; i += 1) {
      const p = this.spawn(SHAPE.GLITTER, cx + rand(-halfW, halfW), cy + halfH, rand(-20, 20), rand(30, 70), rand(3, 4.5), 0.9, pick(PALETTE.GLITTER), SPAWN_BUDGET.SPARKLE);
      if (p) {
        p.spin = rand(-6, 6);
        p.twinkle = true;
      }
    }
  }

  /** Combo x10: pastel fireworks on both sides of the screen. */
  public fireworksBothSides(): void {
    // Spark by spark on alternating sides, so a nearly full pool still shares its room fairly
    for (let i = 0; i < FIREWORK.SPARKS; i += 1) {
      for (const point of SIDE_FIREWORK_POINTS) this.spawnFireworkSpark(point.x, point.y, i);
    }
    for (const point of SIDE_FIREWORK_POINTS) this.spawnFireworkCore(point.x, point.y);
  }

  private wake(): void {
    if (this.rafId || !this.ctx) return;
    const now = performance.now();
    this.lastFrameMs = now;
    this.lastRenderTickMs = now - STAGE_METRICS.FRAME_INTERVAL_MS;
    this.rafId = requestAnimationFrame(this.frame);
  }

  private readonly frame = (nowMs: number): void => {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) {
      this.rafId = 0;
      return;
    }
    const renderDeltaMs = nowMs - this.lastRenderTickMs;
    if (renderDeltaMs < STAGE_METRICS.FRAME_INTERVAL_MS) {
      this.rafId = requestAnimationFrame(this.frame);
      return;
    }
    this.lastRenderTickMs = nowMs - (renderDeltaMs % STAGE_METRICS.FRAME_INTERVAL_MS);
    const dtSec = Math.min(MAX_DT_SEC, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.updateScenes(nowMs, dtSec);
    this.updateParticles(dtSec);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (this.liveCount === 0 && this.scenes.length === 0) {
      this.rafId = 0;
      return;
    }
    this.drawSceneLights(ctx, nowMs);
    this.drawParticles(ctx, nowMs);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    this.rafId = requestAnimationFrame(this.frame);
  };

  private spawn(
    shape: ShapeId,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    life: number,
    color: string,
    budget: number = SPAWN_BUDGET.SCENE
  ): Particle | null {
    if (this.liveCount >= Math.min(budget, this.pool.length)) return null;
    const p = this.pool[this.liveCount];
    this.liveCount += 1;
    p.shape = shape;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = life;
    p.color = color;
    p.age = 0;
    p.gravity = 0;
    p.drag = 0;
    p.rot = Math.random() * TAU;
    p.spin = 0;
    p.swayX = 0;
    p.swayY = 0;
    p.swayHz = 0;
    p.phase = Math.random() * TAU;
    p.flipHz = 0;
    p.beatMs = 0;
    p.twinkle = false;
    p.outlined = false;
    return p;
  }

  private burstFirework(x: number, y: number): void {
    for (let i = 0; i < FIREWORK.SPARKS; i += 1) this.spawnFireworkSpark(x, y, i);
    this.spawnFireworkCore(x, y);
  }

  /** The i-th of FIREWORK.SPARKS sparks flying out of a burst at (x, y). */
  private spawnFireworkSpark(x: number, y: number, index: number): void {
    const angle = (index / FIREWORK.SPARKS) * TAU + rand(-0.12, 0.12);
    const speed = rand(FIREWORK.SPEED_MIN, FIREWORK.SPEED_MAX);
    const p = this.spawn(
      SHAPE.SPARK,
      x,
      y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      rand(FIREWORK.SIZE_MIN, FIREWORK.SIZE_MAX),
      FIREWORK.LIFE * rand(0.85, 1.1),
      pick(PALETTE.FIREWORK),
      SPAWN_BUDGET.FIREWORK
    );
    if (!p) return;
    p.gravity = FIREWORK.GRAVITY;
    p.drag = FIREWORK.DRAG;
    p.spin = rand(-4, 4);
    p.outlined = true;
  }

  /** White flash at the burst's center. */
  private spawnFireworkCore(x: number, y: number): void {
    const core = this.spawn(SHAPE.SPARKLE, x, y, 0, 0, 16, 0.45, '#FFFFFF', SPAWN_BUDGET.FIREWORK);
    if (core) core.spin = 3;
  }

  /** Emits `rate` particles per second without losing fractions between frames; returns the new carry. */
  private emitAtRate(carry: number, rate: number, dtSec: number, emitOne: () => void): number {
    let next = carry + rate * dtSec;
    while (next >= 1) {
      emitOne();
      next -= 1;
    }
    return next;
  }

  private updateScenes(nowMs: number, dtSec: number): void {
    for (let i = this.scenes.length - 1; i >= 0; i -= 1) {
      const scene = this.scenes[i];
      const elapsed = nowMs - scene.startedAt;
      if (elapsed > scene.emitMs) {
        this.scenes[i] = this.scenes[this.scenes.length - 1];
        this.scenes.pop();
        continue;
      }
      this.emitScene(scene, elapsed, dtSec);
    }
  }

  private emitScene(scene: Scene, elapsedMs: number, dtSec: number): void {
    switch (scene.kind) {
      case 'heart_sway':
        scene.carryA = this.emitAtRate(scene.carryA, 12, dtSec, this.emitRosePetal);
        scene.carryB = this.emitAtRate(scene.carryB, 7, dtSec, this.emitRisingHeart);
        return;
      case 'hay_hay':
        scene.carryA = this.emitAtRate(scene.carryA, 11, dtSec, this.emitMusicNote);
        return;
      case 'lang_la':
        scene.carryA = this.emitAtRate(scene.carryA, 13, dtSec, this.emitLeaf);
        scene.carryB = this.emitAtRate(scene.carryB, 6, dtSec, this.emitEnergySparkle);
        return;
      case 'apt':
        scene.carryA = this.emitAtRate(scene.carryA, 15, dtSec, this.emitConfetti);
        scene.carryB = this.emitAtRate(scene.carryB, 5, dtSec, this.emitFallingStar);
        return;
      case 'cuoi_ngua':
        this.emitBeatMs = scene.beatMs;
        scene.carryA = this.emitAtRate(scene.carryA, 16, dtSec, this.emitMiniHeart);
        return;
      case 'super_spin':
        scene.carryA = this.emitAtRate(scene.carryA, 16, dtSec, this.emitGlitter);
        this.fireIdolFireworks(scene, elapsedMs);
        return;
      default:
        // Parked dances (not on the board) share the confetti shower
        scene.carryA = this.emitAtRate(scene.carryA, 12, dtSec, this.emitConfetti);
    }
  }

  private fireIdolFireworks(scene: Scene, elapsedMs: number): void {
    while (
      scene.fireworksFired < IDOL_FIREWORK_TIMES_MS.length &&
      elapsedMs >= IDOL_FIREWORK_TIMES_MS[scene.fireworksFired]
    ) {
      const point = IDOL_FIREWORK_POINTS[scene.fireworksFired % IDOL_FIREWORK_POINTS.length];
      this.burstFirework(point.x, point.y);
      scene.fireworksFired += 1;
    }
  }

  private readonly emitRosePetal = (): void => {
    const p = this.spawn(SHAPE.PETAL, rand(0, STAGE.WIDTH), -16, rand(-20, 20), rand(70, 120), rand(7, 11), rand(2.8, 3.4), pick(PALETTE.ROSE_PETALS));
    if (!p) return;
    p.gravity = 12;
    p.swayX = rand(18, 30);
    p.swayHz = rand(0.5, 0.9);
    p.spin = rand(-2, 2);
    p.flipHz = rand(0.8, 1.6);
    p.outlined = true;
  };

  /** Hearts float up from both ends of the counter. */
  private readonly emitRisingHeart = (): void => {
    const isRight = Math.random() < 0.5;
    const x = isRight ? rand(560, 650) : rand(70, 160);
    const p = this.spawn(SHAPE.HEART, x, 700, rand(-15, 15), rand(-170, -115), rand(8, 12), rand(2.2, 2.7), pick(PALETTE.PINK_HEARTS));
    if (!p) return;
    p.swayX = rand(10, 16);
    p.swayHz = rand(0.8, 1.3);
    p.rot = rand(-0.25, 0.25);
    p.outlined = true;
  };

  private readonly emitMusicNote = (): void => {
    const p = this.spawn(SHAPE.NOTE, rand(60, 660), rand(700, 760), rand(-25, 25), rand(-120, -70), rand(10, 14), rand(2.8, 3.3), pick(PALETTE.NOTES));
    if (!p) return;
    p.swayX = rand(20, 34);
    p.swayHz = rand(0.6, 1);
    p.rot = rand(-0.3, 0.3);
    p.spin = rand(-0.6, 0.6);
    p.outlined = true;
  };

  /** Leaves swirl across the screen from the left. */
  private readonly emitLeaf = (): void => {
    const p = this.spawn(SHAPE.LEAF, -20, rand(140, 820), rand(140, 220), rand(-30, 30), rand(9, 13), rand(3.2, 3.8), pick(PALETTE.LEAVES));
    if (!p) return;
    p.swayY = rand(22, 40);
    p.swayHz = rand(0.7, 1.2);
    p.spin = rand(2.5, 5);
    p.outlined = true;
  };

  private readonly emitEnergySparkle = (): void => {
    const p = this.spawn(SHAPE.SPARKLE, rand(60, 660), rand(160, 780), 0, rand(-20, -5), rand(6, 10), rand(0.7, 1), pick(PALETTE.ENERGY));
    if (!p) return;
    p.twinkle = true;
    p.spin = rand(-1.5, 1.5);
  };

  private readonly emitConfetti = (): void => {
    const p = this.spawn(SHAPE.CONFETTI, rand(0, STAGE.WIDTH), -12, rand(-40, 40), rand(90, 150), rand(4.5, 7), rand(2.9, 3.4), pick(PALETTE.CONFETTI));
    if (!p) return;
    p.swayX = rand(12, 22);
    p.swayHz = rand(0.8, 1.4);
    p.spin = rand(-7, 7);
    p.flipHz = rand(2, 4);
  };

  private readonly emitFallingStar = (): void => {
    const p = this.spawn(SHAPE.STAR, rand(30, 690), -14, rand(-10, 10), rand(70, 110), rand(7, 10), rand(2.9, 3.3), pick(PALETTE.STARS));
    if (!p) return;
    p.spin = rand(-1.6, 1.6);
    p.twinkle = true;
    p.outlined = true;
  };

  private readonly emitMiniHeart = (): void => {
    const p = this.spawn(SHAPE.HEART, rand(0, STAGE.WIDTH), -12, rand(-15, 15), rand(110, 170), rand(6, 9), rand(3, 3.5), pick(PALETTE.MINI_HEARTS));
    if (!p) return;
    p.swayX = rand(8, 14);
    p.swayHz = rand(0.8, 1.2);
    p.rot = rand(-0.3, 0.3);
    p.beatMs = this.emitBeatMs;
    p.outlined = true;
  };

  /** Tinsel rain of the idol stage show. */
  private readonly emitGlitter = (): void => {
    const p = this.spawn(SHAPE.GLITTER, rand(0, STAGE.WIDTH), -10, rand(-12, 12), rand(120, 180), rand(3, 5), rand(2.6, 3), pick(PALETTE.GLITTER));
    if (!p) return;
    p.swayX = rand(5, 10);
    p.swayHz = rand(1, 1.6);
    p.spin = rand(-5, 5);
    p.twinkle = true;
  };

  private updateParticles(dtSec: number): void {
    let i = 0;
    while (i < this.liveCount) {
      const p = this.pool[i];
      p.age += dtSec;
      if (p.age >= p.life || p.y > STAGE.KILL_Y) {
        this.removeAt(i);
        continue;
      }
      if (p.drag > 0) {
        const damp = Math.max(0, 1 - p.drag * dtSec);
        p.vx *= damp;
        p.vy *= damp;
      }
      p.vy += p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.rot += p.spin * dtSec;
      i += 1;
    }
  }

  /** Swap-remove: the last live particle takes this slot, the dead one parks at the end of the pool. */
  private removeAt(index: number): void {
    const last = this.liveCount - 1;
    const dead = this.pool[index];
    this.pool[index] = this.pool[last];
    this.pool[last] = dead;
    this.liveCount = last;
  }

  private drawParticles(ctx: CanvasRenderingContext2D, nowMs: number): void {
    for (let i = 0; i < this.liveCount; i += 1) {
      const p = this.pool[i];
      const alpha = resolveParticleAlpha(p);
      if (alpha <= 0.01) continue;
      const swayAngle = p.age * p.swayHz * TAU + p.phase;
      const x = p.x + (p.swayX > 0 ? Math.sin(swayAngle) * p.swayX : 0);
      const y = p.y + (p.swayY > 0 ? Math.cos(swayAngle) * p.swayY : 0);
      const scale = p.size * resolveBeatBounce(p, nowMs);
      const flip = p.flipHz > 0 ? Math.cos(p.age * p.flipHz * TAU + p.phase) : 1;
      const cos = Math.cos(p.rot) * scale;
      const sin = Math.sin(p.rot) * scale;
      // Rotation + uniform scale, with the local y axis squashed by `flip` for the flutter
      ctx.setTransform(cos, sin, -sin * flip, cos * flip, x, y);
      ctx.globalAlpha = alpha;
      drawShape(ctx, p);
    }
  }

  private drawSceneLights(ctx: CanvasRenderingContext2D, nowMs: number): void {
    for (let i = 0; i < this.scenes.length; i += 1) {
      const scene = this.scenes[i];
      const elapsed = nowMs - scene.startedAt;
      const envelope = resolveEnvelope(elapsed, scene.emitMs);
      if (envelope <= 0) continue;
      if (scene.kind === 'hay_hay') this.drawBeatFramePulse(ctx, scene, elapsed, envelope);
      if (scene.kind === 'super_spin') this.drawSpotlights(ctx, elapsed, envelope);
    }
  }

  /** Hây Hây: the stage frame flashes softly on every beat, cycling pastel colors. */
  private drawBeatFramePulse(ctx: CanvasRenderingContext2D, scene: Scene, elapsedMs: number, envelope: number): void {
    const beatIndex = Math.floor(elapsedMs / scene.beatMs);
    const beatT = (elapsedMs % scene.beatMs) / scene.beatMs;
    const pulse = Math.max(0, 1 - beatT * 2.5);
    if (pulse <= 0) return;
    const F = FRAME_PULSE;
    const canvas = this.canvas;
    if (!canvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = F.ALPHA * pulse * envelope;
    ctx.lineWidth = F.LINE_W;
    ctx.strokeStyle = PALETTE.FRAME_PULSE[beatIndex % PALETTE.FRAME_PULSE.length];
    roundedRectPath(ctx, F.INSET, F.INSET, canvas.width - F.INSET * 2, canvas.height - F.INSET * 2, F.RADIUS);
    ctx.stroke();
  }

  /** Vũ Đạo Idol: two pastel spotlights sweep down from the top-left and top-right corners. */
  private drawSpotlights(ctx: CanvasRenderingContext2D, elapsedMs: number, envelope: number): void {
    const gradients = this.spotlightGradients;
    if (!gradients) return;
    const S = SPOTLIGHT;
    const swing = Math.sin((elapsedMs / 1000) * S.SWING_HZ * TAU) * S.SWING_RAD;
    ctx.globalAlpha = S.ALPHA * envelope;
    for (let side = 0; side < 2; side += 1) {
      const angle = side === 0 ? -S.BASE_ANGLE_RAD - swing : S.BASE_ANGLE_RAD + swing;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.setTransform(cos, sin, -sin, cos, side === 0 ? S.LEFT_X : S.RIGHT_X, S.ORIGIN_Y);
      ctx.beginPath();
      ctx.moveTo(-S.TOP_HALF_W, 0);
      ctx.lineTo(S.TOP_HALF_W, 0);
      ctx.lineTo(S.BOTTOM_HALF_W, S.LENGTH);
      ctx.lineTo(-S.BOTTOM_HALF_W, S.LENGTH);
      ctx.closePath();
      ctx.fillStyle = gradients[side];
      ctx.fill();
    }
  }

  /** Built once per canvas, in the cone's local space, so the sweeping lights allocate nothing per frame. */
  private createSpotlightGradients(ctx: CanvasRenderingContext2D): [CanvasGradient, CanvasGradient] {
    const make = (rgb: string): CanvasGradient => {
      const g = ctx.createLinearGradient(0, 0, 0, SPOTLIGHT.LENGTH);
      g.addColorStop(0, `rgba(${rgb}, 0.95)`);
      g.addColorStop(0.55, `rgba(${rgb}, 0.35)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      return g;
    };
    return [make('255, 196, 221'), make('214, 196, 255')];
  }
}

export const giftOverlayVfx = new GiftOverlayVfx();
