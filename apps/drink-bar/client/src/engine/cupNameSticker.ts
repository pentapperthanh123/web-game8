import { DRINK_BAR_PALETTE, NAME_STICKER } from '@shared/config';
import { sanitizeTtsNickname } from '@shared/i18n';
import type { ActiveDrink, Language } from '@shared/types';
import {
  CUP_HEIGHT,
  CUP_PICKUP_END_PROGRESS,
  CUP_TOP_Y,
  clamp01,
} from './brewEffects';
import { roundedRectPath } from './drawBarScene';

/**
 * Customer name sticker on the cup body (decorative, slap-in animation) and readable name pill
 * beneath the coaster while brewing. Strings are cached per order so zero strings allocate per frame.
 */

type StickerTier = 'NORMAL' | 'VIP' | 'SIGNATURE';

interface StickerStyleSpec {
  fill: string;
  border: string;
  text: string;
  accent: string;
  glowColor: string | null;
}

const STICKER_STYLES: Record<StickerTier, StickerStyleSpec> = {
  NORMAL: {
    fill: '#FFF8F2',
    border: DRINK_BAR_PALETTE.OUTLINE,
    text: DRINK_BAR_PALETTE.TEXT_PRIMARY,
    accent: '#F0788C',
    glowColor: null,
  },
  VIP: {
    fill: '#FFF0F8',
    border: '#C94C8A',
    text: '#7A1B4D',
    accent: '#FF6BB5',
    glowColor: 'rgba(255, 130, 195, 0.55)',
  },
  SIGNATURE: {
    fill: '#FFE58F',
    border: '#7A4B16',
    text: '#4D2B08',
    accent: '#F59E0B',
    glowColor: 'rgba(247, 201, 91, 0.65)',
  },
};

let cachedKey = '';
let cachedStickerText = '';
let cachedPillText = '';

function truncateGraphemes(input: string, maxChars: number): string {
  const chars = Array.from(input.trim());
  if (chars.length <= maxChars) return chars.join('');
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join('')}…`;
}

// Invisible / control characters some TikTok names carry (they would draw as empty boxes); the zero-width
// joiner stays so joined emoji keep their shape
const INVISIBLE_NAME_CHARS = /(?!‍)[\p{Cc}\p{Cf}]/gu;

// Phone-like digit runs: PHONE_MIN_DIGITS digits or more, with spaces / dots / dashes / underscores between them
const PHONE_DIGIT_RUN = new RegExp(`\\p{Nd}(?:[\\s.\\-_]*\\p{Nd}){${NAME_STICKER.PHONE_MIN_DIGITS - 1},}`, 'gu');
const DIGIT = /\p{Nd}/gu;

/** "Lan 0912 345 678" -> "Lan 091***": the start of the number stays, the rest is hidden. */
function maskPhoneNumbers(name: string): string {
  return name.replace(PHONE_DIGIT_RUN, (run) => {
    const digits = run.match(DIGIT) ?? [];
    return `${digits.slice(0, NAME_STICKER.PHONE_KEEP_DIGITS).join('')}${NAME_STICKER.PHONE_MASK}`;
  });
}

/**
 * Name written on the cup: the viewer's own TikTok nickname, as the queue panels show it, with phone numbers
 * masked. The TTS name filter (sanitizeTtsNickname) only decides what the voice reads; a name it blocks is still
 * shown here. The "bạn yêu" / "friend" fallback is kept for an empty name only.
 */
function resolveCupDisplayName(nickname: string | undefined, language: Language): string {
  const visible = (nickname ?? '').replace(INVISIBLE_NAME_CHARS, '').replace(/\s+/g, ' ').trim();
  const clean = maskPhoneNumbers(visible);
  return clean || sanitizeTtsNickname('', language);
}

function resolveCachedNames(drink: ActiveDrink, language: Language): { sticker: string; pill: string } {
  const key = `${drink.orderId}|${drink.user.nickname}|${language}`;
  if (key === cachedKey) {
    return { sticker: cachedStickerText, pill: cachedPillText };
  }
  const clean = resolveCupDisplayName(drink.user.nickname, language);
  cachedKey = key;
  cachedStickerText = truncateGraphemes(clean, NAME_STICKER.MAX_STICKER_CHARS);
  cachedPillText = truncateGraphemes(clean, NAME_STICKER.MAX_PILL_CHARS);
  return { sticker: cachedStickerText, pill: cachedPillText };
}

function resolveStickerTier(drink: ActiveDrink): StickerTier {
  if (drink.isSignature) return 'SIGNATURE';
  if (drink.isVip || drink.isGlowUpgraded || drink.hasVipBadge) return 'VIP';
  return 'NORMAL';
}

function isCatalogPreview(drink: ActiveDrink): boolean {
  return drink.user.id === 'catalog' || drink.orderId.startsWith('catalog_');
}

/**
 * Draws the decorative slapped-on name sticker on the cup body (under glass reflections).
 * Skipped for menu catalog captures and while the cup is still being picked up (< CUP_PICKUP_END_PROGRESS).
 */
export function drawCupBodyNameSticker(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  drink: ActiveDrink,
  language: Language,
  elapsedSec: number
): void {
  if (isCatalogPreview(drink)) return;
  const isShowcase = drink.phase === 'SHOWCASE';
  if (!isShowcase && drink.progress < CUP_PICKUP_END_PROGRESS) return;

  const { sticker } = resolveCachedNames(drink, language);
  if (!sticker) return;

  const tier = resolveStickerTier(drink);
  const style = STICKER_STYLES[tier];

  // Slap-in bounce from 1.4x -> 1.0x right after the cup lands on the coaster
  let slapScale = 1;
  if (!isShowcase) {
    const t = clamp01((drink.progress - CUP_PICKUP_END_PROGRESS) / NAME_STICKER.SLAP_DURATION_PROGRESS);
    if (t < 1) {
      const overshoot = Math.sin(t * Math.PI) * 0.1;
      slapScale = 1.4 - 0.4 * t - overshoot;
    }
  }

  const cy = CUP_TOP_Y + CUP_HEIGHT * 0.56;
  const w = NAME_STICKER.STICKER_W;
  const h = NAME_STICKER.STICKER_H;

  ctx.save();
  ctx.translate(cupCx, cy);
  ctx.rotate(NAME_STICKER.STICKER_TILT_RAD);
  ctx.scale(slapScale, slapScale);

  roundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 3.5);
  if (style.glowColor) {
    const pulse = 0.78 + Math.sin(elapsedSec * 5) * 0.22;
    ctx.save();
    ctx.strokeStyle = style.glowColor;
    ctx.lineWidth = 3.2 * pulse;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = style.fill;
  ctx.fill();

  ctx.lineWidth = 1.3;
  ctx.strokeStyle = style.border;
  ctx.stroke();

  // Left accent mark: star for Signature, heart-dot for Normal/VIP
  const badgeX = -w * 0.5 + 4.4;
  ctx.fillStyle = style.accent;
  if (tier === 'SIGNATURE') {
    ctx.font = '900 7px "Fredoka", "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', badgeX, 0.4);
  } else {
    ctx.beginPath();
    ctx.arc(badgeX, 0, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = '800 6.8px "Nunito", "Fredoka", sans-serif';
  ctx.fillStyle = style.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sticker, 2.2, 0.5, w - 10);

  ctx.restore();
}

/**
 * Draws the readable 11px customer name pill below the coaster while brewing.
 * Yields to the ready pill once the drink enters SHOWCASE.
 */
export function drawUnderCupNamePill(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  topY: number,
  drink: ActiveDrink,
  language: Language
): number {
  if (isCatalogPreview(drink) || drink.phase === 'SHOWCASE') return 0;

  const { pill } = resolveCachedNames(drink, language);
  if (!pill) return 0;

  const tier = resolveStickerTier(drink);
  const style = STICKER_STYLES[tier];
  let prefix = '';
  if (tier === 'SIGNATURE') {
    prefix = '★ ';
  } else if (drink.isVip || drink.hasVipBadge) {
    prefix = '👑 ';
  } else if (drink.hasFollowerBadge) {
    prefix = '❤️ ';
  }
  const display = `${prefix}${pill}`;

  ctx.save();
  ctx.font = `900 ${NAME_STICKER.PILL_FONT_PX}px "Fredoka", "Nunito", sans-serif`;
  const textW = ctx.measureText(display).width;
  const pillW = Math.max(54, Math.min(132, textW + 20));
  const pillH = NAME_STICKER.PILL_H;
  const px = cupCx - pillW * 0.5;

  roundedRectPath(ctx, px, topY, pillW, pillH, pillH * 0.5);
  ctx.fillStyle = style.fill;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = style.border;
  ctx.stroke();

  ctx.fillStyle = style.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display, cupCx, topY + pillH * 0.5 + 0.5, pillW - 12);
  ctx.restore();

  return pillH;
}
