import { DRINK_BAR_PALETTE, STAGE_METRICS } from '@shared/config';
import { type CreamApplyStyle, type CreamIngredientSpec, type SyrupSlot } from '@shared/ingredients';
import { isHotDrinkOrder, RECIPE_MAP } from '@shared/recipes';
import type { ActiveDrink, RecipeId } from '@shared/types';
import {
  clamp01,
  computeLiquidFillSnapshot,
  CREAM_APPLY_START_PROGRESS,
  CREAM_FRIDGE_ARRIVE_PROGRESS,
  CREAM_FRIDGE_LEAVE_PROGRESS,
  CREAM_FRIDGE_TAKE_PROGRESS,
  CREAM_SCOOP_COUNT,
  CUP1_CX,
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_HEIGHT,
  CUP_PICKUP_END_PROGRESS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  DISPENSE_END_PROGRESS,
  drawGraduatedMeasuringCup,
  drawPourLiquidEffect,
  drawRealisticBobaShaker,
  fillScoopArcPointOut,
  fillScoopMotionOut,
  isMilkFirstMilkPourSubstep,
  LID_PICKUP_END_PROGRESS,
  MATCHA_MILK_PREP_END_PROGRESS,
  resolveCreamApplyEndProgress,
  resolveLidPickupStartProgress,
  resolvePourPhysicsState,
  resolveScoopBatchDropT,
  SHAKER_LIFT_END_PROGRESS,
  STRAW_HANDOFF_FRACTION,
  STRAW_INSERT_END_PROGRESS,
  STRAW_INSERT_START_PROGRESS,
  TEA_URN_DISPENSE_END_PROGRESS,
} from '../brewEffects';
import {
  BAR_STATION_COORDS,
  drawCreamContainer,
  resolveFridgeCreamSlot,
  resolveFridgeFruitSlot,
  resolveSyrupPumpHandY,
  roundedRectPath,
  SYRUP_BOTTLE_POSITIONS,
} from '../drawBarScene';
import { drawCartoonArm, drawHandCircle } from './baristaArmRigAndDance';
import {
  isSugarButtonSubstep,
} from './baristaOutfitAndSubsteps';

import { SHAKER_MOUTH_Y, isCacaoGrabSubstep, isCacaoReturnSubstep, isCacaoScoopSubstep, isFridgeGrabSubstep, isMatchaGrabSubstep, isMatchaReturnSubstep, isMatchaScoopSubstep, reusableBartenderPourPhysics, reusableBartenderScoopMotion, reusableScoopArcPoint } from './baristaOutfitAndSubsteps';
import { drawCanisterShelfTransferAction, drawCondensedMilkPourAction, drawHeldMatchaChawan, drawIceScoopAndCubes, drawPlaceFruitGarnishAction, drawPowderScoopAction } from './baristaPowderAndScoop';
const CREAM_POUR_TILT_RAD = 1.15;
/** Containers read better a bit larger in the hand than on the fridge shelf. */
const CREAM_HELD_SCALE = 1.4;
/** Offset from the hand center to the held container's base center, so the hand grips its side, not its face. */
const CREAM_HELD_SIDE_OFFSET_X = 13;
const CREAM_HELD_BASE_OFFSET_Y = 12;
const CREAM_STREAM_WIDTH = 3.6;

/**
 * Fridge cream choreography inside pour_mix: walk to the fridge, open it, take the container (it leaves its
 * shelf slot), carry it back, then scoop / pour / pipe the cream onto the cup.
 */
export function drawFridgeCreamAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  cream: CreamIngredientSpec,
  style: CreamApplyStyle,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number
): void {
  const progress = drink.progress;

  // 1. Walking to the fridge: relaxed swinging arms
  if (progress < CREAM_FRIDGE_ARRIVE_PROGRESS) {
    const swing = Math.sin(elapsedSec * 14) * 6;
    const walkL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftShoulderX - 8 + swing, leftShoulderY + 62, -1);
    drawHandCircle(ctx, walkL.x, walkL.y);
    const walkR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightShoulderX + 8 - swing, rightShoulderY + 62, 1);
    drawHandCircle(ctx, walkR.x, walkR.y);
    return;
  }

  // 2. At the fridge: left hand holds the door handle, right hand reaches the top shelf and pulls the container out
  if (progress < CREAM_FRIDGE_LEAVE_PROGRESS) {
    const handleX = BAR_STATION_COORDS.FRIDGE_X + 12;
    const handleY = BAR_STATION_COORDS.FRIDGE_TOP_Y + 112;
    const doorHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, handleX, handleY, -1);
    drawHandCircle(ctx, doorHand.x, doorHand.y);

    const slot = resolveFridgeCreamSlot(cream);
    const isTaken = progress >= CREAM_FRIDGE_TAKE_PROGRESS;
    let reachX: number;
    let reachY: number;
    if (!isTaken) {
      const t = clamp01((progress - CREAM_FRIDGE_ARRIVE_PROGRESS) / (CREAM_FRIDGE_TAKE_PROGRESS - CREAM_FRIDGE_ARRIVE_PROGRESS));
      reachX = slot.x - 34 + 34 * t;
      reachY = slot.y + 24 - 32 * t;
    } else {
      const t = clamp01((progress - CREAM_FRIDGE_TAKE_PROGRESS) / (CREAM_FRIDGE_LEAVE_PROGRESS - CREAM_FRIDGE_TAKE_PROGRESS));
      reachX = slot.x - 38 * t;
      reachY = slot.y - 8 + 26 * t;
    }
    const grabHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, reachX, reachY, 1);
    if (isTaken) {
      drawCreamContainer(
        ctx,
        cream,
        grabHand.x - CREAM_HELD_SIDE_OFFSET_X,
        grabHand.y + CREAM_HELD_BASE_OFFSET_Y,
        0,
        CREAM_HELD_SCALE
      );
    }
    drawHandCircle(ctx, grabHand.x, grabHand.y);
    return;
  }

  // 3. Carrying the container back to the cup at chest height
  if (progress < CREAM_APPLY_START_PROGRESS) {
    const carryX = rightShoulderX - 4;
    const carryY = rightShoulderY + 50;
    const carryHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, carryX, carryY, 1);
    const containerX = carryHand.x - CREAM_HELD_SIDE_OFFSET_X;
    const containerBaseY = carryHand.y + CREAM_HELD_BASE_OFFSET_Y;
    const supportHand = drawCartoonArm(
      ctx,
      leftShoulderX,
      leftShoulderY,
      containerX - CREAM_HELD_SIDE_OFFSET_X,
      containerBaseY - 6,
      -1
    );
    drawCreamContainer(ctx, cream, containerX, containerBaseY, 0, CREAM_HELD_SCALE);
    drawHandCircle(ctx, supportHand.x, supportHand.y);
    drawHandCircle(ctx, carryHand.x, carryHand.y);
    return;
  }

  const applyT = clamp01(
    (progress - CREAM_APPLY_START_PROGRESS) /
      (resolveCreamApplyEndProgress(drink.recipeId) - CREAM_APPLY_START_PROGRESS)
  );

  if (style === 'scoop') {
    drawCreamScoopAction(ctx, cream, applyT, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY);
    return;
  }

  // Pour and swirl: right hand steadies the cup rim
  const steady = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, CUP1_CX + CUP_TOP_HALF_W + 2, CUP_TOP_Y + 12, 1);
  drawHandCircle(ctx, steady.x, steady.y);

  if (style === 'pour') {
    // Left hand tilts the pitcher / bottle so its mouth points at the cup
    const bob = Math.sin(elapsedSec * 4.5) * 2;
    const holdX = CUP1_CX - 30 + bob * 0.4;
    const holdY = CUP_TOP_Y - 30 + Math.cos(elapsedSec * 4.5) * 1.5;
    const pourHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, holdX, holdY, -1);
    const tilt = CREAM_POUR_TILT_RAD + Math.sin(elapsedSec * 3) * 0.05;
    // Mouth point in container space: pitcher spout (8, -17.5), bottle mouth (0, -21)
    const mouthLX = (cream.shape === 'pitcher' ? 8 : 0) * CREAM_HELD_SCALE;
    const mouthLY = (cream.shape === 'pitcher' ? -17.5 : -21) * CREAM_HELD_SCALE;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const mouthX = pourHand.x + mouthLX * cosT - mouthLY * sinT;
    const mouthY = pourHand.y + mouthLX * sinT + mouthLY * cosT;
    const surfaceY = computeLiquidFillSnapshot(drink.recipeId, drink.progress).surfaceY;
    drawCreamStream(ctx, mouthX, mouthY, CUP1_CX + 4, surfaceY - 2, cream.creamColor);
    drawCreamContainer(ctx, cream, pourHand.x, pourHand.y, tilt, CREAM_HELD_SCALE);
    drawHandCircle(ctx, pourHand.x, pourHand.y);
    return;
  }

  // Swirl: left hand guides the piping bag in a tightening spiral, rising as the cream builds up
  const turns = 2.5;
  const angle = applyT * turns * Math.PI * 2;
  const radius = 13 * (1 - applyT) + 2;
  const tipX = CUP1_CX + Math.cos(angle) * radius;
  const tipY = CUP_TOP_Y - 6 - applyT * 16 + Math.sin(angle) * 2;
  const bagHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, tipX, tipY - 26, -1);
  drawCreamStream(ctx, tipX, tipY, tipX, tipY + 5, cream.creamColor);
  drawCreamContainer(ctx, cream, tipX, tipY, 0, CREAM_HELD_SCALE);
  drawHandCircle(ctx, bagHand.x, bagHand.y);
}

/** Left hand holds the tub beside the cup; right hand spoons CREAM_SCOOP_COUNT dollops onto the drink. */
export function drawCreamScoopAction(
  ctx: CanvasRenderingContext2D,
  cream: CreamIngredientSpec,
  applyT: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const tubHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, CUP1_CX - 54, CUP_TOP_Y - 6, -1);
  const tubX = tubHand.x + CREAM_HELD_SIDE_OFFSET_X;
  const tubBaseY = tubHand.y + CREAM_HELD_BASE_OFFSET_Y;
  drawCreamContainer(ctx, cream, tubX, tubBaseY, 0, CREAM_HELD_SCALE);
  drawHandCircle(ctx, tubHand.x, tubHand.y);

  // Per spoonful: 0..0.35 dip, 0.35..0.55 carry over the cup, 0.55..0.85 flip (dollop lands), 0.85..1 return
  const cycle = applyT * CREAM_SCOOP_COUNT;
  const frac = cycle - Math.floor(Math.min(cycle, CREAM_SCOOP_COUNT - 0.0001));
  const dipX = tubX + 2;
  const dipY = tubBaseY - 22;
  const overX = CUP1_CX + 2;
  const overY = CUP_TOP_Y - 20;
  let spoonX: number;
  let spoonY: number;
  let flip = 0;
  if (frac < 0.35) {
    const t = frac / 0.35;
    spoonX = dipX;
    spoonY = dipY + Math.sin(t * Math.PI) * 6;
  } else if (frac < 0.55) {
    const t = (frac - 0.35) / 0.2;
    spoonX = dipX + (overX - dipX) * t;
    spoonY = dipY + (overY - dipY) * t - Math.sin(t * Math.PI) * 10;
  } else if (frac < 0.85) {
    spoonX = overX;
    spoonY = overY;
    flip = Math.sin(((frac - 0.55) / 0.3) * Math.PI);
  } else {
    const t = (frac - 0.85) / 0.15;
    spoonX = overX + (dipX - overX) * t;
    spoonY = overY + (dipY - overY) * t;
  }
  const isLoaded = frac >= 0.3 && frac < 0.7;
  const spoonHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, spoonX + 12, spoonY - 4, 1);
  drawCreamSpoon(ctx, spoonHand.x, spoonHand.y, flip, isLoaded ? cream.creamColor : null);
  drawHandCircle(ctx, spoonHand.x, spoonHand.y);
}

export function drawCreamSpoon(
  ctx: CanvasRenderingContext2D,
  handX: number,
  handY: number,
  flip: number,
  creamColor: string | null
): void {
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(-0.25 - flip * 1.6);
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-11, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-15, 2.5, 4.6, 2.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E3E8EE';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (creamColor) {
    ctx.beginPath();
    ctx.arc(-15, 0.6, 3.6, Math.PI, 0);
    ctx.fillStyle = creamColor;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCreamStream(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  creamColor: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo(fromX + (toX - fromX) * 0.2, fromY + (toY - fromY) * 0.6, toX, toY);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = CREAM_STREAM_WIDTH + 2;
  ctx.stroke();
  ctx.strokeStyle = creamColor;
  ctx.lineWidth = CREAM_STREAM_WIDTH;
  ctx.stroke();
  ctx.restore();
}

export function drawStrawInsertAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const strawT = clamp01(
    (drink.progress - STRAW_INSERT_START_PROGRESS) /
      (STRAW_INSERT_END_PROGRESS - STRAW_INSERT_START_PROGRESS)
  );
  const recipe = RECIPE_MAP[drink.recipeId];

  // Left hand gently steadies the cup rim
  const steadyX = CUP1_CX - CUP_TOP_HALF_W - 2;
  const steadyY = CUP_TOP_Y + 12;
  const armEnd15 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, steadyX, steadyY, -1);
  drawHandCircle(ctx, armEnd15.x, armEnd15.y);

  // Right hand carries straw:
  // Sub-beat 1 (0..0.4): Reaches toward straw dispenser on right counter and brings straw up
  // Sub-beat 2 (0.4..1.0): Aligns centered above dome lid aperture and inserts downward into cup
  let handX: number;
  let handY: number;

  if (strawT < STRAW_HANDOFF_FRACTION) {
    const reachT = clamp01(strawT / STRAW_HANDOFF_FRACTION);
    const easeReach = reachT * reachT * (3 - 2 * reachT);
    const startX = BAR_STATION_COORDS.CUP_STACK_X - 6;
    const startY = STAGE_METRICS.COUNTER_TOP_Y - 12;
    const targetX = CUP1_CX + 3;
    const targetY = CUP_TOP_Y - 32;
    handX = startX + (targetX - startX) * easeReach;
    handY = startY + (targetY - startY) * easeReach;
  } else {
    const downT = clamp01((strawT - STRAW_HANDOFF_FRACTION) / (1 - STRAW_HANDOFF_FRACTION));
    const easeDown = downT * downT * (3 - 2 * downT);
    handX = CUP1_CX + 3 - easeDown * 2;
    handY = CUP_TOP_Y - 32 + easeDown * 18;
  }

  const strawHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, handX, handY, 1);

  // Only draw handheld straw during the carry phase; once >= STRAW_HANDOFF_FRACTION, drawDrinkCup renders the single inserting straw
  if (strawT < STRAW_HANDOFF_FRACTION) {
    ctx.save();
    ctx.translate(strawHand.x, strawHand.y);
    ctx.rotate(-0.16);
    roundedRectPath(ctx, -2.6, -16, 5.2, 34, 2.4);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    // Spiral accent rings matching recipe color
    ctx.save();
    ctx.clip();
    ctx.fillStyle = recipe.accentColor;
    for (let y = -14; y < 14; y += 9) {
      ctx.beginPath();
      ctx.moveTo(-4, y);
      ctx.lineTo(4, y + 4);
      ctx.lineTo(4, y + 7);
      ctx.lineTo(-4, y + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  drawHandCircle(ctx, strawHand.x, strawHand.y);
}

export function drawLidPickupAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const lidStart = resolveLidPickupStartProgress(drink);
  const lidT = clamp01((drink.progress - lidStart) / (LID_PICKUP_END_PROGRESS - lidStart));
  const carryT = clamp01((lidT - 0.16) / 0.84);
  const easeT = carryT * carryT * (3 - 2 * carryT);

  const startX = BAR_STATION_COORDS.LID_STACK_X;
  const startY = STAGE_METRICS.COUNTER_TOP_Y - 18;
  const endX = CUP1_CX;
  const endY = CUP_TOP_Y - 15;

  const lidCx = startX + (endX - startX) * easeT;
  const lidY = startY + (endY - startY) * easeT - Math.sin(easeT * Math.PI) * 26;
  const lidR = 11 + (CUP_TOP_HALF_W - 11) * easeT;

  // Draw carried lid matching cup type (hot sipper cap for hot drinks, dome lid for iced drinks)
  ctx.save();
  if (isHotDrinkOrder(drink)) {
    ctx.beginPath();
    ctx.moveTo(lidCx - lidR, lidY);
    ctx.lineTo(lidCx - lidR + 3, lidY - 7);
    ctx.lineTo(lidCx + lidR - 5, lidY - 9);
    ctx.lineTo(lidCx + lidR - 2, lidY - 9);
    ctx.lineTo(lidCx + lidR, lidY);
    ctx.closePath();
    ctx.fillStyle = '#FFF5E6';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    roundedRectPath(ctx, lidCx - lidR - 2.2, lidY - 3.2, (lidR + 2.2) * 2, 6.8, 3.4);
    ctx.fillStyle = '#FFF9EE';
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(lidCx, lidY, lidR, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 253, 249, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    roundedRectPath(ctx, lidCx - lidR - 2.2, lidY - 3.2, (lidR + 2.2) * 2, 6.8, 3.4);
    ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Right hand lifts & centers dome lid above cup; left hand meets left rim cleanly at end of carry (0px jump into Beat 2)
  const rimGripOffset = lidR + 1.5;
  const rightGripX = lidCx + rimGripOffset;
  const rightGripY = lidY - 2;
  const leftGuideX = easeT > 0.55 ? lidCx - rimGripOffset : CUP1_CX - CUP_TOP_HALF_W - 6;
  const leftGuideY = easeT > 0.55 ? lidY - 2 : CUP_TOP_Y + 6;

  const armEnd16 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftGuideX, leftGuideY, -1);
  drawHandCircle(ctx, armEnd16.x, armEnd16.y);
  const armEnd17 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightGripX, rightGripY, 1);
  drawHandCircle(ctx, armEnd17.x, armEnd17.y);
}

export function drawShakerLiftAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const liftT = clamp01((drink.progress - 56) / (SHAKER_LIFT_END_PROGRESS - 56));
  const easeT = liftT * liftT * (3 - 2 * liftT);

  const startX = BAR_STATION_COORDS.SHAKER_RIGHT_CLAMP_X; // Right clamp of Double Shaker Machine
  const startY = STAGE_METRICS.COUNTER_TOP_Y - 24;
  const endX = CUP1_CX - 32;
  const endY = CUP_TOP_Y - 40;

  const shakerX = startX + (endX - startX) * easeT;
  const shakerY = startY + (endY - startY) * easeT - Math.sin(easeT * Math.PI) * 26;

  // Draw carried realistic 3-piece tapered boba shaker (cap pops off right before pour)
  const shakerRecipe = RECIPE_MAP[drink.recipeId];
  ctx.save();
  ctx.translate(shakerX, shakerY);
  ctx.rotate(easeT * 0.35);
  drawRealisticBobaShaker(ctx, {
    liquidColor: shakerRecipe.layers.prepLiquidColor ?? shakerRecipe.baseColor,
    foamColor: shakerRecipe.layers.prepFoamColor,
    fillRatio: 0.92,
    isCapClosed: easeT < 0.72,
    isPouringTilted: false,
    isShaking: false,
    elapsedSec: 0,
  });
  ctx.restore();

  const armEnd18 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, shakerX - 8, shakerY + 4, -1);
  drawHandCircle(ctx, armEnd18.x, armEnd18.y);
  const armEnd19 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, shakerX + 10, shakerY - 4, 1);
  drawHandCircle(ctx, armEnd19.x, armEnd19.y);
}


export function drawSodaTwoColorSwapAction(
  ctx: CanvasRenderingContext2D,
  swapT: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  // First half (0..0.5): Left hand sets down Color 1 Pink Berry Syrup measuring cup neatly on counter
  if (swapT < 0.5) {
    const putT = clamp01(swapT / 0.5);
    const jugX = CUP1_CX - 32 - putT * 46;
    const jugY = CUP_TOP_Y - 40 + putT * (STAGE_METRICS.COUNTER_TOP_Y + 10 - (CUP_TOP_Y - 40));

    drawGraduatedMeasuringCup(ctx, jugX, jugY + 18, '#E04F6D', 0.25);
    const armEnd22 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 12, jugY + 4, -1);
    drawHandCircle(ctx, armEnd22.x, armEnd22.y);

    // Right hand reaches toward Color 2 Cyan Soda bottle
    const reachX = 428;
    const reachY = STAGE_METRICS.COUNTER_TOP_Y - 22;
    const armEnd23 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, reachX, reachY, 1);
    drawHandCircle(ctx, armEnd23.x, armEnd23.y);
    return;
  }

  // Second half (0.5..1.0): Left hand lifts chilled Color 2 Cyan Soda bottle smoothly into pouring position!
  const liftT = clamp01((swapT - 0.5) / 0.5);
  const bottleX = 428 + (CUP1_CX - 32 - 428) * liftT;
  const bottleY =
    STAGE_METRICS.COUNTER_TOP_Y -
    22 +
    (CUP_TOP_Y - 40 - (STAGE_METRICS.COUNTER_TOP_Y - 22)) * liftT -
    Math.sin(liftT * Math.PI) * 20;

  ctx.save();
  ctx.translate(bottleX, bottleY);
  ctx.rotate(-0.15 + liftT * 0.25);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -9.5, -16, 19, 34, 6);
  ctx.fillStyle = '#7FC8D9';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, -6.5, -9, 13, 16, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  roundedRectPath(ctx, -4.8, -28, 9.6, 13, 3);
  ctx.fillStyle = '#E8F7FA';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const armEnd24 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, bottleX, bottleY, -1);
  drawHandCircle(ctx, armEnd24.x, armEnd24.y);

  const steadyX = CUP1_CX + CUP_TOP_HALF_W + 2;
  const steadyY = CUP_TOP_Y + 12;
  const armEnd25 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, steadyX, steadyY, 1);
  drawHandCircle(ctx, armEnd25.x, armEnd25.y);
}

export function drawPutAwayMilkAndPickVesselAction(
  ctx: CanvasRenderingContext2D,
  isMatcha: boolean,
  swapT: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const easeT = swapT * swapT * (3 - 2 * swapT);

  // First half (0..0.5): Right hand returns OATSIDE carton neatly back up toward shelf
  if (swapT < 0.5) {
    const putT = clamp01(swapT / 0.5);
    const cartonX = CUP1_CX + 18 + putT * 118;
    const cartonY = CUP_TOP_Y - 26 - putT * 120;

    ctx.save();
    ctx.translate(cartonX, cartonY);
    ctx.rotate((1 - putT) * 0.25);
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    roundedRectPath(ctx, -10, -16, 20, 32, 3.5);
    ctx.fillStyle = '#F6EAD7';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D49A6A';
    ctx.fillRect(-8.5, -4, 17, 10);
    ctx.restore();

    const armEnd26 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cartonX - 6, cartonY + 4, 1);
    drawHandCircle(ctx, armEnd26.x, armEnd26.y);

    // Left hand reaches down to pick up prepared chawan bowl (x=420) / stainless espresso pitcher
    const reachX = BAR_STATION_COORDS.PREP_PAD_X;
    const reachY = STAGE_METRICS.COUNTER_TOP_Y - 12;
    const armEnd27 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, reachX, reachY, -1);
    drawHandCircle(ctx, armEnd27.x, armEnd27.y);
    return;
  }

  // Second half (0.5..1.0): Left hand lifts prepared Chawan Matcha (x=420) / Espresso Pitcher smoothly to pour position!
  const liftT = clamp01((swapT - 0.5) / 0.5);
  const startVesselX = BAR_STATION_COORDS.PREP_PAD_X;
  const vesselX = startVesselX + (CUP1_CX - 32 - startVesselX) * liftT;
  const vesselY =
    STAGE_METRICS.COUNTER_TOP_Y -
    14 +
    (CUP_TOP_Y - 40 - (STAGE_METRICS.COUNTER_TOP_Y - 14)) * liftT -
    Math.sin(liftT * Math.PI) * 14;

  if (isMatcha) {
    drawHeldMatchaChawan(ctx, vesselX, vesselY);
  } else {
    ctx.save();
    ctx.translate(vesselX, vesselY);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    roundedRectPath(ctx, -10, -14, 20, 28, 5);
    ctx.fillStyle = '#DCE3EA';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -12, 8.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5A321C';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const armEnd28 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, vesselX - 10, vesselY + 4, -1);
  drawHandCircle(ctx, armEnd28.x, armEnd28.y);

  const steadyX = CUP1_CX + CUP_TOP_HALF_W + 2;
  const steadyY = CUP_TOP_Y + 12 + (1 - easeT) * 6;
  const armEnd29 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, steadyX, steadyY, 1);
  drawHandCircle(ctx, armEnd29.x, armEnd29.y);
}

export function drawCupPickupAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const pickupT = clamp01(drink.progress / CUP_PICKUP_END_PROGRESS);
  // Smooth ease-in-out carry from Cup Stack (454, 626) -> Center Coaster (360, 672) matching 1:1 cup size
  const carryT = clamp01((pickupT - 0.25) / 0.75);
  const easeT = carryT * carryT * (3 - 2 * carryT);

  const cupCx = BAR_STATION_COORDS.CUP_STACK_X + (CUP1_CX - BAR_STATION_COORDS.CUP_STACK_X) * easeT;
  const arcLift = Math.sin(easeT * Math.PI) * 28;
  const cupBottomY =
    STAGE_METRICS.COUNTER_TOP_Y -
    10 +
    (CUP_BOTTOM_Y - (STAGE_METRICS.COUNTER_TOP_Y - 10)) * easeT -
    arcLift;
  const cupScale = 0.72 + 0.28 * easeT;

  const topW = CUP_TOP_HALF_W * cupScale;
  const botW = CUP_BOTTOM_HALF_W * cupScale;
  const cupH = CUP_HEIGHT * cupScale;
  const topY = cupBottomY - cupH;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cupCx - topW, topY);
  ctx.lineTo(cupCx + topW, topY);
  ctx.lineTo(cupCx + botW, cupBottomY - 6);
  ctx.quadraticCurveTo(cupCx + botW, cupBottomY, cupCx + botW - 8, cupBottomY);
  ctx.lineTo(cupCx - botW + 8, cupBottomY);
  ctx.quadraticCurveTo(cupCx - botW, cupBottomY, cupCx - botW, cupBottomY - 6);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 253, 249, 0.72)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cupCx, topY, topW, 3.8 * cupScale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const gripY = topY + cupH * 0.48;
  const leftGripX = cupCx - topW + 1;
  const rightGripX = cupCx + topW - 1;

  const armEnd30 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftGripX, gripY, -1);
  drawHandCircle(ctx, armEnd30.x, armEnd30.y);
  const armEnd31 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightGripX, gripY, 1);
  drawHandCircle(ctx, armEnd31.x, armEnd31.y);
}

export function resolveSyrupStationCoords(syrupSlot: SyrupSlot = 1): number {
  return SYRUP_BOTTLE_POSITIONS[syrupSlot].x;
}

/** Pump hand height for the recipe's syrup bottle (fridge-top bottles sit higher and are smaller). */
export function resolveRecipePumpHandY(syrupSlot: SyrupSlot = 1): number {
  return resolveSyrupPumpHandY(syrupSlot);
}

export function drawCoconutMilkCarton(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number
): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -8, -13, 16, 22, 3);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#9ED8E8';
  ctx.fillRect(-7, -3, 14, 7);
  ctx.beginPath();
  ctx.arc(0, 0.5, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF8EE';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
  drawHandCircle(ctx, hx, hy);
}

export function drawOatsideMilkPourPrep(
  ctx: CanvasRenderingContext2D,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  fillRatio: number,
  elapsedSec: number
): void {
  const jugX = BAR_STATION_COORDS.PREP_PAD_X;
  const jugBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
  const clampedFill = clamp01(fillRatio);
  const pourPhysics = resolvePourPhysicsState(clampedFill, reusableBartenderPourPhysics);
  const liquidLevel = pourPhysics.fillRatio;
  drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, '#FFFDF7', 0.22 + liquidLevel * 0.68);
  const armEndLeft = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 16, jugBottomY - 14, -1);
  drawHandCircle(ctx, armEndLeft.x, armEndLeft.y);

  const cartonX = jugX + 34;
  const cartonY = jugBottomY - 64 - pourPhysics.tiltFactor * 2;
  const milkHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cartonX, cartonY, 1);
  drawPourLiquidEffect(ctx, {
    toolType: 'oatside_milk',
    handX: milkHand.x,
    handY: milkHand.y,
    cupCx: jugX,
    side: 1,
    liquidColor: '#FFFDF7',
    accentColor: '#FFFDF7',
    targetSurfaceY: jugBottomY - 8 - (0.22 + liquidLevel * 0.68) * 22,
    isFastBoost: false,
    isSodaFizz: false,
    elapsedSec,
    tiltFactor: pourPhysics.tiltFactor,
    streamHeadT: pourPhysics.streamHeadT,
    streamTailT: pourPhysics.streamTailT,
    isStreamHittingSurface: pourPhysics.isStreamHittingSurface,
  });
  drawHandCircle(ctx, milkHand.x, milkHand.y);
}

export const MILK_TEA_URN_SPIGOT_X: Readonly<Partial<Record<RecipeId, number>>> = {
  thai_tea: BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X,
  thai_green_tea: BAR_STATION_COORDS.TEA_URN_2_SPIGOT_X,
  thai_red_tea: BAR_STATION_COORDS.TEA_URN_3_SPIGOT_X,
};

export function drawStep1DispenseAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  stepProg: number,
  elapsedSec: number
): void {
  const fillLevel = 0.25 + stepProg * 0.68;

  // Sub-step 15..20% (non-matcha/cacao/brown sugar): Press Sugar Dispenser Button on counter!
  if (isSugarButtonSubstep(drink)) {
    const jugX = BAR_STATION_COORDS.SUGAR_BTN_X + 26;
    const jugBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
    const sugarRecipe = RECIPE_MAP[drink.recipeId];
    const isJuiceSmoothieSugar = sugarRecipe.recipeType === 'juice_smoothie';
    const jugColor = isJuiceSmoothieSugar
      ? '#F7E3B5'
      : (sugarRecipe.layers.prepLiquidColor ?? sugarRecipe.baseColor);
    const jugFill = isJuiceSmoothieSugar ? 0.16 : 0.72;
    drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, jugColor, jugFill);

    // Right hand steadies measuring cup beside sugar chute
    const armEnd32 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, jugX + 14, jugBottomY - 16, 1);
    drawHandCircle(ctx, armEnd32.x, armEnd32.y);

    // Left hand presses coral-gold sugar button down rhythmically!
    const pressOffset = Math.abs(Math.sin(elapsedSec * 12)) * 4.5;
    const btnX = BAR_STATION_COORDS.SUGAR_BTN_X;
    const btnY = BAR_STATION_COORDS.SUGAR_BTN_Y - 12 + pressOffset;
    const armEnd33 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, btnX, btnY, -1);
    drawHandCircle(ctx, armEnd33.x, armEnd33.y);
    return;
  }

  // Powdered Tea / Cacao Sub-step 1 (10.5..13%): Reach up & bring MATCHA / CACAO canister down from shelf to prep zone
  if (isMatchaGrabSubstep(drink) || isCacaoGrabSubstep(drink)) {
    drawCanisterShelfTransferAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      true,
      isCacaoGrabSubstep(drink) ? 'cacao' : 'matcha'
    );
    return;
  }

  // Powdered Tea / Cacao Sub-step 2 (13..17.5%): Scoop powder with bamboo spoon into prep vessel
  if (isMatchaScoopSubstep(drink) || isCacaoScoopSubstep(drink)) {
    drawPowderScoopAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      elapsedSec,
      isCacaoScoopSubstep(drink) ? 'cacao' : 'matcha'
    );
    return;
  }

  // Powdered Tea / Cacao Sub-step 3 (17.5..20%): Close lid & return canister neatly onto shelf
  if (isMatchaReturnSubstep(drink) || isCacaoReturnSubstep(drink)) {
    drawCanisterShelfTransferAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      false,
      isCacaoReturnSubstep(drink) ? 'cacao' : 'matcha'
    );
    return;
  }

  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;

  if (pipeline === 'milktea_boba') {
    // 1. Taro milk tea: pour Oatside milk first (7..11.5%), then pump Taro syrup (11.5..15%)
    if (recipe.id === 'taro_milk_tea') {
      if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) {
        const milkFill =
          (drink.progress - CUP_PICKUP_END_PROGRESS) /
          (TEA_URN_DISPENSE_END_PROGRESS - CUP_PICKUP_END_PROGRESS);
        drawOatsideMilkPourPrep(
          ctx,
          leftShoulderX,
          leftShoulderY,
          rightShoulderX,
          rightShoulderY,
          milkFill,
          elapsedSec
        );
        return;
      }

      const syrupX = resolveSyrupStationCoords(recipe.syrupSlot);
      const jugBottomY = 446;
      drawGraduatedMeasuringCup(ctx, syrupX, jugBottomY, recipe.baseColor, fillLevel);
      const armEndTaroL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, syrupX - 18, jugBottomY - 16, -1);
      drawHandCircle(ctx, armEndTaroL.x, armEndTaroL.y);

      const pumpHandY = resolveRecipePumpHandY(recipe.syrupSlot) + Math.abs(Math.sin(elapsedSec * 8)) * 4;
      const armEndTaroR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, syrupX + 4, pumpHandY, 1);
      drawHandCircle(ctx, armEndTaroR.x, armEndTaroR.y);
      return;
    }

    // 2. Brown sugar boba milk: pour fresh Oatside milk directly (7..20%)
    if (recipe.id === 'brown_sugar_milk') {
      const milkFill =
        (drink.progress - CUP_PICKUP_END_PROGRESS) /
        (DISPENSE_END_PROGRESS - CUP_PICKUP_END_PROGRESS);
      drawOatsideMilkPourPrep(
        ctx,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY,
        milkFill,
        elapsedSec
      );
      return;
    }

    // 3. Strawberry Milk Tea: Urn 1 (TRÀ SỮA) then pink Syrup #1 on shelf
    if (recipe.id === 'strawberry_milk_tea') {
      if (drink.progress < 13.76) {
        const jugX = BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X;
        const jugBottomY = 444;
        drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, '#D7A378', fillLevel);
        const armEndSmL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 18, jugBottomY - 16, -1);
        drawHandCircle(ctx, armEndSmL.x, armEndSmL.y);

        const armEndSmR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, jugX + 6, 370, 1);
        drawHandCircle(ctx, armEndSmR.x, armEndSmR.y);
        return;
      }

      const syrupX = resolveSyrupStationCoords(recipe.syrupSlot);
      const jugBottomY = 446;
      drawGraduatedMeasuringCup(ctx, syrupX, jugBottomY, recipe.baseColor, fillLevel);
      const armEndSyL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, syrupX - 18, jugBottomY - 16, -1);
      drawHandCircle(ctx, armEndSyL.x, armEndSyL.y);

      const pumpHandY = resolveRecipePumpHandY(recipe.syrupSlot) + Math.abs(Math.sin(elapsedSec * 8)) * 4;
      const armEndSyR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, syrupX + 4, pumpHandY, 1);
      drawHandCircle(ctx, armEndSyR.x, armEndSyR.y);
      return;
    }

    // 4. Traditional Milk Tea (Urn 1: TRÀ SỮA), Thai Green (Urn 2: THÁI XANH), Thai Red (Urn 3: THÁI ĐỎ)
    const jugX = MILK_TEA_URN_SPIGOT_X[recipe.id] ?? BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X;
    const jugBottomY = 444;
    drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, recipe.baseColor, fillLevel);
    const armEnd34 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 18, jugBottomY - 16, -1);
    drawHandCircle(ctx, armEnd34.x, armEnd34.y);

    const leverX = jugX + 5;
    const leverY = 370;
    const armEnd35 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, leverX, leverY, 1);
    drawHandCircle(ctx, armEnd35.x, armEnd35.y);
    return;
  }

  if (pipeline === 'fruit_tea') {
    if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) {
      const jugX = BAR_STATION_COORDS.TEA_URN_4_SPIGOT_X;
      const jugBottomY = 444;
      drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, '#C98A4B', fillLevel);
      const armEnd36 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 18, jugBottomY - 16, -1);
      drawHandCircle(ctx, armEnd36.x, armEnd36.y);

      const leverX = BAR_STATION_COORDS.TEA_URN_4_SPIGOT_X + 5;
      const leverY = 370;
      const armEnd37 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, leverX, leverY, 1);
      drawHandCircle(ctx, armEnd37.x, armEnd37.y);
      return;
    }

    const syrupX = resolveSyrupStationCoords(recipe.syrupSlot);
    const syrupColor = recipe.baseColor;
    const jugBottomY = 446;
    drawGraduatedMeasuringCup(ctx, syrupX, jugBottomY, syrupColor, fillLevel);
    const armEnd38 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, syrupX - 18, jugBottomY - 16, -1);
    drawHandCircle(ctx, armEnd38.x, armEnd38.y);

    const pumpHandY = resolveRecipePumpHandY(recipe.syrupSlot) + 2 + Math.abs(Math.sin(elapsedSec * 8)) * 4;
    const armEnd39 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, syrupX + 4, pumpHandY, 1);
    drawHandCircle(ctx, armEnd39.x, armEnd39.y);
    return;
  }

  if (recipe.id === 'coconut_coffee') {
    if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) {
      const grabT = clamp01(
        (drink.progress - CUP_PICKUP_END_PROGRESS) /
          (TEA_URN_DISPENSE_END_PROGRESS - CUP_PICKUP_END_PROGRESS)
      );
      const handleX = BAR_STATION_COORDS.FRIDGE_X + 12;
      const handleY = BAR_STATION_COORDS.FRIDGE_TOP_Y + 112;
      const armEndHandle = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, handleX, handleY, -1);
      drawHandCircle(ctx, armEndHandle.x, armEndHandle.y);

      const pullOut = Math.sin(grabT * Math.PI) * 14;
      const reachX = BAR_STATION_COORDS.FRIDGE_X + 36 - pullOut;
      const reachY = BAR_STATION_COORDS.FRIDGE_TOP_Y + 174 + Math.cos(elapsedSec * 5) * 2;
      const cartonHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, reachX, reachY, 1);
      drawCoconutMilkCarton(ctx, cartonHand.x, cartonHand.y);
      return;
    }

    if (drink.progress < 15.5) {
      const shakerLeft = drawCartoonArm(
        ctx,
        leftShoulderX,
        leftShoulderY,
        BAR_STATION_COORDS.SHAKER_RIGHT_CLAMP_X - 10,
        SHAKER_MOUTH_Y + 16,
        -1
      );
      drawHandCircle(ctx, shakerLeft.x, shakerLeft.y);

      fillScoopMotionOut(drink.progress, 11.5, 15.5, 1, reusableBartenderScoopMotion);
      fillScoopArcPointOut(
        reusableBartenderScoopMotion.carryT,
        BAR_STATION_COORDS.ICE_BIN_X + 8,
        STAGE_METRICS.COUNTER_TOP_Y - 22,
        BAR_STATION_COORDS.SHAKER_RIGHT_CLAMP_X + 10,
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

    const shakerX = BAR_STATION_COORDS.SHAKER_RIGHT_CLAMP_X;
    const shakerTopY = SHAKER_MOUTH_Y;
    const armEndSteady = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, shakerX - 10, shakerTopY + 16, -1);
    drawHandCircle(ctx, armEndSteady.x, armEndSteady.y);

    const pourHandX = shakerX + 10;
    const pourHandY = shakerTopY - 20 + Math.sin(elapsedSec * 5) * 2;
    const cartonHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, pourHandX, pourHandY, 1);
    drawCoconutMilkCarton(ctx, cartonHand.x, cartonHand.y);
    return;
  }

  if (isMilkFirstMilkPourSubstep(drink.recipeId, drink.progress)) {
    drawCondensedMilkPourAction(ctx, drink, fillLevel, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY, elapsedSec);
    return;
  }

  if (pipeline === 'coffee') {
    const jugX = 500;
    const jugBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
    const jugLiquidColor = recipe.layers.prepLiquidColor ?? recipe.baseColor;
    drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, jugLiquidColor, fillLevel * 0.65);
    const armEnd40 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 16, jugBottomY - 14, -1);
    drawHandCircle(ctx, armEnd40.x, armEnd40.y);

    const machineHandX = 568;
    const machineHandY = STAGE_METRICS.COUNTER_TOP_Y - 38 + Math.sin(elapsedSec * 4) * 2;
    const armEnd41 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, machineHandX, machineHandY, 1);
    drawHandCircle(ctx, armEnd41.x, armEnd41.y);
    return;
  }

  if (pipeline === 'soda') {
    const jugX = resolveSyrupStationCoords(recipe.syrupSlot);
    const jugBottomY = 446;
    drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, recipe.layers.bottomColor, fillLevel);
    const armEnd42 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 18, jugBottomY - 16, -1);
    drawHandCircle(ctx, armEnd42.x, armEnd42.y);

    const pumpHandY = resolveRecipePumpHandY(recipe.syrupSlot) + Math.abs(Math.sin(elapsedSec * 8)) * 4;
    const armEnd43 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, jugX + 4, pumpHandY, 1);
    drawHandCircle(ctx, armEnd43.x, armEnd43.y);
    return;
  }

  if (pipeline === 'juice_smoothie') {
    if (isFridgeGrabSubstep(drink)) {
      const grabT = clamp01(
        (drink.progress - CUP_PICKUP_END_PROGRESS) /
          (TEA_URN_DISPENSE_END_PROGRESS - CUP_PICKUP_END_PROGRESS)
      );
      const fruitSlot = resolveFridgeFruitSlot(recipe.fruitType);
      const handleX = BAR_STATION_COORDS.FRIDGE_X + 12;
      const handleY = BAR_STATION_COORDS.FRIDGE_TOP_Y + 112;
      const armEndHandle = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, handleX, handleY, -1);
      drawHandCircle(ctx, armEndHandle.x, armEndHandle.y);

      const pullOut = Math.sin(grabT * Math.PI) * 14;
      const reachX = fruitSlot.x - pullOut;
      const reachY = fruitSlot.y + Math.cos(elapsedSec * 5) * 2;
      const fruitHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, reachX, reachY, 1);
      drawPlaceFruitGarnishAction(ctx, fruitHand.x, fruitHand.y, 1, recipe.fruitType, recipe.accentColor);
      return;
    }

    const juicerCx = BAR_STATION_COORDS.JUICER_X;
    const counterBaseY = STAGE_METRICS.COUNTER_TOP_Y + 14;
    const pitcherX = juicerCx + 36;
    drawGraduatedMeasuringCup(ctx, pitcherX, counterBaseY, recipe.baseColor, 0);
    const armEndLeft = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, pitcherX - 10, counterBaseY - 12, -1);
    drawHandCircle(ctx, armEndLeft.x, armEndLeft.y);

    // Right hand feeds fresh fruit slice directly into top cylindrical feed chute of multi-purpose machine!
    const feedX = juicerCx + 4;
    const feedY = counterBaseY - 82 + Math.sin(elapsedSec * 5) * 4;
    const fruitHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, feedX, feedY, 1);
    drawPlaceFruitGarnishAction(ctx, fruitHand.x, fruitHand.y, 1, recipe.fruitType, recipe.accentColor);
    return;
  }

  // Matcha Sub-step 7..10.5%: Pour OATSIDE milk into graduated measuring cup on open right-center prep pad
  const milkFill =
    (drink.progress - CUP_PICKUP_END_PROGRESS) /
    (MATCHA_MILK_PREP_END_PROGRESS - CUP_PICKUP_END_PROGRESS);
  drawOatsideMilkPourPrep(
    ctx,
    leftShoulderX,
    leftShoulderY,
    rightShoulderX,
    rightShoulderY,
    milkFill,
    elapsedSec
  );
}

// Dedicated clear counter prep zone (404..482) strictly clear of MENU (282..316), Center Cup (337..383), and Cup Stack (486+)
