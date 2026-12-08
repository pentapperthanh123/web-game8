import {
  MAX_ROUND_COUNTDOWN_SECONDS,
  ROUND_COUNTDOWN_FX,
} from '../../../shared/constants/clashConfig';

interface DigitStyle {
  fill: string;
  stroke: string;
  glow: string;
}

/** 5 & 4: white on dark outline. */
const CALM_DIGIT_STYLE: DigitStyle = {
  fill: '#FFFFFF',
  stroke: '#140B2E',
  glow: 'rgba(255, 255, 255, 0.55)',
};
/** 3 & 2: yellow-orange. */
const TENSE_DIGIT_STYLE: DigitStyle = {
  fill: '#FFB21E',
  stroke: '#3B1600',
  glow: 'rgba(255, 140, 0, 0.6)',
};
/** 1: neon red-pink, shaking. */
const FINAL_DIGIT_STYLE: DigitStyle = {
  fill: '#FF2E7E',
  stroke: '#2A0013',
  glow: 'rgba(255, 46, 126, 0.75)',
};
const TENSE_DIGIT_MAX = 3;

const FONT_STACK = '"Be Vietnam Pro", "Montserrat", sans-serif';
const DIGIT_FONT = `italic 900 230px ${FONT_STACK}`;
const TITLE_FONT = `italic 900 34px ${FONT_STACK}`;
const BANNER_FONT = `italic 900 132px ${FONT_STACK}`;
const TITLE_FILL = '#FFE9A8';
const TITLE_STROKE = 'rgba(12, 6, 28, 0.95)';
const BANNER_FILL = '#FFF6D5';
const BANNER_STROKE = '#6B1A00';
const BANNER_GLOW = 'rgba(255, 190, 60, 0.75)';
const BANNER_STREAK = 'rgba(255, 236, 170, 0.55)';

const VIGNETTE_RGB = '6, 4, 20';
const VIGNETTE_INNER = `rgba(${VIGNETTE_RGB}, ${ROUND_COUNTDOWN_FX.VIGNETTE_PEAK_ALPHA})`;
const VIGNETTE_MID = `rgba(${VIGNETTE_RGB}, ${ROUND_COUNTDOWN_FX.VIGNETTE_PEAK_ALPHA * 0.55})`;
const VIGNETTE_OUTER = `rgba(${VIGNETTE_RGB}, 0)`;

/** Digit fades in over this long right after it pops in. */
const DIGIT_FADE_IN_SEC = 0.06;
/** Ring that bursts out of each new digit. */
const POP_RING_START_RADIUS = 110;
const POP_RING_GROWTH = 130;
const POP_RING_PEAK_ALPHA = 0.55;
/** FIGHT! banner: overshoot peak, when it peaks, when it settles and when it starts fading. */
const BANNER_START_SCALE = 0.4;
const BANNER_PEAK_SCALE = 1.18;
const BANNER_PEAK_AT = 0.25;
const BANNER_SETTLE_AT = 0.45;
const BANNER_FADE_FROM = 0.6;
const BANNER_STREAK_HEIGHT = 120;

/** Pre-built digit strings so the per-frame path never formats numbers (Zero GC). */
const DIGIT_LABELS: readonly string[] = Array.from(
  { length: MAX_ROUND_COUNTDOWN_SECONDS + 1 },
  (_, i) => String(i)
);

function resolveDigitStyle(digit: number): DigitStyle {
  if (digit <= 1) return FINAL_DIGIT_STYLE;
  if (digit <= TENSE_DIGIT_MAX) return TENSE_DIGIT_STYLE;
  return CALM_DIGIT_STYLE;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/**
 * Screen-space pre-round countdown ("ROUND X — GET READY!" + popping 5..1) and the "FIGHT!"
 * burst that follows it. Pure drawing: the engine owns all timers.
 */
export class RoundCountdownRenderer {
  private vignette: CanvasGradient | null = null;
  private vignetteCx = Number.NaN;
  private vignetteCy = Number.NaN;
  private vignetteRadius = Number.NaN;

  public renderCountdown(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    centerY: number,
    remainingSeconds: number,
    title: string,
    time: number
  ): void {
    const centerX = width * 0.5;
    const digit = Math.max(1, Math.min(MAX_ROUND_COUNTDOWN_SECONDS, Math.ceil(remainingSeconds)));
    const elapsedInDigit = Math.max(0, digit - remainingSeconds);
    const popT = Math.min(1, elapsedInDigit / ROUND_COUNTDOWN_FX.POP_DURATION_SEC);
    const scale =
      1 + (ROUND_COUNTDOWN_FX.POP_START_SCALE - 1) * (1 - easeOutCubic(popT));
    const style = resolveDigitStyle(digit);

    ctx.save();

    // 1. Soft dark vignette behind the digits (fighters stay visible around it)
    ctx.fillStyle = this.resolveVignette(ctx, centerX, centerY, width);
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    // 2. Title line (maxWidth keeps Vietnamese text inside 720px safe zone)
    const titleY = centerY - ROUND_COUNTDOWN_FX.TITLE_OFFSET_ABOVE_NUMBER_PX;
    const titleMaxWidth = width - 48;
    ctx.font = TITLE_FONT;
    ctx.lineWidth = 8;
    ctx.strokeStyle = TITLE_STROKE;
    ctx.strokeText(title, centerX, titleY, titleMaxWidth);
    ctx.fillStyle = TITLE_FILL;
    ctx.fillText(title, centerX, titleY, titleMaxWidth);

    // 3. Burst ring of the freshly popped digit
    if (popT < 1) {
      ctx.globalAlpha = (1 - popT) * POP_RING_PEAK_ALPHA;
      ctx.strokeStyle = style.glow;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(centerX, centerY, POP_RING_START_RADIUS + popT * POP_RING_GROWTH, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. The digit: glow halo (additive) → dark outline → fill
    const shake =
      digit <= 1 ? ROUND_COUNTDOWN_FX.FINAL_DIGIT_SHAKE_PX : 0;
    const shakeX = shake > 0 ? Math.sin(time * 61) * shake : 0;
    const shakeY = shake > 0 ? Math.cos(time * 47) * shake * 0.6 : 0;
    const label = DIGIT_LABELS[digit];

    ctx.translate(centerX + shakeX, centerY + shakeY);
    ctx.scale(scale, scale);
    ctx.font = DIGIT_FONT;
    ctx.globalAlpha = Math.min(1, elapsedInDigit / DIGIT_FADE_IN_SEC);

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = style.glow;
    ctx.lineWidth = 36;
    ctx.strokeText(label, 0, 0);
    ctx.lineWidth = 22;
    ctx.strokeText(label, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = 14;
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = style.fill;
    ctx.fillText(label, 0, 0);

    ctx.restore();
  }

  /** `remainingSeconds` counts down from ROUND_COUNTDOWN_FX.START_BANNER_SEC to 0. */
  public renderStartBanner(
    ctx: CanvasRenderingContext2D,
    width: number,
    centerY: number,
    remainingSeconds: number,
    label: string
  ): void {
    const t = 1 - remainingSeconds / ROUND_COUNTDOWN_FX.START_BANNER_SEC;
    let scale: number;
    if (t < BANNER_PEAK_AT) {
      scale =
        BANNER_START_SCALE +
        (BANNER_PEAK_SCALE - BANNER_START_SCALE) * easeOutCubic(t / BANNER_PEAK_AT);
    } else if (t < BANNER_SETTLE_AT) {
      const settleT = (t - BANNER_PEAK_AT) / (BANNER_SETTLE_AT - BANNER_PEAK_AT);
      scale = BANNER_PEAK_SCALE + (1 - BANNER_PEAK_SCALE) * settleT;
    } else {
      scale = 1;
    }
    const alpha = t < BANNER_FADE_FROM ? 1 : Math.max(0, 1 - (t - BANNER_FADE_FROM) / (1 - BANNER_FADE_FROM));
    const centerX = width * 0.5;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Horizontal light streak behind the word
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = BANNER_STREAK;
    const streakHeight = BANNER_STREAK_HEIGHT * (1 - t * 0.6);
    ctx.fillRect(0, centerY - streakHeight * 0.5, width, streakHeight);

    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);
    ctx.font = BANNER_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const bannerMaxWidth = width - 48;
    ctx.strokeStyle = BANNER_GLOW;
    ctx.lineWidth = 34;
    ctx.strokeText(label, 0, 0, bannerMaxWidth);

    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = BANNER_STROKE;
    ctx.lineWidth = 14;
    ctx.strokeText(label, 0, 0, bannerMaxWidth);
    ctx.fillStyle = BANNER_FILL;
    ctx.fillText(label, 0, 0, bannerMaxWidth);

    ctx.restore();
  }

  /** Radial gradient is rebuilt only when the stage size / anchor changes. */
  private resolveVignette(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    width: number
  ): CanvasGradient {
    const radius = width * ROUND_COUNTDOWN_FX.VIGNETTE_RADIUS_RATIO;
    if (
      !this.vignette ||
      cx !== this.vignetteCx ||
      cy !== this.vignetteCy ||
      radius !== this.vignetteRadius
    ) {
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, VIGNETTE_INNER);
      gradient.addColorStop(0.55, VIGNETTE_MID);
      gradient.addColorStop(1, VIGNETTE_OUTER);
      this.vignette = gradient;
      this.vignetteCx = cx;
      this.vignetteCy = cy;
      this.vignetteRadius = radius;
    }
    return this.vignette;
  }
}
