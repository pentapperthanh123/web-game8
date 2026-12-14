import { FROG_MASCOT, SHAKER_MACHINE_MOTION, STAGE_METRICS } from '@shared/config';
import { RECIPE_MAP } from '@shared/recipes';
import { getDrinkBarTheme } from '@shared/themes';
import type { Language } from '@shared/types';
import { drawFrogMascot } from './drawFrogMascot';
import { isFrogMascotEnabled, resolveFrogMascotMode } from './frogMascotState';
import { drawThemeSurfaceCap } from './themeDecorRegistry';
import { drawBarBackdrop, resolveCurrentWeatherKind } from './scene/sceneBackdrop';
import { drawCounterBulletin, drawCustomerFloorMat } from './scene/sceneBulletinAndFloor';
import {
  BAR_STATION_COORDS,
  createOffscreenLayer,
  ESPRESSO_MACHINE_H,
  ESPRESSO_MACHINE_W,
  ESPRESSO_MACHINE_X,
  IDLE_EQUIPMENT_STATE,
  MANEKI_NEKO_ANCHOR,
  resolveNormalizedLookDelta,
  resolveShakerMachinePhase,
  resolveSyrupPumpHandY,
  roundedRectPath,
  sceneCacheRuntime,
  SHAKER_MACHINE_BASE_Y,
  SHAKER_MACHINE_LEFT_COL_X,
  SHAKER_MACHINE_LEFT_LIQUID,
  SYRUP_BOTTLE_POSITIONS,
  type BarEquipmentState,
  type SyrupBottlePosition,
} from './scene/sceneConstants';
import { drawCounterEspressoMachine, drawManekiNeko } from './scene/sceneEspressoAndNeko';
import {
  drawCounterBrownSugarBottle,
  drawCounterJuicerMachine,
  drawCreamContainer,
  drawFlanCup,
  resolveFridgeCreamSlot,
  resolveFridgeFruitSlot,
} from './scene/sceneJuicerAndFridge';
import { drawVipLeaderboard } from './scene/sceneLeaderboard';
import {
  drawClampedShaker,
  drawCounterIceBin,
  drawCounterToppingTray,
  drawCupAndLidStacks,
  drawDoubleShakerMachine,
  drawFrotherStandAndPlant,
  drawSugarJarAndButton,
  renderCounterStructure,
  renderRestingCounterProps,
  resolveToppingTraySlot,
} from './scene/sceneShelvesAndProps';

export {
  BAR_STATION_COORDS,
  drawBarBackdrop,
  drawCreamContainer,
  drawFlanCup,
  drawVipLeaderboard,
  MANEKI_NEKO_ANCHOR,
  resolveCurrentWeatherKind,
  resolveFridgeCreamSlot,
  resolveFridgeFruitSlot,
  resolveShakerMachinePhase,
  resolveSyrupPumpHandY,
  resolveToppingTraySlot,
  roundedRectPath,
  SYRUP_BOTTLE_POSITIONS,
  type BarEquipmentState,
  type SyrupBottlePosition,
};

const { COUNTER_TOP_Y } = STAGE_METRICS;

export function drawBarCounter(
  ctx: CanvasRenderingContext2D,
  elapsedSec = 0,
  equip: BarEquipmentState = IDLE_EQUIPMENT_STATE,
  language: Language = 'VI',
  ordersPaused = false
): void {
  const theme = getDrinkBarTheme(equip.themeId);
  if (sceneCacheRuntime.counterThemeId !== theme.id) {
    delete sceneCacheRuntime.counterStructureByLang.VI;
    delete sceneCacheRuntime.counterStructureByLang.EN;
    sceneCacheRuntime.counterThemeId = theme.id;
  }
  if (sceneCacheRuntime.counterPropsThemeId !== theme.id) {
    sceneCacheRuntime.restingCounterPropsCanvas = null;
    sceneCacheRuntime.counterPropsThemeId = theme.id;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let structureCanvas = sceneCacheRuntime.counterStructureByLang[language];
  if (!structureCanvas) {
    const off = createOffscreenLayer();
    const offCtx = off?.getContext('2d');
    if (off && offCtx) {
      renderCounterStructure(offCtx, language, false, theme);
      sceneCacheRuntime.counterStructureByLang[language] = off;
      structureCanvas = off;
    }
  }

  if (structureCanvas) {
    ctx.drawImage(structureCanvas, 0, 0);
  } else {
    renderCounterStructure(ctx, language, ordersPaused, theme);
  }
  drawCounterBulletin(
    ctx,
    language,
    ordersPaused,
    elapsedSec,
    theme,
    equip.activeMenuCategory,
    equip.activeBulletinPair
  );

  // 3. Full-width Balanced Countertop Equipment (zero overlap with center cup/badge x=318..402)
  const counterRecipe = equip.activeRecipeId ? RECIPE_MAP[equip.activeRecipeId] : null;
  const isShakingMilkTea = equip.isShakerRunning;
  const isExtractingCoffee =
    counterRecipe?.recipeType === 'coffee' &&
    !equip.isPickingCup &&
    !equip.isPressingSugarButton &&
    (counterRecipe.id === 'coconut_coffee'
      ? equip.activeAction === 'add_ice'
      : equip.activeAction === 'dispense');
  const isJuicerActive =
    equip.isJuicerRunning ||
    (counterRecipe?.recipeType === 'juice_smoothie' && equip.activeAction === 'dispense') ||
    equip.blenderFillRatio > 0;

  // An Admin frog test runs the shaker machine too, so frog and bottle shake together
  const frogTestMode = isFrogMascotEnabled() ? equip.frogTestMode : null;
  // The cheer test only moves the frog (it lets go of the shakers)
  const isShakerMoving = isShakingMilkTea || (frogTestMode !== null && frogTestMode !== 'CHEER');
  const isShakerBoost = equip.isFastBoost || frogTestMode === 'FRANTIC';

  const isCounterPropsAtRest =
    !isShakerMoving &&
    !equip.isShakerDetached &&
    !equip.isShakerLidOff &&
    equip.shakerFillRatio === 0 &&
    !equip.isPressingSugarButton &&
    !equip.isHoldingBrownSugarBottle &&
    !equip.isScoopingBoba &&
    !equip.isScoopingIce &&
    !isJuicerActive &&
    !equip.isPickingCup &&
    !equip.isPickingLid &&
    !isExtractingCoffee &&
    !equip.isUsingFrother;

  if (isCounterPropsAtRest) {
    if (!sceneCacheRuntime.restingCounterPropsCanvas) {
      const off = createOffscreenLayer();
      const offCtx = off?.getContext('2d');
      if (off && offCtx) {
        renderRestingCounterProps(offCtx, theme.slots.surfaceCap);
        sceneCacheRuntime.restingCounterPropsCanvas = off;
      }
    }
    if (sceneCacheRuntime.restingCounterPropsCanvas) {
      ctx.drawImage(sceneCacheRuntime.restingCounterPropsCanvas, 0, 0);
    } else {
      renderRestingCounterProps(ctx, theme.slots.surfaceCap);
    }
  } else {
    const shakerLiquidColor = counterRecipe
      ? (counterRecipe.layers.prepLiquidColor ?? counterRecipe.baseColor)
      : '#D89E68';
    const shakerFoamColor = counterRecipe?.layers.prepFoamColor;

    drawDoubleShakerMachine(
      ctx,
      12,
      COUNTER_TOP_Y + 14,
      isShakerMoving,
      equip.isShakerDetached,
      equip.shakerFillRatio,
      shakerLiquidColor,
      isShakerBoost,
      elapsedSec,
      equip.isShakerLidOff,
      shakerFoamColor
    );
    drawSugarJarAndButton(ctx, 108, COUNTER_TOP_Y + 16, equip.isPressingSugarButton, elapsedSec);
    drawCounterBrownSugarBottle(ctx, 148, COUNTER_TOP_Y + 16, equip.isHoldingBrownSugarBottle);
    drawCounterToppingTray(ctx, COUNTER_TOP_Y + 16, equip.activeTrayTopping);
    drawCounterIceBin(ctx, 219, COUNTER_TOP_Y + 16, equip.isScoopingIce);
    drawCounterJuicerMachine(
      ctx,
      268,
      COUNTER_TOP_Y + 16,
      counterRecipe,
      equip.activeAction,
      equip.stepProgress,
      equip.isPickingCup,
      equip.isPressingSugarButton,
      equip.isOpeningFridge,
      equip.isBlenderDetached,
      equip.blenderFillRatio,
      equip.isJuicerRunning,
      equip.isFastBoost,
      elapsedSec
    );
    drawCupAndLidStacks(ctx, 486, COUNTER_TOP_Y + 16, equip.isPickingCup, equip.isPickingLid);
    drawCounterEspressoMachine(
      ctx,
      ESPRESSO_MACHINE_X,
      COUNTER_TOP_Y + 16,
      isExtractingCoffee,
      equip.stepProgress,
      elapsedSec
    );
    drawThemeSurfaceCap(ctx, theme.slots.surfaceCap, ESPRESSO_MACHINE_X, COUNTER_TOP_Y + 16 - ESPRESSO_MACHINE_H, ESPRESSO_MACHINE_W, 8.5);
    drawFrotherStandAndPlant(ctx, 646, COUNTER_TOP_Y + 16, equip.isUsingFrother);
  }

  if (isFrogMascotEnabled()) {
    const isShakerInClamp = isShakerMoving && !equip.isShakerDetached;
    const frogMode = resolveFrogMascotMode(
      frogTestMode,
      isShakerInClamp,
      equip.isFastBoost || equip.isMishapActive,
      equip.frogCheer !== null
    );
    const shakePhase = resolveShakerMachinePhase(isShakerBoost, elapsedSec);
    const shakerDy = isShakerInClamp ? Math.sin(shakePhase) * SHAKER_MACHINE_MOTION.AMP_PX : 0;
    // The frog holds the machine's left shaker too (white, empty): it fills the left column and shakes along
    drawClampedShaker(
      ctx,
      SHAKER_MACHINE_LEFT_COL_X,
      SHAKER_MACHINE_BASE_Y,
      isShakerInClamp,
      isShakerBoost,
      SHAKER_MACHINE_LEFT_LIQUID,
      0,
      elapsedSec
    );
    const frogLook = resolveNormalizedLookDelta(
      FROG_MASCOT.SEAT_X,
      FROG_MASCOT.SEAT_BASE_Y - 46,
      equip.gazeTargetX,
      equip.gazeTargetY,
      1.8,
      1.2
    );
    drawFrogMascot(
      ctx,
      FROG_MASCOT.SEAT_X,
      FROG_MASCOT.SEAT_BASE_Y,
      frogMode,
      elapsedSec,
      shakerDy,
      shakePhase,
      equip.frogCheer,
      equip.frogCupidHit,
      theme.slots.characterHat,
      theme.slots.characterNeck,
      equip.areMascotShadesOn,
      equip.ownerTier,
      frogLook.dx,
      frogLook.dy,
      equip.isFrogHighFiving,
      equip.isPowerFlicker
    );
  }

  const manekiLook = resolveNormalizedLookDelta(
    MANEKI_NEKO_ANCHOR.X,
    MANEKI_NEKO_ANCHOR.BASE_Y - 32,
    equip.gazeTargetX,
    equip.gazeTargetY,
    1.6,
    1.1
  );
  drawManekiNeko(
    ctx,
    MANEKI_NEKO_ANCHOR.X,
    MANEKI_NEKO_ANCHOR.BASE_Y,
    elapsedSec,
    equip.manekiExcitedProgress,
    equip.danceStyle,
    equip.danceBeatPulse,
    equip.danceBeatPhase,
    equip.catCupidHitT,
    theme.slots.characterHat,
    theme.slots.characterNeck,
    equip.areMascotShadesOn,
    equip.ownerTier,
    manekiLook.dx,
    manekiLook.dy,
    equip.isPowerFlicker
  );

  // 4. Cozy pastel floor welcome mat beneath waiting customer lanes
  drawCustomerFloorMat(ctx, equip.hasQueuedGuests, theme);

  ctx.restore();
}
