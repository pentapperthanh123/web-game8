import { DRINK_BAR_PALETTE } from '@shared/config';
import { getFruitArt } from '@shared/fruitArt';
import {
  CREAM_INGREDIENT_LIST,
  type CreamIngredientId,
  type CreamIngredientSpec,
} from '@shared/ingredients';
import { RECIPE_MAP, type BrewPhaseAction } from '@shared/recipes';
import { TOPPING_SWATCH } from '@shared/toppings';
import type { FruitGarnishType, RecipeId } from '@shared/types';
import { clamp01, drawChibiFruitPiece, drawMotionArcs } from '../brewEffects';
import { drawJuicerSplashFx } from '../toolFx';
import { BAR_STATION_COORDS, COUNTER_TOP_Y, FRIDGE_WIDTH, OUTLINE_MEDIUM, roundedRectPath } from './sceneConstants';
const JUICER_FRUIT_VISIBLE_END = 0.44;

/** Blender jar mounted on the juicer's motor base for smoothies. */
const BLENDER_JAR = { H: 48, BOTTOM_HALF_W: 12, TOP_HALF_W: 17, LID_H: 6, MAX_FILL_PX: 38 } as const;

function traceBlenderJar(ctx: CanvasRenderingContext2D, cx: number, bottomY: number): void {
  const topY = bottomY - BLENDER_JAR.H;
  ctx.beginPath();
  ctx.moveTo(cx - BLENDER_JAR.BOTTOM_HALF_W, bottomY - 4);
  ctx.lineTo(cx - BLENDER_JAR.TOP_HALF_W, topY);
  ctx.lineTo(cx + BLENDER_JAR.TOP_HALF_W, topY);
  ctx.lineTo(cx + BLENDER_JAR.BOTTOM_HALF_W, bottomY - 4);
  ctx.closePath();
}

function drawBlenderJarAttachment(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  fruitType: FruitGarnishType,
  liquidColor: string,
  accentColor: string,
  isFruitLoaded: boolean,
  isBlending: boolean,
  stepProgress: number,
  fillRatio: number,
  speed: number,
  elapsedSec: number
): void {
  const topY = bottomY - BLENDER_JAR.H;
  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Coupling collar on the motor
  roundedRectPath(ctx, cx - BLENDER_JAR.BOTTOM_HALF_W - 3, bottomY - 6, (BLENDER_JAR.BOTTOM_HALF_W + 3) * 2, 8, 3);
  ctx.fillStyle = '#4C3D38';
  ctx.fill();
  ctx.stroke();

  // Handle on the right
  ctx.beginPath();
  ctx.moveTo(cx + BLENDER_JAR.TOP_HALF_W - 2, topY + 8);
  ctx.quadraticCurveTo(cx + BLENDER_JAR.TOP_HALF_W + 12, topY + 12, cx + BLENDER_JAR.BOTTOM_HALF_W + 6, bottomY - 14);
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#5B4C47';
  ctx.stroke();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;

  // Clear jar body
  traceBlenderJar(ctx, cx, bottomY);
  ctx.fillStyle = 'rgba(244, 249, 253, 0.82)';
  ctx.fill();

  ctx.save();
  traceBlenderJar(ctx, cx, bottomY);
  ctx.clip();
  // Smoothie rising while blending, swirling vortex on top
  const fill = clamp01(fillRatio);
  if (fill > 0.02) {
    const level = bottomY - 4 - fill * BLENDER_JAR.MAX_FILL_PX + Math.sin(elapsedSec * speed) * 1.6;
    ctx.fillStyle = liquidColor;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(cx - BLENDER_JAR.TOP_HALF_W, level, BLENDER_JAR.TOP_HALF_W * 2, bottomY - level);
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.ellipse(cx, level + 2, BLENDER_JAR.BOTTOM_HALF_W, 2.6, Math.sin(elapsedSec * speed) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Fruit chunks: dropped in during the feed, tumbling and shrinking while the blades start
  const isCrushing = isBlending && stepProgress < JUICER_FRUIT_VISIBLE_END;
  if (isFruitLoaded || isCrushing) {
    const crushT = isCrushing ? clamp01(stepProgress / JUICER_FRUIT_VISIBLE_END) : 0;
    const spin = isCrushing ? elapsedSec * speed : 0;
    const scale = 0.55 * (1 - crushT * 0.65);
    ctx.globalAlpha = clamp01(1 - crushT * 0.85);
    drawChibiFruitPiece(ctx, cx - 5 + Math.sin(spin) * 3, bottomY - 14 - Math.cos(spin) * 3, scale, fruitType, accentColor, spin * 0.4);
    drawChibiFruitPiece(ctx, cx + 5 - Math.sin(spin) * 3, bottomY - 20 + Math.cos(spin) * 2, scale, fruitType, accentColor, -spin * 0.5);
    ctx.globalAlpha = 1;
  }
  // Blades
  const bladeAngle = isBlending ? elapsedSec * speed * 3 : 0.4;
  ctx.strokeStyle = '#9AA6B2';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(bladeAngle) * 8, bottomY - 8 - Math.sin(bladeAngle) * 1.5);
  ctx.lineTo(cx + Math.cos(bladeAngle) * 8, bottomY - 8 + Math.sin(bladeAngle) * 1.5);
  ctx.stroke();
  ctx.restore();

  traceBlenderJar(ctx, cx, bottomY);
  ctx.stroke();
  // Measuring ticks + glass highlight
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.1;
  for (let i = 1; i <= 3; i += 1) {
    const tickY = bottomY - 4 - i * 10;
    ctx.beginPath();
    ctx.moveTo(cx - BLENDER_JAR.BOTTOM_HALF_W - i * 1.2 + 2, tickY);
    ctx.lineTo(cx - BLENDER_JAR.BOTTOM_HALF_W - i * 1.2 + 7, tickY);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx + BLENDER_JAR.TOP_HALF_W - 6, topY + 5);
  ctx.lineTo(cx + BLENDER_JAR.BOTTOM_HALF_W - 4, bottomY - 10);
  ctx.stroke();

  // Lid goes on only while blending (the feed drops fruit into the open jar)
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  if (isBlending) {
    roundedRectPath(ctx, cx - BLENDER_JAR.TOP_HALF_W - 2, topY - BLENDER_JAR.LID_H, (BLENDER_JAR.TOP_HALF_W + 2) * 2, BLENDER_JAR.LID_H, 3);
    ctx.fillStyle = '#3E302C';
    ctx.fill();
    ctx.stroke();
    roundedRectPath(ctx, cx - 5, topY - BLENDER_JAR.LID_H - 4, 10, 5, 2);
    ctx.fillStyle = '#5B4C47';
    ctx.fill();
    ctx.stroke();
    drawMotionArcs(ctx, 20, 10);
  }
  ctx.restore();
}
const JUICER_POUR_START = 0.20;

export function drawCounterJuicerMachine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  activeRecipe: (typeof RECIPE_MAP)[RecipeId] | null,
  activeAction: BrewPhaseAction | null,
  stepProgress: number,
  isPickingCup: boolean,
  isPressingSugarButton: boolean,
  isOpeningFridge: boolean,
  _isBlenderDetached: boolean,
  blenderFillRatio: number,
  isJuicerRunning: boolean,
  isFastBoost: boolean,
  elapsedSec: number
): void {
  const isJuiceOrSmoothie = activeRecipe?.recipeType === 'juice_smoothie';
  const isStep1Feed =
    isJuiceOrSmoothie &&
    activeAction === 'dispense' &&
    !isPickingCup &&
    !isPressingSugarButton &&
    !isOpeningFridge;
  const isStep2Run = isJuiceOrSmoothie && isJuicerRunning;
  const isRunning = isStep1Feed || isStep2Run;
  const liquidColor = isJuiceOrSmoothie && activeRecipe ? activeRecipe.baseColor : '#FF9526';
  const accentColor = isJuiceOrSmoothie && activeRecipe ? activeRecipe.accentColor : '#FF6E14';

  const w = 54;
  const bodyH = 40;
  const bodyRightX = x + w;
  const speed = isFastBoost ? 14 : 9;
  const shakeX = isStep2Run ? Math.sin(elapsedSec * 42) * 1.1 : 0;

  ctx.save();
  ctx.translate(shakeX, 0);
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Rubber anti-slip feet
  for (const footX of [x + 6, bodyRightX - 13]) {
    roundedRectPath(ctx, footX, baseY - 3, 7, 4, 2);
    ctx.fillStyle = '#3E302C';
    ctx.fill();
    ctx.stroke();
  }

  // Right-side cylindrical brushed stainless steel motor body (matching reference photos)
  const steelX = x + 13;
  const steelW = w - 13; // 41px
  const bodyTopY = baseY - bodyH;
  roundedRectPath(ctx, steelX, bodyTopY, steelW, bodyH - 2, 7);
  ctx.fillStyle = '#DCE3EA';
  ctx.fill();
  ctx.stroke();

  // Metallic vertical sheen highlight on brushed steel body
  ctx.save();
  roundedRectPath(ctx, steelX + 2, bodyTopY + 2, steelW - 4, bodyH - 6, 5);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(steelX + 7, bodyTopY + 1, 9, bodyH);
  ctx.fillStyle = 'rgba(130, 144, 160, 0.25)';
  ctx.fillRect(steelX + steelW - 9, bodyTopY + 1, 9, bodyH);
  ctx.restore();

  // Left-side rear dark charcoal pulp container seamlessly joined to motor body
  const pulpW = 19;
  const pulpH = 49;
  const pulpTopY = baseY - pulpH - 1;
  roundedRectPath(ctx, x, pulpTopY, pulpW, pulpH, 6);
  ctx.fillStyle = '#4C3D38';
  ctx.fill();
  ctx.stroke();
  // Subtle highlight on pulp container
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 4, pulpTopY + 5);
  ctx.lineTo(x + 4, baseY - 7);
  ctx.stroke();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;

  // Top dark accent collar under spout on steel body
  roundedRectPath(ctx, steelX + 16, bodyTopY, steelW - 16, 13, 4);
  ctx.fillStyle = '#4C3D38';
  ctx.fill();
  ctx.stroke();

  // Prominent circular rotary speed dial on lower steel front + LED power dot
  const dialCx = steelX + 19;
  const dialCy = baseY - 12;
  ctx.beginPath();
  ctx.arc(dialCx, dialCy, 6.2, 0, Math.PI * 2);
  ctx.fillStyle = '#5B4C47';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const dialAngle = isStep2Run ? elapsedSec * 7 : isStep1Feed ? 0.5 : -0.9;
  ctx.beginPath();
  ctx.moveTo(dialCx, dialCy);
  ctx.lineTo(dialCx + Math.cos(dialAngle) * 4.5, dialCy + Math.sin(dialAngle) * 4.5);
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(steelX + 32, dialCy, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = isRunning ? '#7FB86B' : '#9AA6B2';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Smoothies: the same motor base takes the blender jar instead of the slow-juicer dome
  if (isJuiceOrSmoothie && activeRecipe?.isSmoothie) {
    const isFruitLoaded =
      activeAction === 'dispense' && !isPickingCup && !isOpeningFridge && stepProgress >= 0.55;
    drawBlenderJarAttachment(
      ctx,
      steelX + steelW * 0.5,
      bodyTopY,
      activeRecipe.fruitType,
      liquidColor,
      accentColor,
      isFruitLoaded,
      isStep2Run,
      stepProgress,
      blenderFillRatio,
      speed,
      elapsedSec
    );
    ctx.restore();
    return;
  }

  // Clear acrylic upper dome chamber spanning pulp bin + steel cylinder
  const domeTopY = bodyTopY - 21;
  const domeH = 22;
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, x + 2, domeTopY, w - 2, domeH, 7);
  ctx.fillStyle = 'rgba(244, 249, 253, 0.82)';
  ctx.fill();

  // Inside dome: stainless mesh filter basket & swirling extracted juice/puree when running
  ctx.save();
  roundedRectPath(ctx, x + 4, domeTopY + 2, w - 6, domeH - 3, 5);
  ctx.clip();

  // Mesh basket cone inside right half
  const basketCx = steelX + 18;
  ctx.beginPath();
  ctx.moveTo(basketCx - 13, domeTopY + 3);
  ctx.lineTo(basketCx + 13, domeTopY + 3);
  ctx.lineTo(basketCx + 9, bodyTopY);
  ctx.lineTo(basketCx - 9, bodyTopY);
  ctx.closePath();
  ctx.fillStyle = '#B8C4D0';
  ctx.fill();

  const fillFrac = isStep2Run ? clamp01(blenderFillRatio) : 0;
  if (isStep2Run && fillFrac > 0.02) {
    const swirlH = fillFrac * 18;
    const waveAmp = 2.0;
    const swirlY = bodyTopY - swirlH + Math.sin(elapsedSec * speed) * waveAmp;
    ctx.fillStyle = liquidColor;
    ctx.globalAlpha = 0.86;
    ctx.fillRect(steelX - 2, swirlY, steelW + 4, swirlH + 4);
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(steelX, swirlY, steelW, 4);
    ctx.globalAlpha = 1;
  }

  // Visible fruit pieces inside clear dome once loaded in P1 (staying visible through sugar press) until crushed in P2
  const hasFruitLoadedInP1 =
    activeAction === 'dispense' && !isPickingCup && !isOpeningFridge && stepProgress >= 0.55;
  if (
    isJuiceOrSmoothie &&
    activeRecipe &&
    (hasFruitLoadedInP1 || (isStep2Run && stepProgress < JUICER_FRUIT_VISIBLE_END))
  ) {
    const fruitType = activeRecipe.fruitType;
    const pieceScaleBase = 0.62;
    if (activeAction === 'dispense') {
      const feedDrop = clamp01((stepProgress - 0.55) / 0.20);
      const bounceY = Math.abs(Math.sin(elapsedSec * 7)) * 1.6;
      const dropY = domeTopY + 5 + feedDrop * 8 + bounceY;
      drawChibiFruitPiece(ctx, basketCx - 9, dropY, pieceScaleBase, fruitType, accentColor, -0.25);
      drawChibiFruitPiece(ctx, basketCx + 6, domeTopY + 12 - (1 - feedDrop) * 6, pieceScaleBase, fruitType, accentColor, 0.28);
      drawChibiFruitPiece(ctx, x + 13, domeTopY + 14, pieceScaleBase * 0.92, fruitType, accentColor, 0.15);
    } else {
      const crushT = clamp01(stepProgress / JUICER_FRUIT_VISIBLE_END);
      const shrinkScale = pieceScaleBase * (1 - crushT * 0.68);
      const spin = elapsedSec * (isFastBoost ? 14 : 9);
      ctx.globalAlpha = clamp01(1 - crushT * 0.85);
      drawChibiFruitPiece(
        ctx,
        basketCx - 8 + Math.sin(spin) * 3,
        domeTopY + 11 + Math.cos(spin) * 2.5,
        shrinkScale,
        fruitType,
        accentColor,
        spin * 0.4
      );
      drawChibiFruitPiece(
        ctx,
        basketCx + 7 - Math.sin(spin) * 2.5,
        domeTopY + 12 - Math.cos(spin) * 2.5,
        shrinkScale,
        fruitType,
        accentColor,
        -spin * 0.45
      );
      drawChibiFruitPiece(
        ctx,
        x + 14,
        domeTopY + 13 + crushT * 3,
        shrinkScale * 0.9,
        fruitType,
        accentColor,
        spin * 0.25
      );
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  // Dome crisp outline & specular highlight
  roundedRectPath(ctx, x + 2, domeTopY, w - 2, domeH, 7);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x + 7, domeTopY + 4);
  ctx.lineTo(x + w - 9, domeTopY + 4);
  ctx.stroke();

  // Tall dark cylindrical feed chute rising from center-top of dome + flared rim
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  const chuteCx = steelX + 18;
  const chuteW = 16;
  const chuteH = 22;
  const chuteTopY = domeTopY - chuteH + 3;
  roundedRectPath(ctx, chuteCx - chuteW * 0.5, chuteTopY, chuteW, chuteH, 3);
  ctx.fillStyle = '#3E302C';
  ctx.fill();
  ctx.stroke();

  // Flared pusher cap / rim on top of feed chute (bobs slightly when pressing)
  const plungerBob = isStep2Run ? Math.abs(Math.sin(elapsedSec * speed)) * 4.5 : 0;
  roundedRectPath(ctx, chuteCx - chuteW * 0.5 - 2, chuteTopY - 3 + plungerBob, chuteW + 4, 5, 2.5);
  ctx.fillStyle = '#5B4C47';
  ctx.fill();
  ctx.stroke();

  // Signature chrome safety locking latch bar running vertically along left side of steel body up to dome
  const latchX = steelX + 4;
  roundedRectPath(ctx, latchX, domeTopY + 6, 5, 26, 2.5);
  ctx.fillStyle = '#DCE3EA';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(latchX + 2.5, bodyTopY + 12, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = '#5B4C47';
  ctx.fill();
  ctx.stroke();

  // Angled stainless steel pouring spout on the right side
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.beginPath();
  ctx.moveTo(bodyRightX - 4, bodyTopY + 3);
  ctx.lineTo(bodyRightX + 7, bodyTopY + 6);
  ctx.lineTo(bodyRightX + 8, bodyTopY + 11);
  ctx.lineCap = 'round';
  ctx.lineWidth = 5.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#DCE3EA';
  ctx.stroke();

  // Live animated juice/smoothie stream pouring from spout into measuring pitcher once extracted
  if (isStep2Run && stepProgress >= JUICER_POUR_START) {
    drawMotionArcs(ctx, 20, 10);

    const spoutTipX = bodyRightX + 8;
    const spoutTipY = bodyTopY + 11;
    const cupCatchX = bodyRightX + 9;
    const cupCatchY = baseY - 14;

    ctx.strokeStyle = liquidColor;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(spoutTipX, spoutTipY);
    ctx.quadraticCurveTo(cupCatchX + 1, spoutTipY + 4, cupCatchX, cupCatchY);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -(elapsedSec * 48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const dropT = (elapsedSec * 4.2) % 1;
    const dropY = spoutTipY + dropT * (cupCatchY - spoutTipY);
    ctx.fillStyle = accentColor;
    drawJuicerSplashFx(ctx, cupCatchX, cupCatchY, accentColor, elapsedSec);
    ctx.beginPath();
    ctx.arc(cupCatchX, dropY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Fruit shelves inside the fridge window (offsets from the window top). */
const FRIDGE_FRUIT_SHELF_OFFSETS_Y = [50, 104, 156] as const;
const FRIDGE_WINDOW_INSET = { X: 7, Y: 30 } as const;
const FRIDGE_BACK_ROW_LIFT_PX = 15;
const FRIDGE_BACK_ROW_SCALE = 0.56;

interface FridgeFruitSlot {
  fruit: FruitGarnishType;
  /** 0 = top fruit shelf. */
  shelf: 0 | 1 | 2;
  /** X offset from the fridge window's left edge. */
  offsetX: number;
}

/** Back row behind the front fruits: the fruits the 36-drink menu added for smoothies & juices. */
const FRIDGE_BACK_ROW_FRUITS: readonly FridgeFruitSlot[] = [
  { fruit: 'pineapple', shelf: 0, offsetX: 24 },
  { fruit: 'apple', shelf: 0, offsetX: 47 },
  { fruit: 'carrot', shelf: 0, offsetX: 68 },
  { fruit: 'custard_apple', shelf: 1, offsetX: 26 },
  { fruit: 'coconut', shelf: 1, offsetX: 47 },
  { fruit: 'sapodilla', shelf: 1, offsetX: 66 },
];

/** Front-row shelf of the hand-drawn fruits (see the shelf drawing in drawBackCornerFridge). */
const FRIDGE_FRONT_FRUIT_SHELF: Readonly<Partial<Record<FruitGarnishType, 0 | 1 | 2>>> = {
  orange: 0,
  mango: 0,
  passion: 0,
  watermelon: 1,
  berry: 1,
  blueberry: 1,
  lychee: 1,
  avocado: 2,
  guava: 2,
};
const FRIDGE_FRONT_FRUIT_REACH_X = 44;
const FRIDGE_FRONT_FRUIT_LIFT_PX = 8;
const reusableFridgeFruitSlot = { x: 0, y: 0 };

/** Stage point of a fruit inside the fridge (where the barista's hand reaches). */
export function resolveFridgeFruitSlot(fruit: FruitGarnishType): Readonly<{ x: number; y: number }> {
  const winX = BAR_STATION_COORDS.FRIDGE_X + FRIDGE_WINDOW_INSET.X;
  const winY = BAR_STATION_COORDS.FRIDGE_TOP_Y + FRIDGE_WINDOW_INSET.Y;
  const back = FRIDGE_BACK_ROW_FRUITS.find((slot) => slot.fruit === fruit);
  if (back) {
    reusableFridgeFruitSlot.x = winX + back.offsetX;
    reusableFridgeFruitSlot.y = winY + FRIDGE_FRUIT_SHELF_OFFSETS_Y[back.shelf] - FRIDGE_BACK_ROW_LIFT_PX;
    return reusableFridgeFruitSlot;
  }
  const shelf = FRIDGE_FRONT_FRUIT_SHELF[fruit] ?? 1;
  reusableFridgeFruitSlot.x = BAR_STATION_COORDS.FRIDGE_X + FRIDGE_FRONT_FRUIT_REACH_X;
  reusableFridgeFruitSlot.y = winY + FRIDGE_FRUIT_SHELF_OFFSETS_Y[shelf] - FRIDGE_FRONT_FRUIT_LIFT_PX;
  return reusableFridgeFruitSlot;
}

export function drawBackCornerFridge(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  isOpening: boolean,
  activeRecipe: (typeof RECIPE_MAP)[RecipeId] | null,
  elapsedSec: number,
  activeCream: CreamIngredientId | null,
  awayCream: CreamIngredientId | null,
  isFetchingFlan: boolean,
  isFlanTaken: boolean
): void {
  const w = FRIDGE_WIDTH;
  const h = COUNTER_TOP_Y + 4 - topY;
  const cx = x + w * 0.5;
  const activeFruit =
    activeRecipe?.recipeType === 'juice_smoothie' || isOpening ? activeRecipe?.fruitType ?? null : null;
  const isGrabbingCoconutMilk = isOpening && activeRecipe?.id === 'coconut_coffee';

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Soft wall drop shadow behind fridge
  roundedRectPath(ctx, x - 3, topY + 4, w + 4, h, 11);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.12)';
  ctx.fill();

  // Main pastel cream fridge cabinet
  roundedRectPath(ctx, x, topY, w, h, 10);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Ice-blue header strip ("TỦ LẠNH" + frost status LED)
  roundedRectPath(ctx, x + 4, topY + 4, w - 8, 22, 6);
  ctx.fillStyle = '#D9F0F6';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.font = '900 7.5px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#235F70';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TỦ LẠNH', cx - 4, topY + 15.5);

  // Cool blue LED dot
  ctx.beginPath();
  ctx.arc(x + w - 12, topY + 15, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = isOpening ? '#F7C95B' : '#52A6BC';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Illuminated chilled glass showcase bay (y: topY + 30 -> topY + 196, fully visible above counter equipment!)
  const winX = x + 7;
  const winY = topY + 30;
  const winW = w - 14;
  const winH = 166;

  roundedRectPath(ctx, winX, winY, winW, winH, 7);
  ctx.fillStyle = isOpening ? '#DFF5FB' : '#EDF9FC';
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // Subtle internal chiller backglow
  const coldGlow = ctx.createLinearGradient(0, winY, 0, winY + winH);
  coldGlow.addColorStop(0, 'rgba(127, 200, 217, 0.28)');
  coldGlow.addColorStop(1, 'rgba(255, 253, 249, 0.1)');
  ctx.fillStyle = coldGlow;
  ctx.fillRect(winX + 2, winY + 2, winW - 4, winH - 4);

  // 3 Glass Shelves (y: winY + 50, +104, +156)
  const shelf1Y = winY + 50;
  const shelf2Y = winY + 104;
  const shelf3Y = winY + 156;
  const shelves = [shelf1Y, shelf2Y, shelf3Y];
  for (let i = 0; i < shelves.length; i += 1) {
    roundedRectPath(ctx, winX + 3, shelves[i], winW - 6, 4.5, 2);
    ctx.fillStyle = '#CBE7F0';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // ---- Top shelf: chilled creams (salt cream tub, cheese-foam pitcher, fresh milk, whipped-cream piping bag) ----
  const creamShelfY = winY + FRIDGE_CREAM_SHELF_OFFSET_Y;
  roundedRectPath(ctx, winX + 3, creamShelfY, winW - 6, 4.5, 2);
  ctx.fillStyle = '#CBE7F0';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
  for (const cream of CREAM_INGREDIENT_LIST) {
    if (cream.id === awayCream) continue;
    const slotX = winX + FRIDGE_CREAM_SLOT_START_X + cream.fridgeSlot * FRIDGE_CREAM_SLOT_STEP_X;
    drawFridgeFruitHighlight(ctx, slotX, creamShelfY - 9, cream.id === activeCream, cream.accentColor);
    drawCreamContainer(ctx, cream, slotX, creamShelfY, 0);
  }
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // ---- Back row (behind the front fruits): fruits for the newer smoothies & juices ----
  for (const slot of FRIDGE_BACK_ROW_FRUITS) {
    const fx = winX + slot.offsetX;
    const fy = winY + FRIDGE_FRUIT_SHELF_OFFSETS_Y[slot.shelf] - FRIDGE_BACK_ROW_LIFT_PX;
    drawFridgeFruitHighlight(ctx, fx, fy - 2, activeFruit === slot.fruit, getFruitArt(slot.fruit)?.flesh ?? '#FFFDF9');
    drawChibiFruitPiece(ctx, fx, fy, FRIDGE_BACK_ROW_SCALE, slot.fruit);
  }
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // ---- Shelf 1: Oranges (left), Mangoes (center) & Passionfruits (right) ----
  drawFridgeFruitHighlight(ctx, winX + 12, shelf1Y - 10, activeFruit === 'orange', '#FF9526');
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(winX + 9, shelf1Y - 7, 5.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FF8A1F';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(winX + 17, shelf1Y - 6, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFA336';
  ctx.fill();
  ctx.stroke();

  drawFridgeFruitHighlight(ctx, winX + 36, shelf1Y - 10, activeFruit === 'mango', '#FFB838');
  ctx.beginPath();
  ctx.ellipse(winX + 33, shelf1Y - 7, 6.2, 4.4, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#FFB838';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(winX + 41, shelf1Y - 6, 5.2, 4.0, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#FFD054';
  ctx.fill();
  ctx.stroke();

  drawFridgeFruitHighlight(ctx, winX + 61, shelf1Y - 10, activeFruit === 'passion', '#F7C948');
  ctx.beginPath();
  ctx.arc(winX + 61, shelf1Y - 8, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = '#6B385C';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(winX + 61, shelf1Y - 8, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = '#F7C948';
  ctx.fill();
  ctx.fillStyle = '#3B2820';
  ctx.beginPath();
  ctx.arc(winX + 59.5, shelf1Y - 9, 0.8, 0, Math.PI * 2);
  ctx.arc(winX + 62.5, shelf1Y - 7.5, 0.8, 0, Math.PI * 2);
  ctx.fill();

  // ---- Shelf 2: Watermelon (left), Strawberries (center) & Blueberries (right) ----
  drawFridgeFruitHighlight(ctx, winX + 14, shelf2Y - 10, activeFruit === 'watermelon', '#FF5C6C');
  ctx.beginPath();
  ctx.moveTo(winX + 5, shelf2Y - 2);
  ctx.lineTo(winX + 23, shelf2Y - 2);
  ctx.lineTo(winX + 14, shelf2Y - 17);
  ctx.closePath();
  ctx.fillStyle = '#FF5C6C';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(winX + 5, shelf2Y - 2);
  ctx.lineTo(winX + 23, shelf2Y - 2);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#4E9A46';
  ctx.stroke();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.5;

  drawFridgeFruitHighlight(ctx, winX + 37, shelf2Y - 10, activeFruit === 'berry', '#F48CA3');
  for (let b = 0; b < 2; b += 1) {
    const bx = winX + 32 + b * 10;
    const by = shelf2Y - 7;
    ctx.beginPath();
    ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = '#EE5574';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(bx, by - 5, 3.2, 1.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7FB86B';
    ctx.fill();
    ctx.stroke();
  }

  drawFridgeFruitHighlight(ctx, winX + 58, shelf2Y - 10, activeFruit === 'blueberry', '#6E8CE8');
  ctx.beginPath();
  ctx.arc(winX + 53, shelf2Y - 6, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = '#5042A8';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(winX + 60, shelf2Y - 6, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#6E8CE8';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(winX + 56, shelf2Y - 11, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#5042A8';
  ctx.fill();
  ctx.stroke();

  // White Lychee ("trái vải trắng") on Shelf 2 far right
  drawFridgeFruitHighlight(ctx, winX + 67, shelf2Y - 10, activeFruit === 'lychee', '#FDE4EC');
  ctx.beginPath();
  ctx.arc(winX + 68, shelf2Y - 7, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(winX + 67, shelf2Y - 8, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FDE4EC';
  ctx.fill();

  // ---- Shelf 3: Avocados & Guava (left), Chilled Milk/Coconut (center) & Brown Sugar Sauce (right) ----
  drawFridgeFruitHighlight(ctx, winX + 12, shelf3Y - 12, activeFruit === 'avocado', '#98C964');
  ctx.beginPath();
  ctx.ellipse(winX + 9, shelf3Y - 9, 4.8, 6.8, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = '#679938';
  ctx.fill();
  ctx.stroke();

  // Fresh Pink Guava ("trái ổi") beside avocado on Shelf 3
  drawFridgeFruitHighlight(ctx, winX + 23, shelf3Y - 12, activeFruit === 'guava', '#F9A8B8');
  ctx.beginPath();
  ctx.arc(winX + 23, shelf3Y - 8, 5.8, 0, Math.PI * 2);
  ctx.fillStyle = '#7FB86B';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(winX + 23, shelf3Y - 8, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#F9A8B8';
  ctx.fill();

  // Chilled coconut milk carton (coconut coffee)
  drawFridgeFruitHighlight(ctx, winX + 41, shelf3Y - 12, isGrabbingCoconutMilk, '#FFF6E8');
  roundedRectPath(ctx, winX + 34, shelf3Y - 21, 13, 20, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, winX + 36, shelf3Y - 13, 9, 6, 1.5);
  ctx.fillStyle = '#D9F0F6';
  ctx.fill();

  // Chilled flan cups (bánh plan) — one goes missing while it is fetched for an order
  drawFridgeFruitHighlight(ctx, winX + FRIDGE_FLAN_FRONT_X - 4, shelf3Y - 10, isFetchingFlan, TOPPING_SWATCH.egg_pudding.fill);
  drawFlanCup(ctx, winX + FRIDGE_FLAN_BACK_X, shelf3Y, 0);
  if (!isFlanTaken) {
    drawFlanCup(ctx, winX + FRIDGE_FLAN_FRONT_X, shelf3Y, 0);
  }
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Glass door specular reflection & handle (door slides/swings open slightly during fridge grab!)
  const doorOffset = isOpening ? 16 : 0;
  ctx.save();
  if (isOpening) {
    ctx.translate(doorOffset, 0);
    ctx.globalAlpha = 0.72;
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(winX + 10, winY + 12);
  ctx.lineTo(winX + 26, winY + 38);
  ctx.moveTo(winX + 10, winY + 26);
  ctx.lineTo(winX + 20, winY + 42);
  ctx.stroke();

  // Door handle on left edge of glass frame
  roundedRectPath(ctx, winX + 3, winY + 66, 4.5, 32, 2.2);
  ctx.fillStyle = '#CBD3DC';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();

  // Cool frost puff when fridge door opens
  if (isOpening) {
    const puff = 0.45 + Math.sin(elapsedSec * 8) * 0.2;
    ctx.fillStyle = `rgba(217, 240, 246, ${puff.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(winX + 6, winY + 86, 10, 0, Math.PI * 2);
    ctx.arc(winX + 14, winY + 98, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

const FRIDGE_WINDOW_INSET_X = 7;
const FRIDGE_WINDOW_OFFSET_Y = 30;
const FRIDGE_CREAM_SHELF_OFFSET_Y = 26;
const FRIDGE_CREAM_SLOT_START_X = 14;
const FRIDGE_CREAM_SLOT_STEP_X = 21;

const FRIDGE_CREAM_SLOTS: readonly { x: number; y: number }[] = [0, 1, 2, 3].map((slot) => ({
  x:
    BAR_STATION_COORDS.FRIDGE_X +
    FRIDGE_WINDOW_INSET_X +
    FRIDGE_CREAM_SLOT_START_X +
    slot * FRIDGE_CREAM_SLOT_STEP_X,
  y: BAR_STATION_COORDS.FRIDGE_TOP_Y + FRIDGE_WINDOW_OFFSET_Y + FRIDGE_CREAM_SHELF_OFFSET_Y,
}));

const FRIDGE_FLAN_BACK_X = 70;
const FRIDGE_FLAN_FRONT_X = 80;
const FRIDGE_SHELF3_OFFSET_Y = 156;

/** Stage position (cup center x, shelf top y) of the flan cup the barista takes from the fridge. */
export const FRIDGE_FLAN_SLOT = {
  x: BAR_STATION_COORDS.FRIDGE_X + FRIDGE_WINDOW_INSET_X + FRIDGE_FLAN_FRONT_X,
  y: BAR_STATION_COORDS.FRIDGE_TOP_Y + FRIDGE_WINDOW_OFFSET_Y + FRIDGE_SHELF3_OFFSET_Y,
} as const;

/** Small clear cup holding a flan (caramel top), standing on `baseY`; also drawn in the barista's hand. */
export function drawFlanCup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  tiltRad: number,
  scale = 1,
  isEmpty = false
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.moveTo(-5.5, -11);
  ctx.lineTo(5.5, -11);
  ctx.lineTo(4.2, 0);
  ctx.lineTo(-4.2, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
  ctx.fill();
  ctx.stroke();
  if (!isEmpty) {
    roundedRectPath(ctx, -4.2, -8, 8.4, 7.4, 1.8);
    ctx.fillStyle = TOPPING_SWATCH.egg_pudding.fill;
    ctx.fill();
    ctx.fillStyle = TOPPING_SWATCH.egg_pudding.shade;
    ctx.fillRect(-4.2, -8.4, 8.4, 2.4);
  }
  ctx.restore();
}

/** Stage position (container center x, shelf top y) of a cream's slot on the fridge top shelf. */
export function resolveFridgeCreamSlot(spec: CreamIngredientSpec): { readonly x: number; readonly y: number } {
  return FRIDGE_CREAM_SLOTS[spec.fridgeSlot];
}

/**
 * Cream container (also the tool it is applied with). Drawn standing with its base center at (cx, baseY),
 * rotated by `tiltRad` around that point and scaled by `scale`. Shared by the fridge shelf and the barista's hand.
 */
export function drawCreamContainer(
  ctx: CanvasRenderingContext2D,
  spec: CreamIngredientSpec,
  cx: number,
  baseY: number,
  tiltRad: number,
  scale = 1
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';

  switch (spec.shape) {
    case 'tub': {
      // Short round tub: colored lid, salt-crystal sprinkles on the body
      roundedRectPath(ctx, -7, -11, 14, 11, 3);
      ctx.fillStyle = spec.bodyColor;
      ctx.fill();
      ctx.stroke();
      roundedRectPath(ctx, -7.5, -14.5, 15, 4.5, 2);
      ctx.fillStyle = spec.accentColor;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.accentColor;
      ctx.fillRect(-3.5, -7, 1.6, 1.6);
      ctx.fillRect(-0.6, -5, 1.6, 1.6);
      ctx.fillRect(2.2, -7.4, 1.6, 1.6);
      break;
    }
    case 'pitcher': {
      // Small pitcher with spout (right) and handle (left), accent band
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(-6.5, -15);
      ctx.lineTo(4.5, -15);
      ctx.lineTo(8, -17.5);
      ctx.lineTo(6.5, -12);
      ctx.lineTo(6, 0);
      ctx.closePath();
      ctx.fillStyle = spec.bodyColor;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.accentColor;
      ctx.fillRect(-5.6, -8.5, 11.2, 3);
      ctx.beginPath();
      ctx.moveTo(-6.3, -12.5);
      ctx.quadraticCurveTo(-11, -9, -6.2, -4);
      ctx.stroke();
      break;
    }
    case 'bottle': {
      // Glass milk bottle: wide body, short neck, colored cap, milk-drop label
      roundedRectPath(ctx, -5.5, -14, 11, 14, 3.5);
      ctx.fillStyle = spec.creamColor;
      ctx.fill();
      ctx.stroke();
      roundedRectPath(ctx, -3, -18.5, 6, 5, 1.5);
      ctx.fillStyle = spec.bodyColor;
      ctx.fill();
      ctx.stroke();
      roundedRectPath(ctx, -3.5, -21, 7, 3, 1.2);
      ctx.fillStyle = spec.accentColor;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(2.4, -6.6, 0, -5);
      ctx.quadraticCurveTo(-2.4, -6.6, 0, -10);
      ctx.fillStyle = spec.accentColor;
      ctx.fill();
      break;
    }
    case 'piping_bag': {
      // Piping bag standing nozzle-down: cone body, cream visible inside, metal tip, pink twist tie
      ctx.beginPath();
      ctx.moveTo(-6, -19);
      ctx.lineTo(6, -19);
      ctx.lineTo(1.2, -3);
      ctx.lineTo(-1.2, -3);
      ctx.closePath();
      ctx.fillStyle = spec.bodyColor;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5.2, -16.5);
      ctx.lineTo(5.2, -16.5);
      ctx.lineTo(2.6, -9);
      ctx.lineTo(-2.6, -9);
      ctx.closePath();
      ctx.fillStyle = spec.creamColor;
      ctx.fill();
      roundedRectPath(ctx, -1.8, -3.5, 3.6, 3.5, 1);
      ctx.fillStyle = '#CBD3DC';
      ctx.fill();
      ctx.stroke();
      roundedRectPath(ctx, -3.5, -22, 7, 3.2, 1.4);
      ctx.fillStyle = spec.accentColor;
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function drawFridgeFruitHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isActive: boolean,
  glowHex: string
): void {
  if (!isActive) return;
  ctx.save();
  ctx.fillStyle = glowHex;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCounterBrownSugarBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isHolding: boolean
): void {
  const w = 15;
  const h = 26;
  const topY = baseY - h;

  ctx.save();
  if (isHolding) {
    roundedRectPath(ctx, x + 1, baseY - 3, w - 2, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.25)';
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  ctx.beginPath();
  ctx.moveTo(x + 4.5, topY);
  ctx.lineTo(x + w * 0.5, topY - 7);
  ctx.lineTo(x + w - 4.5, topY);
  ctx.closePath();
  ctx.fillStyle = '#FFF1DC';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x, topY, w, h, 5);
  ctx.fillStyle = '#6D3E20';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 2, topY + 7, w - 4, 9, 2);
  ctx.fillStyle = '#F7DFC2';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '900 4.3px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#4E2918';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Đ.ĐEN', x + w * 0.5, topY + 11.5);
  ctx.restore();
}
