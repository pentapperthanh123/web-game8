import {
  COUNTER_BULLETIN_LABEL,
  COUNTER_BULLETIN_PAUSED_PAIR,
  COUNTER_BULLETIN_TIMING,
  getDefaultBulletinSlides,
  resolveBulletinTextLines,
  type BulletinPair,
} from '@shared/bulletin';
import { DRINK_BAR_PALETTE, STAGE_METRICS } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { DRINK_CATEGORIES } from '@shared/recipes';
import { DEFAULT_DRINK_BAR_THEME_ID, getDrinkBarTheme, type DrinkBarThemeConfig } from '@shared/themes';
import type { DrinkCategoryId, Language } from '@shared/types';
import { clamp01 } from '../brewEffects';
import { getStageLogicalHeight } from '../../core/stageViewport';
import {
  COUNTER_END_Y,
  COUNTER_GUIDE_RAIL_OFFSET_Y,
  COUNTER_SURFACE_HEIGHT,
  createOffscreenLayer,
  HEIGHT,
  roundedRectPath,
  sceneCacheRuntime,
  WIDTH,
} from './sceneConstants';

const COUNTER_GUIDE_BADGE_W = 80;
const COUNTER_GUIDE_BADGE_H = 21;
// Nunito first: Fredoka has no Vietnamese glyphs, so accented letters would fall back glyph by glyph
const COUNTER_GUIDE_TEXT_FONT = '800 11.2px "Nunito", "Fredoka", sans-serif';
const COUNTER_GUIDE_SUBTEXT_FONT = '700 9.6px "Nunito", "Fredoka", sans-serif';
const COUNTER_GUIDE_BADGE_FONT = '900 9.2px "Nunito", "Fredoka", sans-serif';
/** Two-line bulletin plaque: rotating line on top, fixed line in the other language below. */
const COUNTER_BULLETIN_PLAQUE_H = 40;
const COUNTER_BULLETIN_LINE_OFFSET_Y = 7.4;
const COUNTER_BULLETIN_MAIN_TEXT = '#3B2820';
const COUNTER_BULLETIN_SUB_TEXT = '#7A5C50';
const COUNTER_BULLETIN_TRIM_Y = STAGE_METRICS.COUNTER_TOP_Y + COUNTER_SURFACE_HEIGHT + COUNTER_GUIDE_RAIL_OFFSET_Y;
/** Plaque centre below the rail line: leaves room for the labels stacked under the served cup. */
const COUNTER_BULLETIN_CENTER_OFFSET_Y = 9;
/** Each cached plaque bitmap covers this band around the plaque (bows and shadow included). */
const COUNTER_BULLETIN_BAND_H = 66;
const COUNTER_BULLETIN_BAND_TOP = Math.round(
  COUNTER_BULLETIN_TRIM_Y + COUNTER_BULLETIN_CENTER_OFFSET_Y - COUNTER_BULLETIN_BAND_H / 2
);

const BULLETIN_EFFECT_STYLE = {
  RADIUS: 15,
  SIDE_CLEARANCE: 92,
  MIN_PLAQUE_W: 376,
  PROGRESS_BAR_H: 2.5,
  PROGRESS_INSET_X: 14,
  SHINE_WIDTH: 74,
  DOT_RADIUS: 2.1,
  ACTIVE_PILL_W: 11,
  DOT_GAP: 4.5,
  PRIORITY_GLOW: 'rgba(255, 206, 86, 0.34)',
  PRIORITY_SPARKLE: '#FFD44D',
  PAUSED_PLAQUE_BOTTOM: '#FFE8EE',
  OPEN_PLAQUE_BOTTOM: '#FFF4EA',
} as const;

interface CounterGuidePalette {
  plaqueFill: string;
  dotBorder: string;
  badgeTop: string;
  badgeBottom: string;
  badgeText: string;
  text: string;
  bow: string;
  heart: string;
}

const COUNTER_GUIDE_OPEN: CounterGuidePalette = {
  plaqueFill: '#FFFDF9',
  dotBorder: 'rgba(244, 139, 163, 0.55)',
  badgeTop: '#FFE0EA',
  badgeBottom: '#F7AFC4',
  badgeText: '#7A2340',
  text: '#5C2A3A',
  bow: '#F7A8BF',
  heart: '#F48BA3',
};

const COUNTER_GUIDE_PAUSED: CounterGuidePalette = {
  plaqueFill: '#FFF1F3',
  dotBorder: 'rgba(194, 59, 90, 0.45)',
  badgeTop: '#FBD3DC',
  badgeBottom: '#F29EB0',
  badgeText: '#881337',
  text: '#881337',
  bow: '#E88AA0',
  heart: '#D9667F',
};

/** Little cartoon heart (point down) centred on (cx, cy). */
function traceHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const s = size * 0.5;
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.05, cx - s * 0.75, cy - s * 0.95, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.75, cy - s * 0.95, cx + s * 1.25, cy + s * 0.05, cx, cy + s * 0.9);
}

/** Four-point sparkle star centred on (cx, cy). */
function traceSparkle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const inner = r * 0.32;
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + inner, cy - inner, cx + r, cy);
  ctx.quadraticCurveTo(cx + inner, cy + inner, cx, cy + r);
  ctx.quadraticCurveTo(cx - inner, cy + inner, cx - r, cy);
  ctx.quadraticCurveTo(cx - inner, cy - inner, cx, cy - r);
}

/** Ribbon bow tying the plaque to the rail. */
function drawRibbonBow(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = color;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + side * 9, cy - 8, cx + side * 9, cy - 1);
    ctx.quadraticCurveTo(cx + side * 9, cy + 6, cx, cy);
    ctx.fill();
    ctx.stroke();
    // Ribbon tail
    ctx.beginPath();
    ctx.moveTo(cx + side * 1.5, cy + 1);
    ctx.lineTo(cx + side * 5, cy + 9);
    ctx.lineTo(cx + side * 2.5, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const counterBulletinShellCache: Partial<Record<string, HTMLCanvasElement>> = {};
const counterBulletinWidthByLang: Partial<Record<Language, number>> = {};

interface BulletinTransitionState {
  currKey: string;
  currMainRaw: string;
  currSubRaw: string;
  currMainFit: string;
  currSubFit: string;
  prevMainFit: string;
  prevSubFit: string;
  lastWidth: number;
  transitionStartMs: number;
}

const bulletinTransition: BulletinTransitionState = {
  currKey: '',
  currMainRaw: '',
  currSubRaw: '',
  currMainFit: '',
  currSubFit: '',
  prevMainFit: '',
  prevSubFit: '',
  lastWidth: 0,
  transitionStartMs: 0,
};

function fitBulletinLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  maxWidth: number
): string {
  if (!text) return '';
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${text.slice(0, mid).trimEnd()}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${text.slice(0, lo).trimEnd()}${ellipsis}` : ellipsis;
}

function easeOutBackBulletin(t: number): number {
  const c1 = 1.15;
  const c3 = c1 + 1;
  const u = clamp01(t) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

function drawBulletinTextLines(
  ctx: CanvasRenderingContext2D,
  mainText: string,
  subText: string,
  textX: number,
  midY: number,
  mainColor: string,
  alpha: number,
  offsetX: number,
  offsetY: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = COUNTER_GUIDE_TEXT_FONT;
  ctx.fillStyle = mainColor;
  ctx.fillText(mainText, textX + offsetX, midY - COUNTER_BULLETIN_LINE_OFFSET_Y + offsetY);
  ctx.font = COUNTER_GUIDE_SUBTEXT_FONT;
  ctx.fillStyle = COUNTER_BULLETIN_SUB_TEXT;
  ctx.fillText(subText, textX + offsetX, midY + COUNTER_BULLETIN_LINE_OFFSET_Y + offsetY);
  ctx.restore();
}

function drawBulletinShineSweep(
  ctx: CanvasRenderingContext2D,
  plaqueX: number,
  plaqueY: number,
  plaqueW: number,
  plaqueH: number,
  sweepT: number
): void {
  if (sweepT <= 0 || sweepT >= 1) return;
  const span = plaqueW + BULLETIN_EFFECT_STYLE.SHINE_WIDTH * 2;
  const center = plaqueX - BULLETIN_EFFECT_STYLE.SHINE_WIDTH + span * sweepT;
  ctx.save();
  roundedRectPath(ctx, plaqueX + 1.5, plaqueY + 1.5, plaqueW - 3, plaqueH - 3, BULLETIN_EFFECT_STYLE.RADIUS - 1.5);
  ctx.clip();
  const grad = ctx.createLinearGradient(
    center - BULLETIN_EFFECT_STYLE.SHINE_WIDTH * 0.5,
    plaqueY,
    center + BULLETIN_EFFECT_STYLE.SHINE_WIDTH * 0.5,
    plaqueY + plaqueH
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.44)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(plaqueX, plaqueY, plaqueW, plaqueH);
  ctx.restore();
}

function drawBulletinProgressRail(
  ctx: CanvasRenderingContext2D,
  plaqueX: number,
  plaqueY: number,
  plaqueW: number,
  plaqueH: number,
  ratio: number,
  fillColor: string
): void {
  const railW = Math.max(0, plaqueW - BULLETIN_EFFECT_STYLE.PROGRESS_INSET_X * 2);
  const railX = plaqueX + BULLETIN_EFFECT_STYLE.PROGRESS_INSET_X;
  const railY = plaqueY + plaqueH - BULLETIN_EFFECT_STYLE.PROGRESS_BAR_H - 2;
  ctx.save();
  roundedRectPath(ctx, railX, railY, railW, BULLETIN_EFFECT_STYLE.PROGRESS_BAR_H, 1.5);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.08)';
  ctx.fill();
  const fillW = Math.max(3, railW * clamp01(ratio));
  roundedRectPath(ctx, railX, railY, fillW, BULLETIN_EFFECT_STYLE.PROGRESS_BAR_H, 1.5);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.restore();
}

function drawBulletinRightIndicators(
  ctx: CanvasRenderingContext2D,
  plaqueX: number,
  plaqueW: number,
  midY: number,
  totalSlides: number,
  activeIdx: number,
  dotActiveColor: string,
  heartColor: string,
  elapsedSec: number,
  isPriority: boolean
): void {
  const B = BULLETIN_EFFECT_STYLE;
  const rightCenter = plaqueX + plaqueW - COUNTER_BULLETIN_HEART_AREA_W * 0.5 - 2;
  ctx.save();

  // Gentle breathing heart right-aligned on the card
  const heartPulse = 1 + Math.max(0, Math.sin(elapsedSec * 3.4)) * (isPriority ? 0.22 : 0.1);
  ctx.save();
  ctx.translate(rightCenter + 8, midY - (isPriority ? 0 : 4.5));
  ctx.scale(heartPulse, heartPulse);
  ctx.beginPath();
  traceHeart(ctx, 0, 0, isPriority ? 10.5 : 8.5);
  ctx.fillStyle = isPriority ? B.PRIORITY_SPARKLE : heartColor;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();

  if (isPriority) {
    // Twinkling gold sparkles around the plaque corners for VIP unlock announcement
    const glint = 0.55 + 0.45 * Math.sin(elapsedSec * 8.5);
    ctx.globalAlpha *= glint;
    ctx.fillStyle = B.PRIORITY_SPARKLE;
    ctx.beginPath();
    traceSparkle(ctx, rightCenter - 10, midY - 6, 4.2);
    ctx.fill();
    ctx.beginPath();
    traceSparkle(ctx, plaqueX + 10, midY - 12, 3.6);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Slide pager capsule-dots (`● ○ ○`) showing the current slide cleanly
  const totalDotsW =
    (totalSlides - 1) * (B.DOT_RADIUS * 2 + B.DOT_GAP) + B.ACTIVE_PILL_W;
  let cursorX = rightCenter + 6 - totalDotsW * 0.5;
  const dotY = midY + 7.5;
  for (let i = 0; i < totalSlides; i += 1) {
    const isActive = i === activeIdx;
    const w = isActive ? B.ACTIVE_PILL_W : B.DOT_RADIUS * 2;
    const h = B.DOT_RADIUS * 2;
    roundedRectPath(ctx, cursorX, dotY - h * 0.5, w, h, h * 0.5);
    ctx.fillStyle = isActive ? dotActiveColor : 'rgba(59, 40, 32, 0.16)';
    ctx.fill();
    cursorX += w + B.DOT_GAP;
  }

  ctx.restore();
}

/**
 * "📢 BẢNG TIN" plaque on the counter rail: cached plaque shell per theme/language + clipped 2-line bilingual
 * text supporting smooth diagonal slide+shine transitions, slide pager dots, and progress rail.
 */
export function drawCounterBulletin(
  ctx: CanvasRenderingContext2D,
  language: Language,
  ordersPaused: boolean,
  elapsedSec: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID),
  activeMenuCategory: DrinkCategoryId = DRINK_CATEGORIES[0].id,
  activeBulletinPair: BulletinPair | null = null
): void {
  const plaqueW = resolveCounterBulletinWidth(ctx, language);
  const plaqueX = Math.round(WIDTH * 0.5 - plaqueW * 0.5);
  const plaqueH = COUNTER_BULLETIN_PLAQUE_H;
  const plaqueY = Math.round(COUNTER_BULLETIN_TRIM_Y + COUNTER_BULLETIN_CENTER_OFFSET_Y - plaqueH * 0.5);

  const isPriority = Boolean(!ordersPaused && activeBulletinPair);
  if (isPriority) {
    // Subtle golden outer aura when a high-priority unlock banner is playing
    ctx.save();
    roundedRectPath(ctx, plaqueX - 3, plaqueY - 3, plaqueW + 6, plaqueH + 6, BULLETIN_EFFECT_STYLE.RADIUS + 2);
    ctx.fillStyle = BULLETIN_EFFECT_STYLE.PRIORITY_GLOW;
    ctx.fill();
    ctx.restore();
  }

  const shellCanvas = resolveCounterBulletinShellCache(language, ordersPaused, theme, plaqueW);
  if (shellCanvas) {
    ctx.drawImage(shellCanvas, 0, COUNTER_BULLETIN_BAND_TOP);
  } else {
    drawCounterBulletinShell(ctx, language, ordersPaused, plaqueW, theme);
  }

  const elapsedMs = elapsedSec * 1000;
  const defaultSlides = getDefaultBulletinSlides(activeMenuCategory);
  let pair: BulletinPair;
  let slideKey: string;
  let activeIdx = 0;
  let cycleRatio = 1;
  if (ordersPaused) {
    pair = COUNTER_BULLETIN_PAUSED_PAIR;
    slideKey = `paused_${language}`;
  } else if (activeBulletinPair) {
    pair = activeBulletinPair;
    slideKey = `priority_${language}_${pair.vi}_${pair.en}`;
  } else {
    activeIdx = Math.floor(elapsedMs / COUNTER_BULLETIN_TIMING.ROTATE_MS) % defaultSlides.length;
    const localCycleMs = elapsedMs % COUNTER_BULLETIN_TIMING.ROTATE_MS;
    cycleRatio = 1 - localCycleMs / COUNTER_BULLETIN_TIMING.ROTATE_MS;
    pair = defaultSlides[activeIdx];
    slideKey = `default_${language}_${activeMenuCategory}_${activeIdx}`;
  }

  const { mainText, subText } = resolveBulletinTextLines(pair, language);
  const midY = plaqueY + plaqueH * 0.5 - 1;
  const textX = plaqueX + COUNTER_BULLETIN_PAD_X + COUNTER_GUIDE_BADGE_W + COUNTER_BULLETIN_TEXT_GAP;
  const availableTextW =
    plaqueW -
    COUNTER_BULLETIN_PAD_X * 2 -
    COUNTER_GUIDE_BADGE_W -
    COUNTER_BULLETIN_TEXT_GAP -
    COUNTER_BULLETIN_HEART_AREA_W;

  if (
    bulletinTransition.currKey !== slideKey ||
    bulletinTransition.currMainRaw !== mainText ||
    bulletinTransition.currSubRaw !== subText ||
    bulletinTransition.lastWidth !== availableTextW
  ) {
    const isInitial = bulletinTransition.currKey === '';
    if (!isInitial) {
      bulletinTransition.prevMainFit = bulletinTransition.currMainFit;
      bulletinTransition.prevSubFit = bulletinTransition.currSubFit;
      bulletinTransition.transitionStartMs = elapsedMs;
    } else {
      bulletinTransition.prevMainFit = '';
      bulletinTransition.prevSubFit = '';
      bulletinTransition.transitionStartMs = -COUNTER_BULLETIN_TIMING.TRANSITION_MS;
    }
    bulletinTransition.currKey = slideKey;
    bulletinTransition.currMainRaw = mainText;
    bulletinTransition.currSubRaw = subText;
    bulletinTransition.lastWidth = availableTextW;
    ctx.save();
    bulletinTransition.currMainFit = fitBulletinLine(
      ctx,
      mainText,
      COUNTER_GUIDE_TEXT_FONT,
      availableTextW
    );
    bulletinTransition.currSubFit = fitBulletinLine(
      ctx,
      subText,
      COUNTER_GUIDE_SUBTEXT_FONT,
      availableTextW
    );
    ctx.restore();
  }

  const rawProgress =
    (elapsedMs - bulletinTransition.transitionStartMs) / COUNTER_BULLETIN_TIMING.TRANSITION_MS;
  const clamped = clamp01(rawProgress);
  const easedOut = 1 - Math.pow(1 - clamped, 3);
  const easedIn = easeOutBackBulletin(clamped);
  const mainColor = ordersPaused ? COUNTER_GUIDE_PAUSED.text : COUNTER_BULLETIN_MAIN_TEXT;

  ctx.save();
  ctx.beginPath();
  ctx.rect(textX - 2, plaqueY + 3, availableTextW + 4, plaqueH - 7);
  ctx.clip();

  if (clamped < 1 && bulletinTransition.prevMainFit) {
    drawBulletinTextLines(
      ctx,
      bulletinTransition.prevMainFit,
      bulletinTransition.prevSubFit,
      textX,
      midY,
      mainColor,
      1 - easedOut,
      -COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_X_PX * easedOut,
      -COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_PX * easedOut
    );
    drawBulletinTextLines(
      ctx,
      bulletinTransition.currMainFit,
      bulletinTransition.currSubFit,
      textX,
      midY,
      mainColor,
      easedOut,
      COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_X_PX * (1 - easedIn),
      COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_PX * (1 - easedIn)
    );
  } else {
    drawBulletinTextLines(
      ctx,
      bulletinTransition.currMainFit,
      bulletinTransition.currSubFit,
      textX,
      midY,
      mainColor,
      1,
      0,
      0
    );
  }
  ctx.restore();

  // Diagonal glossy shine beam across plaque on each slice transition
  if (clamped < 1) {
    drawBulletinShineSweep(ctx, plaqueX, plaqueY, plaqueW, plaqueH, clamped);
  }

  // Live slide dots + beating heart/priority sparkles + bottom progress rail
  const activeBadgeColor = ordersPaused ? COUNTER_GUIDE_PAUSED.badgeBottom : theme.palette.bulletinBadgeBottom;
  const activeHeartColor = ordersPaused ? COUNTER_GUIDE_PAUSED.heart : theme.palette.bulletinHeart;
  if (!ordersPaused) {
    drawBulletinProgressRail(
      ctx,
      plaqueX,
      plaqueY,
      plaqueW,
      plaqueH,
      isPriority ? 1 - clamped : cycleRatio,
      isPriority ? BULLETIN_EFFECT_STYLE.PRIORITY_SPARKLE : activeBadgeColor
    );
    drawBulletinRightIndicators(
      ctx,
      plaqueX,
      plaqueW,
      midY + 1,
      defaultSlides.length,
      activeIdx,
      activeBadgeColor,
      activeHeartColor,
      elapsedSec,
      isPriority
    );
  }
}

function createCounterBulletinBand(): { canvas: HTMLCanvasElement; bandCtx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = COUNTER_BULLETIN_BAND_H;
  const bandCtx = canvas.getContext('2d');
  if (!bandCtx) return null;
  bandCtx.translate(0, -COUNTER_BULLETIN_BAND_TOP);
  return { canvas, bandCtx };
}

function resolveCounterBulletinShellCache(
  language: Language,
  ordersPaused: boolean,
  theme: DrinkBarThemeConfig,
  plaqueW: number
): HTMLCanvasElement | null {
  const cacheKey = `${language}_${theme.id}_${ordersPaused ? 'P' : 'O'}`;
  const cached = counterBulletinShellCache[cacheKey];
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const band = createCounterBulletinBand();
  if (!band) return null;
  drawCounterBulletinShell(band.bandCtx, language, ordersPaused, plaqueW, theme);
  counterBulletinShellCache[cacheKey] = band.canvas;
  return band.canvas;
}

const COUNTER_BULLETIN_PAD_X = 9;
const COUNTER_BULLETIN_TEXT_GAP = 14;
const COUNTER_BULLETIN_HEART_AREA_W = 46;

/** Fixed plaque width per language computed across all default slides so rotating tabs/slides never jump. */
function resolveCounterBulletinWidth(ctx: CanvasRenderingContext2D, language: Language): number {
  const cachedWidth = counterBulletinWidthByLang[language];
  if (cachedWidth !== undefined) return cachedWidth;

  const samplePairs: BulletinPair[] = [COUNTER_BULLETIN_PAUSED_PAIR];
  for (const cat of DRINK_CATEGORIES) {
    for (const slide of getDefaultBulletinSlides(cat.id)) {
      samplePairs.push(slide);
    }
  }

  ctx.save();
  let maxTextW = 0;
  for (const pair of samplePairs) {
    const lines = resolveBulletinTextLines(pair, language);
    ctx.font = COUNTER_GUIDE_TEXT_FONT;
    maxTextW = Math.max(maxTextW, ctx.measureText(lines.mainText).width);
    ctx.font = COUNTER_GUIDE_SUBTEXT_FONT;
    maxTextW = Math.max(maxTextW, ctx.measureText(lines.subText).width);
  }
  ctx.restore();

  const resolvedW = Math.min(
    WIDTH - BULLETIN_EFFECT_STYLE.SIDE_CLEARANCE,
    Math.max(
      BULLETIN_EFFECT_STYLE.MIN_PLAQUE_W,
      Math.ceil(
        COUNTER_BULLETIN_PAD_X * 2 +
          COUNTER_GUIDE_BADGE_W +
          COUNTER_BULLETIN_TEXT_GAP +
          maxTextW +
          COUNTER_BULLETIN_HEART_AREA_W
      )
    )
  );
  counterBulletinWidthByLang[language] = resolvedW;
  return resolvedW;
}

function drawCounterBulletinShell(
  ctx: CanvasRenderingContext2D,
  language: Language,
  ordersPaused: boolean,
  plaqueW: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const palette: CounterGuidePalette = ordersPaused
    ? COUNTER_GUIDE_PAUSED
    : {
        ...COUNTER_GUIDE_OPEN,
        dotBorder: theme.palette.bulletinDotBorder,
        badgeTop: theme.palette.bulletinBadgeTop,
        badgeBottom: theme.palette.bulletinBadgeBottom,
        badgeText: theme.palette.bulletinBadgeText,
        bow: theme.palette.bulletinBow,
        heart: theme.palette.bulletinHeart,
      };
  const plaqueH = COUNTER_BULLETIN_PLAQUE_H;
  const plaqueX = Math.round(WIDTH * 0.5 - plaqueW * 0.5);
  const plaqueY = Math.round(COUNTER_BULLETIN_TRIM_Y + COUNTER_BULLETIN_CENTER_OFFSET_Y - plaqueH * 0.5);
  const radius = BULLETIN_EFFECT_STYLE.RADIUS;
  const midY = plaqueY + plaqueH * 0.5;

  ctx.save();
  // Soft layered cartoon drop shadow
  roundedRectPath(ctx, plaqueX, plaqueY + 3, plaqueW, plaqueH, radius);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.22)';
  ctx.fill();

  // Warm gradient plaque body
  const plaqueGrad = ctx.createLinearGradient(0, plaqueY, 0, plaqueY + plaqueH);
  plaqueGrad.addColorStop(0, palette.plaqueFill);
  plaqueGrad.addColorStop(
    1,
    ordersPaused ? BULLETIN_EFFECT_STYLE.PAUSED_PLAQUE_BOTTOM : BULLETIN_EFFECT_STYLE.OPEN_PLAQUE_BOTTOM
  );
  roundedRectPath(ctx, plaqueX, plaqueY, plaqueW, plaqueH, radius);
  ctx.fillStyle = plaqueGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Crisp inner glossy top highlight rim
  roundedRectPath(ctx, plaqueX + 10, plaqueY + 2.5, plaqueW - 20, 4.5, 2.2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fill();

  // Subtle dotted stitch border inside the rim
  ctx.save();
  ctx.setLineDash([1.6, 3.6]);
  ctx.lineCap = 'round';
  roundedRectPath(ctx, plaqueX + 3.5, plaqueY + 3.5, plaqueW - 7, plaqueH - 7, radius - 3.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.dotBorder;
  ctx.stroke();
  ctx.restore();

  // Candy-pink pill badge ("📢 BẢNG TIN" / paused label)
  const badgeX = plaqueX + COUNTER_BULLETIN_PAD_X;
  const badgeY = midY - COUNTER_GUIDE_BADGE_H * 0.5;
  const badgeGrad = ctx.createLinearGradient(0, badgeY, 0, badgeY + COUNTER_GUIDE_BADGE_H);
  badgeGrad.addColorStop(0, palette.badgeTop);
  badgeGrad.addColorStop(1, palette.badgeBottom);
  roundedRectPath(ctx, badgeX, badgeY, COUNTER_GUIDE_BADGE_W, COUNTER_GUIDE_BADGE_H, COUNTER_GUIDE_BADGE_H * 0.5);
  ctx.fillStyle = badgeGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  roundedRectPath(ctx, badgeX + 6, badgeY + 2.5, COUNTER_GUIDE_BADGE_W - 12, 4.5, 2.2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fill();

  ctx.font = COUNTER_GUIDE_BADGE_FONT;
  ctx.fillStyle = palette.badgeText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    ordersPaused ? getMessages(language).counterOrderPausedBadge : COUNTER_BULLETIN_LABEL[language],
    badgeX + COUNTER_GUIDE_BADGE_W * 0.5,
    midY + 0.6
  );

  // Delicate vertical divider between badge and rotating news column
  const dividerX = badgeX + COUNTER_GUIDE_BADGE_W + 6.5;
  ctx.beginPath();
  ctx.moveTo(dividerX, plaqueY + 9);
  ctx.lineTo(dividerX, plaqueY + plaqueH - 10);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.dotBorder;
  ctx.stroke();

  // Ribbon bows tying both ends cleanly to the rail
  drawRibbonBow(ctx, plaqueX - 2, midY, palette.bow);
  drawRibbonBow(ctx, plaqueX + plaqueW + 2, midY, palette.bow);
  ctx.restore();
}

const { LOBBY_MAT_TOP_Y } = STAGE_METRICS;
const LOBBY_MAT_X = 16;
const LOBBY_MAT_BOTTOM_MARGIN = 12;
const LOBBY_MAT_W = WIDTH - LOBBY_MAT_X * 2;
const LOBBY_MAT_H = HEIGHT - LOBBY_MAT_BOTTOM_MARGIN - LOBBY_MAT_TOP_Y;
const LOBBY_MAT_RADIUS = 26;
const LOBBY_GINGHAM_STEP = 22;
const LOBBY_LACE_STEP = 16;
/** Lane centres for the paw-print trails (left / right waiting lanes). */
const CUSTOMER_LANE_CENTERS: readonly number[] = [168, 552];
const PAW_TRAIL_STEPS = 6;
const PAW_TRAIL_STEP_Y = 34;

/** Cat paw print (pad + three toes), pointing up toward the counter. */
function tracePawPrint(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.moveTo(cx + size * 0.62, cy + size * 0.2);
  ctx.ellipse(cx, cy + size * 0.2, size * 0.62, size * 0.48, 0, 0, Math.PI * 2);
  for (const [dx, dy] of [[-0.62, -0.5], [0, -0.78], [0.62, -0.5]] as const) {
    const tx = cx + dx * size;
    const ty = cy + dy * size;
    ctx.moveTo(tx + size * 0.24, ty);
    ctx.arc(tx, ty, size * 0.24, 0, Math.PI * 2);
  }
}

function traceTopRoundedOpenBottomPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  bottomY: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w * 0.5, bottomY - y));
  ctx.beginPath();
  ctx.moveTo(x, bottomY);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, bottomY);
}

/**
 * Full-height pastel picnic-gingham lobby mat with lace trim, white stitching and tiny hearts / sparkles.
 * Extends seamlessly below y = 1080 on tall mobile viewports via ScaledStage.
 */
export function drawCustomerFloorMat(
  ctx: CanvasRenderingContext2D,
  hasQueuedGuests = true,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const isExtendedLobby = getStageLogicalHeight() > HEIGHT;
  if (
    sceneCacheRuntime.floorMatThemeId !== theme.id ||
    sceneCacheRuntime.floorMatHasGuests !== hasQueuedGuests ||
    sceneCacheRuntime.floorMatExtended !== isExtendedLobby
  ) {
    sceneCacheRuntime.floorMatCanvas = null;
    sceneCacheRuntime.floorMatThemeId = theme.id;
    sceneCacheRuntime.floorMatHasGuests = hasQueuedGuests;
    sceneCacheRuntime.floorMatExtended = isExtendedLobby;
  }
  if (!sceneCacheRuntime.floorMatCanvas) {
    const off = createOffscreenLayer();
    const offCtx = off?.getContext('2d');
    if (off && offCtx) {
      renderCustomerFloorMat(offCtx, hasQueuedGuests, theme, isExtendedLobby);
      sceneCacheRuntime.floorMatCanvas = off;
    }
  }
  if (sceneCacheRuntime.floorMatCanvas) {
    ctx.drawImage(sceneCacheRuntime.floorMatCanvas, 0, 0);
    return;
  }
  renderCustomerFloorMat(ctx, hasQueuedGuests, theme, isExtendedLobby);
}

function renderCustomerFloorMat(
  ctx: CanvasRenderingContext2D,
  hasQueuedGuests: boolean,
  theme: DrinkBarThemeConfig,
  isExtendedLobby: boolean
): void {
  const { palette } = theme;
  ctx.save();

  // Soft warm floor shadow cast beneath the bar kickplate
  const floorShadow = ctx.createLinearGradient(0, COUNTER_END_Y, 0, COUNTER_END_Y + 28);
  floorShadow.addColorStop(0, 'rgba(59, 40, 32, 0.16)');
  floorShadow.addColorStop(1, 'rgba(59, 40, 32, 0)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, COUNTER_END_Y + 1, WIDTH, 28);

  const matX = LOBBY_MAT_X;
  const matY = LOBBY_MAT_TOP_Y;
  const matW = LOBBY_MAT_W;
  const matH = isExtendedLobby ? HEIGHT - matY : LOBBY_MAT_H;
  const matBottomY = matY + matH;

  const traceMatShape = (): void => {
    if (isExtendedLobby) {
      traceTopRoundedOpenBottomPath(ctx, matX, matY, matW, matBottomY, LOBBY_MAT_RADIUS);
      ctx.closePath();
      return;
    }
    roundedRectPath(ctx, matX, matY, matW, matH, LOBBY_MAT_RADIUS);
  };

  // Ground drop shadow
  if (isExtendedLobby) {
    traceTopRoundedOpenBottomPath(ctx, matX + 2, matY + 4, matW, matBottomY, LOBBY_MAT_RADIUS);
    ctx.closePath();
  } else {
    roundedRectPath(ctx, matX + 2, matY + 4, matW, matH, LOBBY_MAT_RADIUS);
  }
  ctx.fillStyle = 'rgba(181, 115, 120, 0.16)';
  ctx.fill();

  // Warm rug base (pastel rose default / warm snow cream Noel)
  const matGrad = ctx.createLinearGradient(0, matY, 0, matY + LOBBY_MAT_H);
  matGrad.addColorStop(0, palette.matTop);
  matGrad.addColorStop(1, palette.matBottom);
  traceMatShape();
  ctx.fillStyle = matGrad;
  ctx.fill();

  // Woven gingham / Christmas tartan stripes (separate vertical & horizontal stripe tints)
  ctx.save();
  traceMatShape();
  ctx.clip();
  ctx.fillStyle = palette.matStripeV;
  for (let x = matX + 6; x < matX + matW; x += LOBBY_GINGHAM_STEP * 2) {
    ctx.fillRect(x, matY, LOBBY_GINGHAM_STEP, matH);
  }
  ctx.fillStyle = palette.matStripeH;
  for (let y = matY + 8; y < matY + matH; y += LOBBY_GINGHAM_STEP * 2) {
    ctx.fillRect(matX, y, matW, LOBBY_GINGHAM_STEP);
  }
  ctx.restore();

  // Rim (leave bottom edge open when extending below y = 1080)
  if (isExtendedLobby) {
    traceTopRoundedOpenBottomPath(ctx, matX, matY, matW, matBottomY, LOBBY_MAT_RADIUS);
  } else {
    roundedRectPath(ctx, matX, matY, matW, matH, LOBBY_MAT_RADIUS);
  }
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = palette.matRim;
  ctx.stroke();

  // White lace scallops hanging just inside the top edge
  ctx.beginPath();
  const laceY = matY + 1.5;
  const laceStart = matX + LOBBY_MAT_RADIUS - 6;
  const laceEnd = matX + matW - LOBBY_MAT_RADIUS + 6;
  for (let x = laceStart; x + LOBBY_LACE_STEP <= laceEnd; x += LOBBY_LACE_STEP) {
    ctx.moveTo(x, laceY);
    ctx.arc(x + LOBBY_LACE_STEP * 0.5, laceY, LOBBY_LACE_STEP * 0.5, Math.PI, 0, true);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = palette.matLaceStroke;
  ctx.stroke();

  // White running stitch
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineCap = 'round';
  if (isExtendedLobby) {
    traceTopRoundedOpenBottomPath(ctx, matX + 9, matY + 13, matW - 18, matBottomY, LOBBY_MAT_RADIUS - 9);
  } else {
    roundedRectPath(ctx, matX + 9, matY + 13, matW - 18, matH - 21, LOBBY_MAT_RADIUS - 9);
  }
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.stroke();
  ctx.restore();

  // Corner charms: butter-yellow sparkles top, and bottom hearts (when not extended into DOM layer)
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  if (!isExtendedLobby) {
    ctx.beginPath();
    traceHeart(ctx, matX + 26, matY + matH - 20, 11);
    traceHeart(ctx, matX + matW - 26, matY + matH - 20, 11);
    ctx.fillStyle = palette.matCharmBottom;
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  traceSparkle(ctx, matX + 30, matY + 26, 6.5);
  traceSparkle(ctx, matX + matW - 30, matY + 26, 6.5);
  ctx.fillStyle = '#FCE397';
  ctx.fill();
  ctx.stroke();

  // Paw-print trails walking up each waiting lane toward the counter (only with guests)
  if (hasQueuedGuests) {
    ctx.beginPath();
    for (const laneX of CUSTOMER_LANE_CENTERS) {
      for (let i = 0; i < PAW_TRAIL_STEPS; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        tracePawPrint(ctx, laneX + side * 10, matY + LOBBY_MAT_H - 28 - i * PAW_TRAIL_STEP_Y, 6.5);
      }
    }
    ctx.fillStyle = palette.matPawTint;
    ctx.fill();
  }

  ctx.restore();
}
