import { DRINK_BAR_PALETTE } from '@shared/config';
import type { TtsSubtitleFrame } from '@shared/tts/baristaTtsPlayer';
import type { BartenderSpeech, GiftTier } from '@shared/types';
import { resolveCachedAvatarImage } from '../avatarImageCache';
import { roundedRectPath } from '../drawBarScene';

import { STAGE_WORK_CENTER_X } from './baristaOutfitAndSubsteps';
const SPEECH_BANNER_STYLE = {
  MIN_WIDTH: 200,
  /** Keeps x >= 253 and x + w <= 467 so there is a >= 7px gap from both pendant lamp cords (x=246, 474). */
  MAX_WIDTH: 214,
  PAD_X: 14,
  HEIGHT: 32,
  TOP_Y: 91,
  RADIUS: 15,
  OUTLINE_WIDTH: 2.2,
  SHADOW_OFFSET_Y: 3,
  SHADOW_COLOR: 'rgba(59, 40, 32, 0.16)',
  TEXT_FONT: '800 13px "Nunito", "Fredoka", sans-serif',
  ELLIPSIS: '...',
  CHARM_INSET_X: 10,
  CHARM_SIZE: 4,
  CHARM_EXTRA_PAD: 12,
  AVATAR_R: 10,
  AVATAR_GAP: 6,
  AVATAR_STROKE_WIDTH: 1.8,
  AVATAR_FILL: '#FFE4EC',
  AVATAR_GOLD_FILL: '#FFE27A',
  AVATAR_INITIAL_FONT: '900 10px "Fredoka", "Nunito", sans-serif',
  NORMAL_GRAD_TOP: '#FFFDF9',
  NORMAL_GRAD_BOTTOM: '#FFF1F6',
  NORMAL_STITCH: 'rgba(244, 139, 163, 0.55)',
  THANKS_GRAD_TOP: '#FFF8FB',
  THANKS_GRAD_BOTTOM: '#FFE2ED',
  THANKS_STITCH: 'rgba(232, 74, 111, 0.5)',
  GOLD_GRAD_TOP: '#FFF9D8',
  GOLD_GRAD_BOTTOM: '#FFE296',
  GOLD_STITCH: 'rgba(217, 149, 38, 0.65)',
} as const;

function fitBannerTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string {
  const normalized = rawText.trim();
  if (!normalized || ctx.measureText(normalized).width <= maxWidth) {
    return normalized;
  }
  const chars = Array.from(normalized);
  let endIdx = chars.length;
  while (endIdx > 1) {
    endIdx -= 1;
    const candidate = `${chars.slice(0, endIdx).join('').trimEnd()}${SPEECH_BANNER_STYLE.ELLIPSIS}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      return candidate;
    }
  }
  return SPEECH_BANNER_STYLE.ELLIPSIS;
}

// Nunito first: Fredoka has no Vietnamese glyphs
const SUBTITLE_FONT = SPEECH_BANNER_STYLE.TEXT_FONT;
const SUBTITLE_SPOKEN_COLOR = '#3B2820';
const SUBTITLE_CURRENT_COLOR = '#E84A6F';
const SUBTITLE_UPCOMING_COLOR = 'rgba(59, 40, 32, 0.42)';
/** Share of the window kept for words already spoken (the rest shows what comes next). */
const SUBTITLE_HISTORY_SHARE = 0.6;

/** Layout cache: word widths per line, visible window per spoken word (recomputed only when they change). */
const subtitleLayout = {
  lineId: -1,
  widths: [] as number[],
  spaceW: 0,
  forIndex: -2,
  start: 0,
  end: -1,
  windowW: 0,
};

function layoutSubtitleWindow(maxW: number, activeIndex: number): void {
  const widths = subtitleLayout.widths;
  const anchor = Math.max(0, Math.min(widths.length - 1, activeIndex));
  let start = anchor;
  let end = anchor;
  let width = widths[anchor] ?? 0;
  const gap = subtitleLayout.spaceW;
  // Words already spoken on the left (up to the history share), then upcoming words, then fill the rest
  while (start > 0 && width + gap + widths[start - 1] <= maxW * SUBTITLE_HISTORY_SHARE) {
    start -= 1;
    width += gap + widths[start];
  }
  while (end < widths.length - 1 && width + gap + widths[end + 1] <= maxW) {
    end += 1;
    width += gap + widths[end];
  }
  while (start > 0 && width + gap + widths[start - 1] <= maxW) {
    start -= 1;
    width += gap + widths[start];
  }
  subtitleLayout.start = start;
  subtitleLayout.end = end;
  subtitleLayout.windowW = width;
  subtitleLayout.forIndex = activeIndex;
}

function resolveSpeechBubblePalette(
  isHighlightTier: boolean,
  isThanksLine: boolean
): { top: string; bottom: string; stitch: string; charmColor: string } {
  if (isHighlightTier) {
    return {
      top: SPEECH_BANNER_STYLE.GOLD_GRAD_TOP,
      bottom: SPEECH_BANNER_STYLE.GOLD_GRAD_BOTTOM,
      stitch: SPEECH_BANNER_STYLE.GOLD_STITCH,
      charmColor: '#F59E0B',
    };
  }
  if (isThanksLine) {
    return {
      top: SPEECH_BANNER_STYLE.THANKS_GRAD_TOP,
      bottom: SPEECH_BANNER_STYLE.THANKS_GRAD_BOTTOM,
      stitch: SPEECH_BANNER_STYLE.THANKS_STITCH,
      charmColor: '#F48BA3',
    };
  }
  return {
    top: SPEECH_BANNER_STYLE.NORMAL_GRAD_TOP,
    bottom: SPEECH_BANNER_STYLE.NORMAL_GRAD_BOTTOM,
    stitch: SPEECH_BANNER_STYLE.NORMAL_STITCH,
    charmColor: '#F7C95B',
  };
}

function drawBubbleSparkleCharm(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Shared chibi café pill banner with gradient fill, dashed inner stitch, glossy rim and optional charms. */
function drawSpeechBubbleShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isHighlightTier: boolean,
  isThanksLine: boolean,
  showLeftCharm = true
): void {
  const S = SPEECH_BANNER_STYLE;
  const palette = resolveSpeechBubblePalette(isHighlightTier, isThanksLine);
  const bottomY = y + h;

  // Drop shadow
  roundedRectPath(ctx, x, y + S.SHADOW_OFFSET_Y, w, h, S.RADIUS);
  ctx.fillStyle = S.SHADOW_COLOR;
  ctx.fill();

  // Main body gradient
  const grad = ctx.createLinearGradient(0, y, 0, bottomY);
  grad.addColorStop(0, palette.top);
  grad.addColorStop(1, palette.bottom);
  roundedRectPath(ctx, x, y, w, h, S.RADIUS);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = S.OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Glossy top inner rim
  roundedRectPath(ctx, x + 8, y + 2, w - 16, 4.5, 2.25);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fill();

  // Dashed pastel stitch inside the bubble
  ctx.save();
  ctx.setLineDash([2, 3.5]);
  ctx.lineCap = 'round';
  roundedRectPath(ctx, x + 3.5, y + 3.5, w - 7, h - 7, S.RADIUS - 3.5);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = palette.stitch;
  ctx.stroke();
  ctx.restore();

  // Corner sparkle accents on thank-you & highlight bubbles
  if (isThanksLine || isHighlightTier) {
    if (showLeftCharm) {
      drawBubbleSparkleCharm(ctx, x + S.CHARM_INSET_X, y + h * 0.5, S.CHARM_SIZE, palette.charmColor);
    }
    drawBubbleSparkleCharm(ctx, x + w - S.CHARM_INSET_X, y + h * 0.5, S.CHARM_SIZE, palette.charmColor);
  }
}

/** Karaoke bubble: spoken words dark, the current word pink, upcoming words faded. */
export function drawSpokenSubtitleBanner(
  ctx: CanvasRenderingContext2D,
  subtitle: Readonly<TtsSubtitleFrame>,
  tier: GiftTier
): void {
  if (subtitle.words.length === 0) return;
  const S = SPEECH_BANNER_STYLE;
  ctx.save();
  ctx.font = SUBTITLE_FONT;
  const maxTextW = S.MAX_WIDTH - S.PAD_X * 2;
  if (subtitleLayout.lineId !== subtitle.lineId) {
    subtitleLayout.lineId = subtitle.lineId;
    subtitleLayout.widths = subtitle.words.map((word) => ctx.measureText(word).width);
    subtitleLayout.spaceW = ctx.measureText(' ').width;
    subtitleLayout.forIndex = -2;
  }
  if (subtitleLayout.forIndex !== subtitle.activeIndex) {
    layoutSubtitleWindow(maxTextW, subtitle.activeIndex);
  }
  const w = Math.min(
    S.MAX_WIDTH,
    Math.max(S.MIN_WIDTH, subtitleLayout.windowW + S.PAD_X * 2)
  );
  const h = S.HEIGHT;
  const x = STAGE_WORK_CENTER_X - w * 0.5;
  const y = S.TOP_Y;
  const isHighlightTier = tier === 'LARGE' || tier === 'SUPER';

  drawSpeechBubbleShell(ctx, x, y, w, h, isHighlightTier, false);

  ctx.save();
  roundedRectPath(ctx, x + 6, y + 2, w - 12, h - 4, S.RADIUS - 2);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let cursorX = STAGE_WORK_CENTER_X - subtitleLayout.windowW * 0.5;
  const textY = y + h * 0.5 + 0.5;
  for (let i = subtitleLayout.start; i <= subtitleLayout.end; i += 1) {
    if (i < subtitle.activeIndex) ctx.fillStyle = SUBTITLE_SPOKEN_COLOR;
    else if (i === subtitle.activeIndex) ctx.fillStyle = SUBTITLE_CURRENT_COLOR;
    else ctx.fillStyle = SUBTITLE_UPCOMING_COLOR;
    ctx.fillText(subtitle.words[i], cursorX, textY);
    cursorX += subtitleLayout.widths[i] + subtitleLayout.spaceW;
  }
  ctx.restore();
  ctx.restore();
}

function isThankYouSpeechText(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return lower.includes('cảm ơn') || lower.includes('thank') || lower.includes('chủ quán');
}

function drawBannerDonorAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  isHighlightTier: boolean,
  nickname: string | undefined,
  avatarUrl: string | undefined
): void {
  const S = SPEECH_BANNER_STYLE;
  const r = S.AVATAR_R;
  const avatarImg = resolveCachedAvatarImage(avatarUrl);
  ctx.save();
  if (avatarImg) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatarImg, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.save();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = isHighlightTier ? S.AVATAR_GOLD_FILL : S.AVATAR_FILL;
    ctx.fill();

    const initial = (nickname || 'V').trim().charAt(0).toUpperCase() || 'V';
    ctx.font = S.AVATAR_INITIAL_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fillText(initial, cx, cy + 0.6);
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = S.AVATAR_STROKE_WIDTH;
  ctx.strokeStyle = isHighlightTier ? '#D99526' : DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

export function drawCelebrationSpeechBanner(
  ctx: CanvasRenderingContext2D,
  speech: BartenderSpeech,
  tier: GiftTier
): void {
  const S = SPEECH_BANNER_STYLE;
  const text = speech.text;
  const hasDonorAvatar = Boolean(speech.donorNickname || speech.donorAvatarUrl);
  ctx.save();
  ctx.font = S.TEXT_FONT;
  const isHighlightTier = tier === 'LARGE' || tier === 'SUPER';
  const isThanksLine = isThankYouSpeechText(text);
  const hasRightCharm = isThanksLine || isHighlightTier;
  const leftCharmPad = hasRightCharm && !hasDonorAvatar ? S.CHARM_EXTRA_PAD * 0.5 : 0;
  const rightCharmPad = hasRightCharm ? S.CHARM_EXTRA_PAD * 0.6 : 0;
  const avatarExtraW = hasDonorAvatar ? S.AVATAR_R * 2 + S.AVATAR_GAP : 0;
  const naturalW =
    ctx.measureText(text.trim()).width + S.PAD_X * 2 + leftCharmPad + rightCharmPad + avatarExtraW;
  const w = Math.min(S.MAX_WIDTH, Math.max(S.MIN_WIDTH, naturalW));
  const maxTextWidth = w - S.PAD_X * 2 - leftCharmPad - rightCharmPad - avatarExtraW;
  const displayText = fitBannerTextWithEllipsis(ctx, text, maxTextWidth);
  const h = S.HEIGHT;
  const x = STAGE_WORK_CENTER_X - w * 0.5;
  const y = S.TOP_Y;

  drawSpeechBubbleShell(ctx, x, y, w, h, isHighlightTier, isThanksLine, !hasDonorAvatar);

  // Clip content strictly inside inner padding so avatar/glyphs never bleed past the pill outline
  ctx.save();
  roundedRectPath(ctx, x + 6, y + 2, w - 12, h - 4, S.RADIUS - 2);
  ctx.clip();
  const textColor = isThanksLine && !isHighlightTier ? '#7A2340' : DRINK_BAR_PALETTE.TEXT_PRIMARY;
  const textY = y + h * 0.5 + 0.5;
  if (hasDonorAvatar) {
    const textW = ctx.measureText(displayText).width;
    const groupW = S.AVATAR_R * 2 + S.AVATAR_GAP + textW;
    const innerLeft = x + S.PAD_X;
    const innerRight = x + w - S.PAD_X - rightCharmPad;
    const innerCenter = (innerLeft + innerRight) * 0.5;
    const groupX = Math.max(innerLeft, innerCenter - groupW * 0.5);
    drawBannerDonorAvatar(
      ctx,
      groupX + S.AVATAR_R,
      y + h * 0.5,
      isHighlightTier,
      speech.donorNickname,
      speech.donorAvatarUrl
    );
    ctx.fillStyle = textColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayText, groupX + S.AVATAR_R * 2 + S.AVATAR_GAP, textY);
  } else {
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayText, STAGE_WORK_CENTER_X, textY);
  }
  ctx.restore();
  ctx.restore();
}
