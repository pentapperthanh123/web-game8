import { DRINK_BAR_PALETTE, LANG_LA_DANCE } from '@shared/config';
import type { DanceMotion } from '../../engine/danceChoreography';

/*
 * Ảo thuật Ninja (style `lang_la`) stage effects: the leaf storm (merged from the old engine/drawLangLaLeaves),
 * the green stage wash, chakra rings on the shadow-clone seal, speed lines of the ninja run and the smoke poof.
 */

/** Leaves behind the barista are drawn before the body, leaves in front after it. */
export type LeafStormLayer = 'back' | 'front';

/**
 * Ninja leaf storm, by dance phase:
 * - hand seals: a leaf whirlwind spiralling up around the barista (funnel widening as it rises) with wind wisps;
 * - shadow-clone seal: the whirlwind tightens and spins faster until the poof;
 * - ninja run: leaves blown back past the runner;
 * - poof: leaves burst out of the smoke, then drift down gently to the end.
 */
const LEAF_STORM = {
  COUNT: 18,
  /** [top side, underside] colors; the underside shows while a leaf flips over. Mostly greens, a few yellow. */
  COLORS: [
    ['#5DBB63', '#B5E3A6'],
    ['#7BD389', '#CDEFC2'],
    ['#3FA34D', '#9AD394'],
    ['#A8E06C', '#E0F4BC'],
    ['#E8C547', '#F7E6A2'],
  ],
  SIZE_MIN_PX: 8,
  SIZE_RANGE_PX: 5,
  /** Thinnest a flipping leaf gets (share of its width), so it never vanishes edge-on. */
  MIN_FLIP_SCALE: 0.18,
  FLUTTER_RAD: 0.5,
  /** Front leaves crossing the face fade to this alpha so the expression stays readable. */
  FACE_ALPHA: 0.3,
  /** Face box around the body center: half width, and top / bottom offsets from `cy`. */
  FACE_HALF_WIDTH: 46,
  FACE_TOP_DY: -86,
  FACE_BOTTOM_DY: -16,
  // Whirlwind (relative to the body center `cy`)
  FUNNEL_BOTTOM_DY: 66,
  FUNNEL_HEIGHT_PX: 214,
  FUNNEL_RX_BOTTOM: 62,
  FUNNEL_RX_TOP: 126,
  /** Vertical radius of the orbit as a share of the horizontal one (camera looks slightly down). */
  FUNNEL_RY_SHARE: 0.26,
  SPIN_RAD_PER_SEC: 2.3,
  RISE_PER_SEC: 0.34,
  WISP_COUNT: 3,
  WISP_HALF_ARC_RAD: 0.55,
  WISP_ALPHA: 0.55,
  /** Soft green so the wind reads on the pale pink wall. */
  WISP_COLOR: '#8CCB7E',
  // Shadow-clone seal
  SEAL_TIGHTEN: 0.45,
  SEAL_EXTRA_TURN_RAD: 7,
  /** Share of the seal over which the whirlwind fades back in after the run. */
  SEAL_FADE_IN_SHARE: 0.25,
  // Ninja run
  RUN_PER_SEC: 1.1,
  RUN_START_DX: 160,
  RUN_SPAN_PX: 340,
  RUN_LANE_TOP_DY: -110,
  RUN_LANE_SPAN_PX: 200,
  // Poof burst, then falling leaves
  BURST_SEC: 0.8,
  BURST_REACH_PX: 190,
  BURST_DROP_PX: 34,
  FALL_PER_SEC: 0.3,
  FALL_TOP_DY: -200,
  FALL_SPAN_PX: 300,
  FALL_SPREAD_PX: 190,
  FALL_SWAY_PX: 22,
  FALL_FADE_IN_SEC: 0.6,
} as const;

const TAU = Math.PI * 2;
const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;
const LEAF_HIGHLIGHT = 'rgba(255, 255, 255, 0.3)';
const LEAF_VEIN = 'rgba(59, 40, 32, 0.4)';

// Per-leaf random traits, generated once (deterministic) so the per-frame code allocates nothing.
const SEED_PHASE = 0;
const SEED_SPEED = 1;
const SEED_SIZE = 2;
const SEED_TUMBLE = 3;
const SEED_FLUTTER = 4;
const SEED_COLOR = 5;
const SEED_LANE = 6;
const SEED_FIELDS = 7;
const LEAF_SEEDS = new Float32Array(LEAF_STORM.COUNT * SEED_FIELDS);
for (let i = 0; i < LEAF_STORM.COUNT; i += 1) {
  for (let k = 0; k < SEED_FIELDS; k += 1) {
    const h = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    LEAF_SEEDS[i * SEED_FIELDS + k] = h - Math.floor(h);
  }
}

function seed(i: number, field: number): number {
  return LEAF_SEEDS[i * SEED_FIELDS + field];
}

function fract(v: number): number {
  return v - Math.floor(v);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Alpha multiplier for a front leaf at (x, y): faded while it crosses the barista's face. */
function faceFade(x: number, y: number, cx: number, cy: number): number {
  const S = LEAF_STORM;
  const isOnFace = Math.abs(x - cx) < S.FACE_HALF_WIDTH && y > cy + S.FACE_TOP_DY && y < cy + S.FACE_BOTTOM_DY;
  return isOnFace ? S.FACE_ALPHA : 1;
}

/** Fade in at the start and out at the end of a 0..1 life. */
function lifeFade(life: number, inRate: number, outRate: number): number {
  return Math.min(1, life * inRate, (1 - life) * outRate);
}

/**
 * Pointed leaf with a stem, a center vein and a lighter top half. `flip` (-1..1) squashes it across its
 * width like a leaf turning over; below 0 its paler underside shows.
 */
function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  size: number,
  flip: number,
  colorIndex: number,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const colors = LEAF_STORM.COLORS[colorIndex];
  const isUnderside = flip < 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, Math.max(LEAF_STORM.MIN_FLIP_SCALE, Math.abs(flip)));

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-size * 0.95, 0);
  ctx.lineTo(-size * 1.45, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.quadraticCurveTo(-size * 0.1, -size * 0.95, size, 0);
  ctx.quadraticCurveTo(-size * 0.1, size * 0.95, -size, 0);
  ctx.closePath();
  ctx.fillStyle = isUnderside ? colors[1] : colors[0];
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();

  if (!isUnderside) {
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.quadraticCurveTo(-size * 0.1, -size * 0.95, size, 0);
    ctx.closePath();
    ctx.fillStyle = LEAF_HIGHLIGHT;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(-size * 0.8, 0);
  ctx.lineTo(size * 0.75, 0);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = LEAF_VEIN;
  ctx.stroke();
  ctx.restore();
}

function leafSize(i: number): number {
  return LEAF_STORM.SIZE_MIN_PX + seed(i, SEED_SIZE) * LEAF_STORM.SIZE_RANGE_PX;
}

function leafColorIndex(i: number): number {
  return Math.floor(seed(i, SEED_COLOR) * LEAF_STORM.COLORS.length) % LEAF_STORM.COLORS.length;
}

function leafFlip(i: number, elapsedSec: number): number {
  const tumbleRate = 1.6 + seed(i, SEED_TUMBLE) * 2.6;
  return Math.cos(elapsedSec * tumbleRate + seed(i, SEED_PHASE) * TAU);
}

function leafFlutter(i: number, elapsedSec: number): number {
  const flutterRate = 2 + seed(i, SEED_FLUTTER) * 3;
  return Math.sin(elapsedSec * flutterRate + seed(i, SEED_PHASE) * 9) * LEAF_STORM.FLUTTER_RAD;
}

/** Faint white wind streaks sweeping across the front of the whirlwind. */
function drawWindWisps(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  elapsedSec: number,
  tighten: number,
  alpha: number
): void {
  const S = LEAF_STORM;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = S.WISP_COLOR;
  for (let w = 0; w < S.WISP_COUNT; w += 1) {
    const level = (w + 0.5) / S.WISP_COUNT;
    const rx = (S.FUNNEL_RX_BOTTOM + (S.FUNNEL_RX_TOP - S.FUNNEL_RX_BOTTOM) * level) * tighten;
    const ry = rx * S.FUNNEL_RY_SHARE;
    const yc = cy + S.FUNNEL_BOTTOM_DY - level * S.FUNNEL_HEIGHT_PX;
    // Sweep across the front half (angles 0..PI) in the leaves' direction of travel
    const u = fract(elapsedSec * 0.8 + w * 0.37);
    const mid = u * Math.PI;
    ctx.globalAlpha = alpha * S.WISP_ALPHA * Math.sin(u * Math.PI);
    ctx.lineWidth = 3 - w * 0.6;
    ctx.beginPath();
    ctx.ellipse(cx, yc, rx, ry, 0, mid - S.WISP_HALF_ARC_RAD, mid + S.WISP_HALF_ARC_RAD);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWhirlwind(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  elapsedSec: number,
  cx: number,
  cy: number,
  layer: LeafStormLayer
): void {
  const S = LEAF_STORM;
  const seal = dance.ninjaCloneSeal;
  const tighten = 1 - S.SEAL_TIGHTEN * seal;
  const extraTurn = seal * seal * S.SEAL_EXTRA_TURN_RAD;
  const fadeIn = seal > 0 ? clamp01(seal / S.SEAL_FADE_IN_SHARE) : 1;
  const baseAlpha = dance.blend * fadeIn;
  const isFront = layer === 'front';
  if (isFront) drawWindWisps(ctx, cx, cy, elapsedSec, tighten, baseAlpha);

  for (let i = 0; i < S.COUNT; i += 1) {
    const phase = seed(i, SEED_PHASE);
    const speed = 0.8 + seed(i, SEED_SPEED) * 0.45;
    const a = (i / S.COUNT + phase * 0.3) * TAU + elapsedSec * S.SPIN_RAD_PER_SEC * speed + extraTurn;
    const depth = Math.sin(a);
    if ((depth >= 0) !== isFront) continue;
    const life = fract(elapsedSec * S.RISE_PER_SEC * speed + seed(i, SEED_LANE));
    const rx = (S.FUNNEL_RX_BOTTOM + (S.FUNNEL_RX_TOP - S.FUNNEL_RX_BOTTOM) * life) * tighten;
    const ry = rx * S.FUNNEL_RY_SHARE;
    const x = cx + Math.cos(a) * rx;
    const y = cy + S.FUNNEL_BOTTOM_DY - life * S.FUNNEL_HEIGHT_PX + depth * ry;
    // Tangent of the orbit, so each leaf points where it flies
    const rot = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) + leafFlutter(i, elapsedSec);
    const depthScale = 0.85 + 0.2 * depth;
    const alpha = baseAlpha * lifeFade(life, 5, 4) * (0.7 + 0.3 * depth) * (isFront ? faceFade(x, y, cx, cy) : 1);
    drawLeaf(ctx, x, y, rot, leafSize(i) * depthScale, leafFlip(i, elapsedSec), leafColorIndex(i), alpha);
  }
}

function drawRunGust(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, elapsedSec: number, cx: number, cy: number): void {
  const S = LEAF_STORM;
  for (let i = 0; i < S.COUNT; i += 1) {
    const phase = seed(i, SEED_PHASE);
    const speed = 0.85 + seed(i, SEED_SPEED) * 0.4;
    const t = fract(elapsedSec * S.RUN_PER_SEC * speed + phase);
    const x = cx + S.RUN_START_DX - t * S.RUN_SPAN_PX;
    const y = cy + S.RUN_LANE_TOP_DY + seed(i, SEED_LANE) * S.RUN_LANE_SPAN_PX + Math.sin(t * 9 + i) * 10;
    const rot = t * 10 * (i % 2 === 0 ? 1 : -1) + phase * TAU;
    drawLeaf(ctx, x, y, rot, leafSize(i), leafFlip(i, elapsedSec * 1.6), leafColorIndex(i), dance.blend * lifeFade(t, 5, 5) * faceFade(x, y, cx, cy));
  }
}

function drawPoofAndFall(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, elapsedSec: number, cx: number, cy: number): void {
  const S = LEAF_STORM;
  const p3 = dance.ninjaPhase3Sec;
  const burst = clamp01(p3 / S.BURST_SEC);
  const fallIn = clamp01((p3 - S.BURST_SEC * 0.5) / S.FALL_FADE_IN_SEC);
  for (let i = 0; i < S.COUNT; i += 1) {
    const phase = seed(i, SEED_PHASE);
    const size = leafSize(i);
    const flip = leafFlip(i, elapsedSec);
    const color = leafColorIndex(i);
    if (burst < 1) {
      // Every leaf bursts out of the smoke, slowing down and dropping a little
      const angle = phase * TAU;
      const ease = 1 - (1 - burst) * (1 - burst) * (1 - burst);
      const reach = ease * S.BURST_REACH_PX * (0.6 + 0.4 * seed(i, SEED_LANE));
      const x = cx + Math.cos(angle) * reach;
      const y = cy - 20 + Math.sin(angle) * reach * 0.75 + burst * burst * S.BURST_DROP_PX;
      drawLeaf(ctx, x, y, angle + burst * 6, size, flip, color, dance.blend * (1 - burst));
    }
    // Then half of them keep drifting down, swaying side to side
    if (i % 2 === 1 || fallIn <= 0) continue;
    const speed = 0.8 + seed(i, SEED_SPEED) * 0.4;
    const life = fract(elapsedSec * S.FALL_PER_SEC * speed + phase);
    const sway = Math.sin(elapsedSec * 1.7 + phase * 6);
    const x = cx + (seed(i, SEED_LANE) - 0.5) * 2 * S.FALL_SPREAD_PX + sway * S.FALL_SWAY_PX;
    const y = cy + S.FALL_TOP_DY + life * S.FALL_SPAN_PX;
    drawLeaf(ctx, x, y, Math.PI / 2 + sway * 0.9, size, flip, color, dance.blend * fallIn * lifeFade(life, 5, 4) * 0.9 * faceFade(x, y, cx, cy));
  }
}

/** Draws one depth layer of the ninja leaf storm around the body center (`cx`, `cy`). */
export function drawNinjaLeafStorm(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  elapsedSec: number,
  cx: number,
  cy: number,
  layer: LeafStormLayer
): void {
  if (dance.ninjaPhase === 0 || dance.blend <= 0) return;
  ctx.save();
  if (dance.ninjaPhase === 1 || dance.ninjaCloneSeal > 0) {
    drawWhirlwind(ctx, dance, elapsedSec, cx, cy, layer);
  } else if (layer === 'front') {
    if (dance.ninjaPhase === 2) drawRunGust(ctx, dance, elapsedSec, cx, cy);
    else drawPoofAndFall(ctx, dance, elapsedSec, cx, cy);
  }
  ctx.restore();
}

/** Effects center on the body, this far below the head center. */
export const NINJA_FX_BODY_DY = 46;

const NINJA_FX = {
  SMOKE: '#F4F1EC',
  SMOKE_EDGE: 'rgba(59, 40, 32, 0.5)',
  SPEED_LINE: '#FFFFFF',
  /** Stage wash radius and its box around the head. */
  STAGE_LIGHT_HEAD_DY: 20,
  STAGE_LIGHT_INNER_R: 20,
  STAGE_LIGHT_OUTER_R: 230,
  STAGE_LIGHT_HALF_W: 240,
  STAGE_LIGHT_TOP_DY: -220,
  STAGE_LIGHT_H: 440,
} as const;

/** Soft warm-green stage wash behind the ninja dance (one gradient per frame, as before the split). */
export function drawNinjaStageLight(ctx: CanvasRenderingContext2D, cx: number, restHeadY: number, blend: number): void {
  const F = NINJA_FX;
  const cy = restHeadY + F.STAGE_LIGHT_HEAD_DY;
  const glow = ctx.createRadialGradient(cx, cy, F.STAGE_LIGHT_INNER_R, cx, cy, F.STAGE_LIGHT_OUTER_R);
  glow.addColorStop(0, `rgba(168, 224, 108, ${(LANG_LA_DANCE.STAGE_LIGHT_ALPHA * 1.6 * blend).toFixed(3)})`);
  glow.addColorStop(0.6, `rgba(255, 226, 122, ${(LANG_LA_DANCE.STAGE_LIGHT_ALPHA * 0.7 * blend).toFixed(3)})`);
  glow.addColorStop(1, 'rgba(255, 226, 122, 0)');
  ctx.save();
  ctx.fillStyle = glow;
  ctx.fillRect(cx - F.STAGE_LIGHT_HALF_W, restHeadY + F.STAGE_LIGHT_TOP_DY, F.STAGE_LIGHT_HALF_W * 2, F.STAGE_LIGHT_H);
  ctx.restore();
}

function drawChakraRings(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, cx: number, cy: number): void {
  const L = LANG_LA_DANCE;
  // Rings pulsing out from the seal, faster as the poof gets closer
  ctx.save();
  ctx.strokeStyle = L.CHAKRA_COLOR;
  for (let i = 0; i < L.CHAKRA_RING_COUNT; i += 1) {
    const t = (dance.ninjaCloneSeal * 2 + i / L.CHAKRA_RING_COUNT) % 1;
    ctx.globalAlpha = (1 - t) * 0.8 * dance.blend;
    ctx.lineWidth = 4 - t * 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 30 + t * 90, 24 + t * 70, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRunSpeedLines(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  elapsedSec: number,
  cx: number,
  cy: number
): void {
  const L = LANG_LA_DANCE;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = NINJA_FX.SPEED_LINE;
  for (let i = 0; i < L.SPEED_LINE_COUNT; i += 1) {
    const slide = (elapsedSec * 3.4 + i * 0.19) % 1;
    const y = cy - 70 + i * 28;
    const x0 = cx - 40 - slide * 120;
    ctx.globalAlpha = 0.85 * (1 - slide) * dance.blend;
    ctx.lineWidth = 3 + (i % 2);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 - 34 - (i % 3) * 14, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Chibi smoke poof of the phase-3 transformation, then the drifting puffs. */
function drawSmokePoof(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, cx: number, cy: number): void {
  const L = LANG_LA_DANCE;
  const smokeEnd = L.POOF_SEC + L.POOF_LINGER_SEC;
  if (dance.ninjaPhase3Sec >= smokeEnd) return;
  const grow = clamp01(dance.ninjaPhase3Sec / L.POOF_SEC);
  const fade = 1 - clamp01((dance.ninjaPhase3Sec - L.POOF_SEC) / L.POOF_LINGER_SEC);
  ctx.save();
  ctx.fillStyle = NINJA_FX.SMOKE;
  ctx.strokeStyle = NINJA_FX.SMOKE_EDGE;
  ctx.lineWidth = 2;
  ctx.globalAlpha = fade * dance.blend;
  for (let i = 0; i < L.SMOKE_PUFF_COUNT; i += 1) {
    const a = (i * TAU) / L.SMOKE_PUFF_COUNT;
    const reach = L.SMOKE_RADIUS_PX * (0.35 + grow * 0.65) + (1 - fade) * 24;
    const r = 18 + grow * 16 + (i % 3) * 5;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * reach, cy - 20 + Math.sin(a) * reach * 0.8, r, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  // Dense core that hides the outfit swap while the poof grows
  if (grow < 1) {
    ctx.beginPath();
    ctx.arc(cx, cy - 20, 40 + grow * 30, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Front layer by phase: the leaf storm, chakra rings on the clone seal, white speed lines streaming behind the
 * run, and the smoke poof (then drifting smoke) at the phase-3 transformation.
 */
export function drawNinjaFrontEffects(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  elapsedSec: number,
  cx: number,
  cy: number
): void {
  drawNinjaLeafStorm(ctx, dance, elapsedSec, cx, cy, 'front');
  if (dance.ninjaCloneSeal > 0) drawChakraRings(ctx, dance, cx, cy);
  if (dance.ninjaPhase === 2 && dance.ninjaCloneSeal === 0) drawRunSpeedLines(ctx, dance, elapsedSec, cx, cy);
  if (dance.ninjaPhase === 3) drawSmokePoof(ctx, dance, cx, cy);
}
