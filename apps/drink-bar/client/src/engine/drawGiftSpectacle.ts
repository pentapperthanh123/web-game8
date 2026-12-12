import {
  GIFT_SHOW_EFFECT_RULES,
  GIFT_SPECTACLE_LADDER,
  GIFT_SPECTACLE_RULES,
  STAGE_METRICS,
} from '@shared/config';
import { resolveSpectacleHitMs } from '@shared/giftStingers';
import type { GiftFlashEvent, GiftSpectacle } from '@shared/types';

/** Big-gift show layers: golden embers/aura/star-night behind the barista, confetti in front (party ranks only). */
const SPECTACLE_FX = {
  EMBER_COUNT: 18,
  EMBER_COLOR: '#FFE694',
  EMBER_RISE_PX_PER_SEC: 46,
  OWNER_AURA_RANK: 3,
  OWNER_AURA_X: 360,
  OWNER_AURA_Y: 468,
  OWNER_AURA_R: 132,
  CONFETTI_COUNT: 46,
  CONFETTI_COLORS: ['#FFD24A', '#FF7EB6', '#70D6FF', '#A8E06C', '#FFFFFF'],
  CONFETTI_FALL_PX_PER_SEC: 165,
  CONFETTI_SWAY_PX: 30,
  CONFETTI_W: 9,
  CONFETTI_H: 5,
  /** Star night (rank 4+): twinkling stars and layered fireworks over the upper stage (no dark veil). */
  STAR_RANK: 4,
  STAR_COUNT: 48,
  STAR_COLOR: '#FFF6C8',
  STAR_AREA_H_SHARE: 0.44,
  STAR_TWINKLE_HZ: 1.6,
  STAR_MAX_R: 2.8,
  FIREWORK_INTERVAL_SEC: 1.05,
  FIREWORK_LIFE_SEC: 1.35,
  FIREWORK_SPARKS: 20,
  FIREWORK_RADIUS_PX: 84,
  FIREWORK_COLORS: ['#FFD24A', '#FF7EB6', '#70D6FF', '#C9A7F5'],
  /** Micro-flash centered behind the counter on every gift arrival (1+ coins). */
  FLASH_CENTER_X: 360,
  FLASH_CENTER_Y: 488,
  FLASH_BASE_RADIUS: 185,
  FLASH_RING_MAX_R: 280,
  FLASH_SHAKE_MIN_RANK: 3,
  FLASH_SHAKE_DURATION_MS: 340,
  FLASH_SHAKE_MAX_PX: 5.5,
  FLASH_GOLD_MIN_RANK: 3,
  FLASH_RGB_GOLD: '255, 224, 130',
  FLASH_RGB_PINK: '255, 190, 214',
  FLASH_STROKE_GOLD: '#FFD24A',
  FLASH_STROKE_PINK: '#FF8FB8',
} as const;

// Per-piece random traits generated once, so the per-frame code allocates nothing.
const CONFETTI_FIELDS = 4; // x, phase, speed, spin
const CONFETTI_SEEDS = new Float32Array(SPECTACLE_FX.CONFETTI_COUNT * CONFETTI_FIELDS);
for (let i = 0; i < CONFETTI_SEEDS.length; i += 1) {
  const h = Math.sin(i * 91.7 + 13.3) * 43758.5453;
  CONFETTI_SEEDS[i] = h - Math.floor(h);
}

// Star positions (x, y share of the star area, size, twinkle phase), generated once.
const STAR_FIELDS = 4;
const STAR_SEEDS = new Float32Array(SPECTACLE_FX.STAR_COUNT * STAR_FIELDS);
for (let i = 0; i < STAR_SEEDS.length; i += 1) {
  const h = Math.sin(i * 57.31 + 4.7) * 24634.6345;
  STAR_SEEDS[i] = h - Math.floor(h);
}

// Golden rising embers for Golden Hour and above.
const EMBER_FIELDS = 3; // x, phase, radius
const EMBER_SEEDS = new Float32Array(SPECTACLE_FX.EMBER_COUNT * EMBER_FIELDS);
for (let i = 0; i < EMBER_SEEDS.length; i += 1) {
  const h = Math.sin(i * 41.13 + 7.9) * 31947.213;
  EMBER_SEEDS[i] = h - Math.floor(h);
}

/** Stable 0..1 pseudo-random value for firework slot `slot` and field `field` (no allocation, no state). */
function slotRandom(slot: number, field: number): number {
  const h = Math.sin(slot * 12.9898 + field * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

function resolveSpectacleRank(spectacle: GiftSpectacle): number {
  for (let i = 0; i < GIFT_SPECTACLE_LADDER.length; i += 1) {
    if (GIFT_SPECTACLE_LADDER[i].kind === spectacle.kind) return i + 1;
  }
  return 0;
}

/**
 * 0..1 visibility of the show; 0 when not running. It fades in from its sting's hit (so the light lands on the
 * impact) and out before it ends.
 */
export function resolveSpectacleAlpha(spectacle: GiftSpectacle | null | undefined, now: number): number {
  if (!spectacle) return 0;
  const remainingMs =
    spectacle.pausedRemainingMs !== undefined ? spectacle.pausedRemainingMs : spectacle.until - now;
  if (remainingMs <= 0) return 0;
  const visibleFrom = spectacle.startedAt + resolveSpectacleHitMs(spectacle.kind);
  if (now < visibleFrom) return 0;
  const fade = GIFT_SPECTACLE_RULES.FADE_MS;
  return Math.min(1, (now - visibleFrom) / fade, remainingMs / fade);
}

/** Crown, gold apron and confetti belong to the party ranks (shop party, honorary owner). */
export function isPartySpectacleActive(spectacle: GiftSpectacle | null | undefined, now: number): boolean {
  if (!spectacle || resolveSpectacleAlpha(spectacle, now) <= 0) return false;
  return resolveSpectacleRank(spectacle) >= GIFT_SPECTACLE_RULES.PARTY_MIN_RANK;
}

/** Stage backdrop effects behind the barista (embers, owner halo, star night — no top-down light rays). */
export function drawGiftSpectacleBackdrop(
  ctx: CanvasRenderingContext2D,
  spectacle: GiftSpectacle | null | undefined,
  now: number,
  elapsedSec: number
): void {
  const alpha = resolveSpectacleAlpha(spectacle, now);
  if (alpha <= 0 || !spectacle) return;
  const F = SPECTACLE_FX;
  const rank = resolveSpectacleRank(spectacle);
  drawGoldenEmbers(ctx, alpha, elapsedSec);
  if (rank >= F.OWNER_AURA_RANK) drawOwnerCrownAura(ctx, alpha, elapsedSec);
  if (rank >= F.STAR_RANK) drawStarNight(ctx, alpha, elapsedSec);
}

/** Gentle golden particles rising through the shop air during any show. */
function drawGoldenEmbers(ctx: CanvasRenderingContext2D, alpha: number, elapsedSec: number): void {
  const F = SPECTACLE_FX;
  const spanY = STAGE_METRICS.GUESTS_BOTTOM_Y - 120;
  ctx.save();
  ctx.fillStyle = F.EMBER_COLOR;
  for (let i = 0; i < F.EMBER_COUNT; i += 1) {
    const base = i * EMBER_FIELDS;
    const x =
      EMBER_SEEDS[base] * STAGE_METRICS.WIDTH +
      Math.sin(elapsedSec * 1.4 + EMBER_SEEDS[base + 1] * 6.28) * 14;
    const travel = (elapsedSec * F.EMBER_RISE_PX_PER_SEC + EMBER_SEEDS[base + 1] * spanY) % spanY;
    const y = STAGE_METRICS.GUESTS_BOTTOM_Y - travel;
    const pulse = 0.45 + 0.55 * Math.sin(elapsedSec * 3.1 + i);
    ctx.globalAlpha = alpha * 0.55 * pulse;
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + EMBER_SEEDS[base + 2] * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Royal golden halo behind the barista while an Honorary Owner / Star Night / Legend show runs. */
function drawOwnerCrownAura(ctx: CanvasRenderingContext2D, alpha: number, elapsedSec: number): void {
  const F = SPECTACLE_FX;
  const pulse = 0.85 + 0.15 * Math.sin(elapsedSec * 2.8);
  ctx.save();
  const grad = ctx.createRadialGradient(
    F.OWNER_AURA_X,
    F.OWNER_AURA_Y,
    24,
    F.OWNER_AURA_X,
    F.OWNER_AURA_Y,
    F.OWNER_AURA_R * pulse
  );
  grad.addColorStop(0, 'rgba(255, 224, 120, 0.36)');
  grad.addColorStop(0.55, 'rgba(247, 190, 72, 0.16)');
  grad.addColorStop(1, 'rgba(247, 190, 72, 0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(F.OWNER_AURA_X, F.OWNER_AURA_Y, F.OWNER_AURA_R * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Subtle stage camera kick for medium/large gifts (10+ coins), decaying cleanly over 340ms. */
export function resolveGiftShakeOffset(
  lastGiftEvent: GiftFlashEvent | null | undefined,
  now: number
): { dx: number; dy: number } {
  if (!lastGiftEvent || lastGiftEvent.rewardRank < SPECTACLE_FX.FLASH_SHAKE_MIN_RANK) {
    return { dx: 0, dy: 0 };
  }
  const age = now - lastGiftEvent.fxAt;
  if (age < 0 || age >= SPECTACLE_FX.FLASH_SHAKE_DURATION_MS) return { dx: 0, dy: 0 };
  const decay = 1 - age / SPECTACLE_FX.FLASH_SHAKE_DURATION_MS;
  const amp =
    Math.min(SPECTACLE_FX.FLASH_SHAKE_MAX_PX, 2.2 + (lastGiftEvent.rewardRank - 2) * 0.85) *
    decay *
    decay;
  return {
    dx: Math.sin(age * 0.09) * amp * 0.6,
    dy: Math.cos(age * 0.13) * amp,
  };
}

/** Micro-flash spotlight & expanding ring on every gift arrival (even 1-coin gifts). */
export function drawGiftArrivalFlash(
  ctx: CanvasRenderingContext2D,
  lastGiftEvent: GiftFlashEvent | null | undefined,
  now: number
): void {
  if (!lastGiftEvent) return;
  const age = now - lastGiftEvent.fxAt;
  if (age < 0 || age >= GIFT_SHOW_EFFECT_RULES.FLASH_DURATION_MS) return;
  const F = SPECTACLE_FX;
  const t = age / GIFT_SHOW_EFFECT_RULES.FLASH_DURATION_MS;
  const rankBoost = Math.min(1.6, 0.85 + lastGiftEvent.rewardRank * 0.14);
  const fade = (1 - t) * (1 - t);

  ctx.save();
  const radius = F.FLASH_BASE_RADIUS * rankBoost * (0.75 + 0.45 * t);
  const grad = ctx.createRadialGradient(
    F.FLASH_CENTER_X,
    F.FLASH_CENTER_Y,
    12,
    F.FLASH_CENTER_X,
    F.FLASH_CENTER_Y,
    radius
  );
  const isGoldFlash = lastGiftEvent.rewardRank >= F.FLASH_GOLD_MIN_RANK;
  const flashRgb = isGoldFlash ? F.FLASH_RGB_GOLD : F.FLASH_RGB_PINK;
  grad.addColorStop(0, `rgba(${flashRgb}, ${(0.42 * fade).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${flashRgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(F.FLASH_CENTER_X, F.FLASH_CENTER_Y, radius, 0, Math.PI * 2);
  ctx.fill();

  const ringR = 32 + F.FLASH_RING_MAX_R * rankBoost * (1 - (1 - t) * (1 - t));
  ctx.globalAlpha = 0.65 * fade;
  ctx.strokeStyle = isGoldFlash ? F.FLASH_STROKE_GOLD : F.FLASH_STROKE_PINK;
  ctx.lineWidth = 3 + (1 - t) * 3;
  ctx.beginPath();
  ctx.arc(F.FLASH_CENTER_X, F.FLASH_CENTER_Y, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Twinkling stars and soft fireworks over the upper stage (keeps the cafe wall and boards bright). */
function drawStarNight(ctx: CanvasRenderingContext2D, alpha: number, elapsedSec: number): void {
  const F = SPECTACLE_FX;
  const areaH = STAGE_METRICS.HEIGHT * F.STAR_AREA_H_SHARE;
  ctx.save();

  ctx.fillStyle = F.STAR_COLOR;
  for (let i = 0; i < F.STAR_COUNT; i += 1) {
    const base = i * STAR_FIELDS;
    const twinkle = 0.5 + 0.5 * Math.sin(elapsedSec * Math.PI * 2 * F.STAR_TWINKLE_HZ + STAR_SEEDS[base + 3] * 6.28);
    ctx.globalAlpha = alpha * (0.35 + 0.65 * twinkle);
    ctx.beginPath();
    ctx.arc(
      STAR_SEEDS[base] * STAGE_METRICS.WIDTH,
      STAR_SEEDS[base + 1] * areaH,
      0.8 + STAR_SEEDS[base + 2] * F.STAR_MAX_R,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Two fireworks per slot window at higher cadence so Star Night / Legend feel celebratory
  const slotNow = Math.floor(elapsedSec / F.FIREWORK_INTERVAL_SEC);
  for (let slot = slotNow - 2; slot <= slotNow; slot += 1) {
    const age = elapsedSec - slot * F.FIREWORK_INTERVAL_SEC;
    if (age < 0 || age >= F.FIREWORK_LIFE_SEC) continue;
    const t = age / F.FIREWORK_LIFE_SEC;
    const cx = (0.14 + 0.72 * slotRandom(slot, 1)) * STAGE_METRICS.WIDTH;
    const cy = (0.22 + 0.52 * slotRandom(slot, 2)) * areaH;
    const radius = F.FIREWORK_RADIUS_PX * (1 - (1 - t) * (1 - t));
    ctx.globalAlpha = alpha * (1 - t);
    ctx.fillStyle = F.FIREWORK_COLORS[Math.abs(slot) & 3];
    for (let k = 0; k < F.FIREWORK_SPARKS; k += 1) {
      const a = (Math.PI * 2 * k) / F.FIREWORK_SPARKS;
      const sx = cx + Math.cos(a) * radius;
      const sy = cy + Math.sin(a) * radius + t * t * 20;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4 * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.fill();
      if (k % 2 === 0) {
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * radius * 0.62, cy + Math.sin(a) * radius * 0.62 + t * t * 12, 1.5 * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Falling confetti in front of everything, party ranks only. */
export function drawGiftSpectacleConfetti(
  ctx: CanvasRenderingContext2D,
  spectacle: GiftSpectacle | null | undefined,
  now: number,
  elapsedSec: number
): void {
  if (!isPartySpectacleActive(spectacle, now)) return;
  const alpha = resolveSpectacleAlpha(spectacle, now);
  const F = SPECTACLE_FX;
  const span = STAGE_METRICS.HEIGHT + 80;

  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < F.CONFETTI_COUNT; i += 1) {
    const base = i * CONFETTI_FIELDS;
    const seedX = CONFETTI_SEEDS[base];
    const phase = CONFETTI_SEEDS[base + 1];
    const speed = 0.7 + CONFETTI_SEEDS[base + 2] * 0.6;
    const spin = (CONFETTI_SEEDS[base + 3] - 0.5) * 8;
    const fall = (elapsedSec * F.CONFETTI_FALL_PX_PER_SEC * speed + phase * span) % span;
    const x = seedX * STAGE_METRICS.WIDTH + Math.sin(elapsedSec * 1.3 + phase * 9) * F.CONFETTI_SWAY_PX;
    const y = fall - 60;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(elapsedSec * spin);
    // Squash on one axis so each piece flutters as it turns
    ctx.scale(1, Math.cos(elapsedSec * (3 + speed * 2) + phase * 6));
    ctx.fillStyle = F.CONFETTI_COLORS[i % F.CONFETTI_COLORS.length];
    ctx.fillRect(-F.CONFETTI_W * 0.5, -F.CONFETTI_H * 0.5, F.CONFETTI_W, F.CONFETTI_H);
    ctx.restore();
  }
  ctx.restore();
}
