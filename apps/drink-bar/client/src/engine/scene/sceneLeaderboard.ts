import { DRINK_BAR_PALETTE } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { DEFAULT_DRINK_BAR_THEME_ID, getDrinkBarTheme, type DrinkBarThemeConfig } from '@shared/themes';
import type { Language, VipLeaderEntry } from '@shared/types';
import { resolveCachedAvatarImage } from '../avatarImageCache';
import { roundedRectPath } from './sceneConstants';
import { drawSoftArchSparkle } from './sceneShelvesAndProps';

const VIP_BOARD_LAYOUT = {
  CENTER_X: 360,
  // Centered under the lamps; right edge (512) keeps a 16px gap to the dance board DOM panel at x=528
  X: 208,
  // Top edge sits clear below the pendant bulbs; bottom keeps the same gap above the shelf decor
  Y: 178,
  W: 304,
  H: 54,
  RIBBON_W: 150,
  RIBBON_H: 20,
  // Cards share one horizontal centerline in the band below the ribbon
  CARD_MID_Y: 209,
} as const;

const VIP_RANK_STYLES = {
  1: { cardTop: '#FFF8DF', cardBottom: '#FFE6A3', stroke: '#E0A33A', medal: '#F7C95B', medalShine: '#FFF1C2', name: '#7A4300', score: '#C27400' },
  2: { cardTop: '#FBFCFE', cardBottom: '#E7ECF3', stroke: '#AEB9C8', medal: '#CBD5E1', medalShine: '#F1F5F9', name: '#3B2820', score: '#64748B' },
  3: { cardTop: '#FFF5EC', cardBottom: '#F8D9C2', stroke: '#D39A76', medal: '#E3A57D', medalShine: '#FBE3D2', name: '#3B2820', score: '#9A5B3A' },
} as const;

type VipRank = keyof typeof VIP_RANK_STYLES;

// Equal 8px side padding and 6px gaps: 8 + 78 + 6 + 120 + 6 + 78 + 8 = 304
const VIP_SLOTS: ReadonlyArray<{ rank: VipRank; index: number; x: number; w: number; h: number }> = [
  { rank: 2, index: 1, x: 216, w: 78, h: 28 },
  { rank: 1, index: 0, x: 300, w: 120, h: 32 },
  { rank: 3, index: 2, x: 426, w: 78, h: 28 },
];
const VIP_MEDAL_TEXT_GAP = 5;
const VIP_CARD_PAD_X = 6;

function fitTextToWidth(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxW) {
    chars.pop();
  }
  return `${chars.join('')}…`;
}

function drawVipRibbon(
  ctx: CanvasRenderingContext2D,
  title: string,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const { CENTER_X, Y, RIBBON_W, RIBBON_H } = VIP_BOARD_LAYOUT;
  const left = CENTER_X - RIBBON_W / 2;
  const top = Y - RIBBON_H / 2;
  const tail = 10;

  // Folded tails tucked behind the banner
  ctx.fillStyle = theme.palette.vipRibbonTail;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1] as const) {
    const edgeX = side < 0 ? left + 6 : left + RIBBON_W - 6;
    ctx.beginPath();
    ctx.moveTo(edgeX, top + 3);
    ctx.lineTo(edgeX + side * tail * 1.6, top + 3);
    ctx.lineTo(edgeX + side * tail * 1.05, top + RIBBON_H / 2 + 3);
    ctx.lineTo(edgeX + side * tail * 1.6, top + RIBBON_H + 3);
    ctx.lineTo(edgeX, top + RIBBON_H + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main banner
  roundedRectPath(ctx, left, top, RIBBON_W, RIBBON_H, 6);
  const ribbonGrad = ctx.createLinearGradient(0, top, 0, top + RIBBON_H);
  ribbonGrad.addColorStop(0, theme.palette.vipRibbonTop);
  ribbonGrad.addColorStop(1, theme.palette.vipRibbonBottom);
  ctx.fillStyle = ribbonGrad;
  ctx.fill();
  ctx.stroke();

  // Stitched seam inside the banner
  ctx.save();
  ctx.setLineDash([3, 2.5]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1;
  roundedRectPath(ctx, left + 3, top + 3, RIBBON_W - 6, RIBBON_H - 6, 4);
  ctx.stroke();
  ctx.restore();

  ctx.font = '900 10px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = theme.palette.vipRibbonStroke;
  ctx.strokeText(title, CENTER_X, Y + 0.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(title, CENTER_X, Y + 0.5);

  // Tiny gold crown perched on the banner
  const cy = top - 1;
  ctx.beginPath();
  ctx.moveTo(CENTER_X - 9, cy);
  ctx.lineTo(CENTER_X - 10, cy - 8);
  ctx.lineTo(CENTER_X - 4.5, cy - 4);
  ctx.lineTo(CENTER_X, cy - 10);
  ctx.lineTo(CENTER_X + 4.5, cy - 4);
  ctx.lineTo(CENTER_X + 10, cy - 8);
  ctx.lineTo(CENTER_X + 9, cy);
  ctx.closePath();
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.fillStyle = DRINK_BAR_PALETTE.ROSE_ACCENT;
  ctx.beginPath();
  ctx.arc(CENTER_X, cy - 3.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

const VIP_POP_DURATION_SEC = 0.36;
const vipSlotTracker: Record<VipRank, { userId: string; totalCoins: number; popStartSec: number }> = {
  1: { userId: '', totalCoins: 0, popStartSec: -10 },
  2: { userId: '', totalCoins: 0, popStartSec: -10 },
  3: { userId: '', totalCoins: 0, popStartSec: -10 },
};

function resolveSlotPopScale(rank: VipRank, entry: VipLeaderEntry | undefined, elapsedSec: number): number {
  const track = vipSlotTracker[rank];
  const nextId = entry?.userId ?? '';
  const nextCoins = entry?.totalCoins ?? 0;
  if (nextId !== track.userId || nextCoins !== track.totalCoins) {
    track.userId = nextId;
    track.totalCoins = nextCoins;
    if (nextId) {
      track.popStartSec = elapsedSec;
    }
  }
  const dt = elapsedSec - track.popStartSec;
  if (dt < 0 || dt > VIP_POP_DURATION_SEC) return 1;
  return 1 + 0.07 * Math.sin((dt / VIP_POP_DURATION_SEC) * Math.PI);
}

function drawMiniCrownOnAvatar(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 5.5, topY);
  ctx.lineTo(cx - 6, topY - 4.8);
  ctx.lineTo(cx - 2.6, topY - 2.2);
  ctx.lineTo(cx, topY - 6);
  ctx.lineTo(cx + 2.6, topY - 2.2);
  ctx.lineTo(cx + 6, topY - 4.8);
  ctx.lineTo(cx + 5.5, topY);
  ctx.closePath();
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawVipAvatarBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rank: VipRank,
  entry: VipLeaderEntry | undefined
): void {
  const style = VIP_RANK_STYLES[rank];
  const isEmpty = !entry;
  ctx.save();

  if (isEmpty) {
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#FDF4F7';
    ctx.fill();
    ctx.setLineDash([2.2, 2]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#DFB6C4';
    ctx.stroke();
    ctx.setLineDash([]);

    // Soft silhouette (head + shoulders)
    ctx.fillStyle = '#D7B0BD';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.18, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.68, r * 0.56, Math.PI, 0, false);
    ctx.fill();
  } else {
    const avatarImg = resolveCachedAvatarImage(entry.avatarUrl);
    if (avatarImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = style.medal;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - r * 0.28, cy - r * 0.32, r * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = style.medalShine;
      ctx.fill();
      const initial = (entry.nickname || 'V').trim().charAt(0).toUpperCase() || 'V';
      ctx.font = `900 ${rank === 1 ? 10 : 8.5}px "Fredoka", "Nunito", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.fillText(initial, cx, cy + 0.6);
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = rank === 1 ? 2 : 1.6;
    ctx.strokeStyle = style.stroke;
    ctx.stroke();

    if (rank === 1) {
      drawMiniCrownOnAvatar(ctx, cx, cy - r + 1.5);
    }
  }

  // Bottom-right rank badge (1, 2, 3)
  const badgeR = rank === 1 ? 4.8 : 4.2;
  const bx = cx + r * 0.68;
  const by = cy + r * 0.68;
  ctx.globalAlpha = isEmpty ? 0.7 : 1;
  ctx.beginPath();
  ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = style.medal;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.font = `900 ${rank === 1 ? 7 : 6.2}px "Fredoka", "Nunito", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillText(String(rank), bx, by + 0.4);
  ctx.restore();
}

/** Soft pastel wall spots for the 1000-heart party dance (alpha range kept low so the scene stays readable). */
const LIKE_PARTY_LIGHT_SPOTS: readonly { x: number; y: number; r: number; color: string; phase: number }[] = [
  { x: 120, y: 170, r: 70, color: '#F48BA3', phase: 0 },
  { x: 600, y: 170, r: 70, color: '#8FD3E6', phase: 1.6 },
  { x: 230, y: 250, r: 56, color: '#F7C95B', phase: 3.1 },
  { x: 490, y: 250, r: 56, color: '#C9A7E8', phase: 4.4 },
  { x: 110, y: 470, r: 62, color: '#9BD17E', phase: 2.3 },
  { x: 610, y: 470, r: 62, color: '#F9A8BE', phase: 5.2 },
];
const LIKE_PARTY_LIGHT_MIN_ALPHA = 0.08;
const LIKE_PARTY_LIGHT_PULSE_ALPHA = 0.14;
const LIKE_PARTY_LIGHT_PULSE_SPEED = 4.2;

export function drawLikePartyWallLights(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
  ctx.save();
  for (const spot of LIKE_PARTY_LIGHT_SPOTS) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * LIKE_PARTY_LIGHT_PULSE_SPEED + spot.phase);
    const alpha = LIKE_PARTY_LIGHT_MIN_ALPHA + LIKE_PARTY_LIGHT_PULSE_ALPHA * pulse;
    ctx.fillStyle = spot.color;
    // Two stacked discs give a soft edge without allocating a gradient every frame
    ctx.globalAlpha = alpha * 0.55;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r * 0.58, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawVipLeaderboard(
  ctx: CanvasRenderingContext2D,
  leaderboard: readonly VipLeaderEntry[] | undefined,
  isEnabledByHost: boolean,
  elapsedSec: number,
  language: Language = 'VI',
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  // An empty board ("Tặng Hoa để lên Top 1…") makes the stream look flopped, so it stays hidden until a first VIP
  if (!isEnabledByHost || !leaderboard || leaderboard.length === 0) {
    return;
  }
  const msg = getMessages(language);
  const { X, Y, W, H } = VIP_BOARD_LAYOUT;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft drop shadow + cream menu card with cartoon outline
  roundedRectPath(ctx, X, Y + 3, W, H, 12);
  ctx.fillStyle = 'rgba(181, 115, 120, 0.22)';
  ctx.fill();

  roundedRectPath(ctx, X, Y, W, H, 12);
  const boardGrad = ctx.createLinearGradient(0, Y, 0, Y + H);
  boardGrad.addColorStop(0, theme.palette.boardBodyFrom);
  boardGrad.addColorStop(1, theme.palette.boardBodyTo);
  ctx.fillStyle = boardGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Stitched inner border, like the menu boards on the wall
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = theme.palette.vipDashBorder;
  roundedRectPath(ctx, X + 4, Y + 4, W - 8, H - 8, 9);
  ctx.stroke();
  ctx.restore();

  drawVipRibbon(ctx, msg.vipBoardTitle, theme);

  for (const slot of VIP_SLOTS) {
    const { rank, x, w, h } = slot;
    const y = VIP_BOARD_LAYOUT.CARD_MID_Y - h / 2;
    const entry = leaderboard[slot.index];
    const style = VIP_RANK_STYLES[rank];
    const isTop1 = rank === 1;
    const avatarR = isTop1 ? 10.5 : 8.5;
    const midY = VIP_BOARD_LAYOUT.CARD_MID_Y;
    // Widest text the card allows next to the avatar
    const maxTextW = w - VIP_CARD_PAD_X * 2 - avatarR * 2 - VIP_MEDAL_TEXT_GAP;
    const popScale = resolveSlotPopScale(rank, entry, elapsedSec);

    ctx.save();
    if (popScale !== 1) {
      const cardCx = x + w * 0.5;
      ctx.translate(cardCx, midY);
      ctx.scale(popScale, popScale);
      ctx.translate(-cardCx, -midY);
    }

    if (!entry) {
      roundedRectPath(ctx, x, y, w, h, 9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();
      ctx.save();
      ctx.setLineDash([3, 2.5]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#E9C3CF';
      ctx.stroke();
      ctx.restore();
      ctx.font = '700 7.5px "Fredoka", "Nunito", sans-serif';
      const waitText = fitTextToWidth(ctx, msg.vipBoardWaiting, maxTextW);
      const groupW = avatarR * 2 + VIP_MEDAL_TEXT_GAP + ctx.measureText(waitText).width;
      const groupX = x + (w - groupW) / 2;
      drawVipAvatarBadge(ctx, groupX + avatarR, midY, avatarR, rank, undefined);
      ctx.font = '700 7.5px "Fredoka", "Nunito", sans-serif';
      ctx.fillStyle = '#C8A2AE';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(waitText, groupX + avatarR * 2 + VIP_MEDAL_TEXT_GAP, midY + 0.5);
      ctx.restore();
      continue;
    }

    // Filled tier card; rank 1 gets a breathing gold glow + diagonal shimmer sweep
    roundedRectPath(ctx, x, y, w, h, 9);
    const cardGrad = ctx.createLinearGradient(0, y, 0, y + h);
    cardGrad.addColorStop(0, style.cardTop);
    cardGrad.addColorStop(1, style.cardBottom);
    ctx.fillStyle = cardGrad;
    if (isTop1) {
      ctx.save();
      ctx.strokeStyle = `rgba(247, 194, 66, ${(0.32 + Math.sin(elapsedSec * 3.2) * 0.1).toFixed(2)})`;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.fill();
      ctx.restore();

      // Diagonal light shimmer sweep every 3.4s
      const sweepPhase = (elapsedSec % 3.4) / 3.4;
      if (sweepPhase < 0.42) {
        const t = sweepPhase / 0.42;
        const sx = x - 28 + (w + 56) * t;
        ctx.save();
        roundedRectPath(ctx, x, y, w, h, 9);
        ctx.clip();
        const shimmerGrad = ctx.createLinearGradient(sx - 16, y, sx + 16, y + h);
        shimmerGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        shimmerGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
        shimmerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = shimmerGrad;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
    } else {
      ctx.fill();
    }
    ctx.lineWidth = isTop1 ? 1.9 : 1.5;
    ctx.strokeStyle = style.stroke;
    ctx.stroke();

    // Measure name + score so the avatar/text group is centered inside the card
    const nameFont = isTop1
      ? '800 10px "Fredoka", "Nunito", sans-serif'
      : '700 8.5px "Fredoka", "Nunito", sans-serif';
    const scoreFont = `800 ${isTop1 ? 8.5 : 8}px "Fredoka", "Nunito", sans-serif`;
    ctx.font = nameFont;
    const displayNick = fitTextToWidth(ctx, entry.nickname || msg.vipBoardFallbackName, maxTextW);
    const nameW = ctx.measureText(displayNick).width;
    const scoreText = `💎 ${entry.totalCoins}`;
    ctx.font = scoreFont;
    const scoreW = ctx.measureText(scoreText).width;
    const groupW = avatarR * 2 + VIP_MEDAL_TEXT_GAP + Math.max(nameW, scoreW);
    const groupX = x + (w - groupW) / 2;
    const textX = groupX + avatarR * 2 + VIP_MEDAL_TEXT_GAP;

    drawVipAvatarBadge(ctx, groupX + avatarR, midY + (isTop1 ? 1 : 0), avatarR, rank, entry);

    // Two text lines balanced around the card's centerline
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = nameFont;
    ctx.fillStyle = style.name;
    ctx.fillText(displayNick, textX, midY - (isTop1 ? 5.5 : 5));
    ctx.font = scoreFont;
    ctx.fillStyle = style.score;
    ctx.fillText(scoreText, textX, midY + (isTop1 ? 6.5 : 6));

    if (isTop1) {
      const twinkleA = 0.55 + Math.sin(elapsedSec * 2.6) * 0.4;
      const twinkleB = 0.55 + Math.cos(elapsedSec * 2.9 + 0.8) * 0.4;
      drawSoftArchSparkle(ctx, x + w - 4, y + 2, 4.2, twinkleA, '#FFFFFF');
      drawSoftArchSparkle(ctx, x + 3, y + h - 2, 3.4, twinkleB, DRINK_BAR_PALETTE.VIP_GOLD);
    }
    ctx.restore();
  }

  ctx.restore();
}
