import { CUP_FX, DRINK_BAR_PALETTE, GAMEPLAY_LIMITS } from '@shared/config';
import { FLAVOR_SHOT_MAP } from '@shared/flavors';
import { getRecipeCreamSpec } from '@shared/ingredients';
import { isMishapHolding } from '@shared/mishaps';
import { resolveCupBottomToppings, resolveCupPearls, resolveCupSinkingJellies } from '@shared/toppings';
import {
  drinkUsesShaker,
  isHotDrinkOrder,
  RECIPE_BREW_PHASES,
  RECIPE_MAP,
} from '@shared/recipes';
import type { ActiveDrink, Language, RecipeId } from '@shared/types';
import {
  BROWN_SUGAR_COAT_END_PROGRESS,
  BROWN_SUGAR_COAT_START_PROGRESS,
  clamp01,
  type PourPhysicsState,
  CUP1_CX,
  CUP2_CX,
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_CORNER_R,
  CREAM_APPLY_START_PROGRESS,
  CUP_PICKUP_END_PROGRESS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  buildCupInnerDropClipPath,
  drawRisingSteamWisps,
  resolveActiveCupPourPhysics,
  resolveCreamApplyEndProgress,
  resolveCreamGrowRatio,
  resolvePearlScoopWindow,
  LID_PICKUP_END_PROGRESS,
  LID_SNAP_END_PROGRESS,
  LID_SNAP_MOMENT_PROGRESS,
  STRAW_HANDOFF_FRACTION,
  STRAW_INSERT_END_PROGRESS,
  STRAW_INSERT_START_PROGRESS,
  TOP_TOPPING_LAND_PROGRESS,
  TOP_TOPPING_SCOOP_START_PROGRESS,
} from './brewEffects';
import { drawNoelCandyCaneStraw, drawNoelCoaster, drawNoelToppingCream } from './cupNoelDecor';
import { drawMilkSwirlClouds } from './pourFx';
import type { ThemeCupDecorVariant } from '@shared/themes';
import {
  drawCupCondensation,
  drawGlassSheen,
  drawLiquidDepthAndSurface,
  drawRimLight,
  fillRadialUnitGradientEllipse,
} from './cupGlassFx';
import {
  drawCupAndLidShineSweep,
  drawRecipeShowcaseAura,
  drawShowcaseSparkles,
  resolveShowcaseRockRad,
  resolveStrawSpringOffsetY,
} from './cupFinaleFx';
import { drawUnderCupLabels } from './cup/cupBadgesAndTags';
import {
  drawBrownSugarWallCoat,
  drawDomeSealingLid,
  drawFlavorPureeLayer,
  drawIceDropAndFloatingCubes,
  drawLidSnapGleam,
  drawLiquidLayersByRecipe,
  drawOpenCupBackRim,
  drawOpenCupFrontRim,
  drawTakeawayStraw,
} from './cup/cupLidAndLiquid';
import {
  CREAM_SWIRL_MIN_SCALE,
  drawBottomSinkingToppings,
  drawCreamSwirl,
  drawFloatingTopFlan,
  drawFruitGarnish,
  drawInnerFoamLayer,
  drawJuiceInsideDecor,
  drawJuiceRimDecor,
  drawJuiceTopGarnish,
  drawMatchaDustingOnFoam,
  drawSaltedCoffeeCreamCap,
  drawSparkleAura,
  TOP_TOPPING_CREAM_REST_PX,
  TOP_TOPPING_FADE_PROGRESS,
} from './cup/cupToppingsAndGarnish';

import { CUP_DROP_CLIP_CEILING_PX, cupHalfWidthAt } from './cup/cupLidAndLiquid';
export { CUP1_CX, CUP2_CX, CUP_TOP_Y, CUP_BOTTOM_Y };

export const SHOWCASE_HANDOFF_MS = 680;
const SHOWCASE_TRANSFER_MS = 180;
const SHOWCASE_SLIDE_Y_PX = 28;
const SHOWCASE_SCALE_BONUS = 0.06;
const FRUIT_GARNISH_LAND_PROGRESS = 79.5;
const FRIDGE_GARNISH_LAND_PROGRESS = 81;

const reusableCupPourPhysics: PourPhysicsState = {
  tiltFactor: 0,
  streamHeadT: 0,
  streamTailT: 0,
  fillRatio: 0,
  isStreamHittingSurface: false,
};

export function computeShowcaseSlideFactor(drink: ActiveDrink | null): number {
  if (!drink || drink.phase !== 'SHOWCASE') {
    return 0;
  }
  const elapsedMs = Math.max(0, GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS - drink.showcaseRemainingMs);
  const linearT = clamp01(elapsedMs / SHOWCASE_HANDOFF_MS);
  // Smooth ease-out cubic slide toward the front edge of the counter
  return 1 - Math.pow(1 - linearT, 3);
}

function computeShowcaseTransferRatio(drink: ActiveDrink | null): number {
  if (!drink || drink.phase !== 'SHOWCASE') {
    return 0;
  }
  const elapsedMs = Math.max(0, GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS - drink.showcaseRemainingMs);
  if (elapsedMs <= SHOWCASE_HANDOFF_MS) return 0;
  return clamp01((elapsedMs - SHOWCASE_HANDOFF_MS) / SHOWCASE_TRANSFER_MS);
}

function buildCupInteriorPath(ctx: CanvasRenderingContext2D, cupCx: number): void {
  const tl = cupCx - CUP_TOP_HALF_W;
  const tr = cupCx + CUP_TOP_HALF_W;
  const bl = cupCx - CUP_BOTTOM_HALF_W;
  const br = cupCx + CUP_BOTTOM_HALF_W;

  ctx.beginPath();
  ctx.moveTo(tl, CUP_TOP_Y);
  ctx.lineTo(tr, CUP_TOP_Y);
  ctx.lineTo(br + 2, CUP_BOTTOM_Y - CUP_CORNER_R);
  ctx.quadraticCurveTo(br, CUP_BOTTOM_Y, br - CUP_CORNER_R, CUP_BOTTOM_Y);
  ctx.lineTo(bl + CUP_CORNER_R, CUP_BOTTOM_Y);
  ctx.quadraticCurveTo(bl, CUP_BOTTOM_Y, bl - 2, CUP_BOTTOM_Y - CUP_CORNER_R);
  ctx.closePath();
}

export function drawBarDrinkCups(
  ctx: CanvasRenderingContext2D,
  activeSlots: readonly [ActiveDrink | null, ActiveDrink | null],
  language: Language,
  elapsedSec: number,
  isDancing = false,
  cupDecor: ThemeCupDecorVariant = 'none'
): void {
  // Single primary central barista station at CUP1_CX (360)
  drawDrinkCupAtStation(ctx, CUP1_CX, activeSlots[0], language, elapsedSec, isDancing, false, cupDecor);
}

export function drawFinishedDrinkProduct(
  ctx: CanvasRenderingContext2D,
  recipeId: RecipeId,
  canvasWidth: number,
  canvasHeight: number
): void {
  const finishedSample: ActiveDrink = {
    orderId: `catalog_${recipeId}`,
    user: { id: 'catalog', nickname: 'Menu' },
    recipeId,
    toppings: [],
    sugarLevel: 'NORMAL',
    iceLevel: 'NORMAL',
    isVip: false,
    isSignature: false,
    isGlowUpgraded: false,
    createdAt: 0,
    progress: 100,
    phase: 'SHOWCASE',
    showcaseRemainingMs: GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS,
    lastUpdatedAt: 0,
  };

  // Frame cup cleanly centered inside thumbnail canvas with generous room for dome lid & fruit garnish
  const scale = Math.min(canvasWidth / 90, canvasHeight / 124);
  const cupVisualCenterY = (CUP_TOP_Y - 22 + CUP_BOTTOM_Y + 8) * 0.5;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.save();
  ctx.translate(canvasWidth * 0.5, canvasHeight * 0.5);
  ctx.scale(scale, scale);
  ctx.translate(-CUP1_CX, -cupVisualCenterY);
  drawDrinkCupAtStation(ctx, CUP1_CX, finishedSample, 'VI', 1.25, false, true);
  ctx.restore();
}

function drawDrinkCupAtStation(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  drink: ActiveDrink | null,
  language: Language,
  elapsedSec: number,
  isDancing: boolean,
  hideProgressPill = false,
  cupDecor: ThemeCupDecorVariant = 'none'
): void {
  const isNoelDecor = cupDecor === 'noel';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Stationary coaster & soft drop shadow anchored on counter (never squashes or doubles during P5 bounce!)
  ctx.beginPath();
  ctx.ellipse(cupCx, CUP_BOTTOM_Y + 3.5, 30, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.16)';
  ctx.fill();

  // Active glowing coaster halo when order is running on this station
  if (drink && drink.phase === 'BREWING') {
    const pulse = 0.88 + Math.sin(elapsedSec * 4.5) * 0.12;
    const glowR = 29 * pulse;
    fillRadialUnitGradientEllipse(
      ctx,
      drink.isSignature ? 'COASTER_GLOW_GOLD' : 'COASTER_GLOW',
      cupCx,
      CUP_BOTTOM_Y + 1,
      glowR + 8,
      glowR + 6,
      (glowR + 6) * 0.22
    );

    // Soft glowing outer ring
    ctx.beginPath();
    ctx.ellipse(cupCx, CUP_BOTTOM_Y + 1, 28, 6.2, 0, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = drink.isSignature ? 'rgba(247, 201, 91, 0.85)' : 'rgba(255, 242, 190, 0.9)';
    ctx.stroke();
  }

  if (isNoelDecor) {
    drawNoelCoaster(ctx, cupCx, CUP_BOTTOM_Y + 1);
  } else {
    ctx.beginPath();
    ctx.ellipse(cupCx, CUP_BOTTOM_Y + 1, 26, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = drink?.isSignature ? '#F7C95B' : '#E8B584';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  }

  if (!drink) {
    ctx.restore();
    return;
  }

  // Smooth forward handover slide (0..680ms) then quick transfer into customer's hand (680..860ms)
  const transferT = computeShowcaseTransferRatio(drink);
  if (!hideProgressPill && transferT >= 1) {
    ctx.restore();
    return;
  }

  const slideFactor = computeShowcaseSlideFactor(drink);
  const slideDx = 16 * transferT;
  const slideDy = SHOWCASE_SLIDE_Y_PX * slideFactor + 14 * transferT;
  let scaleX = 1 + SHOWCASE_SCALE_BONUS * slideFactor - 0.16 * transferT;
  let scaleY = 1 + SHOWCASE_SCALE_BONUS * slideFactor - 0.16 * transferT;

  if (
    drink.phase === 'BREWING' &&
    drink.progress >= LID_SNAP_MOMENT_PROGRESS &&
    drink.progress < LID_SNAP_END_PROGRESS + 1.2
  ) {
    const bounceT = clamp01(
      (drink.progress - LID_SNAP_MOMENT_PROGRESS) /
        (LID_SNAP_END_PROGRESS + 1.2 - LID_SNAP_MOMENT_PROGRESS)
    );
    // Damped elastic squash -> spring rebound anchored cleanly at cup base (zero coaster stretch!)
    const dampedWave = Math.sin(bounceT * Math.PI * 1.5) * (1 - bounceT);
    scaleX += dampedWave * 0.068;
    scaleY -= dampedWave * 0.078;
  }

  const rockRad = resolveShowcaseRockRad(drink.phase === 'SHOWCASE', hideProgressPill, elapsedSec);

  ctx.save();
  if (!hideProgressPill && transferT > 0) {
    ctx.globalAlpha = 1 - transferT;
  }
  if (slideFactor > 0 || scaleX !== 1 || scaleY !== 1 || rockRad !== 0) {
    ctx.translate(cupCx + slideDx, CUP_BOTTOM_Y + slideDy);
    if (rockRad !== 0) {
      ctx.rotate(rockRad);
    }
    ctx.scale(scaleX, scaleY);
    ctx.translate(-cupCx, -CUP_BOTTOM_Y);
  }

  // Sub-step 0..CUP_PICKUP_END_PROGRESS: Cup is being carried from Cup Stack onto center coaster by barista
  if (drink.phase === 'BREWING' && drink.progress < CUP_PICKUP_END_PROGRESS) {
    ctx.restore();
    drawUnderCupLabels(ctx, cupCx, drink, language);
    ctx.restore();
    return;
  }

  const recipe = RECIPE_MAP[drink.recipeId];
  const progress = Math.max(0, Math.min(100, drink.progress));
  const hasSparkle = drink.isSignature || drink.isGlowUpgraded;

  // 2. Signature / gift-glow aura behind cup (finished cups no longer get a halo of their own)
  if (hasSparkle) {
    drawSparkleAura(ctx, cupCx, elapsedSec, drink.isSignature);
  }

  // 3. Glass backdrop tint & open cup back rim (so dropping ice/toppings/streams pass inside cup mouth!)
  buildCupInteriorPath(ctx, cupCx);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.48)';
  ctx.fill();
  if (progress < LID_PICKUP_END_PROGRESS) {
    drawOpenCupBackRim(ctx, cupCx);
  }

  // 4. Liquid layers clipped strictly inside interior glass silhouette
  const pourPhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'pour_mix');
  const pourPhysics = resolveActiveCupPourPhysics(drink.recipeId, progress, reusableCupPourPhysics);
  const isPourHittingDrink = drink.phase === 'BREWING' && pourPhysics.isStreamHittingSurface;
  const iceSwayPx = isPourHittingDrink ? CUP_FX.ICE_SWAY_PX : 0;

  ctx.save();
  buildCupInteriorPath(ctx, cupCx);
  ctx.clip();

  const liquidSurfaceY = drawLiquidLayersByRecipe(
    ctx,
    cupCx,
    drink.recipeId,
    progress,
    elapsedSec,
    isPourHittingDrink
  );

  // Milk-swirl clouds when pouring second liquid into two-color drinks (tea+milk, coffee+milk, matcha latte)
  const swirlCloudColor = recipe.layers.topColor ?? recipe.secondaryColor ?? null;
  if (
    swirlCloudColor &&
    pourPhase &&
    (recipe.recipeType === 'milktea_boba' || recipe.recipeType === 'coffee' || recipe.recipeType === 'matcha')
  ) {
    drawMilkSwirlClouds(
      ctx,
      cupCx,
      drink.orderId,
      liquidSurfaceY,
      swirlCloudColor,
      pourPhase.minProgress,
      progress,
      elapsedSec
    );
  }

  // Flavour mix ("matcha dâu"): fruit purée settled at the bottom of the drink
  if (drink.flavorShot) {
    drawFlavorPureeLayer(ctx, cupCx, liquidSurfaceY, FLAVOR_SHOT_MAP[drink.flavorShot].pureeColor, elapsedSec);
  }

  // Depth shading, fresh juice wall slices/pulp/foam, and lit surface (all clipped cleanly inside glass walls)
  drawLiquidDepthAndSurface(ctx, cupCx, liquidSurfaceY);
  if (recipe.decorStyle) {
    drawJuiceInsideDecor(ctx, cupCx, liquidSurfaceY, recipe.decorStyle, progress, elapsedSec);
  }
  ctx.restore();

  // 5. Dropping & interior contents (ice, sinking pearls/jellies, sugar coat, foam):
  // visible above rim while falling from scoopAnchor, and tightly clipped inside cup walls below CUP_TOP_Y
  ctx.save();
  buildCupInnerDropClipPath(ctx, cupCx, CUP_TOP_Y - CUP_DROP_CLIP_CEILING_PX, 1.5);
  ctx.clip();

  const isShakerOrder = drinkUsesShaker(drink);
  const [basePearlStart, basePearlEnd] = resolvePearlScoopWindow(drink.recipeId);
  const hasBuiltInBoba = Boolean(recipe.hasBoba) && !drink.noBuiltInPearls;
  const isToppingForgotten = drink.mishap?.kind === 'forgot_topping' && isMishapHolding(drink);
  const effectiveToppings = isToppingForgotten ? [] : drink.toppings;
  const cupPearls = resolveCupPearls(hasBuiltInBoba, effectiveToppings);
  const cupJellies = resolveCupSinkingJellies(effectiveToppings);
  const allOrderedBottomToppings = resolveCupBottomToppings(hasBuiltInBoba, drink.toppings);
  const activeBottomToppings = [...cupPearls, ...cupJellies];
  const reserveBottomForToppings = allOrderedBottomToppings.length > 0;
  const hasLiquidYet = liquidSurfaceY < CUP_BOTTOM_Y - 2.5;

  // Keep ice cubes dropping from scoopAnchor & floating buoyantly with liquidSurfaceY
  drawIceDropAndFloatingCubes(
    ctx,
    cupCx,
    drink.orderId,
    drink.recipeId,
    drink.iceLevel,
    progress,
    liquidSurfaceY,
    reserveBottomForToppings,
    elapsedSec,
    iceSwayPx,
    isShakerOrder
  );

  // Sinking bottom toppings (black/white/golden pearls & pudding/coffee jellies)
  if (activeBottomToppings.length > 0) {
    drawBottomSinkingToppings(
      ctx,
      cupCx,
      drink.recipeId,
      progress,
      basePearlStart,
      basePearlEnd,
      liquidSurfaceY,
      elapsedSec,
      hasLiquidYet,
      cupPearls,
      cupJellies,
      isPourHittingDrink,
      isShakerOrder,
      drink.iceLevel !== 'NONE',
      drink.phase === 'SHOWCASE'
    );
  }

  // Brown-sugar coat sits on the cup wall, so it reads in front of the milk and pearls
  if (recipe.hasTigerStripe) {
    drawBrownSugarWallCoat(
      ctx,
      cupCx,
      clamp01((progress - BROWN_SUGAR_COAT_START_PROGRESS) / (BROWN_SUGAR_COAT_END_PROGRESS - BROWN_SUGAR_COAT_START_PROGRESS))
    );
  }

  // Fridge creams (scoop / pour / swirl) land only after the barista brings the container back (>= 75%);
  // other foams (matcha) and the gifted Cream Swirl topping keep the classic 78% start.
  const creamSpec = getRecipeCreamSpec(recipe.id);
  const creamStartProgress = creamSpec ? CREAM_APPLY_START_PROGRESS : 78;
  const creamEndProgress = creamSpec ? resolveCreamApplyEndProgress(recipe.id) : 84;
  const creamSpan = Math.max(4, creamEndProgress - creamStartProgress);
  const usePlushCream = creamSpec?.style === 'swirl';
  const creamGrow = creamSpec
    ? resolveCreamGrowRatio(recipe.id, progress)
    : clamp01((progress - creamStartProgress) / creamSpan);

  if (!usePlushCream && progress >= creamStartProgress) {
    const foamGrow = creamGrow;
    if (creamSpec?.style === 'scoop') {
      if (foamGrow > 0) drawSaltedCoffeeCreamCap(ctx, cupCx, liquidSurfaceY, foamGrow);
    } else if (recipe.hasCreamCap) {
      drawInnerFoamLayer(
        ctx,
        cupCx,
        liquidSurfaceY,
        recipe.layers.foamColor ?? recipe.secondaryColor,
        foamGrow
      );
    } else if (recipe.recipeType === 'matcha') {
      drawInnerFoamLayer(
        ctx,
        cupCx,
        liquidSurfaceY,
        recipe.layers.foamColor ?? recipe.secondaryColor,
        foamGrow
      );
      drawMatchaDustingOnFoam(ctx, cupCx, liquidSurfaceY - 3, foamGrow);
    }
  }

  // Floating white lychee pulp pieces land only after the barista finishes fetching & decorates the poured cup
  const garnishLandProgress =
    recipe.id === 'strawberry_milk_tea' || recipe.id === 'lychee_tea'
      ? FRIDGE_GARNISH_LAND_PROGRESS
      : FRUIT_GARNISH_LAND_PROGRESS;
  if (recipe.fruitType === 'lychee' && progress >= garnishLandProgress) {
    const floatBob = Math.sin(elapsedSec * 3.2) * 0.9;
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    for (const [lx, ly] of [
      [cupCx - 7, liquidSurfaceY + 4 + floatBob],
      [cupCx + 6, liquidSurfaceY + 5 - floatBob],
    ]) {
      ctx.beginPath();
      ctx.arc(lx, ly, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF9';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx - 1.1, ly - 1.0, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FDE4EC';
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();

  // 6. Plush cream cheese / piped whipped cream rising smoothly to fill dome lid (strictly after main pour!)
  if (usePlushCream && progress >= creamStartProgress) {
    drawCreamSwirl(
      ctx,
      cupCx,
      Math.max(CUP_TOP_Y + 4, liquidSurfaceY + 2),
      recipe.accentColor,
      creamGrow,
      recipe.recipeType === 'milktea_boba'
    );
  }

  // 6b. Floating flan (bánh flan) drops gently from tilted flan cup onto exact liquidSurfaceY (84–87.5%) before the lid.
  const hasTopFlan = drink.toppings.includes('egg_pudding');
  const isNoelTopForgotten = drink.mishap?.kind === 'forgot_topping' && isMishapHolding(drink);
  // Noel theme: cups with toppings get a whipped cream cap + festive sprinkles (on the recipe's own cream if any)
  if (isNoelDecor && drink.toppings.length > 0 && progress >= TOP_TOPPING_LAND_PROGRESS && !isNoelTopForgotten) {
    const noelAlpha = drink.phase === 'SHOWCASE' ? 1 : clamp01((progress - TOP_TOPPING_LAND_PROGRESS) / TOP_TOPPING_FADE_PROGRESS);
    const noelCreamLift = usePlushCream
      ? TOP_TOPPING_CREAM_REST_PX * (CREAM_SWIRL_MIN_SCALE + (1 - CREAM_SWIRL_MIN_SCALE) * creamGrow)
      : 0;
    const noelSurfaceY = Math.max(CUP_TOP_Y + 5, liquidSurfaceY + 1) - noelCreamLift;
    drawNoelToppingCream(ctx, cupCx, noelSurfaceY, cupHalfWidthAt(noelSurfaceY), noelAlpha, !usePlushCream);
  }
  if (hasTopFlan && !isNoelTopForgotten && (drink.phase === 'SHOWCASE' || progress >= TOP_TOPPING_SCOOP_START_PROGRESS)) {
    const creamLift = usePlushCream ? TOP_TOPPING_CREAM_REST_PX * (CREAM_SWIRL_MIN_SCALE + (1 - CREAM_SWIRL_MIN_SCALE) * creamGrow) : 0;
    const topBaseY = Math.max(CUP_TOP_Y + 5, liquidSurfaceY + 3) - creamLift;
    drawFloatingTopFlan(ctx, cupCx, topBaseY, progress, drink.phase === 'SHOWCASE', elapsedSec);
  }

  // 7. Fresh fruit garnish (or juice-specific rim & dome-safe top decor)
  if (recipe.decorStyle?.rimStyle && recipe.decorStyle.rimStyle !== 'none' && progress >= 75) {
    drawJuiceRimDecor(ctx, cupCx, recipe.decorStyle.rimStyle);
  }
  const showFruitGarnish = Boolean(recipe.hasFruitGarnish);
  if (showFruitGarnish && progress >= garnishLandProgress) {
    if (recipe.decorStyle?.topGarnish) {
      drawJuiceTopGarnish(ctx, cupCx, recipe.decorStyle.topGarnish);
    } else {
      drawFruitGarnish(ctx, cupCx, recipe.fruitType, recipe.accentColor);
    }
  }

  // 7b. Customer name sticker slapped onto the cup body (under glass reflections)

  // 8. Glass vertical specular reflections + condensation
  drawGlassSheen(ctx, cupCx);
  const isColdCup = !isHotDrinkOrder(drink);
  if (isColdCup) {
    const iceEndProgress = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'add_ice')?.maxProgress ?? 56;
    drawCupCondensation(ctx, cupCx, drink.orderId, progress, iceEndProgress, drink.iceLevel !== 'NONE', elapsedSec);
  }

  // 9. Crisp rounded cup outline: OPEN mouth until lid is carried over (>= LID_PICKUP_END_PROGRESS), then dome lid seals!
  buildCupInteriorPath(ctx, cupCx);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  const isHotOrder = isHotDrinkOrder(drink);
  // Warm aromatic steam wisps for hot drinks (stays visible after sealing) or while hot coffee/cacao is in the
  // cup; cà phê sữa gets its ice at the end, so its steam stops when the ice goes in
  const phases = RECIPE_BREW_PHASES[drink.recipeId];
  const steamStart = phases.find((p) => p.action === 'pour_mix')?.minProgress ?? 56;
  const steamEnd = recipe.milkFirstWhisk
    ? (phases.find((p) => p.action === 'add_ice')?.minProgress ?? LID_PICKUP_END_PROGRESS)
    : LID_PICKUP_END_PROGRESS;
  if (
    (isHotOrder && progress >= steamStart) ||
    (recipe.hasSteam && progress >= steamStart && progress < steamEnd)
  ) {
    drawRisingSteamWisps(ctx, cupCx, CUP_TOP_Y - (isHotOrder ? 10 : 2), elapsedSec);
  }

  if (progress >= LID_PICKUP_END_PROGRESS) {
    const lidDrop = clamp01(
      (progress - LID_PICKUP_END_PROGRESS) /
        (LID_SNAP_MOMENT_PROGRESS - LID_PICKUP_END_PROGRESS)
    );
    const easeDrop = lidDrop * lidDrop * (3 - 2 * lidDrop);
    drawDomeSealingLid(ctx, cupCx, easeDrop);
    // Crisp radial snap ring & sparkle burst right as dome lid clicks flush onto rim (93.5..97.5%)
    if (progress >= LID_SNAP_MOMENT_PROGRESS && progress < LID_SNAP_END_PROGRESS + 2) {
      const snapT = clamp01(
        (progress - LID_SNAP_MOMENT_PROGRESS) /
          (LID_SNAP_END_PROGRESS + 2 - LID_SNAP_MOMENT_PROGRESS)
      );
      drawLidSnapGleam(ctx, cupCx, CUP_TOP_Y, snapT);
    }

    // 9b. Clean Takeaway Straw inserted strictly after lid seal & barista carry handoff (avoids double straw)
    if (!isHotOrder && (drink.phase === 'SHOWCASE' || progress >= STRAW_INSERT_START_PROGRESS)) {
      const strawT =
        drink.phase === 'SHOWCASE'
          ? 1
          : clamp01(
              (progress - STRAW_INSERT_START_PROGRESS) /
                (STRAW_INSERT_END_PROGRESS - STRAW_INSERT_START_PROGRESS)
            );
      if (strawT >= STRAW_HANDOFF_FRACTION) {
        const insertT = clamp01(
          (strawT - STRAW_HANDOFF_FRACTION) / (1 - STRAW_HANDOFF_FRACTION)
        );
        if (isNoelDecor) {
          drawNoelCandyCaneStraw(ctx, cupCx, CUP_TOP_Y, resolveStrawSpringOffsetY(insertT));
        } else {
          drawTakeawayStraw(ctx, cupCx, CUP_TOP_Y, insertT, recipe.accentColor);
        }
      }
    }
  } else {
    drawOpenCupFrontRim(ctx, cupCx);
    drawRimLight(ctx, cupCx);
  }

  // 10. Diagonal completion shine sweep across cup + lid (94..100%) and showcase sparkles
  if (progress >= 94) {
    drawCupAndLidShineSweep(ctx, cupCx, clamp01((progress - 94) / 6));
  }
  if (drink.phase === 'SHOWCASE' && !hideProgressPill) {
    drawRecipeShowcaseAura(
      ctx,
      cupCx,
      recipe.recipeType,
      Boolean(drink.isHot),
      Boolean(drink.isSignature),
      elapsedSec
    );
    drawShowcaseSparkles(ctx, cupCx, elapsedSec);
  }

  // Restore cup handover transform so progress pill remains cleanly anchored above waiting guests
  ctx.restore();

  // 11. Labels under the coaster: "done" pill, VIP tag, mishap tag (anchored, not moving with the cup handover)
  if (!hideProgressPill) {
    drawUnderCupLabels(ctx, cupCx, drink, language);
  }

  ctx.restore();
}
