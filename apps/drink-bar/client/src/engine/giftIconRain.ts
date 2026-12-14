import { GIFT_SHOW_EFFECT_RULES, STAGE_METRICS } from '@shared/config';
import type { GiftFlashEvent } from '@shared/types';
import GIFT_DOUGHNUT from '@shared/assets/gifts/doughnut.webp';
import GIFT_DRIP_BREWING from '@shared/assets/gifts/drip-brewing.webp';
import GIFT_FINGER_HEART from '@shared/assets/gifts/finger-heart.webp';
import GIFT_GG from '@shared/assets/gifts/gg.webp';
import GIFT_HAND_HEARTS from '@shared/assets/gifts/hand-hearts.webp';
import GIFT_HEART_ME from '@shared/assets/gifts/heart-me.webp';
import GIFT_ICE_CREAM_CONE from '@shared/assets/gifts/ice-cream-cone.webp';
import GIFT_LITTLE_CROWN from '@shared/assets/gifts/little-crown.webp';
import GIFT_OKAY from '@shared/assets/gifts/okay.webp';
import GIFT_PEACH from '@shared/assets/gifts/peach.webp';
import GIFT_PERFUME from '@shared/assets/gifts/perfume.webp';
import GIFT_ROSA from '@shared/assets/gifts/rosa.webp';
import GIFT_ROSE from '@shared/assets/gifts/rose.webp';
import GIFT_THUMBS_UP from '@shared/assets/gifts/thumbs-up.webp';
import GIFT_TIKTOK from '@shared/assets/gifts/tiktok.webp';
import GIFT_WHISTLE from '@shared/assets/gifts/whistle.webp';

const GIFT_RAIN_STYLE = {
  BASE_SIZE_PX: 26,
  FALL_PX_PER_SEC: 270,
  SWAY_PX: 22,
  FADE_OUT_SHARE: 0.25,
  START_Y: -32,
  MAX_Y: STAGE_METRICS.SAFE_CHAT_START_Y - 12,
  MAX_SPIN_RAD: 0.45,
} as const;

const GIFT_ASSET_BY_KEY: Readonly<Record<string, string>> = {
  rose: GIFT_ROSE,
  'hoa hong': GIFT_ROSE,
  tiktok: GIFT_TIKTOK,
  'heart me': GIFT_HEART_ME,
  whistle: GIFT_WHISTLE,
  coi: GIFT_WHISTLE,
  gg: GIFT_GG,
  'ice cream cone': GIFT_ICE_CREAM_CONE,
  'kem oc que': GIFT_ICE_CREAM_CONE,
  'finger heart': GIFT_FINGER_HEART,
  'ban tim': GIFT_FINGER_HEART,
  'drip brewing': GIFT_DRIP_BREWING,
  'ca phe phin': GIFT_DRIP_BREWING,
  rosa: GIFT_ROSA,
  doughnut: GIFT_DOUGHNUT,
  'little crown': GIFT_LITTLE_CROWN,
  'hand hearts': GIFT_HAND_HEARTS,
  'hoa rosa': GIFT_ROSA,
  perfume: GIFT_PERFUME,
  'nuoc hoa': GIFT_PERFUME,
  peach: GIFT_PEACH,
  'qua dao': GIFT_PEACH,
  okay: GIFT_OKAY,
  ok: GIFT_OKAY,
  'thumbs up': GIFT_THUMBS_UP,
  like: GIFT_THUMBS_UP,
};

const imageCache = new Map<string, HTMLImageElement>();

// Pre-computed drop seeds (xRatio, delayShare, speedScale, spinSign, sizeScale) — zero per-frame allocation.
const DROP_FIELDS = 5;
const DROP_SEEDS = new Float32Array(GIFT_SHOW_EFFECT_RULES.ICON_RAIN_MAX_COUNT * DROP_FIELDS);
for (let i = 0; i < DROP_SEEDS.length; i += 1) {
  const h = Math.sin(i * 73.19 + 19.7) * 43758.5453;
  DROP_SEEDS[i] = h - Math.floor(h);
}

function normalizeGiftKey(name: string): string {
  return name
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Bundled icon of a TikTok gift; an unknown gift gets the icon of a gift of a similar rank. */
export function resolveGiftAssetUrl(giftName: string, rewardRank: number): string {
  const key = normalizeGiftKey(giftName);
  const direct = GIFT_ASSET_BY_KEY[key];
  if (direct) return direct;
  if (rewardRank >= 7) return GIFT_HAND_HEARTS;
  if (rewardRank >= 6) return GIFT_LITTLE_CROWN;
  if (rewardRank >= 5) return GIFT_DOUGHNUT;
  if (rewardRank >= 4) return GIFT_PERFUME;
  if (rewardRank >= 3) return GIFT_WHISTLE;
  if (rewardRank >= 2) return GIFT_FINGER_HEART;
  return GIFT_HEART_ME;
}

function getOrLoadGiftImage(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    imageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Falling shower of the actual TikTok gift icon (rose, ice cream, finger heart...) on gift arrival. */
export function drawGiftIconRain(
  ctx: CanvasRenderingContext2D,
  lastGiftEvent: GiftFlashEvent | null | undefined,
  now: number
): void {
  if (!lastGiftEvent) return;
  const ageMs = now - lastGiftEvent.fxAt;
  if (ageMs < 0 || ageMs >= GIFT_SHOW_EFFECT_RULES.ICON_RAIN_DURATION_MS) return;

  const img = getOrLoadGiftImage(resolveGiftAssetUrl(lastGiftEvent.giftName, lastGiftEvent.rewardRank));
  if (!img) return;

  const count = Math.min(
    GIFT_SHOW_EFFECT_RULES.ICON_RAIN_MAX_COUNT,
    GIFT_SHOW_EFFECT_RULES.ICON_RAIN_BASE_COUNT +
      (Math.max(1, lastGiftEvent.rewardRank) - 1) * GIFT_SHOW_EFFECT_RULES.ICON_RAIN_PER_RANK
  );
  const totalSec = GIFT_SHOW_EFFECT_RULES.ICON_RAIN_DURATION_MS / 1000;
  const ageSec = ageMs / 1000;
  const progress = ageMs / GIFT_SHOW_EFFECT_RULES.ICON_RAIN_DURATION_MS;
  const fadeOut =
    progress > 1 - GIFT_RAIN_STYLE.FADE_OUT_SHARE
      ? (1 - progress) / GIFT_RAIN_STYLE.FADE_OUT_SHARE
      : 1;

  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const base = i * DROP_FIELDS;
    const xRatio = DROP_SEEDS[base];
    const delaySec = DROP_SEEDS[base + 1] * (totalSec * 0.42);
    const dropAge = ageSec - delaySec;
    if (dropAge <= 0) continue;

    const speed = GIFT_RAIN_STYLE.FALL_PX_PER_SEC * (0.78 + DROP_SEEDS[base + 2] * 0.48);
    const y = GIFT_RAIN_STYLE.START_Y + dropAge * speed;
    if (y > GIFT_RAIN_STYLE.MAX_Y) continue;

    const x =
      (0.06 + xRatio * 0.88) * STAGE_METRICS.WIDTH +
      Math.sin(dropAge * 3.4 + i) * GIFT_RAIN_STYLE.SWAY_PX;
    const size = GIFT_RAIN_STYLE.BASE_SIZE_PX * (0.8 + DROP_SEEDS[base + 4] * 0.45);
    const spin = (DROP_SEEDS[base + 3] - 0.5) * 2 * GIFT_RAIN_STYLE.MAX_SPIN_RAD * Math.sin(dropAge * 2.5 + i);
    const yFade = y > GIFT_RAIN_STYLE.MAX_Y - 70 ? (GIFT_RAIN_STYLE.MAX_Y - y) / 70 : 1;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut * yFade * 0.92));
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
    ctx.restore();
  }
  ctx.restore();
}
