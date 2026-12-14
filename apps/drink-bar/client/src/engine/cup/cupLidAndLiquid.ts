import { DRINK_BAR_PALETTE } from '@shared/config';
import {
  RECIPE_BREW_PHASES,
  RECIPE_MAP,
  resolveShakerMachineStartProgress,
  type DrinkRecipe,
} from '@shared/recipes';
import type { IceLevel, RecipeId } from '@shared/types';
import {
  clamp01,
  computeLiquidFillSnapshot,
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_HEIGHT,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  fillScoopMotionOut,
  resolveOverCupReleaseAnchor,
  resolvePearlScoopWindow,
  resolveScoopBatchDropT,
  resolveShakerToolPrepEnd,
  resolveStirBlend,
  type LiquidFillSnapshot,
  type ScoopMotionState,
} from '../brewEffects';
import { resolveLidPopOffsetY, resolveStrawSpringOffsetY } from '../cupFinaleFx';
import { roundedRectPath } from '../scene/sceneConstants';
import {
  fillVerticalColorFade,
  fillVerticalUnitGradient,
  getCupSeed,
} from '../cupGlassFx';
import { drawEnhancedFizzBubbles } from '../pourFx';
import { buildStrawBodyPath, strokeStrawOutline } from '../strawPath';

import { drawInnerFoamLayer } from './cupToppingsAndGarnish';

export const CUP_DROP_CLIP_CEILING_PX = 38;
export const ICE_BATCH_THRESHOLD = 4;

export const reusableCupScoopMotion: ScoopMotionState = {
  batchIndex: 0,
  batchCount: 1,
  stepProgress: 0,
  cycleT: 0,
  carryT: 0,
  tipFactor: 0,
  isLoaded: false,
};

export function drawOpenCupBackRim(ctx: CanvasRenderingContext2D, cupCx: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.22)';
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, Math.PI, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

export function drawOpenCupFrontRim(ctx: CanvasRenderingContext2D, cupCx: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_TOP_Y, CUP_TOP_HALF_W, 4.2, 0, 0, Math.PI);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

export function drawDomeSealingLid(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  dropFactor: number
): void {
  const dropOffsetY = resolveLidPopOffsetY(dropFactor);
  ctx.save();
  ctx.translate(0, dropOffsetY);
  ctx.beginPath();
  ctx.arc(cupCx, CUP_TOP_Y - 1, CUP_TOP_HALF_W, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 253, 249, 0.58)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Subtle curved specular shine inside dome lid
  ctx.beginPath();
  ctx.arc(cupCx, CUP_TOP_Y - 1, CUP_TOP_HALF_W - 5, Math.PI * 1.15, Math.PI * 1.48, false);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Flush snap-on rim band sized 100% to reduced CUP_TOP_HALF_W (23px, no overhang, no straw!)
  roundedRectPath(
    ctx,
    cupCx - CUP_TOP_HALF_W - 2.2,
    CUP_TOP_Y - 3.6,
    (CUP_TOP_HALF_W + 2.2) * 2,
    7.2,
    3.6
  );
  ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

export function drawLidSnapGleam(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  rimY: number,
  snapT: number
): void {
  const alpha = Math.sin(snapT * Math.PI) * 0.95;
  if (alpha <= 0.04) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';

  // 1. Expanding golden-cream snap ring around sealed lid rim
  const ringRx = CUP_TOP_HALF_W + 6 + snapT * 18;
  const ringRy = 5.0 + snapT * 5.2;
  ctx.beginPath();
  ctx.ellipse(cupCx, rimY, ringRx, ringRy, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#FFF5C2';
  ctx.lineWidth = 2.2 * (1 - snapT * 0.5);
  ctx.stroke();

  // 2. Crisp radial snap ticks + micro 4-point sparkles at left & right rim edges
  const burstSpread = 4 + snapT * 11;
  const leftX = cupCx - CUP_TOP_HALF_W - 5;
  const rightX = cupCx + CUP_TOP_HALF_W + 5;
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(leftX - burstSpread, rimY - 4);
  ctx.lineTo(leftX - burstSpread * 0.4, rimY - 1);
  ctx.moveTo(leftX - burstSpread * 0.85, rimY + 4);
  ctx.lineTo(leftX - burstSpread * 0.35, rimY + 2);
  ctx.moveTo(rightX + burstSpread, rimY - 4);
  ctx.lineTo(rightX + burstSpread * 0.4, rimY - 1);
  ctx.moveTo(rightX + burstSpread * 0.85, rimY + 4);
  ctx.lineTo(rightX + burstSpread * 0.35, rimY + 2);
  ctx.stroke();

  // Tiny 4-point golden sparkles popping upward from the snap rim
  const starR = 3.8 * Math.sin(snapT * Math.PI);
  const starRise = snapT * 10;
  ctx.fillStyle = '#F7C95B';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.2;
  for (let s = -1; s <= 1; s += 2) {
    const sx = cupCx + s * (CUP_TOP_HALF_W + 2 + snapT * 6);
    const sy = rimY - 6 - starRise;
    ctx.beginPath();
    ctx.moveTo(sx, sy - starR);
    ctx.quadraticCurveTo(sx, sy, sx + starR, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + starR);
    ctx.quadraticCurveTo(sx, sy, sx - starR, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - starR);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawTakeawayStraw(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  rimY: number,
  insertProgress: number,
  accentColor: string
): void {
  const slideOffsetY = resolveStrawSpringOffsetY(insertProgress);
  const strawTiltRad = -0.16;
  const strawW = 5.2;

  ctx.save();
  ctx.translate(cupCx + 1, rimY - 4 + slideOffsetY);
  ctx.rotate(strawTiltRad);

  // Straw body: clean pastel cream cylinder, open flat top (no outline ring at the tip), rounded bottom
  const halfW = strawW * 0.5;
  buildStrawBodyPath(ctx, halfW, -22, 38, 2.4);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  strokeStrawOutline(ctx, halfW, -22, 38, 2.4);

  // Subtle recipe-colored spiral rings / bands on straw
  buildStrawBodyPath(ctx, halfW, -22, 38, 2.4);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = accentColor;
  for (let y = -18; y < 16; y += 9) {
    ctx.beginPath();
    ctx.moveTo(-halfW - 2, y);
    ctx.lineTo(halfW + 2, y + 4);
    ctx.lineTo(halfW + 2, y + 7);
    ctx.lineTo(-halfW - 2, y + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Specular shine along edge
  ctx.beginPath();
  ctx.moveTo(halfW - 1.2, -20);
  ctx.lineTo(halfW - 1.2, 14);
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.stroke();

  ctx.restore();
}

export function resolveIceCubeCount(iceLevel: IceLevel): number {
  switch (iceLevel) {
    case 'NONE':
      return 0;
    case 'LESS':
      return 5;
    case 'EXTRA':
      return 13;
    case 'NORMAL':
    default:
      return 9;
  }
}

const FLAVOR_PUREE_HEIGHT = 20;
const FLAVOR_PUREE_BLEED = 22;

/** Fruit purée layer at the cup bottom with a soft bleed up into the drink (only once there is liquid). */
export function drawFlavorPureeLayer(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  liquidSurfaceY: number,
  pureeColor: string,
  elapsedSec: number
): void {
  const depth = CUP_BOTTOM_Y - liquidSurfaceY;
  if (depth < 4) return;
  const pureeTopY = CUP_BOTTOM_Y - Math.min(depth, FLAVOR_PUREE_HEIGHT);
  drawWavyLiquidBand(ctx, cupCx, pureeTopY, CUP_BOTTOM_Y + 4, pureeColor, elapsedSec, 1.4, 0.8);
  const bleedTopY = Math.max(liquidSurfaceY, pureeTopY - FLAVOR_PUREE_BLEED);
  if (bleedTopY >= pureeTopY) return;
  ctx.save();
  ctx.globalAlpha = 0.5;
  fillVerticalColorFade(
    ctx,
    pureeColor,
    cupCx - CUP_TOP_HALF_W,
    bleedTopY,
    CUP_TOP_HALF_W * 2,
    pureeTopY + 2 - bleedTopY
  );
  ctx.restore();
}

/** Brown-sugar streaks on the cup wall: [x as fraction of the half width, length factor, wobble phase]. */
const BROWN_SUGAR_STREAKS: readonly (readonly [number, number, number])[] = [
  [-0.84, 1, 0.3],
  [-0.46, 0.86, 1.9],
  [-0.06, 0.95, 3.4],
  [0.36, 0.8, 4.6],
  [0.76, 1, 5.8],
];
const BROWN_SUGAR_SEGMENTS = 6;

export function cupHalfWidthAt(y: number): number {
  const t = clamp01((y - CUP_TOP_Y) / CUP_HEIGHT);
  return CUP_TOP_HALF_W + (CUP_BOTTOM_HALF_W - CUP_TOP_HALF_W) * t;
}

/**
 * "Tiger" brown-sugar syrup brushed onto the inside of the cup wall: streaks run down from the rim while the
 * barista coats the cup (coatT 0..1), then stay on the wall in front of the milk and pearls.
 */
export function drawBrownSugarWallCoat(ctx: CanvasRenderingContext2D, cupCx: number, coatT: number): void {
  if (coatT <= 0) return;
  const topY = CUP_TOP_Y + 4;
  const floorY = CUP_BOTTOM_Y - 5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass += 1) {
    // Pass 0: thick caramel body, pass 1: glossy amber core
    ctx.lineWidth = pass === 0 ? 4.6 : 1.8;
    ctx.strokeStyle = pass === 0 ? 'rgba(110, 58, 24, 0.82)' : 'rgba(196, 128, 62, 0.75)';
    ctx.beginPath();
    for (const [xFrac, lengthFactor, phase] of BROWN_SUGAR_STREAKS) {
      const endY = topY + (floorY - topY) * Math.min(1, coatT * 1.15) * lengthFactor;
      for (let i = 0; i <= BROWN_SUGAR_SEGMENTS; i += 1) {
        const y = topY + ((endY - topY) * i) / BROWN_SUGAR_SEGMENTS;
        const x = cupCx + xFrac * cupHalfWidthAt(y) + Math.sin(phase + i * 1.1) * 1.8;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  // Syrup drop gathering at the tip of each streak
  ctx.fillStyle = 'rgba(110, 58, 24, 0.85)';
  ctx.beginPath();
  for (const [xFrac, lengthFactor, phase] of BROWN_SUGAR_STREAKS) {
    const endY = topY + (floorY - topY) * Math.min(1, coatT * 1.15) * lengthFactor;
    const x = cupCx + xFrac * cupHalfWidthAt(endY) + Math.sin(phase + BROWN_SUGAR_SEGMENTS * 1.1) * 1.8;
    ctx.moveTo(x + 2.8, endY);
    ctx.arc(x, endY, 2.8, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

export function drawLiquidLayersByRecipe(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipeId: RecipeId,
  progress: number,
  elapsedSec: number,
  isPourHittingDrink = false
): number {
  const recipe = RECIPE_MAP[recipeId];
  const fill = computeLiquidFillSnapshot(recipeId, progress);

  if (recipe.recipeType === 'matcha') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer1TopY,
        fill.layer1BottomY,
        recipe.layers.bottomColor,
        elapsedSec,
        2.4,
        0
      );
    }
    if (fill.layer2TopY !== null) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer2TopY,
        fill.layer1TopY + 8,
        recipe.layers.topColor ?? recipe.baseColor,
        elapsedSec,
        2.2,
        1.5
      );
    }
    return fill.surfaceY;
  }

  if (recipeId === 'coconut_coffee') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer1TopY,
        fill.layer1BottomY,
        recipe.layers.bottomColor,
        elapsedSec,
        2.0,
        0
      );
    }
    if (fill.layer2TopY !== null) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer2TopY,
        fill.layer1TopY + 7,
        recipe.layers.topColor ?? recipe.baseColor,
        elapsedSec,
        1.8,
        1.4
      );
    }
    return fill.surfaceY;
  }

  if (recipe.recipeType === 'soda') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer1TopY,
        fill.layer1BottomY,
        recipe.layers.bottomColor,
        elapsedSec,
        1.6,
        0.3
      );
    }
    if (fill.layer2TopY !== null) {
      drawWavyLiquidBand(
        ctx,
        cupCx,
        fill.layer2TopY,
        fill.layer1TopY + 6,
        recipe.layers.topColor ?? recipe.baseColor,
        elapsedSec,
        2.0,
        1.4
      );
      drawEnhancedFizzBubbles(ctx, cupCx, fill.layer2TopY + 5, CUP_BOTTOM_Y - 6, isPourHittingDrink, elapsedSec);
    }
    return fill.surfaceY;
  }

  if (recipe.milkFirstWhisk) {
    drawMilkFirstWhiskLayers(ctx, cupCx, recipe, fill, progress, elapsedSec);
    return fill.surfaceY;
  }

  if (recipe.recipeType === 'coffee' || recipe.recipeType === 'cacao') {
    if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
      if (recipe.layers.topColor && recipe.layers.bottomRatio) {
        const filledHeight = Math.max(0, CUP_BOTTOM_Y - fill.layer1TopY);
        const splitY = CUP_BOTTOM_Y - filledHeight * recipe.layers.bottomRatio;
        drawWavyLiquidBand(
          ctx,
          cupCx,
          fill.layer1TopY,
          fill.layer1BottomY,
          recipe.layers.topColor,
          elapsedSec,
          1.5,
          1.2
        );
        drawWavyLiquidBand(
          ctx,
          cupCx,
          splitY,
          fill.layer1BottomY,
          recipe.layers.bottomColor,
          elapsedSec,
          1.2,
          0.4
        );
      } else {
        const baseHex = recipe.layers.bottomColor;
        drawWavyLiquidBand(
          ctx,
          cupCx,
          fill.layer1TopY,
          fill.layer1BottomY,
          baseHex,
          elapsedSec,
          1.5,
          1.2
        );
        fillVerticalUnitGradient(
          ctx,
          recipe.recipeType === 'cacao' ? 'ROAST_CACAO' : 'ROAST_COFFEE',
          cupCx - CUP_TOP_HALF_W,
          fill.layer1TopY,
          CUP_TOP_HALF_W * 2,
          Math.max(0, CUP_BOTTOM_Y - fill.layer1TopY + 2)
        );
      }
    }
    return fill.surfaceY;
  }

  // Uniform single-layer drinks: milkteas, fruit teas, juices & smoothies
  if (fill.layer1TopY < CUP_BOTTOM_Y - 1) {
    drawWavyLiquidBand(
      ctx,
      cupCx,
      fill.layer1TopY,
      fill.layer1BottomY,
      recipe.layers.bottomColor,
      elapsedSec,
      1.8,
      0.6
    );
    if (recipeId === 'thai_tea') {
      fillVerticalUnitGradient(ctx, 'SUGAR_BOTTOM', cupCx - CUP_TOP_HALF_W, CUP_BOTTOM_Y - 24, CUP_TOP_HALF_W * 2, 26);
    } else if (
      recipeId === 'blue_citrus' ||
      recipeId === 'peach_tea' ||
      recipeId === 'lime_tea' ||
      recipeId === 'strawberry_tea'
    ) {
      drawFreshCitrusPulp(ctx, cupCx, fill.layer1TopY, fill.layer1BottomY, elapsedSec);
    }
  }
  return fill.surfaceY;
}

const STIR_COLOR_STEPS = 24;

interface StirColors {
  /** Index k = blend k / STIR_COLOR_STEPS (precomputed so the stir never builds colour strings per frame). */
  top: string[];
  bottom: string[];
  mixed: string;
  /** Milk streaks drawn while stirring. */
  swirl: string;
}

const stirColorCache = new Map<RecipeId, StirColors>();

function parseHexColor(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixRgb(a: readonly number[], b: readonly number[], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function toRgbString(rgb: readonly number[]): string {
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

/** Layer colours for a stirred drink: each layer fades to the volume-weighted mix of milk and coffee. */
function getStirColors(recipe: DrinkRecipe): StirColors {
  const cached = stirColorCache.get(recipe.id);
  if (cached) return cached;
  const top = parseHexColor(recipe.layers.topColor ?? recipe.baseColor);
  const bottom = parseHexColor(recipe.layers.bottomColor);
  const mixed = recipe.layers.whiskedColor
    ? parseHexColor(recipe.layers.whiskedColor)
    : mixRgb(top, bottom, recipe.layers.bottomRatio ?? 0.3);
  const colors: StirColors = { top: [], bottom: [], mixed: toRgbString(mixed), swirl: toRgbString(mixRgb(mixed, bottom, 0.55)) };
  for (let k = 0; k <= STIR_COLOR_STEPS; k += 1) {
    colors.top.push(toRgbString(mixRgb(top, mixed, k / STIR_COLOR_STEPS)));
    colors.bottom.push(toRgbString(mixRgb(bottom, mixed, k / STIR_COLOR_STEPS)));
  }
  stirColorCache.set(recipe.id, colors);
  return colors;
}

/**
 * Cà phê sữa in the cup: condensed milk at the bottom, coffee poured on top, both fading to one even
 * brown while the frother whisks (resolveStirBlend), then a single blended colour.
 */
export function drawMilkFirstWhiskLayers(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  recipe: DrinkRecipe,
  fill: LiquidFillSnapshot,
  progress: number,
  elapsedSec: number
): void {
  if (fill.surfaceY >= CUP_BOTTOM_Y - 1 || fill.layer1TopY >= CUP_BOTTOM_Y - 1) return;
  const stirBlend = resolveStirBlend(recipe.id, progress);
  const colors = getStirColors(recipe);
  if (stirBlend >= 1) {
    drawWavyLiquidBand(ctx, cupCx, fill.surfaceY, fill.layer1BottomY, colors.mixed, elapsedSec, 1.5, 1.2);
    // Lighter just under the froth, deeper caramel toward the bottom (like a real iced glass)
    fillVerticalUnitGradient(
      ctx,
      'ICED_CARAMEL_DEPTH',
      cupCx - CUP_TOP_HALF_W,
      fill.surfaceY,
      CUP_TOP_HALF_W * 2,
      CUP_BOTTOM_Y - fill.surfaceY + 2
    );
    drawInnerFoamLayer(ctx, cupCx, fill.surfaceY, recipe.layers.foamColor ?? recipe.secondaryColor, 1);
    return;
  }
  const colorStep = Math.round(stirBlend * STIR_COLOR_STEPS);
  drawWavyLiquidBand(ctx, cupCx, fill.layer1TopY, fill.layer1BottomY, colors.bottom[colorStep], elapsedSec, 1.2, 0.4);
  if (fill.layer2TopY !== null) {
    drawWavyLiquidBand(ctx, cupCx, fill.layer2TopY, fill.layer1TopY + 6, colors.top[colorStep], elapsedSec, 1.5, 1.2);
  }
  if (stirBlend > 0) {
    drawStirSwirl(ctx, cupCx, fill.surfaceY, colors.swirl, stirBlend, elapsedSec);
    // Froth head builds up as the whisk works
    const froth = clamp01((stirBlend - 0.35) / 0.65);
    if (froth > 0) {
      drawInnerFoamLayer(ctx, cupCx, fill.surfaceY, recipe.layers.foamColor ?? recipe.secondaryColor, froth);
    }
  }
}

/** Spinning milk streaks inside the coffee while the frother stirs; they fade out as the colour evens. */
export function drawStirSwirl(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  surfaceY: number,
  swirlColor: string,
  stirBlend: number,
  elapsedSec: number
): void {
  const depth = CUP_BOTTOM_Y - surfaceY;
  if (depth < 8) return;
  ctx.save();
  ctx.globalAlpha = 0.75 * (1 - stirBlend);
  ctx.strokeStyle = swirlColor;
  ctx.lineCap = 'round';
  const spin = elapsedSec * 9;
  for (let ring = 0; ring < 3; ring += 1) {
    const ringY = surfaceY + depth * (0.28 + ring * 0.24);
    const radiusX = 6 + ring * 4.5;
    const start = spin + ring * 2.1;
    ctx.lineWidth = 2.6 - ring * 0.5;
    ctx.beginPath();
    ctx.ellipse(cupCx, ringY, radiusX, 2.4 + ring * 0.6, 0, start, start + Math.PI * 1.1);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFreshCitrusPulp(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  topY: number,
  bottomY: number,
  elapsedSec: number
): void {
  const span = Math.max(10, bottomY - topY);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 240, 205, 0.45)';
  for (let i = 0; i < 6; i += 1) {
    const phase = (elapsedSec * 1.5 + i * 0.18) % 1;
    const px = cupCx + ((i % 2 === 0 ? -1 : 1) * (4 + i * 2.2)) + Math.sin(elapsedSec * 3 + i) * 1.6;
    const py = bottomY - phase * (span - 6);
    ctx.beginPath();
    ctx.ellipse(px, py, 1.8, 1.0, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function seededIceUnit(cupSeed: number, index: number, channel: number): number {
  let x = cupSeed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

function computeTaperedMaxIceX(cubeY: number, cubeSize: number): number {
  const t = clamp01((cubeY - CUP_TOP_Y) / CUP_HEIGHT);
  const wallHalfW = CUP_TOP_HALF_W * (1 - t) + CUP_BOTTOM_HALF_W * t;
  const cornerMargin = cubeSize * 0.72 + 2.4;
  return Math.max(4, wallHalfW - cornerMargin);
}

export function drawFloatingImpactRipple(
  ctx: CanvasRenderingContext2D,
  x: number,
  surfaceY: number,
  radius: number,
  alpha: number
): void {
  if (alpha <= 0.04) return;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, radius, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

export function drawIceDropAndFloatingCubes(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  cupOrderId: string,
  recipeId: RecipeId,
  iceLevel: IceLevel,
  progress: number,
  liquidSurfaceY: number,
  reserveBottomForBoba: boolean,
  elapsedSec: number,
  swayPx = 0,
  isShakerOrder = false
): void {
  const cubeCount = resolveIceCubeCount(iceLevel);
  if (cubeCount <= 0) return;

  // Coconut coffee blends ice in the shaker during step 1, then pours chilled coconut foam at 60..70%
  if (recipeId === 'coconut_coffee') {
    if (progress < 62) return;
  }

  const phases = RECIPE_BREW_PHASES[recipeId];
  const icePhase = phases.find((p) => p.action === 'add_ice');
  const postBobaIceStart = reserveBottomForBoba
    ? resolvePearlScoopWindow(recipeId)[1]
    : (icePhase?.minProgress ?? 42);
  const iceEnd = recipeId === 'coconut_coffee' ? 70 : (icePhase?.maxProgress ?? 56);
  const shakerStart = isShakerOrder ? resolveShakerMachineStartProgress(recipeId) : postBobaIceStart;
  const shakerToolPrepEnd = isShakerOrder ? resolveShakerToolPrepEnd(recipeId) : postBobaIceStart;
  let shakerIceStart = postBobaIceStart;
  if (isShakerOrder) {
    shakerIceStart = reserveBottomForBoba ? (shakerStart + shakerToolPrepEnd) * 0.5 : shakerStart;
  }

  let earliestIceStart = postBobaIceStart;
  if (isShakerOrder) {
    earliestIceStart = shakerIceStart;
  } else if (recipeId === 'coconut_coffee') {
    earliestIceStart = 62;
  }

  if (progress < earliestIceStart) {
    return;
  }

  const cupSeed = getCupSeed(cupOrderId);
  const seedBaseFrac = seededIceUnit(cupSeed, 0, 0);
  const floorOffset = reserveBottomForBoba ? 20 : 7;
  const cupFloorY = CUP_BOTTOM_Y - floorOffset;
  const liquidDepth = Math.max(0, CUP_BOTTOM_Y - liquidSurfaceY);
  const buoyancyBlend = clamp01((liquidDepth - 8) / 20);
  const batchCount = cubeCount >= ICE_BATCH_THRESHOLD ? 2 : 1;
  const scoopAnchor = resolveOverCupReleaseAnchor('ice');
  const stepProgress = clamp01(
    (progress - postBobaIceStart) / Math.max(0.5, iceEnd - postBobaIceStart)
  );
  const shakerStepProgress = isShakerOrder
    ? clamp01((progress - shakerIceStart) / Math.max(0.5, shakerToolPrepEnd - shakerIceStart))
    : 0;

  for (let i = 0; i < cubeCount; i += 1) {
    const size = 6.6 + seededIceUnit(cupSeed, i, 4) * 0.9;
    const half = size * 0.5;
    const rot = (seededIceUnit(cupSeed, i, 3) - 0.5) * 0.72;

    const goldenU = ((seedBaseFrac + i * 0.6180339887) % 1) * 2 - 1;
    const jitterX = (seededIceUnit(cupSeed, i, 1) - 0.5) * 0.14;
    const normX = Math.max(-0.86, Math.min(0.86, goldenU * 0.8 + jitterX));

    const jitterY = (seededIceUnit(cupSeed, i, 2) - 0.5) * 0.28;
    const depthFrac = clamp01((i + 0.35 + jitterY) / Math.max(1, cubeCount));

    const absoluteMaxY = cupFloorY - half;
    const clampedMinBuoyantY = Math.min(
      absoluteMaxY,
      Math.max(CUP_TOP_Y + half + 5, liquidSurfaceY + size * 0.72 + 2)
    );
    const maxSafeY = Math.min(absoluteMaxY, clampedMinBuoyantY + Math.min(liquidDepth * 0.65, 26));
    const floatingSpan = Math.max(0, maxSafeY - clampedMinBuoyantY);

    const dryPileY = Math.max(
      CUP_TOP_Y + 10,
      cupFloorY - size * 0.55 - (1 - depthFrac) * Math.min(16, cubeCount * 1.6)
    );
    const buoyantY = clampedMinBuoyantY + depthFrac * floatingSpan;

    let cubeY = dryPileY * (1 - buoyancyBlend) + buoyantY * buoyancyBlend;
    const bobOffset =
      Math.sin(elapsedSec * 2.2 + i * 1.4 + seedBaseFrac * 6.28) * (0.65 * buoyancyBlend);
    cubeY = Math.max(CUP_TOP_Y + half + 4, Math.min(absoluteMaxY, cubeY + bobOffset));
    if (buoyancyBlend > 0.05) {
      const smoothMinY = dryPileY * (1 - buoyancyBlend) + clampedMinBuoyantY * buoyancyBlend;
      const smoothMaxY = absoluteMaxY * (1 - buoyancyBlend) + maxSafeY * buoyancyBlend;
      cubeY = Math.max(smoothMinY, Math.min(smoothMaxY, cubeY));
    }
    let cubeX = cupCx + normX * computeTaperedMaxIceX(cubeY, size);
    let isInAirDrop = false;

    const batchIdx = i % batchCount;
    let rawBatchDropT = 1;
    if (recipeId === 'coconut_coffee') {
      rawBatchDropT = clamp01((progress - 62) / 6);
    } else if (isShakerOrder) {
      if (batchIdx === 0) {
        rawBatchDropT =
          progress >= shakerToolPrepEnd
            ? 1
            : resolveScoopBatchDropT(shakerStepProgress, 0, 1);
      } else {
        rawBatchDropT =
          progress < postBobaIceStart
            ? -1
            : resolveScoopBatchDropT(stepProgress, 0, 1);
      }
    } else {
      fillScoopMotionOut(progress, postBobaIceStart, iceEnd, batchCount, reusableCupScoopMotion);
      rawBatchDropT = resolveScoopBatchDropT(reusableCupScoopMotion.stepProgress, batchIdx, batchCount);
    }

    if (rawBatchDropT < 0) {
      continue;
    }

    // Intra-batch micro stagger so cubes peel crisply out of the tilted scoop mouth
    const intraIndex = Math.floor(i / batchCount);
    const staggerDelay = intraIndex * 0.14;
    const localT = clamp01((rawBatchDropT - staggerDelay) / Math.max(0.4, 1 - staggerDelay));
    if (localT <= 0.01) {
      continue;
    }

    if (localT < 1) {
      isInAirDrop = true;
      const targetY = dryPileY * (1 - buoyancyBlend) + buoyantY * buoyancyBlend;
      const targetMaxX = computeTaperedMaxIceX(targetY, size);
      const settledX = cupCx + normX * targetMaxX;
      const startX = scoopAnchor.x + (intraIndex - 0.5) * 3;
      const startY = scoopAnchor.y;

      if (localT < 0.72) {
        const fallT = localT / 0.72;
        const gravT = fallT * fallT;
        cubeX = startX + (settledX - startX) * fallT;
        cubeY = startY + (targetY - startY) * gravT;
      } else {
        const bounceT = (localT - 0.72) / 0.28;
        const bounceAmp = buoyancyBlend > 0.3 ? 2.6 : 4.2;
        const bounceOffset = Math.sin(bounceT * Math.PI) * bounceAmp * (1 - bounceT);
        cubeX = settledX;
        cubeY = targetY - bounceOffset;
        if (buoyancyBlend > 0.3 && bounceT < 0.65) {
          drawFloatingImpactRipple(
            ctx,
            settledX,
            liquidSurfaceY,
            3.5 + bounceT * 7.5,
            (1 - bounceT / 0.65) * 0.68
          );
        }
      }
    }

    const maxSafeX = computeTaperedMaxIceX(cubeY, size);
    cubeX = Math.max(cupCx - maxSafeX, Math.min(cupCx + maxSafeX, cubeX));

    const sway = !isInAirDrop && swayPx > 0 ? Math.sin(elapsedSec * 9 + i * 1.9) * swayPx : 0;
    ctx.save();
    ctx.translate(cubeX + sway, cubeY);
    ctx.rotate(rot + (isInAirDrop ? (1 - localT) * 0.45 : sway * 0.12));
    roundedRectPath(ctx, -half, -half, size, size, 2.2);
    ctx.fillStyle = isInAirDrop ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.34)';
    ctx.fill();
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = isInAirDrop ? 'rgba(59, 40, 32, 0.44)' : 'rgba(59, 40, 32, 0.26)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-half + 1.6, -half + 3.8);
    ctx.lineTo(-half + 1.6, -half + 1.6);
    ctx.lineTo(-half + 3.8, -half + 1.6);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(half - 1.8, half - 1.8, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fill();

    ctx.restore();
  }
}

export function drawWavyLiquidBand(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  topY: number,
  bottomY: number,
  fillColor: string,
  elapsedSec: number,
  amplitude: number,
  phaseOffset: number
): void {
  const leftX = cupCx - CUP_TOP_HALF_W - 4;
  const rightX = cupCx + CUP_TOP_HALF_W + 4;
  const midX = cupCx;
  const waveA = Math.sin(elapsedSec * 4.2 + phaseOffset) * amplitude;
  const waveB = Math.cos(elapsedSec * 3.8 + phaseOffset) * amplitude;

  ctx.beginPath();
  ctx.moveTo(leftX, topY + waveA);
  ctx.quadraticCurveTo(cupCx - 14, topY - waveB, midX, topY + waveA * 0.5);
  ctx.quadraticCurveTo(cupCx + 14, topY + waveB, rightX, topY - waveA);
  ctx.lineTo(rightX, bottomY);
  ctx.lineTo(leftX, bottomY);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(leftX + 3, topY + waveA);
  ctx.quadraticCurveTo(cupCx - 14, topY - waveB, midX, topY + waveA * 0.5);
  ctx.quadraticCurveTo(cupCx + 14, topY + waveB, rightX - 3, topY - waveA);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.stroke();
}

// Bottom-settled pearl bed stacked neatly inside lower cup walls [offsetX, offsetYFromBottom, radius]
