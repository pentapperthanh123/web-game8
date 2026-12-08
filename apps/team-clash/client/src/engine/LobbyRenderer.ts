import { LOBBY_SCREEN } from '../../../shared/constants/clashConfig';
import type { ViewerSummary } from '../../../shared/types/clash';
import { ARENA_FIGHTER_Y } from './clashLayout';

/** Localized lobby strings + early joiners; mutated in place by the view (Zero GC per frame). */
export interface LobbyFrameData {
  title: string;
  badge: string;
  howToPlayTitle: string;
  /** Exactly LOBBY_STEP_COUNT entries each. */
  stepTitles: string[];
  stepDescs: string[];
  readyTag: string;
  /** Uppercase chat keys of each team (shown on the demo keycaps). */
  leftKey: string;
  rightKey: string;
  leftJoiners: readonly ViewerSummary[];
  rightJoiners: readonly ViewerSummary[];
}

export const LOBBY_STEP_COUNT = 3;

export function createLobbyFrameData(): LobbyFrameData {
  return {
    title: '',
    badge: '',
    howToPlayTitle: '',
    stepTitles: ['', '', ''],
    stepDescs: ['', '', ''],
    readyTag: '',
    leftKey: '',
    rightKey: '',
    leftJoiners: [],
    rightJoiners: [],
  };
}

export type AvatarResolver = (url?: string) => HTMLImageElement | null;

const STEP_ICONS: readonly string[] = ['💬', '⚡', '🏆'];

const FONT_STACK = '"Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const TITLE_FONT = `italic 900 46px ${FONT_STACK}`;
const BADGE_FONT = `900 15px ${FONT_STACK}`;
const CARD_TITLE_FONT = `italic 900 22px ${FONT_STACK}`;
const STEP_ICON_FONT = `24px ${FONT_STACK}`;
const STEP_TITLE_FONT = `900 17px ${FONT_STACK}`;
const STEP_DESC_FONT = `600 14px ${FONT_STACK}`;
const KEYCAP_FONT = `900 20px ${FONT_STACK}`;
const TAG_FONT = `900 12px ${FONT_STACK}`;

const TEXT_OUTLINE = 'rgba(10, 6, 24, 0.92)';
const TITLE_FILL = '#FFFFFF';
const BADGE_BG = 'rgba(12, 16, 28, 0.86)';
const BADGE_BORDER = 'rgba(255, 255, 255, 0.35)';
const BADGE_DOT = '#FF3B5C';
const CARD_TITLE_FILL = '#FFE9A8';
const STEP_TITLE_FILL = '#FFFFFF';
const STEP_DESC_FILL = '#CBD5E1';
const DEMO_TRACK_BG = 'rgba(255, 255, 255, 0.12)';
const DEMO_MARKER = '#FFFFFF';
const KEYCAP_TEXT = '#FFFFFF';
const KEYCAP_ACTIVE_BORDER = '#FFFFFF';
const TAG_TEXT = '#FFFFFF';
const JOINER_PLACEHOLDER_BG = 'rgba(12, 16, 28, 0.9)';
/** Placeholder "head" dot inside an avatar that has not loaded (or has no URL). */
const JOINER_PLACEHOLDER_DOT_RATIO = 0.42;
const JOINER_PLACEHOLDER_DOT_ALPHA = 0.75;

const TITLE_SIDE_PADDING = 40;
const BADGE_HEIGHT = 30;
const BADGE_PADDING_X = 16;
const BADGE_DOT_RADIUS = 4.5;
const BADGE_DOT_GAP = 10;
const CARD_PADDING_X = 24;
const CARD_TITLE_OFFSET_Y = 32;
const STEPS_TOP_OFFSET_Y = 52;
const STEP_ROW_HEIGHT = 46;
const STEP_ICON_X = 34;
const STEP_TEXT_X = 62;
const STEP_TITLE_BASELINE = 17;
const STEP_DESC_BASELINE = 37;
const DEMO_CENTER_OFFSET_Y = 216;
const KEYCAP_WIDTH = 46;
const KEYCAP_HEIGHT = 36;
const KEYCAP_RADIUS = 9;
const KEYCAP_PRESS_PX = 2;
const DEMO_BAR_GAP_X = 16;
const DEMO_BAR_HEIGHT = 12;
const DEMO_SWING = 0.22;
const DEMO_MARKER_RADIUS = 7;
const TAG_HEIGHT = 20;
const TAG_PADDING_X = 8;
const TAG_GAP_X = 8;

function measureCached(
  ctx: CanvasRenderingContext2D,
  text: string,
  cache: { text: string; width: number }
): number {
  if (cache.text !== text) {
    cache.text = text;
    cache.width = ctx.measureText(text).width;
  }
  return cache.width;
}

/**
 * LOBBY intro screen, drawn on the canvas over the idle arena: preset title + blinking waiting
 * badge, early-joiner avatars under each fighter and the How-to-Play card with a looping
 * "G / B pushes the bar" demo. All geometry is constant (stage px); nothing allocates per frame.
 */
export class LobbyRenderer {
  private cardBorder: CanvasGradient | null = null;
  private cardBorderWidth = Number.NaN;
  private readonly badgeMeasure = { text: '', width: 0 };
  private readonly tagMeasure = { text: '', width: 0 };

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    time: number,
    data: LobbyFrameData,
    leftColor: string,
    rightColor: string,
    leftFighterX: number,
    rightFighterX: number,
    resolveAvatar: AvatarResolver
  ): void {
    ctx.save();
    ctx.lineJoin = 'round';
    this.renderHeader(ctx, width, time, data);
    this.renderJoiners(ctx, data.leftJoiners, leftFighterX, leftColor, 1, data.readyTag, resolveAvatar);
    this.renderJoiners(ctx, data.rightJoiners, rightFighterX, rightColor, -1, data.readyTag, resolveAvatar);
    this.renderCard(ctx, width, time, data, leftColor, rightColor);
    ctx.restore();
  }

  private renderHeader(
    ctx: CanvasRenderingContext2D,
    width: number,
    time: number,
    data: LobbyFrameData
  ): void {
    const centerX = width * 0.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Preset title
    ctx.font = TITLE_FONT;
    ctx.lineWidth = 9;
    ctx.strokeStyle = TEXT_OUTLINE;
    const titleMaxWidth = width - TITLE_SIDE_PADDING * 2;
    ctx.strokeText(data.title, centerX, LOBBY_SCREEN.TITLE_Y, titleMaxWidth);
    ctx.fillStyle = TITLE_FILL;
    ctx.fillText(data.title, centerX, LOBBY_SCREEN.TITLE_Y, titleMaxWidth);

    // Softly blinking "waiting" badge
    ctx.font = BADGE_FONT;
    const textWidth = Math.min(
      measureCached(ctx, data.badge, this.badgeMeasure),
      titleMaxWidth - BADGE_PADDING_X * 2
    );
    const pillWidth = textWidth + BADGE_PADDING_X * 2 + BADGE_DOT_RADIUS * 2 + BADGE_DOT_GAP;
    const pillX = centerX - pillWidth * 0.5;
    const pillY = LOBBY_SCREEN.BADGE_Y - BADGE_HEIGHT * 0.5;
    const blink = 0.72 + 0.28 * Math.sin(time * 4);

    ctx.globalAlpha = blink;
    ctx.fillStyle = BADGE_BG;
    ctx.strokeStyle = BADGE_BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillWidth, BADGE_HEIGHT, BADGE_HEIGHT * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.sin(time * 6));
    ctx.fillStyle = BADGE_DOT;
    ctx.beginPath();
    ctx.arc(pillX + BADGE_PADDING_X + BADGE_DOT_RADIUS, LOBBY_SCREEN.BADGE_Y, BADGE_DOT_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = blink;
    ctx.fillStyle = TITLE_FILL;
    ctx.textAlign = 'left';
    ctx.fillText(
      data.badge,
      pillX + BADGE_PADDING_X + BADGE_DOT_RADIUS * 2 + BADGE_DOT_GAP,
      LOBBY_SCREEN.BADGE_Y + 1,
      textWidth
    );
    ctx.globalAlpha = 1;
  }

  /** `towardCenter` = +1 for the left fighter (tag on the right), -1 for the right fighter. */
  private renderJoiners(
    ctx: CanvasRenderingContext2D,
    joiners: readonly ViewerSummary[],
    fighterX: number,
    teamColor: string,
    towardCenter: 1 | -1,
    readyTag: string,
    resolveAvatar: AvatarResolver
  ): void {
    const count = joiners.length;
    if (count === 0) return;

    const radius = LOBBY_SCREEN.JOINER_AVATAR_RADIUS;
    const spacing = LOBBY_SCREEN.JOINER_SPACING_X;
    const rowY = ARENA_FIGHTER_Y + LOBBY_SCREEN.JOINER_ROW_OFFSET_BELOW_FEET_Y;
    const firstX = fighterX - ((count - 1) * spacing) * 0.5;

    for (let i = 0; i < count; i++) {
      const joiner = joiners[i];
      const x = firstX + i * spacing;
      const img = resolveAvatar(joiner.avatarUrl);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, rowY, radius, 0, Math.PI * 2);
      ctx.clip();
      if (img) {
        ctx.drawImage(img, x - radius, rowY - radius, radius * 2, radius * 2);
      } else {
        // Dark disc + team dot so the placeholder never blends into the team-colored backdrop
        ctx.fillStyle = JOINER_PLACEHOLDER_BG;
        ctx.fillRect(x - radius, rowY - radius, radius * 2, radius * 2);
        ctx.globalAlpha = JOINER_PLACEHOLDER_DOT_ALPHA;
        ctx.fillStyle = teamColor;
        ctx.beginPath();
        ctx.arc(x, rowY, radius * JOINER_PLACEHOLDER_DOT_RATIO, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = teamColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, rowY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // "READY!" tag on the side facing the middle of the stage
    ctx.font = TAG_FONT;
    const tagTextWidth = measureCached(ctx, readyTag, this.tagMeasure);
    const tagWidth = tagTextWidth + TAG_PADDING_X * 2;
    const edgeX =
      towardCenter === 1
        ? firstX + (count - 1) * spacing + radius + TAG_GAP_X
        : firstX - radius - TAG_GAP_X - tagWidth;
    ctx.fillStyle = teamColor;
    ctx.beginPath();
    ctx.roundRect(edgeX, rowY - TAG_HEIGHT * 0.5, tagWidth, TAG_HEIGHT, TAG_HEIGHT * 0.5);
    ctx.fill();
    ctx.fillStyle = TAG_TEXT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(readyTag, edgeX + tagWidth * 0.5, rowY + 1, tagTextWidth);
  }

  private renderCard(
    ctx: CanvasRenderingContext2D,
    width: number,
    time: number,
    data: LobbyFrameData,
    leftColor: string,
    rightColor: string
  ): void {
    const x = LOBBY_SCREEN.CARD_SIDE_MARGIN_X;
    const y = LOBBY_SCREEN.CARD_TOP_Y;
    const w = width - LOBBY_SCREEN.CARD_SIDE_MARGIN_X * 2;
    const h = LOBBY_SCREEN.CARD_HEIGHT;
    const contentWidth = w - CARD_PADDING_X * 2;

    // Card body + pink → cyan border
    ctx.fillStyle = LOBBY_SCREEN.CARD_BG;
    ctx.strokeStyle = this.resolveCardBorder(ctx, x, w);
    ctx.lineWidth = LOBBY_SCREEN.CARD_BORDER_WIDTH;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, LOBBY_SCREEN.CARD_RADIUS);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = CARD_TITLE_FONT;
    ctx.fillStyle = CARD_TITLE_FILL;
    ctx.fillText(data.howToPlayTitle, x + w * 0.5, y + CARD_TITLE_OFFSET_Y, contentWidth);

    // 3 steps: icon, bold title, one-line description
    const textMaxWidth = w - STEP_TEXT_X - CARD_PADDING_X;
    for (let i = 0; i < LOBBY_STEP_COUNT; i++) {
      const rowTop = y + STEPS_TOP_OFFSET_Y + i * STEP_ROW_HEIGHT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = STEP_ICON_FONT;
      ctx.fillText(STEP_ICONS[i], x + STEP_ICON_X, rowTop + STEP_ROW_HEIGHT * 0.45);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = STEP_TITLE_FONT;
      ctx.fillStyle = STEP_TITLE_FILL;
      ctx.fillText(data.stepTitles[i], x + STEP_TEXT_X, rowTop + STEP_TITLE_BASELINE, textMaxWidth);
      ctx.font = STEP_DESC_FONT;
      ctx.fillStyle = STEP_DESC_FILL;
      ctx.fillText(data.stepDescs[i], x + STEP_TEXT_X, rowTop + STEP_DESC_BASELINE, textMaxWidth);
    }

    this.renderDemoBar(ctx, x, w, y + DEMO_CENTER_OFFSET_Y, time, data, leftColor, rightColor);
  }

  /** G and B keycaps light up in turn while the mini bar swings toward the pressing side. */
  private renderDemoBar(
    ctx: CanvasRenderingContext2D,
    cardX: number,
    cardWidth: number,
    centerY: number,
    time: number,
    data: LobbyFrameData,
    leftColor: string,
    rightColor: string
  ): void {
    const swing = Math.sin((time * Math.PI * 2) / LOBBY_SCREEN.DEMO_CYCLE_SEC);
    const leftActive = Math.max(0, swing);
    const rightActive = Math.max(0, -swing);

    const leftKeyX = cardX + CARD_PADDING_X;
    const rightKeyX = cardX + cardWidth - CARD_PADDING_X - KEYCAP_WIDTH;
    this.renderKeycap(ctx, leftKeyX, centerY, data.leftKey, leftColor, leftActive);
    this.renderKeycap(ctx, rightKeyX, centerY, data.rightKey, rightColor, rightActive);

    // Mini clash bar between the keys
    const barX = leftKeyX + KEYCAP_WIDTH + DEMO_BAR_GAP_X;
    const barWidth = rightKeyX - DEMO_BAR_GAP_X - barX;
    const barY = centerY - DEMO_BAR_HEIGHT * 0.5;
    const splitX = barX + barWidth * (0.5 + DEMO_SWING * swing);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(barX, barY, barWidth, DEMO_BAR_HEIGHT, DEMO_BAR_HEIGHT * 0.5);
    ctx.clip();
    ctx.fillStyle = DEMO_TRACK_BG;
    ctx.fillRect(barX, barY, barWidth, DEMO_BAR_HEIGHT);
    ctx.fillStyle = leftColor;
    ctx.fillRect(barX, barY, splitX - barX, DEMO_BAR_HEIGHT);
    ctx.fillStyle = rightColor;
    ctx.fillRect(splitX, barY, barX + barWidth - splitX, DEMO_BAR_HEIGHT);
    ctx.restore();

    // Glowing clash point
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = leftActive > 0 ? leftColor : rightColor;
    ctx.beginPath();
    ctx.arc(splitX, centerY, DEMO_MARKER_RADIUS * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = DEMO_MARKER;
    ctx.beginPath();
    ctx.arc(splitX, centerY, DEMO_MARKER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderKeycap(
    ctx: CanvasRenderingContext2D,
    x: number,
    centerY: number,
    label: string,
    color: string,
    activation: number
  ): void {
    const y = centerY - KEYCAP_HEIGHT * 0.5 + activation * KEYCAP_PRESS_PX;
    ctx.globalAlpha = 0.4 + 0.6 * activation;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, KEYCAP_WIDTH, KEYCAP_HEIGHT, KEYCAP_RADIUS);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (activation > 0.05) {
      ctx.strokeStyle = KEYCAP_ACTIVE_BORDER;
      ctx.lineWidth = 2;
      ctx.globalAlpha = activation;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.font = KEYCAP_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = KEYCAP_TEXT;
    ctx.fillText(label, x + KEYCAP_WIDTH * 0.5, y + KEYCAP_HEIGHT * 0.5 + 1, KEYCAP_WIDTH - 8);
  }

  /** Pink → cyan stroke gradient, rebuilt only when the card width changes. */
  private resolveCardBorder(ctx: CanvasRenderingContext2D, x: number, w: number): CanvasGradient {
    if (!this.cardBorder || w !== this.cardBorderWidth) {
      const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
      gradient.addColorStop(0, LOBBY_SCREEN.CARD_BORDER_LEFT);
      gradient.addColorStop(1, LOBBY_SCREEN.CARD_BORDER_RIGHT);
      this.cardBorder = gradient;
      this.cardBorderWidth = w;
    }
    return this.cardBorder;
  }
}
