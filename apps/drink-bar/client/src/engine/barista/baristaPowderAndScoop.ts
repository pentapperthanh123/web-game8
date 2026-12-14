import { DRINK_BAR_PALETTE, STAGE_METRICS } from '@shared/config';
import {
  drinkUsesShaker,
  isJuiceJuicingSubstep,
  JUICE_SHAKER_LOAD_PROGRESS,
  RECIPE_MAP,
  resolveShakerLoadBeat,
  resolveShakerLoadBeatT,
  resolveShakerMachineStartProgress,
} from '@shared/recipes';
import { SINKING_JELLY_TOPPINGS, TOPPING_SWATCH } from '@shared/toppings';
import type { ActiveDrink, FruitGarnishType, ToppingId } from '@shared/types';
import {
  clamp01,
  computeLiquidFillSnapshot,
  CUP1_CX,
  CUP_BOTTOM_Y,
  CUP_DROP_ANCHORS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  drawChibiFruitPiece,
  drawGraduatedMeasuringCup,
  drawHandheldFrother,
  drawMatchaCanister,
  drawMatchaChawanWithFrother,
  drawPourLiquidEffect,
  drawStainlessPitcherWithFrother,
  fillScoopArcPointOut,
  fillScoopMotionOut,
  FROTHER_WHISK_OFFSET_Y,
  MATCHA_GRAB_END_PROGRESS,
  MATCHA_MILK_PREP_END_PROGRESS,
  MATCHA_SCOOP_END_PROGRESS,
  MATCHA_SHELF_END_PROGRESS,
  resolveActiveCupPourPhysics,
  resolvePourPhysicsState,
  resolveScoopBatchDropT,
  resolveShakerToolPrepEnd,
  SCOOP_TOOL_GEOMETRY,
  transformRotatedAnchor,
  type ScoopMotionState,
} from '../brewEffects';
import {
  BAR_STATION_COORDS,
  resolveToppingTraySlot,
  roundedRectPath,
} from '../drawBarScene';
import { drinkParticles } from '../particlePool';
import { drawCartoonArm, drawHandCircle } from './baristaArmRigAndDance';
import { baristaGreetingRuntime } from './baristaFaceAndDream';
import {
  resolveBottomScoopState,
  resolveBottomToppingsForDrink,
  resolveShakerMachineFillRatio,
  reusableBartenderPourPhysics,
  reusableBartenderScoopMotion,
  reusableScoopArcPoint,
  SHAKER_MOUTH_Y,
} from './baristaOutfitAndSubsteps';

import { SHAKER_FULL_RATIO, SHAKER_LID_ON_AT, resolveShakerMultitaskKind } from './baristaOutfitAndSubsteps';
export const MATCHA_CHAWAN_COUNTER_X = BAR_STATION_COORDS.PREP_PAD_X; // 420
export const MATCHA_CHAWAN_COUNTER_BOTTOM_Y = STAGE_METRICS.COUNTER_TOP_Y + 12;
export const MATCHA_TIN_COUNTER_X = 466;
export const MATCHA_TIN_COUNTER_CY = STAGE_METRICS.COUNTER_TOP_Y - 13;

export function drawHeldMatchaChawan(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
): void {
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy - 6);
  ctx.bezierCurveTo(cx - 18, cy + 12, cx - 9, cy + 15, cx, cy + 15);
  ctx.bezierCurveTo(cx + 9, cy + 15, cx + 18, cy + 12, cx + 18, cy - 6);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy - 6, 18, 4.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8BC478';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawCounterChawanWithPowder(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  powderFillRatio: number
): void {
  const topY = bottomY - 26;
  const clampedPowder = clamp01(powderFillRatio);

  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Ceramic chawan foot ring
  roundedRectPath(ctx, cx - 10, bottomY - 5, 20, 5, 2);
  ctx.fillStyle = '#EFE6DC';
  ctx.fill();
  ctx.stroke();

  // Cream ceramic chawan belly
  ctx.beginPath();
  ctx.moveTo(cx - 21, topY);
  ctx.bezierCurveTo(cx - 21, bottomY - 5, cx - 11, bottomY - 3, cx, bottomY - 3);
  ctx.bezierCurveTo(cx + 11, bottomY - 3, cx + 21, bottomY - 5, cx + 21, topY);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Empty cream ceramic bowl rim interior before powder falls in
  ctx.beginPath();
  ctx.ellipse(cx, topY, 21, 5.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F7EFE6';
  ctx.fill();
  ctx.stroke();

  // Rising vibrant jade-green matcha powder mound scooped into bowl
  if (clampedPowder > 0.05) {
    const rx = 6 + clampedPowder * 11.5;
    const ry = 2.2 + clampedPowder * 3.8;
    ctx.beginPath();
    ctx.moveTo(cx - rx, topY + 1);
    ctx.quadraticCurveTo(cx, topY - ry * 2.1, cx + rx, topY + 1);
    ctx.quadraticCurveTo(cx, topY + 3.4, cx - rx, topY + 1);
    ctx.closePath();
    ctx.fillStyle = '#75B45D';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  ctx.restore();
}

type PowderCanisterVariant = 'matcha' | 'cacao';

interface PowderCanisterPreset {
  shelfX: number;
  shelfY: number;
  powderFill: string;
  dustMain: string;
  dustAlt: string;
  dustCloudRgb: string;
}

const POWDER_CANISTER_PRESETS: Record<PowderCanisterVariant, PowderCanisterPreset> = {
  matcha: {
    shelfX: BAR_STATION_COORDS.MATCHA_TIN_X,
    shelfY: BAR_STATION_COORDS.MATCHA_TIN_Y + 1,
    powderFill: '#75B45D',
    dustMain: '#5F9A49',
    dustAlt: '#8BC478',
    dustCloudRgb: '139, 196, 120',
  },
  cacao: {
    shelfX: BAR_STATION_COORDS.CACAO_TIN_X,
    shelfY: BAR_STATION_COORDS.CACAO_TIN_Y,
    powderFill: '#7B462B',
    dustMain: '#63341D',
    dustAlt: '#9C6242',
    dustCloudRgb: '123, 70, 43',
  },
};

export function drawCacaoCanister(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  isLidOpen = false
): void {
  const w = 32;
  const h = 34;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  roundedRectPath(ctx, x, y + 6, w, h - 6, 6);
  ctx.fillStyle = '#7B462B';
  ctx.fill();
  ctx.stroke();

  if (isLidOpen) {
    ctx.beginPath();
    ctx.ellipse(cx, y + 7, w * 0.42, 4.0, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4E2918';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.stroke();
  } else {
    roundedRectPath(ctx, x - 1, y + 1, w + 2, 7.5, 3.5);
    ctx.fillStyle = '#D99B66';
    ctx.fill();
    ctx.stroke();
  }

  roundedRectPath(ctx, x + 3.5, y + 14, w - 7, 13, 3);
  ctx.fillStyle = '#F3DFCE';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.font = '900 5.8px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#4E2918';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CACAO', cx, y + 20.8);
  ctx.restore();
}

export function drawCounterPrepVesselForPowder(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  powderFillRatio: number,
  variant: PowderCanisterVariant
): void {
  if (variant === 'matcha') {
    drawCounterChawanWithPowder(ctx, cx, bottomY, powderFillRatio);
    return;
  }
  drawGraduatedMeasuringCup(ctx, cx, bottomY, '#FFFDF7', 0.58);
  const clampedPowder = clamp01(powderFillRatio);
  if (clampedPowder > 0.05) {
    ctx.save();
    ctx.fillStyle = '#7B462B';
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = 1.5;
    const rx = 5 + clampedPowder * 7.5;
    const ry = 2 + clampedPowder * 2.8;
    ctx.beginPath();
    ctx.ellipse(cx, bottomY - 22, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function drawCanisterShelfTransferAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  isGrabbingDown: boolean,
  variant: PowderCanisterVariant = 'matcha'
): void {
  const preset = POWDER_CANISTER_PRESETS[variant];
  const startProg = isGrabbingDown ? MATCHA_MILK_PREP_END_PROGRESS : MATCHA_SCOOP_END_PROGRESS;
  const endProg = isGrabbingDown ? MATCHA_GRAB_END_PROGRESS : MATCHA_SHELF_END_PROGRESS;
  const rawT = clamp01((drink.progress - startProg) / Math.max(0.5, endProg - startProg));

  // Keep prep vessel resting visibly on counter while tin is picked from shelf / returned to shelf
  drawCounterPrepVesselForPowder(
    ctx,
    MATCHA_CHAWAN_COUNTER_X,
    MATCHA_CHAWAN_COUNTER_BOTTOM_Y,
    isGrabbingDown ? 0 : 1,
    variant
  );

  let tinCx: number;
  let tinCy: number;

  if (isGrabbingDown) {
    const reachPhase = 0.25;
    if (rawT < reachPhase) {
      tinCx = preset.shelfX;
      tinCy = preset.shelfY;
    } else {
      const carryT = clamp01((rawT - reachPhase) / (1 - reachPhase));
      const easeT = carryT * carryT * (3 - 2 * carryT);
      tinCx = preset.shelfX + (MATCHA_TIN_COUNTER_X - preset.shelfX) * easeT;
      tinCy =
        preset.shelfY +
        (MATCHA_TIN_COUNTER_CY - preset.shelfY) * easeT -
        Math.sin(easeT * Math.PI) * 18;
    }
  } else {
    const liftEnd = 0.78;
    if (rawT > liftEnd) {
      tinCx = preset.shelfX;
      tinCy = preset.shelfY;
    } else {
      const carryT = clamp01(rawT / liftEnd);
      const easeT = carryT * carryT * (3 - 2 * carryT);
      tinCx = MATCHA_TIN_COUNTER_X + (preset.shelfX - MATCHA_TIN_COUNTER_X) * easeT;
      tinCy =
        MATCHA_TIN_COUNTER_CY +
        (preset.shelfY - MATCHA_TIN_COUNTER_CY) * easeT -
        Math.sin(easeT * Math.PI) * 20;
    }
  }

  // Left hand steadies prep vessel near counter center
  const leftHandX = MATCHA_CHAWAN_COUNTER_X - 20;
  const leftHandY = MATCHA_CHAWAN_COUNTER_BOTTOM_Y - 12;
  const armEnd46 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftHandX, leftHandY, -1);
  drawHandCircle(ctx, armEnd46.x, armEnd46.y);

  // Right arm reaches up & carries canister smoothly
  const gripX = tinCx + 15;
  const gripY = tinCy - 2;
  const tinHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, gripX, gripY, 1);
  if (variant === 'cacao') {
    drawCacaoCanister(ctx, tinCx, tinCy, false);
  } else {
    drawMatchaCanister(ctx, tinCx, tinCy, false);
  }
  drawHandCircle(ctx, tinHand.x, tinHand.y);
}

export function drawPowderScoopSpoon(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  hasPowderOnSpoon: boolean,
  tiltRad: number,
  powderColor: string
): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(tiltRad);
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Warm bamboo scoop handle & curved bowl tip
  roundedRectPath(ctx, -20, -2.5, 23, 5, 2.2);
  ctx.fillStyle = '#E5B887';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-22, 0.5, 5.8, 3.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#D49E6A';
  ctx.fill();
  ctx.stroke();

  if (hasPowderOnSpoon) {
    ctx.beginPath();
    ctx.ellipse(-22, -1.6, 4.4, 2.8, 0, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = powderColor;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPowderDust(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  elapsedSec: number,
  preset: PowderCanisterPreset
): void {
  ctx.save();
  const cloudPulse = 0.65 + Math.sin(elapsedSec * 14) * 0.25;
  ctx.fillStyle = `rgba(${preset.dustCloudRgb}, ${(0.42 * cloudPulse).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(targetX, targetY - 6, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 6; i += 1) {
    const p = (elapsedSec * 4.2 + i * 0.16) % 1;
    const px = originX + (targetX - originX) * p + Math.sin(elapsedSec * 11 + i * 1.3) * 3.5;
    const py = originY + (targetY - originY) * p;
    ctx.fillStyle = i % 2 === 0 ? preset.dustMain : preset.dustAlt;
    ctx.beginPath();
    ctx.arc(px, py, i % 3 === 0 ? 2.2 : 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPowderScoopAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number,
  variant: PowderCanisterVariant = 'matcha'
): void {
  const preset = POWDER_CANISTER_PRESETS[variant];
  const scoopProg = clamp01(
    (drink.progress - MATCHA_GRAB_END_PROGRESS) /
      (MATCHA_SCOOP_END_PROGRESS - MATCHA_GRAB_END_PROGRESS)
  );

  drawCounterPrepVesselForPowder(
    ctx,
    MATCHA_CHAWAN_COUNTER_X,
    MATCHA_CHAWAN_COUNTER_BOTTOM_Y,
    scoopProg,
    variant
  );

  // Open canister on counter + lid resting neatly beside it
  if (variant === 'cacao') {
    drawCacaoCanister(ctx, MATCHA_TIN_COUNTER_X, MATCHA_TIN_COUNTER_CY + 6, true);
  } else {
    drawMatchaCanister(ctx, MATCHA_TIN_COUNTER_X, MATCHA_TIN_COUNTER_CY, true);
  }
  ctx.save();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, MATCHA_TIN_COUNTER_X - 11, MATCHA_CHAWAN_COUNTER_BOTTOM_Y + 5, 22, 7, 3);
  ctx.fillStyle = '#E5B887';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, MATCHA_TIN_COUNTER_X - 4, MATCHA_CHAWAN_COUNTER_BOTTOM_Y + 2, 8, 3.8, 1.8);
  ctx.fillStyle = '#D49E6A';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Left hand holds prep vessel steady
  const leftHandX = MATCHA_CHAWAN_COUNTER_X - 21;
  const leftHandY = MATCHA_CHAWAN_COUNTER_BOTTOM_Y - 12;
  const armEnd47 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftHandX, leftHandY, -1);
  drawHandCircle(ctx, armEnd47.x, armEnd47.y);

  // Smooth looping 2-scoop arc from open canister -> prep vessel mouth
  const cycle = (scoopProg * 2) % 1;
  const tinScoopX = MATCHA_TIN_COUNTER_X + 18;
  const tinScoopY = MATCHA_TIN_COUNTER_CY - 22;
  const chawanMouthY = MATCHA_CHAWAN_COUNTER_BOTTOM_Y - 26;
  const bowlPourX = MATCHA_CHAWAN_COUNTER_X + 20;
  const bowlPourY = chawanMouthY - 22;

  let handX = tinScoopX;
  let handY = tinScoopY;
  let spoonTilt = 0.25;
  let hasPowderOnSpoon = false;
  let isSprinkling = false;

  if (cycle < 0.32) {
    const dipT = cycle / 0.32;
    handX = tinScoopX + 2;
    handY = tinScoopY + Math.sin(dipT * Math.PI) * 10;
    spoonTilt = 0.42;
    hasPowderOnSpoon = dipT > 0.5;
  } else if (cycle < 0.66) {
    const moveT = (cycle - 0.32) / 0.34;
    const easeT = moveT * moveT * (3 - 2 * moveT);
    handX = tinScoopX + (bowlPourX - tinScoopX) * easeT;
    handY = tinScoopY + (bowlPourY - tinScoopY) * easeT - Math.sin(easeT * Math.PI) * 20;
    spoonTilt = 0.2 - easeT * 0.55;
    hasPowderOnSpoon = true;
  } else {
    const tapT = (cycle - 0.66) / 0.34;
    handX = bowlPourX + Math.sin(tapT * Math.PI * 4) * 2.2;
    handY = bowlPourY + Math.abs(Math.sin(tapT * Math.PI * 2)) * 3.5;
    spoonTilt = -0.58;
    hasPowderOnSpoon = tapT < 0.45;
    isSprinkling = true;
  }

  if (isSprinkling) {
    const spoonTip = transformRotatedAnchor(handX, handY, spoonTilt, -22, 0.5);
    drawPowderDust(
      ctx,
      spoonTip.x,
      spoonTip.y,
      MATCHA_CHAWAN_COUNTER_X,
      chawanMouthY,
      elapsedSec,
      preset
    );
  }

  const spoonHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, handX, handY, 1);
  drawPowderScoopSpoon(
    ctx,
    spoonHand.x,
    spoonHand.y,
    hasPowderOnSpoon,
    spoonTilt,
    preset.powderFill
  );
  drawHandCircle(ctx, spoonHand.x, spoonHand.y);
}

/** Shaker-machine step 2: hand poses (stage px) around the machine's right clamp. */
const SHAKER_STEP_POSE = {
  /** Steadying hand on the shaker body, left of it. */
  STEADY_DX: -14,
  /** Jug pour: hand right of and above the open mouth (mirrors the cup pour pose). */
  JUG_DX: 32,
  JUG_DY: -40,
  /** Lid drop: the hand lowers the lid from this height above the mouth onto it. */
  LID_LIFT_PX: 22,
  /** Start button press depth. */
  BUTTON_PRESS_PX: 4,
  /** While the machine runs: one hand rests on its right edge, the other taps the counter to the beat. */
  REST_DY: -46,
  TAP_X: 122,
  TAP_LIFT_PX: 7,
} as const;

/** Strainer lid + cap carried in the hand before it is pressed onto the shaker. */
export function drawShakerLidInHand(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = '#E4E9EE';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-11, -6, -5.5, -7);
  ctx.lineTo(5.5, -7);
  ctx.quadraticCurveTo(11, -6, 12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, -6, -13, 12, 6.5, 2.8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Step 2 of a shaker drink: pour the prep jug into the open shaker, scoop ice in, press the lid on, push the
 * machine's start button, then keep a hand on the running machine and tap the counter to its rhythm.
 */
export function drawShakerMachineStep(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  isFastBoost: boolean,
  freq: number,
  elapsedSec: number
): void {
  const P = SHAKER_STEP_POSE;
  const recipe = RECIPE_MAP[drink.recipeId];
  const colX = BAR_STATION_COORDS.SHAKER_RIGHT_CLAMP_X;
  const shakerCy = BAR_STATION_COORDS.SHAKER_CLAMPED_CENTER_Y;
  const beat = resolveShakerLoadBeat(drink);

  if (beat === null) {
    // Shaker motion lines + cool frost mist around the active shaker machine
    const shakerCx = BAR_STATION_COORDS.SHAKER_RIGHT_CLAMP_X;
    const shakerCy = BAR_STATION_COORDS.SHAKER_CLAMPED_CENTER_Y;
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 1.6;
    const arcPulse = Math.sin(elapsedSec * 12) * 3;
    ctx.beginPath();
    ctx.arc(shakerCx - 26, shakerCy + arcPulse, 8, Math.PI * 0.75, Math.PI * 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(shakerCx + 26, shakerCy - arcPulse, 8, -Math.PI * 0.25, Math.PI * 0.25);
    ctx.stroke();
    ctx.restore();
    if (elapsedSec - baristaGreetingRuntime.lastToolParticleSec >= 0.38) {
      baristaGreetingRuntime.lastToolParticleSec = elapsedSec;
      drinkParticles.spawnDanceParticle(
        'sparkle',
        shakerCx + (Math.random() - 0.5) * 24,
        shakerCy - 14,
        (Math.random() - 0.5) * 14,
        -20,
        3.8,
        0.5,
        '#E0F2FE'
      );
    }

    // While the shaker machine shakes on its own, the barista multitasks at the counter (bottom toppings / ice / cup)
    const task = resolveShakerMultitaskKind(drink);
    if (task === 'pearls') {
      const ladleTopping = resolveBottomScoopState(drink, reusableBartenderScoopMotion) ?? 'boba_pearls';
      drawCupSideBottomToppingScoop(
        ctx,
        ladleTopping,
        reusableBartenderScoopMotion,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY
      );
      return;
    }

    if (task === 'ice') {
      const hasBottom = resolveBottomToppingsForDrink(drink).length > 0;
      const shakerStart = resolveShakerMachineStartProgress(drink.recipeId);
      const toolPrepEnd = resolveShakerToolPrepEnd(drink.recipeId);
      const shakerIceStart = hasBottom ? (shakerStart + toolPrepEnd) * 0.5 : shakerStart;
      fillScoopMotionOut(drink.progress, shakerIceStart, toolPrepEnd, 1, reusableBartenderScoopMotion);
      drawCupSideIceScoop(
        ctx,
        reusableBartenderScoopMotion,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY
      );
      return;
    }

    // No pearls or ice: steady and prep the cup at the center coaster while waiting for the shaker
    const steadyL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, CUP1_CX - 18, CUP_TOP_Y + 26, -1);
    drawHandCircle(ctx, steadyL.x, steadyL.y);
    const prepTap = Math.sin(elapsedSec * freq * 0.6) * 3;
    const steadyR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, CUP1_CX + 18, CUP_TOP_Y + 22 + prepTap, 1);
    drawHandCircle(ctx, steadyR.x, steadyR.y);
    return;
  }

  if (beat === 'start') {
    // Left hand pushes the start button; right hand still on the shaker
    const t = resolveShakerLoadBeatT(drink, 'start');
    const press = Math.sin(clamp01(t * 1.6) * Math.PI) * P.BUTTON_PRESS_PX;
    const btn = drawCartoonArm(
      ctx,
      leftShoulderX,
      leftShoulderY,
      BAR_STATION_COORDS.SHAKER_START_BTN_X,
      BAR_STATION_COORDS.SHAKER_START_BTN_Y - 4 + press,
      -1
    );
    drawHandCircle(ctx, btn.x, btn.y);
    const hold = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, colX + 12, shakerCy - 4, 1);
    drawHandCircle(ctx, hold.x, hold.y);
    return;
  }

  // Pour / ice / lid: the left hand steadies the open shaker in its clamp
  const steady = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, colX + P.STEADY_DX, shakerCy, -1);
  drawHandCircle(ctx, steady.x, steady.y);

  if (beat === 'pour') {
    const t = resolveShakerLoadBeatT(drink, 'pour');
    const pourPhysics = resolvePourPhysicsState(t, reusableBartenderPourPhysics);
    const fill = resolveShakerMachineFillRatio(drink);
    const surfaceY = shakerCy + 21 - Math.max(4, 35 * fill);
    const pourHand = drawCartoonArm(
      ctx,
      rightShoulderX,
      rightShoulderY,
      colX + P.JUG_DX,
      SHAKER_MOUTH_Y + P.JUG_DY - pourPhysics.tiltFactor * 2,
      1
    );
    drawPourLiquidEffect(ctx, {
      toolType: 'measuring_jug',
      handX: pourHand.x,
      handY: pourHand.y,
      cupCx: colX,
      side: 1,
      liquidColor: recipe.layers.prepLiquidColor ?? recipe.baseColor,
      accentColor: recipe.accentColor,
      targetSurfaceY: surfaceY,
      isFastBoost,
      isSodaFizz: false,
      elapsedSec,
      vesselFillRatio: SHAKER_FULL_RATIO * (1 - pourPhysics.fillRatio),
      tiltFactor: pourPhysics.tiltFactor,
      streamHeadT: pourPhysics.streamHeadT,
      streamTailT: pourPhysics.streamTailT,
      isStreamHittingSurface: pourPhysics.isStreamHittingSurface,
    });
    drawHandCircle(ctx, pourHand.x, pourHand.y);
    return;
  }

  if (beat === 'ice') {
    const t = resolveShakerLoadBeatT(drink, 'ice');
    fillScoopMotionOut(t, 0, 1, 1, reusableBartenderScoopMotion);
    fillScoopArcPointOut(
      reusableBartenderScoopMotion.carryT,
      BAR_STATION_COORDS.ICE_BIN_X + 8,
      STAGE_METRICS.COUNTER_TOP_Y - 22,
      colX + 10,
      SHAKER_MOUTH_Y - 14,
      18,
      reusableScoopArcPoint
    );
    const iceHand = drawCartoonArm(
      ctx,
      rightShoulderX,
      rightShoulderY,
      reusableScoopArcPoint.x,
      reusableScoopArcPoint.y,
      1
    );
    const shakerDropT = resolveScoopBatchDropT(reusableBartenderScoopMotion.stepProgress, 0, 1);
    drawIceScoopAndCubes(
      ctx,
      iceHand.x,
      iceHand.y,
      -1,
      reusableBartenderScoopMotion.isLoaded,
      reusableBartenderScoopMotion.tipFactor,
      shakerDropT,
      SHAKER_MOUTH_Y + 6
    );
    return;
  }

  // Lid: lower it onto the shaker, then press it down
  const t = resolveShakerLoadBeatT(drink, 'lid');
  const drop = clamp01(t / SHAKER_LID_ON_AT);
  const lidY = SHAKER_MOUTH_Y - 4 - (1 - drop) * P.LID_LIFT_PX;
  if (t < SHAKER_LID_ON_AT) drawShakerLidInHand(ctx, colX, lidY);
  const pressY = t < SHAKER_LID_ON_AT ? lidY - 10 : SHAKER_MOUTH_Y - 16 + Math.sin(elapsedSec * 14) * 1.5;
  const lidHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, colX + 2, pressY, 1);
  drawHandCircle(ctx, lidHand.x, lidHand.y);
}

export function drawStep2PrepAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  stepProg: number,
  isFastBoost: boolean,
  freq: number,
  elapsedSec: number
): void {
  const recipe = RECIPE_MAP[drink.recipeId];
  if (recipe.milkFirstWhisk) {
    drawStirInCupAction(ctx, drink, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY, elapsedSec, isFastBoost);
    return;
  }
  const isJuicingNow = isJuiceJuicingSubstep(drink);
  if (drinkUsesShaker(drink) && !isJuicingNow) {
    drawShakerMachineStep(ctx, drink, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY, isFastBoost, freq, elapsedSec);
    return;
  }

  if (recipe.recipeType === 'juice_smoothie') {
    if (elapsedSec - baristaGreetingRuntime.lastToolParticleSec >= 0.35) {
      baristaGreetingRuntime.lastToolParticleSec = elapsedSec;
      drinkParticles.spawnDanceParticle(
        'sparkle',
        BAR_STATION_COORDS.JUICER_X + 36,
        STAGE_METRICS.COUNTER_TOP_Y - 12,
        (Math.random() - 0.5) * 18,
        -26,
        4.2,
        0.55,
        recipe.baseColor
      );
    }
    const juicerCx = BAR_STATION_COORDS.JUICER_X;
    const counterBaseY = STAGE_METRICS.COUNTER_TOP_Y + 14;
    const pressBob = Math.abs(Math.sin(elapsedSec * freq)) * 4.5;
    const juiceProg = isJuicingNow
      ? clamp01((drink.progress - 20) / Math.max(1, JUICE_SHAKER_LOAD_PROGRESS.START - 20))
      : stepProg;

    // Multi-purpose machine: Left hand holds graduated pitcher at spout while right hand presses top feed pusher
    const pitcherX = juicerCx + 36;
    const fillRatio = juiceProg < 0.2 ? 0 : clamp01((juiceProg - 0.2) / 0.8) * 0.9;
    drawGraduatedMeasuringCup(ctx, pitcherX, counterBaseY, recipe.baseColor, fillRatio);

    const armEndLeft = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, pitcherX - 10, counterBaseY - 12, -1);
    drawHandCircle(ctx, armEndLeft.x, armEndLeft.y);

    const plungerX = juicerCx + 4;
    const plungerY = counterBaseY - 82 + pressBob;
    const armEndRight = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, plungerX, plungerY, 1);
    drawHandCircle(ctx, armEndRight.x, armEndRight.y);
    return;
  }

  // Matcha P2: Froth smoothly inside ceramic chawan bowl using bamboo Chasen whisk on dedicated open prep pad!
  if (recipe.recipeType === 'matcha') {
    const bowlX = MATCHA_CHAWAN_COUNTER_X;
    const bowlBottomY = MATCHA_CHAWAN_COUNTER_BOTTOM_Y;
    if (elapsedSec - baristaGreetingRuntime.lastToolParticleSec >= 0.32) {
      baristaGreetingRuntime.lastToolParticleSec = elapsedSec;
      drinkParticles.spawnDanceParticle(
        'sparkle',
        bowlX + (Math.random() - 0.5) * 18,
        bowlBottomY - 18,
        (Math.random() - 0.5) * 14,
        -22,
        4.2,
        0.55,
        '#A7D397'
      );
    }

    const armEnd52 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, bowlX - 22, bowlBottomY - 12, -1);
    drawHandCircle(ctx, armEnd52.x, armEnd52.y);

    const grip = drawMatchaChawanWithFrother(ctx, bowlX, bowlBottomY, elapsedSec, isFastBoost);
    const armEnd53 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, grip.x, grip.y, 1);
    drawHandCircle(ctx, armEnd53.x, armEnd53.y);
    return;
  }

  // Cafe, Cacao & Soda P2: Whip silky foam in brushed stainless pitcher on open prep pad!
  const pitcherX = BAR_STATION_COORDS.PREP_PAD_X;
  const pitcherBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
  const liquidColor = recipe.layers.prepLiquidColor ?? recipe.baseColor;
  const foamColor = recipe.layers.prepFoamColor ?? recipe.secondaryColor;

  const armEnd54 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, pitcherX - 18, pitcherBottomY - 14, -1);
  drawHandCircle(ctx, armEnd54.x, armEnd54.y);

  const grip = drawStainlessPitcherWithFrother(
    ctx,
    pitcherX,
    pitcherBottomY,
    liquidColor,
    foamColor,
    elapsedSec,
    isFastBoost
  );
  const armEnd55 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, grip.x, grip.y, 1);
  drawHandCircle(ctx, armEnd55.x, armEnd55.y);
}

/**
 * Cà phê sữa step 1: the espresso machine fills the coffee jug on its own while the barista, at the cup,
 * pours condensed milk into the bottom of the cup from a small jug.
 */
export function drawCondensedMilkPourAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  extractFill: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number
): void {
  const recipe = RECIPE_MAP[drink.recipeId];
  drawGraduatedMeasuringCup(
    ctx,
    500,
    STAGE_METRICS.COUNTER_TOP_Y + 12,
    recipe.layers.topColor ?? recipe.baseColor,
    extractFill * 0.65
  );

  const steadyHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, CUP1_CX + CUP_TOP_HALF_W + 2, CUP_TOP_Y + 12, 1);
  drawHandCircle(ctx, steadyHand.x, steadyHand.y);

  const pourPhysics = resolveActiveCupPourPhysics(drink.recipeId, drink.progress, reusableBartenderPourPhysics);
  const handX = CUP1_CX - 32;
  const handY = CUP_TOP_Y - 40 - pourPhysics.tiltFactor * 2;
  const surfaceY = computeLiquidFillSnapshot(drink.recipeId, drink.progress).surfaceY;
  const pourHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, handX, handY, -1);
  drawPourLiquidEffect(ctx, {
    toolType: 'measuring_jug',
    handX: pourHand.x,
    handY: pourHand.y,
    cupCx: CUP1_CX,
    side: -1,
    liquidColor: recipe.layers.bottomColor,
    accentColor: recipe.layers.foamColor ?? recipe.secondaryColor,
    targetSurfaceY: surfaceY,
    isFastBoost: false,
    isSodaFizz: false,
    elapsedSec,
    vesselFillRatio: Math.max(0.1, 0.85 * (1 - pourPhysics.fillRatio)),
    tiltFactor: pourPhysics.tiltFactor,
    streamHeadT: pourPhysics.streamHeadT,
    streamTailT: pourPhysics.streamTailT,
    isStreamHittingSurface: pourPhysics.isStreamHittingSurface,
    clipInsideCup: true,
  });
  drawHandCircle(ctx, pourHand.x, pourHand.y);
}

/** Left hand steadies the cup; right hand runs the handheld frother in small circles inside the drink. */
export function drawStirInCupAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number,
  isFastBoost: boolean
): void {
  const steadyHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, CUP1_CX - CUP_TOP_HALF_W - 2, CUP_TOP_Y + 12, -1);
  drawHandCircle(ctx, steadyHand.x, steadyHand.y);

  const surfaceY = computeLiquidFillSnapshot(drink.recipeId, drink.progress).surfaceY;
  const whiskY = surfaceY + (CUP_BOTTOM_Y - surfaceY) * 0.45;
  const spin = elapsedSec * (isFastBoost ? 22 : 15);
  const circleT = elapsedSec * (isFastBoost ? 7 : 5);
  const tilt = 0.12;
  // Whisk sits at gripX - sin(tilt) * offset, so shift the grip right to keep the whisk centred
  const gripX = CUP1_CX + Math.sin(tilt) * FROTHER_WHISK_OFFSET_Y + Math.cos(circleT) * 5;
  const gripY = whiskY - Math.cos(tilt) * FROTHER_WHISK_OFFSET_Y + Math.sin(circleT) * 1.2;
  drawHandheldFrother(ctx, gripX, gripY, tilt, spin);
  const frotherHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, gripX, gripY, 1);
  drawHandCircle(ctx, frotherHand.x, frotherHand.y);
}

/** Right hand steadies the cup while left hand ladle-scoops pearls or sinking jellies into cup mouth. */
export function drawCupSideBottomToppingScoop(
  ctx: CanvasRenderingContext2D,
  toppingId: ToppingId,
  motion: ScoopMotionState,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const steadyHand = drawCartoonArm(
    ctx,
    rightShoulderX,
    rightShoulderY,
    CUP1_CX + CUP_TOP_HALF_W + 2,
    CUP_TOP_Y + 12,
    1
  );
  drawHandCircle(ctx, steadyHand.x, steadyHand.y);

  const bin = resolveToppingTraySlot(toppingId);
  fillScoopArcPointOut(
    motion.carryT,
    bin.x,
    bin.y - 4,
    CUP_DROP_ANCHORS.LADLE_HOVER_X,
    CUP_DROP_ANCHORS.LADLE_HOVER_Y,
    18,
    reusableScoopArcPoint
  );
  const ladleHand = drawCartoonArm(
    ctx,
    leftShoulderX,
    leftShoulderY,
    reusableScoopArcPoint.x,
    reusableScoopArcPoint.y,
    -1
  );
  const fill = TOPPING_SWATCH[toppingId].fill;
  const isJelly = SINKING_JELLY_TOPPINGS.includes(toppingId);
  drawBobaLadleScoopAction(ctx, ladleHand.x, ladleHand.y, 1, motion.tipFactor, motion.isLoaded, fill, isJelly);
}

/** Right hand steadies the cup while left hand scoops ice cubes cleanly into cup mouth. */
export function drawCupSideIceScoop(
  ctx: CanvasRenderingContext2D,
  motion: ScoopMotionState,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const steadyHand = drawCartoonArm(
    ctx,
    rightShoulderX,
    rightShoulderY,
    CUP1_CX + CUP_TOP_HALF_W + 2,
    CUP_TOP_Y + 12,
    1
  );
  drawHandCircle(ctx, steadyHand.x, steadyHand.y);

  fillScoopArcPointOut(
    motion.carryT,
    BAR_STATION_COORDS.ICE_BIN_X + 8,
    STAGE_METRICS.COUNTER_TOP_Y - 22,
    CUP_DROP_ANCHORS.ICE_HOVER_X,
    CUP_DROP_ANCHORS.ICE_HOVER_Y,
    18,
    reusableScoopArcPoint
  );
  const iceHand = drawCartoonArm(
    ctx,
    leftShoulderX,
    leftShoulderY,
    reusableScoopArcPoint.x,
    reusableScoopArcPoint.y,
    -1
  );
  drawIceScoopAndCubes(ctx, iceHand.x, iceHand.y, 1, motion.isLoaded, motion.tipFactor);
}

export function drawBobaLadleScoopAction(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  dirToCup: -1 | 1,
  tipFactor: number,
  hasPayload: boolean,
  toppingFill = TOPPING_SWATCH.boba_pearls.fill,
  isJellySquare = false
): void {
  const carryTilt = SCOOP_TOOL_GEOMETRY.LADLE_CARRY_TILT_RAD;
  const dumpTilt = SCOOP_TOOL_GEOMETRY.LADLE_DUMP_TILT_RAD;
  const tiltRad = dirToCup * (carryTilt + (dumpTilt - carryTilt) * clamp01(tipFactor));

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(tiltRad);
  ctx.scale(dirToCup, 1);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Canonical ladle (+X points from grip toward bowl mouth at +18, 0)
  roundedRectPath(ctx, 0, -2.5, 18, 5, 2.2);
  ctx.fillStyle = '#D99B66';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(18, 0, 7, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();

  if (hasPayload) {
    ctx.fillStyle = toppingFill;
    if (isJellySquare) {
      roundedRectPath(ctx, 13.2, -5.2, 5.2, 5.2, 1.4);
      ctx.fill();
      ctx.stroke();
      roundedRectPath(ctx, 18.2, -4.6, 5.2, 5.2, 1.4);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(16, -2, 2.8, 0, Math.PI * 2);
      ctx.arc(20.5, -2.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  drawHandCircle(ctx, hx, hy);
}

export function drawIceScoopAndCubes(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  dirToCup: -1 | 1,
  hasIce: boolean,
  tipFactor = 0,
  shakerDropT = -1,
  shakerTargetY = SHAKER_MOUTH_Y + 6
): void {
  const carryTilt = SCOOP_TOOL_GEOMETRY.ICE_CARRY_TILT_RAD;
  const dumpTilt = SCOOP_TOOL_GEOMETRY.ICE_DUMP_TILT_RAD;
  const tiltRad = dirToCup * (carryTilt + (dumpTilt - carryTilt) * clamp01(tipFactor));

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(tiltRad);
  ctx.scale(dirToCup, 1);
  // Canonical ice scoop (+X points from hand grip toward open lip at +16)
  roundedRectPath(ctx, -2, -6, 18, 12, 4);
  ctx.fillStyle = '#D9F1F7';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  if (hasIce) {
    roundedRectPath(ctx, 3, -10, 8, 8, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Deterministic falling ice only for auxiliary shaker loads (main cup drops inside drawDrinkCup.ts)
  if (shakerDropT >= 0 && shakerDropT < 1) {
    const anchor = transformRotatedAnchor(
      hx,
      hy,
      tiltRad,
      dirToCup * SCOOP_TOOL_GEOMETRY.ICE_ANCHOR_X,
      SCOOP_TOOL_GEOMETRY.ICE_ANCHOR_Y
    );
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (let i = 0; i < 2; i += 1) {
      const cubeT = clamp01((shakerDropT - i * 0.16) / 0.84);
      if (cubeT <= 0.01) continue;
      const dropX = anchor.x + (i === 0 ? -3 : 3);
      const dropY = anchor.y + (shakerTargetY - anchor.y) * (cubeT * cubeT);
      roundedRectPath(ctx, dropX - 3.8, dropY - 3.8, 7.6, 7.6, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawHandCircle(ctx, hx, hy);
}

export function drawBrownSugarWallBrushAction(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  swirlAngle: number,
  elapsedSec: number
): void {
  const nozzleTilt = 2.35 + Math.sin(swirlAngle) * 0.25;

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(nozzleTilt);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Cute squeeze bottle / syrup ladle coated with glossy brown sugar caramel
  roundedRectPath(ctx, -6.5, -16, 13, 22, 5);
  ctx.fillStyle = '#6D3E20';
  ctx.fill();
  ctx.stroke();

  // Pastel brown-sugar label band
  roundedRectPath(ctx, -5.5, -8, 11, 7, 2);
  ctx.fillStyle = '#F7DFC2';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Tapered nozzle tip
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-3.5, 6);
  ctx.lineTo(0, 15);
  ctx.lineTo(3.5, 6);
  ctx.closePath();
  ctx.fillStyle = '#FFF1DC';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Glossy brown sugar drizzle ribbon sweeping onto upper rim collar
  ctx.save();
  const tipX = hx - Math.sin(nozzleTilt) * 15;
  const tipY = hy + Math.cos(nozzleTilt) * 15;
  const dropSwing = Math.sin(elapsedSec * 9) * 2.5;
  ctx.strokeStyle = '#5C2F14';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.quadraticCurveTo(tipX + dropSwing, tipY + 8, CUP1_CX + Math.cos(swirlAngle) * 16, CUP_TOP_Y + 9);
  ctx.stroke();

  ctx.strokeStyle = '#B86A2E';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  drawHandCircle(ctx, hx, hy);
}


export function drawPlaceFruitGarnishAction(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  side: -1 | 1,
  fruitType: FruitGarnishType = 'orange',
  accentColor?: string
): void {
  drawChibiFruitPiece(ctx, hx, hy, 1, fruitType, accentColor, -side * 0.22);
  drawHandCircle(ctx, hx, hy);
}
