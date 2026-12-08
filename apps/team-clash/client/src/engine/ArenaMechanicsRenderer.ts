import { FLASH_KEYWORD_CONFIG, LIKE_BARRAGE_CONFIG } from '../../../shared/constants/clashConfig';

/**
 * Canvas drawing for the Like Barrage meter / popup and the Flash Keyword mystery box / claim
 * banner. Pure drawing (the engine owns timers); gradients are built once and reused (Zero GC).
 */

const FONT_STACK = '"Be Vietnam Pro", "Montserrat", sans-serif';
const METER_LABEL_FONT = `900 13px ${FONT_STACK}`;
const POPUP_FONT = `italic 900 28px ${FONT_STACK}`;
const WORD_FONT = `900 28px ${FONT_STACK}`;
const HINT_FONT = `italic 900 15px ${FONT_STACK}`;
const CLAIM_BANNER_FONT = `italic 900 21px ${FONT_STACK}`;

const OUTLINE_COLOR = 'rgba(10, 6, 24, 0.95)';
const HEART_COLOR = '#FF4F9A';
const HEART_GLOW = 'rgba(255, 79, 154, 0.55)';
const METER_BG = 'rgba(6, 8, 20, 0.8)';
const METER_TRACK = 'rgba(255, 255, 255, 0.16)';
const METER_SHEEN = 'rgba(255, 255, 255, 0.45)';
const WHITE = '#FFFFFF';

const BOX_BODY = '#6D28D9';
const BOX_LID = '#8B5CF6';
const BOX_SHADE = 'rgba(46, 16, 101, 0.55)';
const RIBBON = '#FACC15';
const RIBBON_EDGE = '#A16207';
const RAY_COLOR = 'rgba(253, 224, 71, 0.16)';
const WORD_PLATE_BG = 'rgba(10, 6, 24, 0.9)';
const HINT_FILL = '#FDE047';
const TIMER_TRACK = 'rgba(6, 8, 20, 0.7)';
const TIMER_FILL = '#FDE047';
const TIMER_URGENT_FILL = '#FB7185';

/** Meter row: [heart] [track] [count] centered under the fighter. */
const METER_HEART_SIZE = 9;
const METER_GAP = 7;
const METER_LABEL_WIDTH = 52;
const METER_PADDING_X = 9;
const METER_ROW_HEIGHT = 22;
const METER_ROW_WIDTH =
  METER_HEART_SIZE * 2 + METER_GAP + LIKE_BARRAGE_CONFIG.BAR_TRACK_WIDTH + METER_GAP + METER_LABEL_WIDTH;

const POPUP_POP_SEC = 0.22;
const POPUP_RISE_PX = 26;
const POPUP_FADE_FROM = 0.7;
const POPUP_MAX_WIDTH = 260;

const BOX_RAY_COUNT = 10;
const BOX_RAY_LENGTH = 60;
const BOX_RAY_HALF_ANGLE = 0.13;
const BOX_GLOW_RADIUS = 62;
const BOX_LID_HEIGHT_RATIO = 0.28;
const BOX_LID_OVERHANG = 5;
const BOX_RIBBON_WIDTH = 9;
const BOX_BOW_RX = 8;
const BOX_BOW_RY = 5;
const BOX_POP_OVERSHOOT = 1.7;
const PLATE_RADIUS = 14;
const PLATE_TEXT_INSET_X = 10;
const PLATE_WORD_OFFSET_Y = -3;
const TIMER_HEIGHT = 4;
const TIMER_INSET_X = 12;
const TIMER_OFFSET_FROM_PLATE_BOTTOM = 9;
const HINT_MAX_WIDTH = 340;

const CLAIM_POP_SEC = 0.25;
const CLAIM_FADE_FROM = 0.75;
const CLAIM_BANNER_HEIGHT = 40;
const CLAIM_BANNER_PADDING_X = 18;
const CLAIM_EDGE_MARGIN = 16;

const TWO_PI = Math.PI * 2;

function easeOutBack(t: number): number {
  const c3 = BOX_POP_OVERSHOOT + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + BOX_POP_OVERSHOOT * u * u;
}

/** Classic two-lobe heart centered on (cx, cy); `size` ≈ half its width. */
function traceHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.9);
  ctx.bezierCurveTo(cx - size * 1.3, cy + size * 0.1, cx - size * 0.9, cy - size, cx, cy - size * 0.35);
  ctx.bezierCurveTo(cx + size * 0.9, cy - size, cx + size * 1.3, cy + size * 0.1, cx, cy + size * 0.9);
  ctx.closePath();
}

export class ArenaMechanicsRenderer {
  private boxGlow: CanvasGradient | null = null;

  /** Width of the claim banner text, measured once per claim (not per frame). */
  public measureClaimLabel(ctx: CanvasRenderingContext2D, label: string): number {
    ctx.save();
    ctx.font = CLAIM_BANNER_FONT;
    const width = ctx.measureText(label).width;
    ctx.restore();
    return width;
  }

  /** Thin "♥ ▬▬▬ 37/100" meter under a fighter. */
  public renderLikeMeter(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    ratio: number,
    label: string,
    teamColor: string,
    time: number
  ): void {
    const clamped = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
    const isHot = clamped >= LIKE_BARRAGE_CONFIG.BAR_HOT_RATIO;
    const left = centerX - METER_ROW_WIDTH * 0.5;
    const trackX = left + METER_HEART_SIZE * 2 + METER_GAP;
    const trackW = LIKE_BARRAGE_CONFIG.BAR_TRACK_WIDTH;
    const barH = LIKE_BARRAGE_CONFIG.BAR_HEIGHT;

    ctx.save();

    // Capsule background keeps it readable on both halves of the arena
    ctx.fillStyle = METER_BG;
    ctx.beginPath();
    ctx.roundRect(
      left - METER_PADDING_X,
      centerY - METER_ROW_HEIGHT * 0.5,
      METER_ROW_WIDTH + METER_PADDING_X * 2,
      METER_ROW_HEIGHT,
      METER_ROW_HEIGHT * 0.5
    );
    ctx.fill();

    // Heart icon (beats faster once the meter is nearly full)
    const beatSpeed = isHot ? 14 : 5;
    const beat = 1 + Math.max(0, Math.sin(time * beatSpeed)) * (isHot ? 0.22 : 0.08);
    const heartX = left + METER_HEART_SIZE;
    if (isHot) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = HEART_GLOW;
      traceHeart(ctx, heartX, centerY, METER_HEART_SIZE * beat * 1.5);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = HEART_COLOR;
    traceHeart(ctx, heartX, centerY, METER_HEART_SIZE * beat);
    ctx.fill();

    // Track + team-colored fill
    ctx.fillStyle = METER_TRACK;
    ctx.beginPath();
    ctx.roundRect(trackX, centerY - barH * 0.5, trackW, barH, barH * 0.5);
    ctx.fill();
    if (clamped > 0) {
      const fillW = Math.max(barH, trackW * clamped);
      ctx.fillStyle = teamColor;
      ctx.beginPath();
      ctx.roundRect(trackX, centerY - barH * 0.5, fillW, barH, barH * 0.5);
      ctx.fill();
      ctx.fillStyle = METER_SHEEN;
      ctx.fillRect(trackX + barH * 0.5, centerY - barH * 0.5 + 1, fillW - barH, 1.5);
      if (isHot) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(time * 10);
        ctx.fillRect(trackX, centerY - barH, fillW, barH * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // current/target counter
    ctx.font = METER_LABEL_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = WHITE;
    ctx.fillText(label, trackX + trackW + METER_GAP, centerY + 1, METER_LABEL_WIDTH);

    ctx.restore();
  }

  /** "LIKE BARRAGE!" pop above a fighter; `remaining` counts down from POPUP_SEC. */
  public renderBarragePopup(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    remaining: number,
    label: string
  ): void {
    const elapsed = LIKE_BARRAGE_CONFIG.POPUP_SEC - remaining;
    const progress = elapsed / LIKE_BARRAGE_CONFIG.POPUP_SEC;
    const popT = Math.min(1, elapsed / POPUP_POP_SEC);
    const scale = 1 + 0.4 * (1 - popT) * (1 - popT);
    const alpha =
      progress < POPUP_FADE_FROM ? 1 : Math.max(0, 1 - (progress - POPUP_FADE_FROM) / (1 - POPUP_FADE_FROM));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y - progress * POPUP_RISE_PX);
    ctx.scale(scale, scale);
    ctx.font = POPUP_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = HEART_COLOR;
    ctx.lineWidth = 11;
    ctx.strokeText(label, 0, 0, POPUP_MAX_WIDTH);
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 5;
    ctx.strokeText(label, 0, 0, POPUP_MAX_WIDTH);
    ctx.fillStyle = WHITE;
    ctx.fillText(label, 0, 0, POPUP_MAX_WIDTH);
    ctx.restore();
  }

  /**
   * Horizontal mystery-box ticket: glowing gift box + keyword plate (with its lifetime bar), hint
   * line below. `age` = seconds since it appeared; `alpha` < 1 while it fades out after expiring.
   */
  public renderKeywordBox(
    ctx: CanvasRenderingContext2D,
    stageWidth: number,
    word: string,
    hint: string,
    age: number,
    remaining: number,
    alpha: number,
    time: number
  ): void {
    const size = FLASH_KEYWORD_CONFIG.BOX_SIZE;
    const half = size * 0.5;
    const plateW = FLASH_KEYWORD_CONFIG.PLATE_WIDTH;
    const plateH = FLASH_KEYWORD_CONFIG.PLATE_HEIGHT;
    const boxSpan = size + BOX_LID_OVERHANG * 2;
    const groupW = boxSpan + FLASH_KEYWORD_CONFIG.PLATE_GAP_X + plateW;
    const boxX = -groupW * 0.5 + boxSpan * 0.5;
    const plateX = -groupW * 0.5 + boxSpan + FLASH_KEYWORD_CONFIG.PLATE_GAP_X;
    const cy = FLASH_KEYWORD_CONFIG.BOX_CENTER_Y + Math.sin(time * 2.4) * FLASH_KEYWORD_CONFIG.BOB_PX;
    const appear = Math.min(1, age / FLASH_KEYWORD_CONFIG.POP_IN_SEC);
    const scale = Math.max(0.01, easeOutBack(appear)) * (0.85 + 0.15 * alpha);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(stageWidth * 0.5, cy);
    ctx.scale(scale, scale);

    // 1. Rotating light rays + soft glow behind the gift box (additive)
    ctx.save();
    ctx.translate(boxX, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = this.resolveBoxGlow(ctx);
    ctx.beginPath();
    ctx.arc(0, 0, BOX_GLOW_RADIUS, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = RAY_COLOR;
    const rayBase = time * 0.6;
    ctx.beginPath();
    for (let i = 0; i < BOX_RAY_COUNT; i++) {
      const angle = rayBase + (i / BOX_RAY_COUNT) * TWO_PI;
      ctx.moveTo(0, 0);
      ctx.lineTo(
        Math.cos(angle - BOX_RAY_HALF_ANGLE) * BOX_RAY_LENGTH,
        Math.sin(angle - BOX_RAY_HALF_ANGLE) * BOX_RAY_LENGTH
      );
      ctx.lineTo(
        Math.cos(angle + BOX_RAY_HALF_ANGLE) * BOX_RAY_LENGTH,
        Math.sin(angle + BOX_RAY_HALF_ANGLE) * BOX_RAY_LENGTH
      );
      ctx.closePath();
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // 2. Gift box: body, lid, ribbon and bow (gentle wobble)
    ctx.rotate(Math.sin(time * 3.1) * 0.06);
    const lidH = size * BOX_LID_HEIGHT_RATIO;
    ctx.fillStyle = BOX_BODY;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-half, -half + lidH, size, size - lidH, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = BOX_SHADE;
    ctx.fillRect(-half + 3, -half + lidH + 3, size - 6, 5);
    ctx.fillStyle = BOX_LID;
    ctx.beginPath();
    ctx.roundRect(-half - BOX_LID_OVERHANG, -half, size + BOX_LID_OVERHANG * 2, lidH, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = RIBBON;
    ctx.strokeStyle = RIBBON_EDGE;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-BOX_RIBBON_WIDTH * 0.5, -half, BOX_RIBBON_WIDTH, size);
    ctx.strokeRect(-BOX_RIBBON_WIDTH * 0.5, -half, BOX_RIBBON_WIDTH, size);
    ctx.beginPath();
    ctx.ellipse(-BOX_BOW_RX, -half - BOX_BOW_RY, BOX_BOW_RX, BOX_BOW_RY, -0.5, 0, TWO_PI);
    ctx.ellipse(BOX_BOW_RX, -half - BOX_BOW_RY, BOX_BOW_RX, BOX_BOW_RY, 0.5, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 3. Keyword plate (big, high-contrast) with the lifetime bar along its bottom edge
    ctx.fillStyle = WORD_PLATE_BG;
    ctx.strokeStyle = RIBBON;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(plateX, -plateH * 0.5, plateW, plateH, PLATE_RADIUS);
    ctx.fill();
    ctx.stroke();
    ctx.font = WORD_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = WHITE;
    ctx.fillText(word, plateX + plateW * 0.5, PLATE_WORD_OFFSET_Y, plateW - PLATE_TEXT_INSET_X * 2);

    const timerW = plateW - TIMER_INSET_X * 2;
    const timerY = plateH * 0.5 - TIMER_OFFSET_FROM_PLATE_BOTTOM;
    const lifeRatio = Math.max(0, Math.min(1, remaining / FLASH_KEYWORD_CONFIG.LIFETIME_SEC));
    ctx.fillStyle = TIMER_TRACK;
    ctx.fillRect(plateX + TIMER_INSET_X, timerY, timerW, TIMER_HEIGHT);
    if (lifeRatio > 0) {
      ctx.fillStyle = remaining <= FLASH_KEYWORD_CONFIG.URGENT_SEC ? TIMER_URGENT_FILL : TIMER_FILL;
      ctx.fillRect(plateX + TIMER_INSET_X, timerY, timerW * lifeRatio, TIMER_HEIGHT);
    }

    // 4. Hint line under the ticket
    const hintY = FLASH_KEYWORD_CONFIG.HINT_OFFSET_BELOW_CENTER_Y;
    const hintMaxW = Math.min(HINT_MAX_WIDTH, stageWidth - 40);
    ctx.font = HINT_FONT;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 4;
    ctx.strokeText(hint, 0, hintY, hintMaxW);
    ctx.fillStyle = HINT_FILL;
    ctx.fillText(hint, 0, hintY, hintMaxW);

    ctx.restore();
  }

  /** "{user} CLAIMED BONUS FOR {team}!" pill; `remaining` counts down from CLAIM_BANNER_SEC. */
  public renderClaimBanner(
    ctx: CanvasRenderingContext2D,
    stageWidth: number,
    remaining: number,
    label: string,
    labelWidth: number,
    teamColor: string
  ): void {
    const elapsed = FLASH_KEYWORD_CONFIG.CLAIM_BANNER_SEC - remaining;
    const progress = elapsed / FLASH_KEYWORD_CONFIG.CLAIM_BANNER_SEC;
    const popT = Math.min(1, elapsed / CLAIM_POP_SEC);
    const scale = 0.6 + 0.4 * easeOutBack(popT);
    const alpha =
      progress < CLAIM_FADE_FROM ? 1 : Math.max(0, 1 - (progress - CLAIM_FADE_FROM) / (1 - CLAIM_FADE_FROM));
    const maxPillW = stageWidth - CLAIM_EDGE_MARGIN * 2;
    const pillW = Math.min(maxPillW, labelWidth + CLAIM_BANNER_PADDING_X * 2);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(stageWidth * 0.5, FLASH_KEYWORD_CONFIG.BOX_CENTER_Y);
    ctx.scale(scale, scale);
    ctx.fillStyle = teamColor;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, -CLAIM_BANNER_HEIGHT * 0.5, pillW, CLAIM_BANNER_HEIGHT, CLAIM_BANNER_HEIGHT * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.font = CLAIM_BANNER_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 4;
    const textMaxW = pillW - CLAIM_BANNER_PADDING_X;
    ctx.strokeText(label, 0, 1, textMaxW);
    ctx.fillStyle = WHITE;
    ctx.fillText(label, 0, 1, textMaxW);
    ctx.restore();
  }

  /** Radial glow in box-local coordinates: built once, valid for every frame. */
  private resolveBoxGlow(ctx: CanvasRenderingContext2D): CanvasGradient {
    if (!this.boxGlow) {
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, BOX_GLOW_RADIUS);
      gradient.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
      gradient.addColorStop(0.45, 'rgba(192, 132, 252, 0.3)');
      gradient.addColorStop(1, 'rgba(192, 132, 252, 0)');
      this.boxGlow = gradient;
    }
    return this.boxGlow;
  }
}
