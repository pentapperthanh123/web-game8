import { DRINK_BAR_PALETTE, POUR_FX } from '@shared/config';
import { getFruitArt } from '@shared/fruitArt';
import {
  resolveShakerMachineStartProgress,
  type DrinkRecipe,
  type JuiceFloatingBitsKind,
  type JuiceRimStyle,
  type JuiceTopGarnishKind,
  type JuiceWallSliceKind,
} from '@shared/recipes';
import { TOPPING_SWATCH } from '@shared/toppings';
import type { FruitGarnishType, RecipeId, ToppingId } from '@shared/types';
import {
  buildCupInnerDropClipPath,
  clamp01,
  CUP_BOTTOM_Y,
  CUP_DROP_ANCHORS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  drawFruitArtShape,
  resolveOverCupReleaseAnchor,
  resolveScoopBatchDropT,
  resolveShakerToolPrepEnd,
  SCOOP_TIMING,
  TOP_TOPPING_SCOOP_END_PROGRESS,
  TOP_TOPPING_SCOOP_START_PROGRESS,
} from '../brewEffects';
import { roundedRectPath } from '../scene/sceneConstants';
import {
  fillRadialUnitGradientCircle,
} from '../cupGlassFx';
import {
  CUP_DROP_CLIP_CEILING_PX,
  cupHalfWidthAt,
  drawFloatingImpactRipple,
} from './cupLidAndLiquid';

const BOBA_PEARL_LAYOUT: readonly (readonly [number, number, number])[] = [
  [-11, -5.8, 3.2],
  [-3.8, -5.6, 3.3],
  [3.6, -5.8, 3.3],
  [10.8, -6.2, 3.1],
  [-9.5, -11.4, 3.2],
  [-1.5, -11.2, 3.3],
  [6.4, -11.8, 3.2],
  [12.2, -13.2, 3.0],
  [-11.8, -17.0, 3.1],
  [-4.2, -17.2, 3.2],
  [3.8, -17.6, 3.1],
  [9.6, -19.2, 3.0],
];

// Sinking jelly cubes nestled in the lower cup bed [offsetX, offsetYFromBottom, rotation]
const BOTTOM_JELLY_LAYOUT: readonly (readonly [number, number, number])[] = [
  [-9.5, -7.2, 0.16],
  [0.5, -7.8, -0.14],
  [9.8, -7.5, 0.2],
  [-5.5, -14.8, -0.18],
  [5.2, -15.2, 0.14],
  [-10.5, -20.5, 0.12],
  [0.2, -21.2, -0.1],
];

const BOTTOM_JELLY_SIZE = 6.2;

function resolveBottomToppingItemDropT(
  progress: number,
  recipeId: RecipeId,
  baseStart: number,
  baseEnd: number,
  itemBatch: number,
  batchCount: number,
  isShakerOrder: boolean,
  hasIce: boolean
): number {
  if (progress >= baseEnd) return 1;
  if (!isShakerOrder) {
    const stepProgress = clamp01((progress - baseStart) / Math.max(0.5, baseEnd - baseStart));
    return resolveScoopBatchDropT(stepProgress, itemBatch, batchCount);
  }
  const shakerStart = resolveShakerMachineStartProgress(recipeId);
  const shakerToolPrepEnd = resolveShakerToolPrepEnd(recipeId);
  const shakerBottomEnd = hasIce ? (shakerStart + shakerToolPrepEnd) * 0.5 : shakerToolPrepEnd;
  if (itemBatch === 0) {
    if (progress < shakerStart) return -1;
    if (progress >= shakerBottomEnd) return 1;
    const shakerProgress = clamp01((progress - shakerStart) / Math.max(0.5, shakerBottomEnd - shakerStart));
    return resolveScoopBatchDropT(shakerProgress, 0, 1);
  }
  if (progress < baseStart) return -1;
  const remainingBatches = Math.max(1, batchCount - 1);
  const postStep = clamp01((progress - baseStart) / Math.max(0.5, baseEnd - baseStart));
  return resolveScoopBatchDropT(postStep, Math.min(remainingBatches - 1, itemBatch - 1), remainingBatches);
}

export function drawBottomSinkingToppings(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipeId: RecipeId,
  progress: number,
  baseStart: number,
  baseEnd: number,
  liquidSurfaceY: number,
  elapsedSec: number,
  hasLiquidYet: boolean,
  pearlKinds: readonly ToppingId[],
  jellyKinds: readonly ToppingId[],
  isPourHittingDrink: boolean,
  isShakerOrder: boolean,
  hasIce: boolean,
  isShowcase: boolean
): void {
  const totalKinds = pearlKinds.length + jellyKinds.length;
  if (totalKinds <= 0) return;

  const batchCount = totalKinds >= 2 ? totalKinds : 2;
  const ladleAnchor = resolveOverCupReleaseAnchor('ladle');

  ctx.save();

  // 1. Sinking boba pearls (black / white / golden)
  if (pearlKinds.length > 0) {
    for (let i = 0; i < BOBA_PEARL_LAYOUT.length; i += 1) {
      const [ox, dy, r] = BOBA_PEARL_LAYOUT[i];
      const settledX = cupCx + ox;
      const settledY = CUP_BOTTOM_Y + dy;

      let localT = 1;
      if (!isShowcase) {
        const kindSlot = pearlKinds.length >= 2 ? (i % pearlKinds.length) : 0;
        const itemBatch = totalKinds === 1 ? (i % 2) : kindSlot;
        const batchDropT = resolveBottomToppingItemDropT(
          progress,
          recipeId,
          baseStart,
          baseEnd,
          itemBatch,
          batchCount,
          isShakerOrder,
          hasIce
        );
        if (batchDropT < 0) continue;
        const intraIdx = Math.floor(i / batchCount);
        const stagger = intraIdx * 0.08;
        localT = clamp01((batchDropT - stagger) / Math.max(0.35, 1 - stagger));
        if (localT <= 0.01) continue;
      }

      let px = settledX;
      let py = settledY;
      if (localT < 1) {
        const startX = ladleAnchor.x + ((i % 3) - 1) * 2.5;
        const startY = ladleAnchor.y;
        const gravFrac = localT < 0.8 ? Math.pow(localT / 0.8, 1.55) : 1;
        px = startX + (settledX - startX) * Math.min(1, localT / 0.78);
        py = startY + (settledY - startY) * gravFrac;
        if (localT >= 0.8) {
          const bounceT = (localT - 0.8) / 0.2;
          py -= Math.sin(bounceT * Math.PI) * 2.4 * (1 - bounceT);
        } else if (hasLiquidYet && Math.abs(py - liquidSurfaceY) < 4) {
          drawFloatingImpactRipple(ctx, px, liquidSurfaceY, 4.5, 0.55);
        }
      } else {
        const baseBounce = hasLiquidYet ? Math.sin(elapsedSec * 2.8 + i * 1.15) * 0.45 : 0;
        const impactFactor =
          isPourHittingDrink && Math.abs(ox) < 9 ? Math.max(0, Math.sin(elapsedSec * 12 + i * 1.7)) : 0;
        py += baseBounce - impactFactor * POUR_FX.BOBA_POUR_BOUNCE_PX;
      }

      const kind = pearlKinds[i % pearlKinds.length];
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = TOPPING_SWATCH[kind].fill;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px - 0.9, py - 0.9, 0.95, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fill();
    }
  }

  // 2. Sinking jelly cubes (pudding_jelly / coffee_jelly)
  if (jellyKinds.length > 0) {
    const half = BOTTOM_JELLY_SIZE * 0.5;
    const baseJellyOffsetY = pearlKinds.length > 0 ? -5.5 : 0;
    for (let i = 0; i < BOTTOM_JELLY_LAYOUT.length; i += 1) {
      const [ox, dy, rot] = BOTTOM_JELLY_LAYOUT[i];
      const settledX = cupCx + ox;
      const settledY = CUP_BOTTOM_Y + dy + baseJellyOffsetY;

      let localT = 1;
      if (!isShowcase) {
        const kindSlot = pearlKinds.length + (i % jellyKinds.length);
        const itemBatch = totalKinds === 1 ? (i % 2) : kindSlot;
        const batchDropT = resolveBottomToppingItemDropT(
          progress,
          recipeId,
          baseStart,
          baseEnd,
          itemBatch,
          batchCount,
          isShakerOrder,
          hasIce
        );
        if (batchDropT < 0) continue;
        const intraIdx = Math.floor(i / Math.max(1, batchCount));
        const stagger = intraIdx * 0.09;
        localT = clamp01((batchDropT - stagger) / Math.max(0.35, 1 - stagger));
        if (localT <= 0.01) continue;
      }

      let jx = settledX;
      let jy = settledY;
      let jRot = rot;
      if (localT < 1) {
        const startX = ladleAnchor.x + ((i % 3) - 1) * 2.5;
        const startY = ladleAnchor.y;
        const gravFrac = localT < 0.8 ? Math.pow(localT / 0.8, 1.55) : 1;
        jx = startX + (settledX - startX) * Math.min(1, localT / 0.78);
        jy = startY + (settledY - startY) * gravFrac;
        jRot = rot + (1 - localT) * 0.6;
        if (localT >= 0.8) {
          const bounceT = (localT - 0.8) / 0.2;
          jy -= Math.sin(bounceT * Math.PI) * 2.4 * (1 - bounceT);
        } else if (hasLiquidYet && Math.abs(jy - liquidSurfaceY) < 4) {
          drawFloatingImpactRipple(ctx, jx, liquidSurfaceY, 4.5, 0.55);
        }
      } else {
        const baseBounce = hasLiquidYet ? Math.sin(elapsedSec * 2.5 + i * 1.3) * 0.4 : 0;
        const impactFactor =
          isPourHittingDrink && Math.abs(ox) < 9 ? Math.max(0, Math.sin(elapsedSec * 12 + i * 1.5)) : 0;
        jy += baseBounce - impactFactor * (POUR_FX.BOBA_POUR_BOUNCE_PX * 0.8);
      }

      const kind = jellyKinds[i % jellyKinds.length];
      const { fill, shade } = TOPPING_SWATCH[kind];
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(jRot);
      roundedRectPath(ctx, -half, -half, BOTTOM_JELLY_SIZE, BOTTOM_JELLY_SIZE, 1.8);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();
      ctx.fillStyle = shade;
      ctx.fillRect(-half + 0.8, half - 1.8, BOTTOM_JELLY_SIZE - 1.6, 1.2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.fillRect(-half + 1.0, -half + 1.0, 1.3, 1.8);
      ctx.restore();
    }
  }

  ctx.restore();
}

export const TOP_TOPPING_FADE_PROGRESS = 1.2;
/** Height of the cream swirl's middle tier (unscaled); top toppings rest there. */
export const TOP_TOPPING_CREAM_REST_PX = 21;
export const CREAM_SWIRL_MIN_SCALE = 0.35;
const TOP_FLAN_W = 24;
const TOP_FLAN_H = 13;

/** Floating caramel flan dropped gently from the tilted flan cup directly onto `liquidSurfaceY`. */
export function drawFloatingTopFlan(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  baseY: number,
  progress: number,
  isShowcase: boolean,
  elapsedSec: number
): void {
  if (!isShowcase && progress < TOP_TOPPING_SCOOP_START_PROGRESS) return;

  const beatT = isShowcase
    ? 1
    : clamp01(
        (progress - TOP_TOPPING_SCOOP_START_PROGRESS) /
          Math.max(0.5, TOP_TOPPING_SCOOP_END_PROGRESS - TOP_TOPPING_SCOOP_START_PROGRESS)
      );

  if (beatT < SCOOP_TIMING.RELEASE_T) {
    return;
  }

  const dropT = isShowcase
    ? 1
    : clamp01((beatT - SCOOP_TIMING.RELEASE_T) / (0.9 - SCOOP_TIMING.RELEASE_T));
  const releaseX = CUP_DROP_ANCHORS.FLAN_HOVER_X - 2;
  const releaseY = CUP_DROP_ANCHORS.FLAN_HOVER_Y + 6;
  const targetY = baseY + 2;

  let flanX = cupCx;
  let flanY = targetY;
  let squash = 0;

  if (dropT < 1) {
    const fallFrac = dropT < 0.78 ? Math.pow(dropT / 0.78, 1.6) : 1;
    flanX = releaseX + (cupCx - releaseX) * Math.min(1, dropT / 0.72);
    flanY = releaseY + (targetY - releaseY) * fallFrac;
    if (dropT >= 0.78) {
      const bounceU = (dropT - 0.78) / 0.22;
      flanY -= Math.sin(bounceU * Math.PI) * 2.5 * (1 - bounceU);
      squash = Math.sin(bounceU * Math.PI * 1.5) * 0.1 * (1 - bounceU);
    }
  }

  ctx.save();
  buildCupInnerDropClipPath(ctx, cupCx, CUP_TOP_Y - CUP_DROP_CLIP_CEILING_PX, 0.6);
  ctx.clip();
  ctx.translate(flanX, flanY);
  if (squash !== 0) {
    ctx.scale(1 + squash, 1 - squash * 0.85);
  }
  drawEggPudding(ctx, 0, 0, TOP_FLAN_W, TOP_FLAN_H, elapsedSec);
  ctx.restore();
}

/** Flan (bánh plan) dome with caramel top, standing on `baseY`. */
export function drawEggPudding(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  baseY: number,
  w: number,
  h: number,
  elapsedSec: number
): void {
  ctx.save();
  const bounce = Math.sin(elapsedSec * 2.2) * 0.4;

  ctx.save();
  ctx.translate(cupCx, baseY + bounce);

  // Pudding base dome
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.lineTo(w * 0.5, 0);
  ctx.quadraticCurveTo(w * 0.48, -h * 0.75, w * 0.35, -h);
  ctx.quadraticCurveTo(0, -h - 1.5, -w * 0.35, -h);
  ctx.quadraticCurveTo(-w * 0.48, -h * 0.75, -w * 0.5, 0);
  ctx.closePath();

  ctx.fillStyle = '#FFDD6B';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Caramel layer on top
  ctx.beginPath();
  ctx.moveTo(-w * 0.35, -h);
  ctx.quadraticCurveTo(0, -h - 1.5, w * 0.35, -h);
  ctx.quadraticCurveTo(w * 0.28, -h + 2.5, 0, -h + 2.2);
  ctx.quadraticCurveTo(-w * 0.28, -h + 2.5, -w * 0.35, -h);
  ctx.closePath();
  ctx.fillStyle = '#8B481E';
  ctx.fill();

  // Soft gloss
  ctx.beginPath();
  ctx.arc(-w * 0.15, -h * 0.45, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

export function drawCreamSwirl(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  accentColor: string,
  grow: number,
  isMilkTeaPlush = false
): void {
  const scale = CREAM_SWIRL_MIN_SCALE + grow * (1 - CREAM_SWIRL_MIN_SCALE);
  ctx.save();
  // Anchor base directly on liquid surface so cream rises smoothly up to fill dome lid with zero empty gap
  ctx.translate(cupCx, surfaceY);
  ctx.scale(scale, scale);

  const baseFill = isMilkTeaPlush ? '#FFF7E2' : '#FFFDF7';
  const midFill = isMilkTeaPlush ? '#FFFDF7' : '#FFF8EE';

  // Bottom cream cheese layer resting flush on liquid surface (scaled to ~70% dome cavity)
  roundedRectPath(ctx, -23, -11, 46, 14, 6.5);
  ctx.fillStyle = baseFill;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Middle swirl tier filling lower dome cavity
  roundedRectPath(ctx, -18, -21, 36, 12.5, 6);
  ctx.fillStyle = midFill;
  ctx.fill();
  ctx.stroke();

  // Top whipped peak filling cleanly inside upper dome arch
  ctx.beginPath();
  ctx.moveTo(-11, -19);
  ctx.quadraticCurveTo(0, -34, 11, -19);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(-6, -13, 1.6, 0, Math.PI * 2);
  ctx.arc(6.5, -11.5, 1.7, 0, Math.PI * 2);
  ctx.arc(0.5, -22, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawMatchaDustingOnFoam(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  grow: number
): void {
  const specks: readonly [number, number, number][] = [
    [-15, -1.5, 1.4],
    [-8, 0, 1.2],
    [0, -2, 1.5],
    [8.5, -1, 1.3],
    [15, -1.5, 1.3],
    [-4, 1.5, 1.1],
    [5.5, 1.5, 1.2],
  ];
  ctx.save();
  ctx.globalAlpha = grow;
  ctx.fillStyle = '#5F9A49';
  for (const [ox, oy, r] of specks) {
    ctx.beginPath();
    ctx.arc(cupCx + ox, surfaceY + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSaltedCoffeeCreamCap(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  grow: number
): void {
  const capH = 10.5 * grow;
  const topY = surfaceY - capH;
  ctx.save();

  ctx.fillStyle = '#C99A72';
  ctx.fillRect(cupCx - CUP_TOP_HALF_W, surfaceY - 3 * grow, CUP_TOP_HALF_W * 2, 6);

  ctx.fillStyle = '#FFF6E8';
  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W, surfaceY + 1);
  ctx.lineTo(cupCx - CUP_TOP_HALF_W, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 11, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 12, topY - 3, cupCx + CUP_TOP_HALF_W, topY + 2.5);
  ctx.lineTo(cupCx + CUP_TOP_HALF_W, surfaceY + 1);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W + 2, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 11, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 12, topY - 3, cupCx + CUP_TOP_HALF_W - 2, topY + 2.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(111, 71, 50, 0.35)';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cupCx - 15, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 8, topY - 1, cupCx - 2, topY + 1.5);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.stroke();

  ctx.globalAlpha = grow * 0.85;
  ctx.strokeStyle = '#6F4732';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cupCx - 13, topY + 4);
  ctx.quadraticCurveTo(cupCx - 3, topY + 1, cupCx + 4, topY + 4);
  ctx.quadraticCurveTo(cupCx + 11, topY + 5.5, cupCx + 15, topY + 3);
  ctx.stroke();

  ctx.fillStyle = '#8C593C';
  ctx.beginPath();
  ctx.arc(cupCx - 7, topY + 2.5, 1.1, 0, Math.PI * 2);
  ctx.arc(cupCx + 2, topY + 3, 1.1, 0, Math.PI * 2);
  ctx.arc(cupCx + 9, topY + 2, 1.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawInnerFoamLayer(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  foamColor: string,
  grow: number
): void {
  const foamH = 8.5 * grow;
  const topY = surfaceY - foamH;
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.fillStyle = foamColor;
  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W, surfaceY + 3);
  ctx.lineTo(cupCx - CUP_TOP_HALF_W, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 14, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 14, topY - 3, cupCx + CUP_TOP_HALF_W, topY + 2.5);
  ctx.lineTo(cupCx + CUP_TOP_HALF_W, surfaceY + 3);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cupCx - CUP_TOP_HALF_W + 3, topY + 2.5);
  ctx.quadraticCurveTo(cupCx - 14, topY - 3, cupCx, topY + 1.5);
  ctx.quadraticCurveTo(cupCx + 14, topY - 3, cupCx + CUP_TOP_HALF_W - 3, topY + 2.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
  ctx.stroke();
  ctx.restore();
}

const JUICE_BIT_OFFSETS: readonly (readonly [number, number])[] = [
  [-13, 10],
  [12, 14],
  [-6, 26],
  [9, 30],
  [-15, 40],
  [6, 46],
  [15, 22],
];

const JUICE_RIM_DOT_OFFSETS: readonly number[] = [-19, -13, -7, -1, 5, 11, 17];

function drawJuiceWallSlice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: JuiceWallSliceKind,
  flipX: boolean
): void {
  if (kind === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  if (flipX) ctx.scale(-1, 1);
  ctx.globalAlpha = 0.86;
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (kind === 'orange' || kind === 'lime') {
    const rind = kind === 'orange' ? '#FF7A1A' : '#65A30D';
    const pulp = kind === 'orange' ? '#FFA93A' : '#A3E635';
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.closePath();
    ctx.fillStyle = rind;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.closePath();
    ctx.fillStyle = pulp;
    ctx.fill();
  } else if (kind === 'pineapple') {
    ctx.beginPath();
    ctx.moveTo(-1, -10);
    ctx.lineTo(10, -4);
    ctx.lineTo(8, 8);
    ctx.lineTo(-1, 10);
    ctx.closePath();
    ctx.fillStyle = '#FFE055';
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'strawberry' || kind === 'kiwi') {
    ctx.beginPath();
    ctx.ellipse(3, 0, 6.5, 9, 0.15, 0, Math.PI * 2);
    ctx.fillStyle = kind === 'kiwi' ? '#84CC16' : '#FB7185';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawJuiceFloatingBits(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  kind: JuiceFloatingBitsKind,
  elapsedSec: number
): void {
  if (kind === 'none') return;
  ctx.save();
  for (let i = 0; i < JUICE_BIT_OFFSETS.length; i += 1) {
    const [dx, dy] = JUICE_BIT_OFFSETS[i];
    const bob = Math.sin(elapsedSec * 2.1 + i * 1.1) * 1.2;
    const px = cupCx + dx;
    const py = Math.min(CUP_BOTTOM_Y - 8, surfaceY + dy + bob);
    if (py <= surfaceY + 2) continue;

    if (kind === 'watermelon_seeds') {
      ctx.fillStyle = '#2B1B15';
      ctx.beginPath();
      ctx.ellipse(px, py, 1.4, 2.2, (i % 3) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'chia_seeds') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B2820';
      ctx.beginPath();
      ctx.arc(px, py, 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'citrus_pulp') {
      ctx.fillStyle = 'rgba(255, 248, 220, 0.72)';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.4, 1.1, i * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'mint_bits') {
      ctx.fillStyle = '#4D8B31';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.2, 1.3, i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawJuiceInsideDecor(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  decor: NonNullable<DrinkRecipe['decorStyle']>,
  progress: number,
  elapsedSec: number
): void {
  const liquidDepth = CUP_BOTTOM_Y - surfaceY;
  if (liquidDepth >= 24) {
    if (decor.insideWallSlices && decor.insideWallSlices !== 'none') {
      const leftY = Math.min(CUP_BOTTOM_Y - 14, surfaceY + 18);
      const rightY = Math.min(CUP_BOTTOM_Y - 12, surfaceY + 28);
      drawJuiceWallSlice(ctx, cupCx - cupHalfWidthAt(leftY) + 1.5, leftY, decor.insideWallSlices, false);
      drawJuiceWallSlice(ctx, cupCx + cupHalfWidthAt(rightY) - 1.5, rightY, decor.insideWallSlices, true);
    }
    if (decor.floatingBits && decor.floatingBits !== 'none') {
      drawJuiceFloatingBits(ctx, cupCx, surfaceY, decor.floatingBits, elapsedSec);
    }
  }
  if (decor.foamColor && progress >= 75) {
    const foamFade = clamp01((progress - 75) / 8);
    ctx.save();
    ctx.globalAlpha = 0.88 * foamFade;
    ctx.fillStyle = decor.foamColor;
    ctx.beginPath();
    ctx.ellipse(cupCx, surfaceY + 1, CUP_TOP_HALF_W - 2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cupCx + i * 5.2, surfaceY + (i % 2) * 1.1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawJuiceRimDecor(ctx: CanvasRenderingContext2D, cupCx: number, rimStyle: JuiceRimStyle): void {
  ctx.save();
  const isChili = rimStyle === 'chili_salt';
  ctx.fillStyle = isChili ? '#D9381E' : '#FFFDF9';
  ctx.strokeStyle = isChili ? '#8A1C0E' : '#E2D4C0';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < JUICE_RIM_DOT_OFFSETS.length; i += 1) {
    const dx = JUICE_RIM_DOT_OFFSETS[i];
    const dy = (i % 2 === 0 ? -0.8 : 1.0);
    ctx.beginPath();
    ctx.arc(cupCx + dx, CUP_TOP_Y + dy, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniMintLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 2.7, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#68B04D';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

/** Dome-lid-safe top garnish tucked neatly above CUP_TOP_Y inside the dome cavity. */
export function drawJuiceTopGarnish(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  kind: JuiceTopGarnishKind
): void {
  ctx.save();
  ctx.translate(cupCx + 6, CUP_TOP_Y - 4);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (kind === 'watermelon_skewer') {
    // Wooden skewer + triangular watermelon wedge with a thin pale rind and black seeds (no leaves)
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(10, -13);
    ctx.strokeStyle = '#A67B5B';
    ctx.stroke();

    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(9, -11);
    ctx.lineTo(10, 1);
    ctx.closePath();
    ctx.fillStyle = '#FF5C6C';
    ctx.fill();
    ctx.stroke();
    // Rind along the wedge's outer edge
    ctx.beginPath();
    ctx.moveTo(9, -11);
    ctx.lineTo(10, 1);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#FBE9D0';
    ctx.stroke();
    ctx.fillStyle = '#2B2230';
    ctx.beginPath();
    ctx.ellipse(4, -4, 0.9, 1.4, 0.5, 0, Math.PI * 2);
    ctx.ellipse(6.5, -1.5, 0.9, 1.4, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'rosemary_citrus') {
    // Aromatic rosemary sprig + bright citrus mini wheel
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(6, -13);
    ctx.strokeStyle = '#4A7C38';
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      drawMiniMintLeaf(ctx, -1 + i * 2, -2 - i * 3, i % 2 === 0 ? -0.7 : 0.7);
    }
    ctx.beginPath();
    ctx.arc(8, -4, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFA633';
    ctx.fill();
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (kind === 'pineapple_leaves') {
    // Pointed pineapple crown leaves + golden chunk
    for (const [ang, lx] of [[-0.45, -4], [0.25, 2]] as const) {
      ctx.save();
      ctx.translate(lx, -5);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(3.2, 4);
      ctx.lineTo(-3.2, 4);
      ctx.closePath();
      ctx.fillStyle = '#5CA042';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.roundRect(-2, -5, 11, 8, 2);
    ctx.fillStyle = '#FFD94A';
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'chili_skewer_mint') {
    ctx.beginPath();
    ctx.moveTo(-5, 2);
    ctx.lineTo(10, -12);
    ctx.strokeStyle = '#A67B5B';
    ctx.stroke();
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.roundRect(-1, -6, 6, 6, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A3E635';
    ctx.beginPath();
    ctx.roundRect(4, -11, 6, 6, 1.5);
    ctx.fill();
    ctx.stroke();
    drawMiniMintLeaf(ctx, -6, -4, -0.4);
  } else if (kind === 'apple_fan_mint') {
    for (const [dx, rot] of [[-2, -0.3], [4, 0.25]] as const) {
      ctx.save();
      ctx.translate(dx, -4);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = '#FFF5D6';
      ctx.fill();
      ctx.strokeStyle = '#E04338';
      ctx.stroke();
      ctx.restore();
    }
    drawMiniMintLeaf(ctx, -7, -6, -0.5);
  } else if (kind === 'carrot_curl_mint') {
    ctx.beginPath();
    ctx.arc(2, -6, 5.5, 0.2, Math.PI * 1.65);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#FF7A1A';
    ctx.stroke();
    drawMiniMintLeaf(ctx, -5, -5, -0.4);
  } else {
    // berry_mint
    ctx.beginPath();
    ctx.arc(2, -4, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FB7185';
    ctx.fill();
    ctx.stroke();
    drawMiniMintLeaf(ctx, -5, -6, -0.5);
  }
  ctx.restore();
}

export function drawFruitGarnish(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  fruitType: FruitGarnishType,
  accentColor: string
): void {
  const gx = cupCx + CUP_TOP_HALF_W - 3;
  const gy = CUP_TOP_Y - 2;

  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(0.28);

  if (fruitType === 'leaf') {
    ctx.beginPath();
    ctx.ellipse(0, -5, 7.5, 4, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'berry') {
    ctx.beginPath();
    ctx.arc(0, -2.5, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F0788C';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'orange' || fruitType === 'lime') {
    // Crisp citrus half-wheel garnish scaled to ~70% cup rim
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = fruitType === 'orange' ? '#FF7A1A' : '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 8.4, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#FFF8EE';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, 7.2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = fruitType === 'orange' ? '#FFA633' : '#A7D397';
    ctx.fill();

    ctx.strokeStyle = '#FFF8EE';
    ctx.lineWidth = 1.2;
    for (let a = Math.PI * 0.2; a < Math.PI * 0.9; a += Math.PI * 0.22) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(Math.PI - a) * 7.2, -Math.sin(Math.PI - a) * 7.2);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(6.5, -9.5, 3.8, 2.1, 0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'peach') {
    // Blushing coral-gold peach wedge garnish + fresh mint leaf
    ctx.beginPath();
    ctx.arc(0, 0, 10.2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#F26D30';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 7.8, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#FFC27A';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(6.2, -9.2, 3.8, 2.0, 0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'lychee') {
    ctx.beginPath();
    ctx.arc(0, -1.5, 6.4, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-1.6, -2.8, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#FDE4EC';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(4.4, -7.8, 3.5, 1.8, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  } else if (fruitType === 'guava') {
    ctx.beginPath();
    ctx.arc(0, 0, 10.2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 7.4, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#F9A8B8';
    ctx.fill();

    ctx.fillStyle = '#FFF3D6';
    ctx.beginPath();
    ctx.arc(-2.5, -2.5, 0.85, 0, Math.PI * 2);
    ctx.arc(2.4, -2.3, 0.85, 0, Math.PI * 2);
    ctx.arc(0, -4.4, 0.85, 0, Math.PI * 2);
    ctx.fill();
  } else if (getFruitArt(fruitType)) {
    ctx.scale(0.85, 0.85);
    drawFruitArtShape(ctx, getFruitArt(fruitType)!);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 9, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
}

export function drawSparkleAura(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  elapsedSec: number,
  isSignature: boolean
): void {
  const pulse = 0.94 + Math.sin(elapsedSec * 4.5) * 0.06;
  const radius = (isSignature ? 54 : 44) * pulse;
  const cy = (CUP_TOP_Y + CUP_BOTTOM_Y) * 0.5;
  fillRadialUnitGradientCircle(ctx, isSignature ? 'AURA_GOLD' : 'AURA_SOFT', cupCx, cy, radius);
}
