import { DRINK_BAR_PALETTE, GAMEPLAY_LIMITS, STAGE_METRICS } from '@shared/config';
import { CREAM_INGREDIENTS, getRecipeCreamSpec } from '@shared/ingredients';
import { drinkUsesShaker, isHotDrinkOrder, RECIPE_BREW_PHASES, RECIPE_MAP } from '@shared/recipes';
import { TOP_LAYER_TOPPINGS, TOPPING_SWATCH } from '@shared/toppings';
import type {
  ActiveDrink,
  BartenderMood,
  BartenderSpeech,
  DanceStyle,
  GiftTier,
  IdleBaristaPhase,
  MishapKind,
  RushBanterKind,
  ToppingId,
} from '@shared/types';
import { computeExpressionMotion, NEUTRAL_BARISTA_FX, type BaristaFxFrame } from './baristaExpression';
import { drawExtraIdlePhasePropsAndArms, drawExtraMishapArmsAndProps } from './bartenderExtraAnimations';
import {
  clamp01,
  computeLiquidFillSnapshot,
  CREAM_POUR_END_PROGRESS,
  CUP1_CX,
  CUP_DROP_ANCHORS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  drawGraduatedMeasuringCup,
  drawPourLiquidEffect,
  fillScoopArcPointOut,
  fillScoopMotionOut,
  isMilkFirstCoffeeGrabSubstep,
  LID_PICKUP_END_PROGRESS,
  LID_SNAP_END_PROGRESS,
  LID_SNAP_MOMENT_PROGRESS,
  MATCHA_MILK_SPLIT_RATIO,
  MATCHA_SWAP_END_RATIO,
  resolveActiveCupPourPhysics,
  resolveCreamApplyEndProgress,
  resolvePearlScoopWindow,
  SCOOP_TIMING,
  SODA_SWAP_END_RATIO,
  SODA_SYRUP_SPLIT_RATIO,
  TOP_TOPPING_SCOOP_END_PROGRESS,
  TOP_TOPPING_SCOOP_START_PROGRESS,
} from './brewEffects';
import type { DanceMotion } from './danceChoreography';
import { getDanceModule } from '../features/dances';
import { BAR_STATION_COORDS, drawFlanCup, resolveToppingTraySlot, roundedRectPath } from './drawBarScene';
import { FRIDGE_FLAN_SLOT } from './scene/sceneJuicerAndFridge';
import { computeShowcaseSlideFactor, SHOWCASE_HANDOFF_MS } from './drawDrinkCup';
import type { IdleFrame } from './idleDirector';
import { resolveLegacyArmPaint } from './riggedBarista';
import {
  beginArmGlideFrame,
  drawCartoonArm,
  drawChibiRestArms,
  drawHandCircle,
  drawLooseIceCube,
  drawSynchronizedTikTokDanceArms,
  drawTikTokDanceMusicNotesAndSparkles,
  drawToppingSpoon,
  EXTRA_ARM_KIT,
  resolveScoopPath,
  reusableScoop,
  setDanceShoutTexts,
} from './barista/baristaArmRigAndDance';
import { drawBartenderBody } from './barista/baristaBodyRenderer';
import {
  applyDanceBodyLean,
  computeCharacterBob,
  computeDanceMotion,
  computeRushMoodMotion,
  resetDanceJointTransition,
  resolveActivePourColor,
  resolveActivePourVessel,
  resolveBrewAction,
  resolveTargetBaristaX,
  stepDanceKinematics,
} from './barista/baristaDanceMotion';
import { baristaGreetingRuntime, emitGreetingParticles } from './barista/baristaFaceAndDream';
import {
  BARISTA_CENTER_X,
  BARISTA_DOZE_NOSE_Y,
  BARISTA_HEAD_Y,
  BARISTA_TORSO_Y,
  CHIBI_REST_ARMS,
  computeIdlePoseSnapshot,
  isBobaScoopSubstep,
  isBrownSugarCoatSubstep,
  isCacaoGrabSubstep,
  isCacaoReturnSubstep,
  isCacaoScoopSubstep,
  isCacaoShelfSubstep,
  isCupPickupSubstep,
  isFridgeGrabSubstep,
  isHoldingOatsideSubstep,
  isHoldingSodaBottleSubstep,
  isLidPickupSubstep,
  isMatchaGrabSubstep,
  isMatchaReturnSubstep,
  isMatchaScoopSubstep,
  isMatchaShelfSubstep,
  isRiggedDance,
  isShakerDetachedSubstep,
  isShakerLidOffSubstep,
  isShakerLiftSubstep,
  isShakerMachineRunning,
  isStrawInsertSubstep,
  isSugarButtonSubstep,
  isTopToppingScoopSubstep,
  legacyArmPaint,
  resetLegacyArmPaint,
  resolveBottomScoopState,
  resolveBottomToppingsForDrink,
  resolveShakerMachineFillRatio,
  reusableBartenderPourPhysics,
  reusableIdlePose,
  setBaristaOwnerOutfit,
  setBaristaPartyOutfit,
  setBaristaTheme,
  WAKE_UP_DURATION_MS,
} from './barista/baristaOutfitAndSubsteps';
import {
  drawCupPickupAction,
  drawFridgeCreamAction,
  drawLidPickupAction,
  drawPutAwayMilkAndPickVesselAction,
  drawShakerLiftAction,
  drawSodaTwoColorSwapAction,
  drawStep1DispenseAction,
  drawStrawInsertAction,
} from './barista/baristaPourAndDispense';
import {
  drawIceScoopAndCubes,
  drawStep2PrepAction,
} from './barista/baristaPowderAndScoop';
import { drawCelebrationSpeechBanner, drawSpokenSubtitleBanner } from './barista/baristaSpeechAndBanner';

import { CREAM_FRIDGE_STAND_X, resolvePourRatio, resolveSodaPourRatio, resolveStepProgress, reusableBartenderScoopMotion, reusableScoopArcPoint } from './barista/baristaOutfitAndSubsteps';
import { drawBrownSugarWallBrushAction, drawCupSideBottomToppingScoop, drawCupSideIceScoop, drawPlaceFruitGarnishAction } from './barista/baristaPowderAndScoop';
export {
  BARISTA_CENTER_X,
  BARISTA_DOZE_NOSE_Y,
  BARISTA_HEAD_Y,
  drawBartenderBody,
  isBobaScoopSubstep,
  isBrownSugarCoatSubstep,
  isCacaoGrabSubstep,
  isCacaoReturnSubstep,
  isCacaoScoopSubstep,
  isCacaoShelfSubstep,
  isCupPickupSubstep,
  isFridgeGrabSubstep,
  isHoldingOatsideSubstep,
  isHoldingSodaBottleSubstep,
  isLidPickupSubstep,
  isMatchaGrabSubstep,
  isMatchaReturnSubstep,
  isMatchaScoopSubstep,
  isMatchaShelfSubstep,
  isShakerDetachedSubstep,
  isShakerLidOffSubstep,
  isShakerLiftSubstep,
  isShakerMachineRunning,
  isStrawInsertSubstep,
  isSugarButtonSubstep,
  isTopToppingScoopSubstep,
  resetDanceJointTransition,
  resolveBottomScoopState,
  resolveBottomToppingsForDrink,
  resolveShakerMachineFillRatio,
  resolveTargetBaristaX,
  setBaristaOwnerOutfit,
  setBaristaPartyOutfit,
  setBaristaTheme,
  setDanceShoutTexts,
  stepDanceKinematics,
  WAKE_UP_DURATION_MS,
  type DanceMotion,
};

export function drawBartenderForegroundArmsAndSpeech(
  ctx: CanvasRenderingContext2D,
  activeDrink: ActiveDrink | null,
  speech: BartenderSpeech | null,
  isFastBoost: boolean,
  isWaving: boolean,
  isDancing: boolean,
  danceTier: GiftTier,
  danceStyle: DanceStyle,
  danceStartedAt: number,
  elapsedSec: number,
  baristaPosX = BARISTA_CENTER_X,
  walkVelocity = 0,
  idleFrame: Readonly<IdleFrame> | null = null,
  wakeUpProgress = 0,
  mood: BartenderMood = 'IDLE',
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  beginArmGlideFrame(elapsedSec);

  const effectiveIsDancing = isDancing && wakeUpProgress <= 0;
  const dance = computeDanceMotion(effectiveIsDancing, danceStyle, danceStartedAt, elapsedSec);

  if (dance.isDancing) {
    const danceModule = getDanceModule(dance.style);
    resetLegacyArmPaint();
    // Rigged dancers are drawn in the body pass (behind the counter items); legacy dances add their arms here
    if (!isRiggedDance(danceModule)) {
      ctx.save();
      applyDanceBodyLean(ctx, dance);
      drawSynchronizedTikTokDanceArms(
        ctx,
        BARISTA_CENTER_X + dance.swayX,
        BARISTA_HEAD_Y + dance.bounceY,
        BARISTA_TORSO_Y + dance.bounceY,
        dance
      );
      ctx.restore();
    }
    drawTikTokDanceMusicNotesAndSparkles(ctx, dance, danceModule, danceTier, elapsedSec);

    drawSpeechOrSubtitle(ctx, speech, danceTier, fx);
    ctx.restore();
    return;
  }

  const freq = isFastBoost ? 9.5 : 5.2;
  const isWorking = Boolean(activeDrink && activeDrink.phase === 'BREWING');
  const isCelebrating = isWaving || Boolean(activeDrink && activeDrink.phase === 'SHOWCASE');
  const isTrueIdle = !isWorking && !isCelebrating;
  const idle = isTrueIdle ? idleFrame : null;
  const idlePose = computeIdlePoseSnapshot(idle, elapsedSec);
  const idleBobOffset = idle ? idlePose.bobOffset : 0;

  const walkSpeedNorm = clamp01(Math.abs(walkVelocity) / 42);
  const walkHop = -Math.abs(Math.sin(elapsedSec * 14)) * 4.5 * walkSpeedNorm;
  const wakeUpHop = wakeUpProgress > 0 ? -Math.sin(wakeUpProgress * Math.PI) * 14 : 0;
  const isTiredPose = mood === 'TIRED' && !isCelebrating && wakeUpProgress <= 0;
  const { bobOffset: tiredSlouchBob } = computeRushMoodMotion(
    isTiredPose,
    rushAction,
    elapsedSec
  );
  const fxMotion = computeExpressionMotion(fx, elapsedSec);
  const bob =
    computeCharacterBob(dance, isWorking, elapsedSec, freq) +
    walkHop +
    idleBobOffset +
    wakeUpHop +
    tiredSlouchBob +
    fxMotion.bob;
  const dozeHeadExtraY = idlePose.dozeBlend * 22;
  const armsCx = baristaPosX + fxMotion.dx;
  // Arms over a rigged body wear the skin's sleeve
  resetLegacyArmPaint();
  resolveLegacyArmPaint(legacyArmPaint);

  if (fx.slump > 0 && !isWorking) {
    drawExhaustedLimpArms(ctx, armsCx, BARISTA_TORSO_Y, bob, fx.slump, elapsedSec);
  } else if (fx.flanFetchT >= 0 && activeDrink && isWorking) {
    drawFlanFetchArms(ctx, fx.flanFetchT, armsCx, BARISTA_TORSO_Y, bob, elapsedSec);
  } else if (fx.mishapKind && activeDrink && isWorking) {
    drawMishapArms(ctx, activeDrink, fx.mishapKind, fx.mishapT, armsCx, BARISTA_TORSO_Y, bob, elapsedSec);
  } else {
    drawCentralBaristaArms(
      ctx,
      armsCx,
      BARISTA_HEAD_Y + idleBobOffset + dozeHeadExtraY + tiredSlouchBob,
      BARISTA_TORSO_Y,
      activeDrink,
      bob,
      isFastBoost,
      isWaving,
      // Order storm level 1: hands move faster (visual only)
      freq * fx.handSpeedMul,
      elapsedSec,
      idle,
      wakeUpProgress,
      mood,
      rushAction
    );
  }

  drawSpeechOrSubtitle(ctx, speech, 'SMALL', fx);

  ctx.restore();
}

/** Temporarily hide the word-synced karaoke subtitle banner while speaking. */
const SHOW_SPOKEN_SUBTITLE_BANNER = false;

/** While the barista talks the bubble shows the spoken words (karaoke); otherwise the short speech text. */
function drawSpeechOrSubtitle(
  ctx: CanvasRenderingContext2D,
  speech: BartenderSpeech | null,
  tier: GiftTier,
  fx: Readonly<BaristaFxFrame>
): void {
  if (SHOW_SPOKEN_SUBTITLE_BANNER && fx.subtitle) {
    drawSpokenSubtitleBanner(ctx, fx.subtitle, tier);
    return;
  }
  if (speech && speech.text.trim()) {
    drawCelebrationSpeechBanner(ctx, speech, tier);
  }
}

/** Which top topping is being added right now (flan first, then jellies) and how far through its beat. */
const reusableTopBeat: { topping: ToppingId | null; t: number } = { topping: null, t: 0 };

export function resolveTopScoopBeat(drink: ActiveDrink): Readonly<{ topping: ToppingId | null; t: number }> {
  const flanFirst = drink.toppings.includes('egg_pudding') ? 1 : 0;
  const jellies = TOP_LAYER_TOPPINGS.filter((id) => id !== 'egg_pudding' && drink.toppings.includes(id));
  const cycles = Math.max(1, flanFirst + jellies.length);
  const windowT = clamp01(
    (drink.progress - TOP_TOPPING_SCOOP_START_PROGRESS) / (TOP_TOPPING_SCOOP_END_PROGRESS - TOP_TOPPING_SCOOP_START_PROGRESS)
  );
  const cycle = windowT * cycles;
  const index = Math.min(cycles - 1, Math.floor(cycle));
  reusableTopBeat.topping = index < flanFirst ? 'egg_pudding' : jellies[index - flanFirst] ?? null;
  reusableTopBeat.t = cycle - index;
  return reusableTopBeat;
}

/**
 * Jelly / flan go onto the drink with a spoon from the topping tray: right hand steadies the cup,
 * left hand does one scoop per top-topping kind inside the 84–87.5% window.
 */
function drawTopToppingScoopAction(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number
): void {
  const steady = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, CUP1_CX + CUP_TOP_HALF_W + 2, CUP_TOP_Y + 12, 1);
  drawHandCircle(ctx, steady.x, steady.y);
  const beat = resolveTopScoopBeat(drink);
  if (beat.topping === 'egg_pudding') {
    fillScoopMotionOut(
      beat.t,
      0,
      1,
      1,
      reusableBartenderScoopMotion
    );
    fillScoopArcPointOut(
      reusableBartenderScoopMotion.carryT,
      CUP1_CX - 34,
      CUP_TOP_Y - 12,
      CUP_DROP_ANCHORS.FLAN_HOVER_X - 10,
      CUP_DROP_ANCHORS.FLAN_HOVER_Y - 6,
      10,
      reusableScoopArcPoint
    );
    const flanHand = drawCartoonArm(
      ctx,
      leftShoulderX,
      leftShoulderY,
      reusableScoopArcPoint.x,
      reusableScoopArcPoint.y,
      -1
    );
    const tiltRad = Math.PI * 0.92 * reusableBartenderScoopMotion.tipFactor;
    const isCupEmptied = beat.t >= SCOOP_TIMING.RELEASE_T;
    drawFlanCup(ctx, flanHand.x + 10, flanHand.y + 6, tiltRad, HELD_FLAN_SCALE, isCupEmptied);
    drawHandCircle(ctx, flanHand.x, flanHand.y);
    return;
  }
  const dollop = TOPPING_SWATCH[beat.topping ?? 'pudding_jelly'].fill;
  const bin = resolveToppingTraySlot(beat.topping ?? 'pudding_jelly');
  resolveScoopPath(beat.t, bin.x, bin.y, CUP1_CX + 4, CUP_TOP_Y - 20, reusableScoop);
  const spoonHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, reusableScoop.x + 14, reusableScoop.y - 4, -1);
  drawToppingSpoon(ctx, spoonHand.x, spoonHand.y, reusableScoop.tip, reusableScoop.loaded ? dollop : null);
  drawHandCircle(ctx, spoonHand.x, spoonHand.y);
}


/**
 * Fix-up choreography while a mishap holds the brew (1.2–1.8 s). Every variant ends with the cup still on
 * the coaster and the hands free, so the normal brew steps pick up seamlessly afterwards.
 */
function drawMishapArms(
  ctx: CanvasRenderingContext2D,
  drink: ActiveDrink,
  kind: MishapKind,
  t: number,
  cx: number,
  torsoY: number,
  bob: number,
  elapsedSec: number
): void {
  const leftShoulderX = cx - 36;
  const leftShoulderY = torsoY + 24 + bob;
  const rightShoulderX = cx + 36;
  const rightShoulderY = torsoY + 24 + bob;
  const cupSteadyX = CUP1_CX - CUP_TOP_HALF_W - 2;
  const cupSteadyY = CUP_TOP_Y + 12;
  const counterY = STAGE_METRICS.COUNTER_TOP_Y;

  const cupSteadyRightX = CUP1_CX + CUP_TOP_HALF_W + 2;

  if (
    drawExtraMishapArmsAndProps(
      ctx,
      EXTRA_ARM_KIT,
      kind,
      t,
      cx,
      BARISTA_HEAD_Y + bob,
      torsoY,
      bob,
      elapsedSec
    )
  ) {
    return;
  }

  if (kind === 'forgot_topping' || kind === 'bonus_topping') {
    const steady = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cupSteadyRightX, cupSteadyY, 1);
    drawHandCircle(ctx, steady.x, steady.y);
    const toppingId = kind === 'bonus_topping' ? drink.toppings[drink.toppings.length - 1] : drink.toppings[0];
    const dollop = TOPPING_SWATCH[toppingId ?? 'boba_pearls'].fill;
    const mishapBin = resolveToppingTraySlot(toppingId ?? 'boba_pearls');
    const fromX = mishapBin.x;
    const fromY = mishapBin.y;
    const toX = CUP1_CX + 4;
    const toY = CUP_TOP_Y - 20;

    if (kind === 'forgot_topping' && t < 0.3) {
      // Froze mid-handover: hand hovering by the cup, then the "!" realization
      const frozen = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, CUP1_CX - 34, CUP_TOP_Y - 8, -1);
      drawHandCircle(ctx, frozen.x, frozen.y);
      return;
    }
    if (kind === 'bonus_topping' && t >= 0.65) {
      // Sheepish head scratch after the accidental extra scoop
      const scratch = Math.sin(elapsedSec * 16) * 3;
      const scratchHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 30 + scratch, BARISTA_HEAD_Y - 14 + bob, -1);
      drawHandCircle(ctx, scratchHand.x, scratchHand.y);
      return;
    }
    // forgot: two make-up scoops in 0.3..1; bonus: one scoop in 0..0.65
    const scoopT = kind === 'forgot_topping' ? ((t - 0.3) / 0.7) * 2 : t / 0.65;
    resolveScoopPath(scoopT - Math.floor(Math.min(scoopT, 1.9999)), fromX, fromY, toX, toY, reusableScoop);
    const spoonHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, reusableScoop.x + 14, reusableScoop.y - 4, -1);
    drawToppingSpoon(ctx, spoonHand.x, spoonHand.y, reusableScoop.tip, reusableScoop.loaded ? dollop : null);
    drawHandCircle(ctx, spoonHand.x, spoonHand.y);
    return;
  }

  if (kind === 'wrong_ice') {
    const steady = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cupSteadyRightX, cupSteadyY, 1);
    drawHandCircle(ctx, steady.x, steady.y);
    if (t < 0.25) {
      // Autopilot: scoop of ice into the no-ice cup
      resolveScoopPath(t / 0.25, BAR_STATION_COORDS.ICE_BIN_X + 8, counterY - 22, CUP_DROP_ANCHORS.ICE_HOVER_X, CUP_DROP_ANCHORS.ICE_HOVER_Y, reusableScoop);
      const iceHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, reusableScoop.x, reusableScoop.y, -1);
      drawIceScoopAndCubes(ctx, iceHand.x, iceHand.y, 1, reusableScoop.loaded, reusableScoop.tip);
      return;
    }
    if (t < 0.5) {
      // Freeze over the cup: "oh no, no ice!"
      const freezeHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, CUP_DROP_ANCHORS.ICE_HOVER_X - 8, CUP_DROP_ANCHORS.ICE_HOVER_Y, -1);
      drawIceScoopAndCubes(ctx, freezeHand.x, freezeHand.y, 1, false, 0);
      return;
    }
    // Fish the cubes back out with a spoon (two passes) and drop them back into the ice bin
    const fishT = ((t - 0.5) / 0.5) * 2;
    const cycle = fishT - Math.floor(Math.min(fishT, 1.9999));
    resolveScoopPath(1 - cycle, BAR_STATION_COORDS.ICE_BIN_X + 8, counterY - 22, CUP1_CX + 2, CUP_TOP_Y - 4, reusableScoop);
    const fishHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, reusableScoop.x + 14, reusableScoop.y - 4, -1);
    drawToppingSpoon(ctx, fishHand.x, fishHand.y, 0, null);
    if (cycle > 0.15 && cycle < 0.7) {
      drawLooseIceCube(ctx, fishHand.x - 17, fishHand.y - 3, cycle * 2);
    }
    drawHandCircle(ctx, fishHand.x, fishHand.y);
    return;
  }

  if (kind === 'too_much_sugar') {
    // Button stuck: sugar gushes out in a thick burst while both hands fight it
    const jugX = BAR_STATION_COORDS.SUGAR_BTN_X + 26;
    const jugBottomY = counterY + 12;
    drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, '#FFF8EE', 0.35 + t * 0.4);
    const holdJug = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, jugX + 14, jugBottomY - 16, 1);
    drawHandCircle(ctx, holdJug.x, holdJug.y);
    const jam = Math.sin(elapsedSec * 30) * 2.5;
    const btnHand = drawCartoonArm(
      ctx,
      leftShoulderX,
      leftShoulderY,
      BAR_STATION_COORDS.SUGAR_BTN_X + jam,
      BAR_STATION_COORDS.SUGAR_BTN_Y - 8,
      -1
    );
    drawHandCircle(ctx, btnHand.x, btnHand.y);
    // Sugar granule burst
    ctx.save();
    ctx.fillStyle = '#FFFDF9';
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 14; i += 1) {
      const phase = (elapsedSec * 2.2 + i * 0.071) % 1;
      const spread = (i % 7) - 3;
      const gx = jugX - 4 + spread * 3.2 + phase * spread * 4;
      const gy = jugBottomY - 46 + phase * 30 - Math.sin(phase * Math.PI) * 10;
      ctx.beginPath();
      ctx.arc(gx, gy, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'shaker_overflow') {
    const shakerTopX = BAR_STATION_COORDS.SHAKER_X + 24;
    const shakerTopY = counterY - 92;
    const holdShaker = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, 112, counterY - 46, -1);
    drawHandCircle(ctx, holdShaker.x, holdShaker.y);
    // Foam blobs: spray up out of the shaker, then sit on the counter until wiped
    const sprayT = clamp01(t / 0.4);
    const wipeT = clamp01((t - 0.45) / 0.55);
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fillStyle = '#FFFDF9';
    for (let i = 0; i < 6; i += 1) {
      const dir = i % 2 === 0 ? -1 : 1;
      const reach = 10 + i * 6;
      const fx = shakerTopX + dir * reach * sprayT;
      const fy = shakerTopY - Math.sin(sprayT * Math.PI) * (16 + i * 3) + sprayT * (counterY - 6 - shakerTopY);
      const r = (3.6 - i * 0.3) * (1 - wipeT);
      if (r <= 0.3) continue;
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    if (t < 0.45) {
      const startle = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 46, torsoY + 30 + bob, 1);
      drawHandCircle(ctx, startle.x, startle.y);
      return;
    }
    // Quick wipe with the blue cloth
    const sweep = Math.sin(wipeT * Math.PI * 4) * 22;
    const clothHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, shakerTopX + 34 + sweep, counterY + 2, 1);
    roundedRectPath(ctx, clothHand.x - 12, clothHand.y - 4, 24, 12, 4);
    ctx.fillStyle = '#BEE3F8';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    drawHandCircle(ctx, clothHand.x, clothHand.y);
    return;
  }

  // dropped_ice: one cube pops out of the scoop and lands on the counter edge; barista grins it off
  const steady = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cupSteadyX, cupSteadyY, -1);
  drawHandCircle(ctx, steady.x, steady.y);
  const scoopHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, CUP1_CX + 12, CUP_DROP_ANCHORS.ICE_HOVER_Y, 1);
  drawIceScoopAndCubes(ctx, scoopHand.x, scoopHand.y, -1, true, clamp01((t - 0.35) / 0.35));
  const landX = CUP1_CX - 58;
  const landY = counterY - 4;
  const flyT = clamp01(t / 0.3);
  const cubeX = scoopHand.x + (landX - scoopHand.x) * flyT;
  const cubeY = scoopHand.y + (landY - scoopHand.y) * flyT - Math.sin(flyT * Math.PI) * 26;
  drawLooseIceCube(ctx, cubeX, cubeY, flyT * 4);
}

/** Flan trip phases (0..1): walk out, open the fridge & take the flan cup, carry it back. */
/** The flan cup reads larger in the hand than on the fridge shelf. */
const HELD_FLAN_SCALE = 1.8;

const FLAN_TRIP = { ARRIVE_T: 0.3, TAKE_T: 0.48, LEAVE_T: 0.65 } as const;

/** Where the barista stands during the flan trip (fridge, then back to the cup). */
export function resolveFlanFetchStandX(t: number): number {
  return t < FLAN_TRIP.LEAVE_T ? CREAM_FRIDGE_STAND_X : BARISTA_CENTER_X;
}

export function isFlanTripDoorOpen(t: number): boolean {
  return t >= FLAN_TRIP.ARRIVE_T - 0.05 && t < FLAN_TRIP.LEAVE_T;
}

export function isFlanTripCupTaken(t: number): boolean {
  return t >= FLAN_TRIP.TAKE_T;
}

function drawFlanFetchArms(
  ctx: CanvasRenderingContext2D,
  t: number,
  cx: number,
  torsoY: number,
  bob: number,
  elapsedSec: number
): void {
  const leftShoulderX = cx - 36;
  const rightShoulderX = cx + 36;
  const shoulderY = torsoY + 24 + bob;
  if (t < FLAN_TRIP.ARRIVE_T) {
    const swing = Math.sin(elapsedSec * 14) * 6;
    const walkL = drawCartoonArm(ctx, leftShoulderX, shoulderY, leftShoulderX - 8 + swing, shoulderY + 62, -1);
    drawHandCircle(ctx, walkL.x, walkL.y);
    const walkR = drawCartoonArm(ctx, rightShoulderX, shoulderY, rightShoulderX + 8 - swing, shoulderY + 62, 1);
    drawHandCircle(ctx, walkR.x, walkR.y);
    return;
  }
  if (t < FLAN_TRIP.LEAVE_T) {
    const doorHand = drawCartoonArm(
      ctx,
      leftShoulderX,
      shoulderY,
      BAR_STATION_COORDS.FRIDGE_X + 12,
      BAR_STATION_COORDS.FRIDGE_TOP_Y + 112,
      -1
    );
    drawHandCircle(ctx, doorHand.x, doorHand.y);
    const isTaken = isFlanTripCupTaken(t);
    const reachT = isTaken
      ? clamp01((t - FLAN_TRIP.TAKE_T) / (FLAN_TRIP.LEAVE_T - FLAN_TRIP.TAKE_T))
      : clamp01((t - FLAN_TRIP.ARRIVE_T) / (FLAN_TRIP.TAKE_T - FLAN_TRIP.ARRIVE_T));
    const reachX = isTaken ? FRIDGE_FLAN_SLOT.x - 34 * reachT : FRIDGE_FLAN_SLOT.x - 30 + 30 * reachT;
    const reachY = isTaken ? FRIDGE_FLAN_SLOT.y - 8 + 20 * reachT : FRIDGE_FLAN_SLOT.y + 16 - 24 * reachT;
    const grabHand = drawCartoonArm(ctx, rightShoulderX, shoulderY, reachX, reachY, 1);
    if (isTaken) drawFlanCup(ctx, grabHand.x - 11, grabHand.y + 12, 0, HELD_FLAN_SCALE);
    drawHandCircle(ctx, grabHand.x, grabHand.y);
    return;
  }
  // Carry the flan cup back at chest height
  const carryHand = drawCartoonArm(ctx, rightShoulderX, shoulderY, rightShoulderX - 6, shoulderY + 48, 1);
  drawFlanCup(ctx, carryHand.x - 11, carryHand.y + 12, 0, HELD_FLAN_SCALE);
  const support = drawCartoonArm(ctx, leftShoulderX, shoulderY, carryHand.x - 18, carryHand.y + 6, -1);
  drawHandCircle(ctx, support.x, support.y);
  drawHandCircle(ctx, carryHand.x, carryHand.y);
}

/** Post-storm flop: arms dangle down onto the counter while the barista catches their breath. */
function drawExhaustedLimpArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  bob: number,
  slump: number,
  elapsedSec: number
): void {
  const shoulderY = torsoY + 24 + bob;
  const restY = STAGE_METRICS.COUNTER_TOP_Y - 6;
  const sway = Math.sin(elapsedSec * 2.4) * 2;
  const reach = 72 + slump * 30;
  const handL = drawCartoonArm(ctx, cx - 36, shoulderY, cx - 30 + sway, restY, -1, reach);
  drawHandCircle(ctx, handL.x, handL.y);
  const handR = drawCartoonArm(ctx, cx + 36, shoulderY, cx + 30 - sway, restY + 2, 1, reach);
  drawHandCircle(ctx, handR.x, handR.y);
}

function drawTiredFanningArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  bob: number,
  elapsedSec: number
): void {
  const leftShoulderX = cx - 36;
  const leftShoulderY = torsoY + 24 + bob;
  const rightShoulderX = cx + 36;
  const rightShoulderY = torsoY + 24 + bob;

  // Left arm resting wearily on the counter
  const leftEnd = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 42, torsoY + 62 + bob, -1);
  drawHandCircle(ctx, leftEnd.x, leftEnd.y);

  // Right arm rapidly fanning near cheek
  const fanWave = Math.sin(elapsedSec * 12.5) * 9;
  const fanBob = Math.cos(elapsedSec * 12.5) * 4;
  const rightHandX = cx + 44 + fanWave;
  const rightHandY = headY + 18 + fanBob;
  const rightEnd = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightHandX, rightHandY, 1);
  drawHandCircle(ctx, rightEnd.x, rightEnd.y);

  // Subtle pastel breeze arcs next to fanning hand
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 198, 224, 0.78)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rightEnd.x - 10, rightEnd.y - 4, 8, Math.PI * 0.7, Math.PI * 1.3);
  ctx.stroke();
  ctx.restore();
}

function drawRaisePayBeggingArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  bob: number,
  elapsedSec: number
): void {
  const pleadLift = Math.sin(elapsedSec * 7.5) * 6;
  const leftEnd = drawCartoonArm(
    ctx,
    cx - 36,
    torsoY + 24 + bob,
    cx - 28,
    torsoY + 34 + bob + pleadLift,
    -1
  );
  const rightEnd = drawCartoonArm(
    ctx,
    cx + 36,
    torsoY + 24 + bob,
    cx + 28,
    torsoY + 34 + bob + pleadLift,
    1
  );
  drawHandCircle(ctx, leftEnd.x, leftEnd.y);
  drawHandCircle(ctx, rightEnd.x, rightEnd.y);
}

function drawSelfCheerFistPumpArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  bob: number,
  elapsedSec: number
): void {
  const pumpOffset = Math.sin(elapsedSec * 10.5) * 6;
  const leftEnd = drawCartoonArm(
    ctx,
    cx - 36,
    torsoY + 24 + bob,
    cx - 46,
    headY + 22 + bob + pumpOffset,
    -1
  );
  const rightEnd = drawCartoonArm(
    ctx,
    cx + 36,
    torsoY + 24 + bob,
    cx + 46,
    headY + 22 + bob - pumpOffset,
    1
  );
  drawHandCircle(ctx, leftEnd.x, leftEnd.y);
  drawHandCircle(ctx, rightEnd.x, rightEnd.y);
}

function drawRushModeArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  bob: number,
  elapsedSec: number,
  rushAction: RushBanterKind
): void {
  if (rushAction === 'RAISE_PAY') {
    drawRaisePayBeggingArms(ctx, cx, torsoY, bob, elapsedSec);
    return;
  }
  if (rushAction === 'SELF_CHEER') {
    drawSelfCheerFistPumpArms(ctx, cx, headY, torsoY, bob, elapsedSec);
    return;
  }
  drawTiredFanningArms(ctx, cx, headY, torsoY, bob, elapsedSec);
}

function drawCentralBaristaArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  drink: ActiveDrink | null,
  bob: number,
  isFastBoost: boolean,
  isWaving: boolean,
  freq: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null = null,
  wakeUpProgress = 0,
  mood: BartenderMood = 'IDLE',
  rushAction: RushBanterKind = 'RECRUIT'
): void {
  const leftShoulderX = cx - 36;
  const leftShoulderY = torsoY + 24 + bob;
  const rightShoulderX = cx + 36;
  const rightShoulderY = torsoY + 24 + bob;

  if (wakeUpProgress > 0) {
    drawIdleBaristaArms(
      ctx,
      cx,
      headY,
      torsoY,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      elapsedSec,
      idle,
      wakeUpProgress
    );
    return;
  }

  if (mood === 'TIRED' && (!drink || drink.phase !== 'SHOWCASE')) {
    drawRushModeArms(ctx, cx, headY, torsoY, bob, elapsedSec, rushAction);
    return;
  }

  // Direct handover animation at 100% (SHOWCASE): left hand waves goodbye; right hand pushes cup forward then retracts smoothly after customer grabs it
  if (drink && drink.phase === 'SHOWCASE') {
    const slideFactor = computeShowcaseSlideFactor(drink);
    const waveSwing = Math.sin(elapsedSec * 7.5) * 9;
    const leftHandX = cx - 50 + waveSwing;
    const leftHandY = headY + 12;
    const armEnd1 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftHandX, leftHandY, -1);
    drawHandCircle(ctx, armEnd1.x, armEnd1.y);

    const showcaseElapsedMs = Math.max(
      0,
      GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS - drink.showcaseRemainingMs
    );
    const retractT = clamp01((showcaseElapsedMs - SHOWCASE_HANDOFF_MS) / 360);
    const retractEase = retractT * retractT * (3 - 2 * retractT);

    const forwardPushX = CUP1_CX + CUP_TOP_HALF_W + 7;
    const forwardPushY = CUP_TOP_Y + 26 + 28 * slideFactor;
    const restHipX = cx + 38;
    const restHipY = torsoY + 52 + bob;
    const pushX = forwardPushX + (restHipX - forwardPushX) * retractEase;
    const pushY = forwardPushY + (restHipY - forwardPushY) * retractEase;

    const armEnd2 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, pushX, pushY, 1);
    drawHandCircle(ctx, armEnd2.x, armEnd2.y);
    return;
  }

  const action = resolveBrewAction(drink);

  if (!action || !drink) {
    if (isWaving) {
      if (!baristaGreetingRuntime.wasWavingPrevFrame) {
        baristaGreetingRuntime.greetingVariant = Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3;
        emitGreetingParticles(cx, headY, baristaGreetingRuntime.greetingVariant);
      }
      baristaGreetingRuntime.wasWavingPrevFrame = true;

      if (baristaGreetingRuntime.greetingVariant === 1) {
        // Polite café bow: both hands tucked gently in front of apron
        const bowDip = Math.sin(elapsedSec * 4) * 2;
        const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 14, torsoY + 52 + bowDip, -1);
        const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 14, torsoY + 52 + bowDip, 1);
        drawHandCircle(ctx, armL.x, armL.y);
        drawHandCircle(ctx, armR.x, armR.y);
        return;
      }

      if (baristaGreetingRuntime.greetingVariant === 2) {
        // Finger-heart pose: right hand raised near chest/cheek with tiny heart
        const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 34, torsoY + 50 + bob, -1);
        drawHandCircle(ctx, armL.x, armL.y);
        const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 24, headY + 26 + bob, 1);
        drawHandCircle(ctx, armR.x, armR.y);
        return;
      }

      // Variant 0 (energetic wave) & Variant 3 (friendly wink + wave)
      const waveSpeed = baristaGreetingRuntime.greetingVariant === 0 ? 7.2 : 4.8;
      const waveOffset = Math.sin(elapsedSec * waveSpeed) * 11;
      const leftHandX = cx - 48 + waveOffset;
      const leftHandY = headY + 8;
      const armEnd3 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftHandX, leftHandY, -1);
      drawHandCircle(ctx, armEnd3.x, armEnd3.y);

      const rightHandX = cx + 38;
      const rightHandY = torsoY + 52 + bob;
      const armEnd4 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightHandX, rightHandY, 1);
      drawHandCircle(ctx, armEnd4.x, armEnd4.y);
      return;
    }
    baristaGreetingRuntime.wasWavingPrevFrame = false;

    drawIdleBaristaArms(
      ctx,
      cx,
      headY,
      torsoY,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      elapsedSec,
      idle,
      wakeUpProgress
    );
    return;
  }

function drawCounterCleanGleam(
  ctx: CanvasRenderingContext2D,
  gleamX: number,
  gleamY: number,
  phaseElapsed: number
): void {
  const pulse = 0.35 + 0.45 * Math.abs(Math.sin(phaseElapsed * 4.2));
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(gleamX - 7, gleamY + 4);
  ctx.lineTo(gleamX + 3, gleamY - 4);
  ctx.moveTo(gleamX + 3, gleamY + 5);
  ctx.lineTo(gleamX + 10, gleamY - 1);
  ctx.stroke();
  ctx.restore();
}

function drawIdleBaristaArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress = 0
): void {
  // Derive hipY from animated shoulderY so hands always track vertical bob
  const hipY = leftShoulderY + 28;
  const counterSurfaceY = STAGE_METRICS.COUNTER_TOP_Y + 6;

  if (wakeUpProgress > 0) {
    // Startled arms jumping synchronously with body hop
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 40, leftShoulderY + 8, -1);
    drawHandCircle(ctx, handL.x, handL.y);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 40, rightShoulderY + 8, 1);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  const phase = idle?.phase ?? 'WIPE';
  const idlePose = computeIdlePoseSnapshot(idle, elapsedSec);

  if (phase === 'WIPE') {
    const t = idle?.phaseElapsed ?? elapsedSec;
    const sweep = Math.sin(t * 4.2);
    const depthWobble = Math.cos(t * 8.4) * 3;
    const targetClothX = cx + 8 + sweep * 42;
    const targetClothY = counterSurfaceY + depthWobble;

    // Left arm rests naturally at hip while right hand sweeps the wiping cloth
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 30, hipY + 10, -1);
    drawHandCircle(ctx, handL.x, handL.y);

    // Subtle clean shine streaks trailing behind the pastel cloth
    drawCounterCleanGleam(ctx, targetClothX - sweep * 16, counterSurfaceY - 1, t);

    // Right arm reaches onto counter; cloth is held directly under hand endpoint
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, targetClothX, targetClothY - 2, 1, 94);
    const clothX = handR.x;
    const clothY = handR.y + 2;

    ctx.save();
    roundedRectPath(ctx, clothX - 12, clothY - 6, 24, 12, 4);
    ctx.fillStyle = '#BEE3F8';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(clothX - 4, clothY - 4);
    ctx.lineTo(clothX - 4, clothY + 4);
    ctx.moveTo(clothX + 4, clothY - 4);
    ctx.lineTo(clothX + 4, clothY + 4);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
    ctx.stroke();
    ctx.restore();

    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  if (phase === 'STRETCH_YAWN' && idle) {
    const p = clamp01(idle.phaseElapsed / idle.phaseDuration);
    const startLX = cx - CHIBI_REST_ARMS.HAND_INSET_X;
    const startLY = leftShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX;
    const startRX = cx + CHIBI_REST_ARMS.HAND_INSET_X;
    const startRY = rightShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX;

    const stretchLX = cx - 34;
    const stretchLY = headY - 28;
    const stretchRX = cx + 34;
    const stretchRY = headY - 28;

    const yawnLX = cx - 4;
    const yawnLY = headY + 16;
    const yawnRX = cx + 38;
    const yawnRY = hipY;

    const dozeStartLX = cx - 36;
    const dozeStartLY = torsoY + 56;
    const dozeStartRX = cx + 36;
    const dozeStartRY = torsoY + 56;

    let lx = stretchLX;
    let ly = stretchLY;
    let rx = stretchRX;
    let ry = stretchRY;

    if (p < 0.2) {
      const u = p / 0.2;
      const ease = u * u * (3 - 2 * u);
      lx = startLX + (stretchLX - startLX) * ease;
      ly = startLY + (stretchLY - startLY) * ease;
      rx = startRX + (stretchRX - startRX) * ease;
      ry = startRY + (stretchRY - startRY) * ease;
    } else if (p < 0.46) {
      const lift = Math.sin(((p - 0.2) / 0.26) * Math.PI) * 6;
      lx = stretchLX - lift * 0.5;
      ly = stretchLY - lift;
      rx = stretchRX + lift * 0.5;
      ry = stretchRY - lift;
    } else if (p < 0.62) {
      const u = (p - 0.46) / 0.16;
      const ease = u * u * (3 - 2 * u);
      lx = stretchLX + (yawnLX - stretchLX) * ease;
      ly = stretchLY + (yawnLY - stretchLY) * ease;
      rx = stretchRX + (yawnRX - stretchRX) * ease;
      ry = stretchRY + (yawnRY - stretchRY) * ease;
    } else if (p < 0.84) {
      lx = yawnLX;
      ly = yawnLY;
      rx = yawnRX;
      ry = yawnRY;
    } else {
      const u = (p - 0.84) / 0.16;
      const ease = u * u * (3 - 2 * u);
      lx = yawnLX + (dozeStartLX - yawnLX) * ease;
      ly = yawnLY + (dozeStartLY - yawnLY) * ease;
      rx = yawnRX + (dozeStartRX - yawnRX) * ease;
      ry = yawnRY + (dozeStartRY - yawnRY) * ease;
    }

    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, lx, ly, -1, 128);
    drawHandCircle(ctx, handL.x, handL.y);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rx, ry, 1, 128);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  drawIdlePhaseArms(
    ctx,
    phase,
    cx,
    headY,
    torsoY,
    hipY,
    leftShoulderX,
    leftShoulderY,
    rightShoulderX,
    rightShoulderY,
    elapsedSec,
    idle,
    idlePose
  );
  return;
}

function drawIdleMiniSipCup(
  ctx: CanvasRenderingContext2D,
  cupX: number,
  cupY: number,
  tiltRad: number,
  sipPulse: number,
  rawSin: number
): void {
  ctx.save();
  ctx.translate(cupX, cupY);
  ctx.rotate(tiltRad);

  // Cute mini boba cup
  ctx.beginPath();
  ctx.moveTo(-9, -12);
  ctx.lineTo(9, -12);
  ctx.lineTo(7, 12);
  ctx.lineTo(-7, 12);
  ctx.closePath();
  ctx.fillStyle = '#F7DFC2';
  ctx.fill();

  // Slightly undulating milk-tea level inside the cup while sipping
  const levelDrop = sipPulse * 1.8;
  const waveY = -6 + levelDrop + Math.sin(sipPulse * Math.PI * 2) * 0.7;
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#DFBA90';
  ctx.beginPath();
  ctx.moveTo(-10, waveY);
  ctx.quadraticCurveTo(0, waveY - 1.2, 10, waveY);
  ctx.lineTo(10, 14);
  ctx.lineTo(-10, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-9, -12);
  ctx.lineTo(9, -12);
  ctx.lineTo(7, 12);
  ctx.lineTo(-7, 12);
  ctx.closePath();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Straw angled to touch the pursed mouth edge cleanly without piercing above
  ctx.beginPath();
  ctx.moveTo(-1.5, -12);
  ctx.lineTo(-5.5, -21);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#F0788C';
  ctx.stroke();

  // Tiny tapioca pearls inside
  ctx.fillStyle = '#3B2820';
  ctx.beginPath();
  ctx.arc(-2.5, 7, 1.7, 0, Math.PI * 2);
  ctx.arc(2.5, 7, 1.7, 0, Math.PI * 2);
  ctx.arc(0, 4.5, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Satisfied sparkle/note floating up right after finishing a sip
  if (rawSin < -0.15 && rawSin > -0.75) {
    const floatT = (-rawSin - 0.15) / 0.6;
    ctx.save();
    ctx.globalAlpha = Math.sin(floatT * Math.PI);
    ctx.font = '900 10px "Nunito", sans-serif';
    ctx.fillStyle = '#F0788C';
    ctx.textAlign = 'center';
    ctx.fillText('♪', cupX + 14, cupY - 14 - floatT * 12);
    ctx.restore();
  }
}

function drawIdlePinkPhone(
  ctx: CanvasRenderingContext2D,
  phoneX: number,
  phoneY: number,
  elapsedSec: number
): void {
  ctx.save();
  ctx.translate(phoneX, phoneY);
  ctx.rotate(-0.18);
  roundedRectPath(ctx, -9, -15, 18, 30, 4);
  ctx.fillStyle = '#F9B8CB';
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Glowing pastel screen
  const screenGlow = 0.78 + Math.sin(elapsedSec * 5) * 0.14;
  roundedRectPath(ctx, -6.5, -11.5, 13, 21, 2.5);
  ctx.fillStyle = `rgba(224, 247, 255, ${screenGlow.toFixed(2)})`;
  ctx.fill();
  ctx.restore();
}

function drawIdleWaveArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  hipY: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  phaseElapsed: number,
  isTowardNeko: boolean
): void {
  const waveAngle = Math.sin(phaseElapsed * 7.2) * 14;
  if (isTowardNeko) {
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 34, hipY + 2, -1);
    drawHandCircle(ctx, handL.x, handL.y);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 48 + waveAngle * 0.4, headY + 4 + waveAngle * 0.5, 1, 118);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }
  const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 34, hipY + 2, -1);
  drawHandCircle(ctx, handL.x, handL.y);
  const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 46 + waveAngle * 0.45, headY - 12 + waveAngle * 0.65, 1, 122);
  drawHandCircle(ctx, handR.x, handR.y);
}

function drawIdlePhaseArms(
  ctx: CanvasRenderingContext2D,
  phase: IdleBaristaPhase,
  cx: number,
  headY: number,
  torsoY: number,
  hipY: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null,
  idlePose: typeof reusableIdlePose
): void {
  if (
    drawExtraIdlePhasePropsAndArms(
      ctx,
      EXTRA_ARM_KIT,
      phase,
      cx,
      headY,
      torsoY,
      hipY,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      elapsedSec,
      idle
    )
  ) {
    return;
  }

  if (phase === 'WAVE_CALL') {
    drawIdleWaveArms(ctx, cx, headY, hipY, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY, idle?.phaseElapsed ?? elapsedSec, false);
    return;
  }

  if (phase === 'PET_NEKO') {
    drawIdleWaveArms(ctx, cx, headY, hipY, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY, idle?.phaseElapsed ?? elapsedSec, true);
    return;
  }

  if (phase === 'STAND_READY') {
    drawChibiRestArms(ctx, cx, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY, elapsedSec);
    return;
  }

  if (phase === 'SIP_DRINK') {
    const t = idle?.phaseElapsed ?? elapsedSec;
    const rawSin = Math.sin(t * 2.1);
    const sipPulse = Math.max(0, rawSin);
    const cupX = cx + 11;
    const cupY = headY + 46 - sipPulse * 8;
    const tiltRad = -0.16 * (0.4 + 0.6 * sipPulse);
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 32, hipY + 2, -1);
    drawHandCircle(ctx, handL.x, handL.y);
    drawIdleMiniSipCup(ctx, cupX, cupY, tiltRad, sipPulse, rawSin);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cupX + 8, cupY + 3, 1, 112);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  if (phase === 'IDLE_GROOVE') {
    const groove = Math.sin(elapsedSec * 4.4);
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 40, hipY - 6 + groove * 8, -1, 108);
    drawHandCircle(ctx, handL.x, handL.y);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 40, hipY - 6 - groove * 8, 1, 108);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  if (phase === 'CHECK_PHONE') {
    const phoneX = cx + 6;
    const phoneY = torsoY + 34 + Math.sin(elapsedSec * 2.8) * 1.5;
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, phoneX - 10, phoneY + 4, -1, 106);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, phoneX + 10, phoneY + 4, 1, 106);
    drawIdlePinkPhone(ctx, phoneX, phoneY, elapsedSec);
    drawHandCircle(ctx, handL.x, handL.y);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  if (phase === 'CHIN_REST') {
    const tap = Math.abs(Math.sin(elapsedSec * 5.0)) * 3;
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 12, headY + 22, -1, 108);
    drawHandCircle(ctx, handL.x, handL.y);
    const handR = drawCartoonArm(
      ctx,
      rightShoulderX,
      rightShoulderY,
      cx + 26,
      rightShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX - 6 - tap,
      1
    );
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  if (phase === 'WAKE_LOOK') {
    const handL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 40, leftShoulderY + 12, -1);
    drawHandCircle(ctx, handL.x, handL.y);
    const handR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 40, rightShoulderY + 12, 1);
    drawHandCircle(ctx, handR.x, handR.y);
    return;
  }

  if (phase === 'OPENING_PREP') {
    const t = idle?.phaseElapsed ?? 0;
    const stretch = Math.sin(clamp01(t / 1.4) * Math.PI) * 14;
    const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 34, leftShoulderY - 12 - stretch, -1);
    const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 34, rightShoulderY - 12 - stretch, 1);
    drawHandCircle(ctx, armL.x, armL.y);
    drawHandCircle(ctx, armR.x, armR.y);
    return;
  }

  if (phase === 'POLISH_CUP') {
    const rub = Math.sin(elapsedSec * 6.4) * 5;
    const cupX = cx + 6;
    const cupY = torsoY + 40;
    const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cupX - 10, cupY + 4, -1);
    drawHandCircle(ctx, armL.x, armL.y);
    // Mini glass being polished + sparkle
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cupX - 7, cupY - 10);
    ctx.lineTo(cupX + 7, cupY - 10);
    ctx.lineTo(cupX + 5, cupY + 10);
    ctx.lineTo(cupX - 5, cupY + 10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(224, 247, 255, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    ctx.restore();
    const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cupX + 4 + rub, cupY - 2, 1);
    drawHandCircle(ctx, armR.x, armR.y);
    return;
  }

  if (phase === 'CHECK_MACHINE') {
    const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 32, hipY + 2, -1);
    drawHandCircle(ctx, armL.x, armL.y);
    const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 36, torsoY + 38, 1);
    drawHandCircle(ctx, armR.x, armR.y);
    return;
  }

  if (phase === 'LOOK_OUTSIDE') {
    const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 26, hipY + 4, -1);
    const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 26, hipY + 4, 1);
    drawHandCircle(ctx, armL.x, armL.y);
    drawHandCircle(ctx, armR.x, armR.y);
    return;
  }

  if (phase === 'ADJUST_APRON') {
    const bounce = Math.sin(elapsedSec * 4.2) * 2.5;
    const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 10, torsoY + 46 + bounce * 0.4, -1);
    const armR = drawCartoonArm(
      ctx,
      rightShoulderX,
      rightShoulderY,
      cx + CHIBI_REST_ARMS.HAND_INSET_X + 6,
      rightShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX - 8 - Math.abs(bounce),
      1
    );
    drawHandCircle(ctx, armL.x, armL.y);
    drawHandCircle(ctx, armR.x, armR.y);
    return;
  }

  if (phase === 'DOZE') {
    // Folded arms glide seamlessly from hipY+4 down onto counter pillow beneath head
    const dozeBlend = idlePose.dozeBlend;
    const restY = STAGE_METRICS.COUNTER_TOP_Y - 7;
    const startY = torsoY + 56;
    const leftX = cx - 36 + (cx + 16 - (cx - 36)) * dozeBlend;
    const leftY = startY + (restY + 1 - startY) * dozeBlend;
    const rightX = cx + 36 + (cx - 18 - (cx + 36)) * dozeBlend;
    const rightY = startY + (restY - 2 - startY) * dozeBlend;
    const armEnd5 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftX, leftY, -1, 72);
    drawHandCircle(ctx, armEnd5.x, armEnd5.y);
    const armEnd6 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightX, rightY, 1, 72);
    drawHandCircle(ctx, armEnd6.x, armEnd6.y);
  }
}

  // SUB-STEP 0..7%: Lấy cốc từ chồng ly bên phải đặt vào đế pha chính (x=360)
  if (isCupPickupSubstep(drink)) {
    drawCupPickupAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY
    );
    return;
  }

  const recipe = RECIPE_MAP[drink.recipeId];
  const stepProg = resolveStepProgress(drink);

  // STEP 1 (7–20%): Lấy Matcha trên kệ / Hứng cốt trà / Chiết xuất cafe / Bấm nút lấy đường
  if (action === 'dispense') {
    drawStep1DispenseAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      stepProg,
      elapsedSec
    );
    return;
  }

  // STEP 2 (20–42%): Máy đánh tơi cầm tay trong bát chawan/ca inox / Máy lắc đôi / Ép & xay trái cây
  if (action === 'tool_prep') {
    drawStep2PrepAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY,
      stepProg,
      isFastBoost,
      freq,
      elapsedSec
    );
    return;
  }

  // STEP 3 (42–56%): Với Trà Sữa múc trân châu (42..49%) rồi mới múc đá (49..56%); các món khác múc đá (42..56%)!
  if (action === 'add_ice') {
    if (recipe.id === 'coconut_coffee' && !isBobaScoopSubstep(drink)) {
      const jugX = 500;
      const jugBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
      const extractFill = clamp01((drink.progress - 42) / 14);
      drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, '#5B331E', extractFill * 0.72);
      const armEndCoffeeL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 16, jugBottomY - 14, -1);
      drawHandCircle(ctx, armEndCoffeeL.x, armEndCoffeeL.y);

      const machineHandX = 568;
      const machineHandY = STAGE_METRICS.COUNTER_TOP_Y - 38 + Math.sin(elapsedSec * 4) * 2;
      const armEndCoffeeR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, machineHandX, machineHandY, 1);
      drawHandCircle(ctx, armEndCoffeeR.x, armEndCoffeeR.y);
      return;
    }

    if (isBobaScoopSubstep(drink)) {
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

    if (isBrownSugarCoatSubstep(drink)) {
      const steadyX = CUP1_CX - CUP_TOP_HALF_W - 2;
      const steadyY = CUP_TOP_Y + 12;
      const armEndSteady = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, steadyX, steadyY, -1);
      drawHandCircle(ctx, armEndSteady.x, armEndSteady.y);

      const swirlAngle = elapsedSec * 7.5;
      const brushX = CUP1_CX + Math.cos(swirlAngle) * 15;
      const brushY = CUP_TOP_Y - 11 + Math.sin(swirlAngle) * 3.5;
      const brushHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, brushX, brushY, 1);
      drawBrownSugarWallBrushAction(ctx, brushHand.x, brushHand.y, swirlAngle, elapsedSec);
      return;
    }

    if (drink.iceLevel === 'NONE') {
      const warmBob = isHotDrinkOrder(drink) ? Math.sin(elapsedSec * 4.5) * 2.2 : 0;
      const armEndIdleL = drawCartoonArm(
        ctx,
        leftShoulderX,
        leftShoulderY,
        CUP1_CX - CUP_TOP_HALF_W - 2,
        CUP_TOP_Y + 14 + warmBob,
        -1
      );
      drawHandCircle(ctx, armEndIdleL.x, armEndIdleL.y);
      const armEndIdleR = drawCartoonArm(
        ctx,
        rightShoulderX,
        rightShoulderY,
        CUP1_CX + CUP_TOP_HALF_W + 2,
        CUP_TOP_Y + 14 - warmBob,
        1
      );
      drawHandCircle(ctx, armEndIdleR.x, armEndIdleR.y);
      return;
    }

    const icePhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'add_ice');
    const hasBottom = resolveBottomToppingsForDrink(drink).length > 0;
    const iceStart = hasBottom ? resolvePearlScoopWindow(drink.recipeId)[1] : (icePhase?.minProgress ?? 42);
    const iceEnd = icePhase?.maxProgress ?? 56;
    const iceBatchCount = drinkUsesShaker(drink) ? 1 : 2;
    fillScoopMotionOut(drink.progress, iceStart, iceEnd, iceBatchCount, reusableBartenderScoopMotion);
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

  // STEP 4 (56–84%): Lấy dụng cụ vừa pha → Rót khớp mặt chất lỏng → Cất gọn trước khi đổi dụng cụ / đổ kem!
  if (action === 'pour_mix') {
    const pourRatio = resolvePourRatio(drink);

    // 4a. Milk Tea (56..60%): Nhấc bình shaker rời khỏi máy lắc đôi đưa về ly chính
    if (isShakerLiftSubstep(drink)) {
      drawShakerLiftAction(
        ctx,
        drink,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY
      );
      return;
    }

    // 4b. Fridge cream (67..84%, smoothies 67..81%): fetch container from the fridge, then scoop / pour / pipe
    const pipeline = recipe.recipeType;
    const creamSpec = getRecipeCreamSpec(drink.recipeId);
    if (
      creamSpec &&
      drink.progress >= CREAM_POUR_END_PROGRESS &&
      drink.progress < resolveCreamApplyEndProgress(drink.recipeId)
    ) {
      drawFridgeCreamAction(
        ctx,
        drink,
        CREAM_INGREDIENTS[creamSpec.ingredient],
        creamSpec.style,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY,
        elapsedSec
      );
      return;
    }

    // 4d. Matcha swap beat (0.36..0.48): Cất bịch sữa OATSIDE xong mới cầm bát Matcha lên rót!
    if (
      pipeline === 'matcha' &&
      pourRatio > MATCHA_MILK_SPLIT_RATIO &&
      pourRatio <= MATCHA_SWAP_END_RATIO
    ) {
      const swapT = clamp01(
        (pourRatio - MATCHA_MILK_SPLIT_RATIO) / (MATCHA_SWAP_END_RATIO - MATCHA_MILK_SPLIT_RATIO)
      );
      drawPutAwayMilkAndPickVesselAction(
        ctx,
        true,
        swapT,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY
      );
      return;
    }

    // 4e. Soda 2-color swap beat (0.32..0.44 of 56..78%): Rót xong màu 1 (siro), cất ca màu 1 rồi cầm chai Soda màu 2!
    const sodaPourRatio = pipeline === 'soda' ? resolveSodaPourRatio(drink) : pourRatio;
    if (
      pipeline === 'soda' &&
      sodaPourRatio > SODA_SYRUP_SPLIT_RATIO &&
      sodaPourRatio <= SODA_SWAP_END_RATIO
    ) {
      const swapT = clamp01(
        (sodaPourRatio - SODA_SYRUP_SPLIT_RATIO) / (SODA_SWAP_END_RATIO - SODA_SYRUP_SPLIT_RATIO)
      );
      drawSodaTwoColorSwapAction(
        ctx,
        swapT,
        leftShoulderX,
        leftShoulderY,
        rightShoulderX,
        rightShoulderY
      );
      return;
    }

    // 4h. Fresh fruit slice rim garnish (78%+ of P4 for Fruit Tea, Soda, Juice & Smoothie, & Strawberry Milk Tea)
    if (
      (recipe.hasFruitGarnish || pipeline === 'juice_smoothie') &&
      drink.progress >= 78
    ) {
      if (
        (recipe.id === 'strawberry_milk_tea' || recipe.id === 'lychee_tea') &&
        drink.progress < 81
      ) {
        const grabT = clamp01((drink.progress - 78) / 3);
        const handleX = BAR_STATION_COORDS.FRIDGE_X + 12;
        const handleY = BAR_STATION_COORDS.FRIDGE_TOP_Y + 112;
        const armEndHandle = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, handleX, handleY, -1);
        drawHandCircle(ctx, armEndHandle.x, armEndHandle.y);

        const pullOut = Math.sin(grabT * Math.PI) * 14;
        const reachX = BAR_STATION_COORDS.FRIDGE_X + 36 - pullOut;
        const reachY = BAR_STATION_COORDS.FRIDGE_TOP_Y + 124 + Math.cos(elapsedSec * 5) * 2;
        const fruitHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, reachX, reachY, 1);
        drawPlaceFruitGarnishAction(ctx, fruitHand.x, fruitHand.y, 1, recipe.fruitType, recipe.accentColor);
        return;
      }

      const armEnd11 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, CUP1_CX - CUP_TOP_HALF_W - 2, CUP_TOP_Y + 12, -1);
      drawHandCircle(ctx, armEnd11.x, armEnd11.y);

      const garnishX = CUP1_CX + 18 + Math.sin(elapsedSec * 3.5) * 2.5;
      const garnishY = CUP_TOP_Y - 16 + Math.cos(elapsedSec * 3.5) * 2;
      const garnishHand = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, garnishX, garnishY, 1);
      drawPlaceFruitGarnishAction(
        ctx,
        garnishHand.x,
        garnishHand.y,
        1,
        recipe.fruitType,
        recipe.accentColor
      );
      return;
    }

    // Cà phê sữa (20..23%): fetch the extracted coffee jug from the espresso machine
    if (isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress)) {
      const jugX = 500;
      const jugBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
      drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, recipe.layers.topColor ?? recipe.baseColor, 0.72);
      const armEndGrabL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 16, jugBottomY - 14, -1);
      drawHandCircle(ctx, armEndGrabL.x, armEndGrabL.y);
      const armEndGrabR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, jugX + 12, jugBottomY - 16, 1);
      drawHandCircle(ctx, armEndGrabR.x, armEndGrabR.y);
      return;
    }

    if (recipe.id === 'coconut_coffee' && drink.progress >= 70 && drink.progress < 73) {
      const jugX = 500;
      const jugBottomY = STAGE_METRICS.COUNTER_TOP_Y + 12;
      drawGraduatedMeasuringCup(ctx, jugX, jugBottomY, '#5B331E', 0.72);
      const armEndPickL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, jugX - 16, jugBottomY - 14, -1);
      drawHandCircle(ctx, armEndPickL.x, armEndPickL.y);
      const armEndPickR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, jugX + 12, jugBottomY - 16, 1);
      drawHandCircle(ctx, armEndPickR.x, armEndPickR.y);
      return;
    }

    // 4i. Coordinated 2-handed pouring driven strictly by shared stepProgress (`pourPhysics`)
    const pourPhysics = resolveActiveCupPourPhysics(
      drink.recipeId,
      drink.progress,
      reusableBartenderPourPhysics
    );
    const handX = CUP1_CX - 32;
    const handY = CUP_TOP_Y - 40 - pourPhysics.tiltFactor * 2;
    const surfaceY = computeLiquidFillSnapshot(drink.recipeId, drink.progress).surfaceY;
    const pourColor = resolveActivePourColor(drink);
    const pourVessel = resolveActivePourVessel(drink);

    // Secondary (right) hand gently steadies cup side rim
    const steadyX = CUP1_CX + CUP_TOP_HALF_W + 2;
    const steadyY = CUP_TOP_Y + 12;
    const armEnd12 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, steadyX, steadyY, 1);
    drawHandCircle(ctx, armEnd12.x, armEnd12.y);

    // Liquid inside shaker/jug drains strictly in lockstep with cup `fillRatio`
    const drainFrac = clamp01(pourPhysics.fillRatio);
    const vesselFillRatio =
      pourVessel === 'shaker' ||
      pourVessel === 'blender_jar' ||
      pourVessel === 'measuring_jug' ||
      pourVessel === 'steel_pitcher'
        ? Math.max(0, 0.94 * (1 - drainFrac))
        : 0.85;

    const pourHand = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, handX, handY, -1);
    drawPourLiquidEffect(ctx, {
      toolType: pourVessel,
      handX: pourHand.x,
      handY: pourHand.y,
      cupCx: CUP1_CX,
      side: -1,
      liquidColor: pourColor,
      accentColor: recipe.accentColor,
      targetSurfaceY: surfaceY,
      isFastBoost,
      isSodaFizz: pourVessel === 'soda_pour',
      elapsedSec,
      vesselFillRatio,
      tiltFactor: pourPhysics.tiltFactor,
      streamHeadT: pourPhysics.streamHeadT,
      streamTailT: pourPhysics.streamTailT,
      isStreamHittingSurface: pourPhysics.isStreamHittingSurface,
      clipInsideCup: true,
    });
    drawHandCircle(ctx, pourHand.x, pourHand.y);
    return;
  }

  // STEP 5a (84–87.5%, only with jelly / flan): spoon the top toppings onto the drink
  if (isTopToppingScoopSubstep(drink)) {
    drawTopToppingScoopAction(ctx, drink, leftShoulderX, leftShoulderY, rightShoulderX, rightShoulderY);
    return;
  }

  // STEP 5 (84–100%): 3-beat realistic lid seal choreography
  // Beat 1 (84 or 87.5..90%): Pick dome lid from stack & align centered above cup rim
  if (isLidPickupSubstep(drink)) {
    drawLidPickupAction(
      ctx,
      drink,
      leftShoulderX,
      leftShoulderY,
      rightShoulderX,
      rightShoulderY
    );
    return;
  }

  // Beat 2 (90..96%): Both hands grip lid edges, press down onto rim (90..93.5%), snap elastic bounce (93.5..96%)
  if (drink.progress < LID_SNAP_END_PROGRESS) {
    const pressT = clamp01(
      (drink.progress - LID_PICKUP_END_PROGRESS) /
        (LID_SNAP_MOMENT_PROGRESS - LID_PICKUP_END_PROGRESS)
    );
    const easePress = pressT * pressT * (3 - 2 * pressT);
    let snapDipY = 0;
    if (drink.progress >= LID_SNAP_MOMENT_PROGRESS) {
      const bounceT = clamp01(
        (drink.progress - LID_SNAP_MOMENT_PROGRESS) /
          (LID_SNAP_END_PROGRESS - LID_SNAP_MOMENT_PROGRESS)
      );
      snapDipY = Math.sin(bounceT * Math.PI) * 3.2;
    }

    const lidLowerY = (1 - easePress) * 15;
    const leftLidX = CUP1_CX - CUP_TOP_HALF_W - 1.5;
    const rightLidX = CUP1_CX + CUP_TOP_HALF_W + 1.5;
    const lidY = CUP_TOP_Y - 2 - lidLowerY + snapDipY;

    const armEnd13 = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, leftLidX, lidY, -1);
    drawHandCircle(ctx, armEnd13.x, armEnd13.y);
    const armEnd14 = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, rightLidX, lidY, 1);
    drawHandCircle(ctx, armEnd14.x, armEnd14.y);
    return;
  }

  // Beat 3 (96..100%): Cold drinks get takeaway straw insertion; hot drinks skip straw and hold warm cup ready!
  if (isHotDrinkOrder(drink)) {
    const armEndHotL = drawCartoonArm(
      ctx,
      leftShoulderX,
      leftShoulderY,
      CUP1_CX - CUP_TOP_HALF_W - 2,
      CUP_TOP_Y + 14,
      -1
    );
    drawHandCircle(ctx, armEndHotL.x, armEndHotL.y);
    const armEndHotR = drawCartoonArm(
      ctx,
      rightShoulderX,
      rightShoulderY,
      CUP1_CX + CUP_TOP_HALF_W + 2,
      CUP_TOP_Y + 14,
      1
    );
    drawHandCircle(ctx, armEndHotR.x, armEndHotR.y);
    return;
  }

  drawStrawInsertAction(
    ctx,
    drink,
    leftShoulderX,
    leftShoulderY,
    rightShoulderX,
    rightShoulderY
  );
}

/** Barista stands here while reaching into the fridge (same spot as the fruit grab). */
