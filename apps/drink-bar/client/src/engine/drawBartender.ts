import { CHARACTER_RIG, DANCE_LEG_RIG, LANG_LA_DANCE } from '@shared/config';
import { resolveCachedAvatarImage } from './avatarImageCache';
import { drinkParticles } from './particlePool';
import { DANCE_CATALOG, DANCE_CUES, getDanceRoutineMs } from '@shared/danceCatalog';
import { resolveDanceVariant } from '@shared/danceVariant';
import { sharedSoundEngine } from '@shared/soundEngine';
import type { TtsSubtitleFrame } from '@shared/tts/baristaTtsPlayer';
import { DREAM_BUBBLE_TIMING, DRINK_BAR_PALETTE, GAMEPLAY_LIMITS, STAGE_METRICS } from '@shared/config';
import {
  CREAM_INGREDIENTS,
  getRecipeCreamSpec,
  type CreamApplyStyle,
  type CreamIngredientSpec,
  type SyrupSlot,
} from '@shared/ingredients';
import { isMishapHolding } from '@shared/mishaps';
import {
  resolveCupBottomToppings,
  SINKING_JELLY_TOPPINGS,
  TOP_LAYER_TOPPINGS,
  TOPPING_SWATCH,
} from '@shared/toppings';
import {
  COCONUT_SHAKER_FILL_START_PROGRESS,
  drinkUsesShaker,
  getBrewStep,
  isHotDrinkOrder,
  isJuiceJuicingSubstep,
  JUICE_SHAKER_LOAD_PROGRESS,
  RECIPE_BREW_PHASES,
  RECIPE_MAP,
  recipeUsesSugarButton,
  resolveShakerLoadBeat,
  resolveShakerLoadBeatT,
  resolveShakerLoadStartProgress,
  resolveShakerMachineStartProgress,
  type BrewPhaseAction,
} from '@shared/recipes';
import type {
  IdleBaristaPhase,
  MishapKind,
  ToppingId,
  ActiveDrink,
  BartenderMood,
  BartenderSpeech,
  DanceStyle,
  FruitGarnishType,
  GiftTier,
  RecipeId,
  RushBanterKind,
} from '@shared/types';
import {
  resolvePearlScoopWindow,
  BROWN_SUGAR_BOBA_END_PROGRESS,
  BROWN_SUGAR_BOBA_START_PROGRESS,
  BROWN_SUGAR_COAT_END_PROGRESS,
  BROWN_SUGAR_COAT_START_PROGRESS,
  clamp01,
  computeLiquidFillSnapshot,
  CUP1_CX,
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_HEIGHT,
  CREAM_APPLY_START_PROGRESS,
  CREAM_FRIDGE_ARRIVE_PROGRESS,
  CREAM_FRIDGE_LEAVE_PROGRESS,
  CREAM_FRIDGE_TAKE_PROGRESS,
  CREAM_POUR_END_PROGRESS,
  CREAM_SCOOP_COUNT,
  CUP_PICKUP_END_PROGRESS,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
  DISPENSE_END_PROGRESS,
  drawChibiFruitPiece,
  drawGraduatedMeasuringCup,
  drawMatchaCanister,
  drawMatchaChawanWithFrother,
  drawPourLiquidEffect,
  drawRealisticBobaShaker,
  drawStainlessPitcherWithFrother,
  drawHandheldFrother,
  FROTHER_WHISK_OFFSET_Y,
  isMilkFirstCoffeeGrabSubstep,
  isMilkFirstMilkPourSubstep,
  isStirSubstep,
  MILK_FIRST_COFFEE_GRAB_END,
  LID_PICKUP_END_PROGRESS,
  hasTopToppingScoop,
  resolveLidPickupStartProgress,
  TOP_TOPPING_SCOOP_END_PROGRESS,
  TOP_TOPPING_SCOOP_START_PROGRESS,
  LID_SNAP_END_PROGRESS,
  LID_SNAP_MOMENT_PROGRESS,
  MATCHA_GRAB_END_PROGRESS,
  MATCHA_MILK_PREP_END_PROGRESS,
  MATCHA_MILK_SPLIT_RATIO,
  MATCHA_SCOOP_END_PROGRESS,
  MATCHA_SHELF_END_PROGRESS,
  MATCHA_SWAP_END_RATIO,
  SHAKER_LIFT_END_PROGRESS,
  SODA_SWAP_END_RATIO,
  SODA_SYRUP_SPLIT_RATIO,
  resolveCreamApplyEndProgress,
  resolveMainPourEndProgress,
  resolveActiveCupPourPhysics,
  resolvePourPhysicsState,
  resolveScoopBatchDropT,
  resolveShakerToolPrepEnd,
  fillScoopArcPointOut,
  fillScoopMotionOut,
  CUP_DROP_ANCHORS,
  SCOOP_TIMING,
  SCOOP_TOOL_GEOMETRY,
  STRAW_HANDOFF_FRACTION,
  STRAW_INSERT_END_PROGRESS,
  STRAW_INSERT_START_PROGRESS,
  SUGAR_PRESS_START_PROGRESS,
  SYRUP_PUMP_END_PROGRESS,
  TEA_URN_DISPENSE_END_PROGRESS,
  transformRotatedAnchor,
  type Point2D,
  type PourPhysicsState,
  type PourVesselKind,
  type ScoopMotionState,
} from './brewEffects';
import {
  computeExpressionMotion,
  drawExpressionFace,
  drawExpressionHeadIcons,
  NEUTRAL_BARISTA_FX,
  resolveNaturalBlink,
  type BaristaFxFrame,
  type RigFaceContext,
} from './baristaExpression';
import {
  BAR_STATION_COORDS,
  drawCreamContainer,
  drawFlanCup,
  FRIDGE_FLAN_SLOT,
  resolveFridgeCreamSlot,
  resolveFridgeFruitSlot,
  resolveSyrupPumpHandY,
  SYRUP_BOTTLE_POSITIONS,
  resolveToppingTraySlot,
  roundedRectPath,
} from './drawBarScene';
import { resolveDreamPictureIndex, type IdleFrame } from './idleDirector';
import {
  DANCE_KEY_POSE_TIMING,
  DANCE_KEY_POSES,
  DANCE_MOVE_TUNING,
  mirrorKeyPose,
  type BeatDanceFrame,
  type DanceFace,
  type DanceKeyPose,
  type DanceMotion,
} from './danceChoreography';
import { getCupidAim, resolveCupidAimAngle, wrapAngleRad } from './cupidTargets';
import {
  applySignatureMoveMotion,
  evaluateLangLaChoreography,
  resolveDanceBeatClock,
  type DanceBeatClock,
  type LangLaFrameOutput,
  type SignatureMoveMutableState,
} from './danceProfiles';
import { createAptFrame, evaluateAptChoreography } from './danceApt';
import { createCowboyFrame, evaluateCowboyChoreography } from './danceCowboy';
import { createHeyHeyFrame, evaluateHeyHeyChoreography } from './danceHeyHey';
import {
  copyDanceLegFrame,
  createDanceLegFrame,
  mirrorDanceLegFrame,
  resetDanceLegFrame,
  smoothDanceLegFrame,
} from './danceLegRig';
import {
  drawChibiHand,
  drawDanceHand,
  drawDanceSparkleStar,
  drawFloatingHeart,
  drawRisingFingerHearts,
  drawShoutBubble,
} from './drawDanceHands';
import { drawDanceFace, drawDanceSweepBeams, drawUniversalDanceStageFx } from './drawDanceEffects';
import { drawTalkingMouth } from './talkingMouth';
import { getDanceModule, type DanceModule, type DanceStageEnv } from '../features/dances';
import {
  BODY_OUTLINE_W,
  drawArmElbowCrease,
  drawOpenCurvedCuff,
  drawShoulderBlendAndCrease,
  LIMB_RENDER_STYLE,
} from '../core/character/bodyRenderer';
import {
  createRiggedBodyInput,
  createRiggedDanceInput,
  drawRiggedBaristaBody,
  drawRiggedDancer,
  getRigOutfitOverlay,
  resolveLegacyArmPaint,
  setRigStageTheme,
  type LegacyArmPaint,
} from './riggedBarista';
import {
  drawRoyalCrownGraphic,
  drawThemeCharacterHat,
  ROYAL_OWNER_PALETTES,
  type RoyalOwnerPaletteSpec,
  type RoyalOwnerSkinTier,
} from './themeDecorRegistry';
import { DEFAULT_DRINK_BAR_THEME_ID, getDrinkBarTheme, type DrinkBarThemeId } from '@shared/themes';
import {
  applyExtraIdlePoseMotion,
  drawExtraIdlePhasePropsAndArms,
  drawExtraMishapArmsAndProps,
  EXTRA_MISHAP_STAND_X,
  resolveExtraIdleTargetX,
  type ExtraArmRenderKit,
} from './bartenderExtraAnimations';

export type { DanceMotion } from './danceChoreography';
import { computeShowcaseSlideFactor, SHOWCASE_HANDOFF_MS } from './drawDrinkCup';

export const BARISTA_CENTER_X = 360;
export const BARISTA_HEAD_Y = 486;
export const BARISTA_DOZE_NOSE_Y = BARISTA_HEAD_Y + 126 + 16;
export const WAKE_UP_DURATION_MS = 380;
const BARISTA_TORSO_Y = 516;
const STAGE_WORK_CENTER_X = 360;

/** Big-gift party look: gold apron and a small crown on the cap (set by the canvas loop every frame). */
const PARTY_OUTFIT = {
  APRON: '#F7C95B',
  APRON_TRIM: '#E0A93A',
  CROWN_FILL: '#FFD24A',
  CROWN_GEM: '#FF7EB6',
  /** Crown base and height in head-local coordinates (sits on the cap's top button). */
  CROWN_BASE_Y: -50,
  CROWN_HEIGHT: 15,
  CROWN_HALF_WIDTH: 15,
} as const;

const baristaOutfit: {
  isParty: boolean;
  ownerTier: RoyalOwnerSkinTier;
  themeId: DrinkBarThemeId;
} = {
  isParty: false,
  ownerTier: 'NONE',
  themeId: DEFAULT_DRINK_BAR_THEME_ID,
};

export function setBaristaPartyOutfit(isParty: boolean): void {
  baristaOutfit.isParty = isParty;
}

export function setBaristaOwnerOutfit(ownerTier: RoyalOwnerSkinTier): void {
  baristaOutfit.ownerTier = ownerTier;
}

export function setBaristaTheme(themeId: DrinkBarThemeId): void {
  baristaOutfit.themeId = themeId;
  setRigStageTheme(themeId);
}

// -----------------------------------------------------------------------------
// Character rig hooks (core/character): royal / party extras over any skin, legacy arm colors, dance routing
// -----------------------------------------------------------------------------

const rigApronOverride = { fill: '', trim: '', bow: '', hasFurTrim: false };
let rigRoyalPalette: RoyalOwnerPaletteSpec | null = null;

function drawRigRoyalHeadwear(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
  const tier = baristaOutfit.ownerTier;
  if (rigRoyalPalette && tier !== 'NONE') drawRoyalPastelHeadwear(ctx, rigRoyalPalette, tier, elapsedSec, false);
}

function drawRigRoyalCape(ctx: CanvasRenderingContext2D): void {
  if (rigRoyalPalette) drawRoyalFrontShoulderCape(ctx, 0, 0, rigRoyalPalette);
}

function drawRigRoyalApronAccents(ctx: CanvasRenderingContext2D): void {
  if (!rigRoyalPalette) return;
  drawApronScallopedHem(ctx, 0, 0, rigRoyalPalette.apronLace, rigRoyalPalette.apronTrim, 1.8);
  drawRoyalApronChestAccents(ctx, 0, 0, rigRoyalPalette);
}

/** Mirrors the legacy outfit state (royal owner skin, party gold) into the rig overlay; once per frame, no allocation. */
function syncRigOutfitOverlay(): void {
  const overlay = getRigOutfitOverlay();
  rigRoyalPalette = getRoyalOwnerPalette();
  if (rigRoyalPalette) {
    rigApronOverride.fill = rigRoyalPalette.apronFill;
    rigApronOverride.trim = rigRoyalPalette.apronTrim;
    rigApronOverride.bow = rigRoyalPalette.apronBow;
    rigApronOverride.hasFurTrim = false;
    overlay.apron = rigApronOverride;
  } else if (baristaOutfit.isParty) {
    rigApronOverride.fill = PARTY_OUTFIT.APRON;
    rigApronOverride.trim = PARTY_OUTFIT.APRON_TRIM;
    rigApronOverride.bow = PARTY_OUTFIT.APRON;
    rigApronOverride.hasFurTrim = false;
    overlay.apron = rigApronOverride;
  } else {
    overlay.apron = null;
  }
  overlay.drawHeadwear = rigRoyalPalette ? drawRigRoyalHeadwear : null;
  overlay.drawHeadExtra = !rigRoyalPalette && baristaOutfit.isParty ? drawPartyCrown : null;
  overlay.drawBackOfTorso = rigRoyalPalette ? drawRigRoyalCape : null;
  overlay.drawOverTorso = rigRoyalPalette ? drawRigRoyalApronAccents : null;
}

/** Colors of the legacy arms: the white uniform sleeve, or the worn skin's sleeve over a rigged body. */
const LEGACY_ARM_SLEEVE = '#FFFDF9';
const LEGACY_ARM_WIDTH_PX = 10.4;
const LEGACY_ARM_OUTLINE_PX = 15.0;
const LEGACY_SOCK_FILL = '#FFF9FA';
const LEGACY_KNEE_RADIUS_PX = 6;
const legacyArmPaint: LegacyArmPaint = {
  shirt: LEGACY_ARM_SLEEVE,
  sleeve: LEGACY_ARM_SLEEVE,
  skin: DRINK_BAR_PALETTE.SKIN,
};

function resetLegacyArmPaint(): void {
  legacyArmPaint.shirt = LEGACY_ARM_SLEEVE;
  legacyArmPaint.sleeve = LEGACY_ARM_SLEEVE;
  legacyArmPaint.skin = DRINK_BAR_PALETTE.SKIN;
}

/** A dance drawn by the skeleton rig (unless the rig kill switch is off). */
function isRiggedDance(danceModule: Readonly<DanceModule>): boolean {
  return CHARACTER_RIG.ENABLED && danceModule.renderMode === 'rigged' && Boolean(danceModule.rig);
}

const danceStageEnv: DanceStageEnv = {
  cx: 0,
  restHeadY: 0,
  tier: 'SMALL',
  elapsedSec: 0,
  hayShout: '',
  aptShout: '',
};

function fillDanceStageEnv(cx: number, tier: GiftTier, elapsedSec: number): DanceStageEnv {
  danceStageEnv.cx = cx;
  danceStageEnv.restHeadY = BARISTA_HEAD_Y;
  danceStageEnv.tier = tier;
  danceStageEnv.elapsedSec = elapsedSec;
  danceStageEnv.hayShout = danceOverlayText.hayShout;
  danceStageEnv.aptShout = danceOverlayText.aptShout;
  return danceStageEnv;
}

const riggedBodyInput = createRiggedBodyInput();
const riggedDanceInput = createRiggedDanceInput();

function getRoyalOwnerPalette(): RoyalOwnerPaletteSpec | null {
  if (baristaOutfit.ownerTier === 'NONE') return null;
  return ROYAL_OWNER_PALETTES[baristaOutfit.ownerTier];
}

interface ResolvedApronColors {
  apronFill: string;
  apronTrim: string;
  apronBow: string;
  hasFurTrim: boolean;
  royalPalette: RoyalOwnerPaletteSpec | null;
}

function resolveBaristaApronColors(): ResolvedApronColors {
  const royalPalette = getRoyalOwnerPalette();
  if (royalPalette) {
    return {
      apronFill: royalPalette.apronFill,
      apronTrim: royalPalette.apronTrim,
      apronBow: royalPalette.apronBow,
      hasFurTrim: false,
      royalPalette,
    };
  }
  if (baristaOutfit.isParty) {
    return {
      apronFill: PARTY_OUTFIT.APRON,
      apronTrim: PARTY_OUTFIT.APRON_TRIM,
      apronBow: PARTY_OUTFIT.APRON,
      hasFurTrim: false,
      royalPalette: null,
    };
  }
  const themePalette = getBaristaTheme().palette;
  return {
    apronFill: themePalette.apronFill,
    apronTrim: themePalette.apronTrim,
    apronBow: themePalette.apronBow,
    hasFurTrim: themePalette.apronHasFurTrim,
    royalPalette: null,
  };
}

const ROYAL_HEADWEAR = {
  BERET_TILT_RAD: -0.06,
  BERET_CY: -33,
  BERET_RX: 40,
  BERET_RY: 18,
  CROWN_BASE_Y: -46,
  FRONT_CAPE_TOP_Y: 4,
  FRONT_CAPE_BOTTOM_Y: 62,
  BACK_CAPE_TOP_Y: -40,
  BACK_CAPE_BOTTOM_Y: 22,
} as const;

/** Front shoulder cape draped cleanly behind the shirt torso and arms. */
function drawRoyalFrontShoulderCape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  palette: RoyalOwnerPaletteSpec
): void {
  const topY = torsoY + ROYAL_HEADWEAR.FRONT_CAPE_TOP_Y;
  const botY = torsoY + ROYAL_HEADWEAR.FRONT_CAPE_BOTTOM_Y;
  ctx.save();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';

  // Flared velvet cloak shoulders peeking beside torso
  ctx.beginPath();
  ctx.moveTo(cx - 26, topY - 2);
  ctx.quadraticCurveTo(cx - 49, torsoY + 12, cx - 50, botY - 8);
  ctx.quadraticCurveTo(cx - 42, botY + 3, cx - 32, botY - 4);
  ctx.lineTo(cx + 32, botY - 4);
  ctx.quadraticCurveTo(cx + 42, botY + 3, cx + 50, botY - 8);
  ctx.quadraticCurveTo(cx + 49, torsoY + 12, cx + 26, topY - 2);
  ctx.closePath();
  ctx.fillStyle = palette.capeFill;
  ctx.fill();
  ctx.stroke();

  // Inner plush cream/ermine shoulder mantle collar
  ctx.beginPath();
  ctx.moveTo(cx - 24, topY - 4);
  ctx.quadraticCurveTo(cx - 43, torsoY + 4, cx - 41, torsoY + 20);
  ctx.quadraticCurveTo(cx - 28, torsoY + 23, cx - 22, torsoY + 14);
  ctx.lineTo(cx + 22, torsoY + 14);
  ctx.quadraticCurveTo(cx + 28, torsoY + 23, cx + 41, torsoY + 20);
  ctx.quadraticCurveTo(cx + 43, torsoY + 4, cx + 24, topY - 4);
  ctx.closePath();
  ctx.fillStyle = palette.capeTrim;
  ctx.fill();
  ctx.stroke();

  // Subtle gold trim piping along the outer cape shoulder contour
  ctx.beginPath();
  ctx.moveTo(cx - 45, torsoY + 24);
  ctx.quadraticCurveTo(cx - 47, botY - 12, cx - 40, botY - 4);
  ctx.moveTo(cx + 45, torsoY + 24);
  ctx.quadraticCurveTo(cx + 47, botY - 12, cx + 40, botY - 4);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = palette.capeGold;
  ctx.stroke();
  ctx.restore();
}

/** Back-view short royal shoulder cape sitting above the swaying waist bow. */
function drawRoyalBackShoulderCape(
  ctx: CanvasRenderingContext2D,
  palette: RoyalOwnerPaletteSpec
): void {
  const topY = ROYAL_HEADWEAR.BACK_CAPE_TOP_Y;
  const botY = ROYAL_HEADWEAR.BACK_CAPE_BOTTOM_Y;
  ctx.save();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';

  // Velvet cape drape across the upper back
  ctx.beginPath();
  ctx.moveTo(-25, topY + 2);
  ctx.quadraticCurveTo(-45, topY + 12, -44, botY - 4);
  ctx.quadraticCurveTo(-22, botY + 5, 0, botY + 2);
  ctx.quadraticCurveTo(22, botY + 5, 44, botY - 4);
  ctx.quadraticCurveTo(45, topY + 12, 25, topY + 2);
  ctx.closePath();
  ctx.fillStyle = palette.capeFill;
  ctx.fill();
  ctx.stroke();

  // Gold filigree border just inside cape hem
  ctx.beginPath();
  ctx.moveTo(-39, botY - 6);
  ctx.quadraticCurveTo(0, botY + 1, 39, botY - 6);
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = palette.capeGold;
  ctx.stroke();

  // Subtle velvet drape pleat shades
  ctx.beginPath();
  ctx.moveTo(-16, topY + 18);
  ctx.lineTo(-22, botY - 8);
  ctx.moveTo(16, topY + 18);
  ctx.lineTo(22, botY - 8);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = palette.capeShade;
  ctx.stroke();

  // Plush scalloped ermine fur collar across shoulders
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.moveTo(-26, topY);
  ctx.quadraticCurveTo(-41, topY + 7, -37, topY + 19);
  ctx.quadraticCurveTo(-18, topY + 25, 0, topY + 20);
  ctx.quadraticCurveTo(18, topY + 25, 37, topY + 19);
  ctx.quadraticCurveTo(41, topY + 7, 26, topY);
  ctx.quadraticCurveTo(0, topY + 6, -26, topY);
  ctx.closePath();
  ctx.fillStyle = palette.capeTrim;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Scalloped hem trim clipped flush inside the apron bottom contour. */
function drawApronScallopedHem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  fillStyle: string,
  strokeStyle: string,
  lineWidth: number
): void {
  ctx.save();
  roundedRectPath(ctx, cx - 29, torsoY + 25, 58, 74, 13);
  ctx.clip();
  const hemY = torsoY + 89;
  ctx.beginPath();
  ctx.moveTo(cx - 31, torsoY + 102);
  ctx.lineTo(cx - 31, hemY + 1);
  ctx.quadraticCurveTo(cx - 21, hemY - 4, cx - 12, hemY + 1);
  ctx.quadraticCurveTo(cx, hemY - 4, cx + 12, hemY + 1);
  ctx.quadraticCurveTo(cx + 21, hemY - 4, cx + 31, hemY + 1);
  ctx.lineTo(cx + 31, torsoY + 102);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeStyle;
  ctx.stroke();
  ctx.restore();
}

/** Gold strap buttons + royal crown emblem pin for Hoàng Gia Pastel apron. */
function drawRoyalApronChestAccents(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  palette: RoyalOwnerPaletteSpec
): void {
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = palette.capeGold;
  for (const bx of [cx - 17, cx + 17] as const) {
    ctx.beginPath();
    ctx.arc(bx, torsoY + 28, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Mini royal badge pin on upper-left chest
  ctx.beginPath();
  ctx.arc(cx - 16.5, torsoY + 39, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = palette.capeGold;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - 16.5, torsoY + 39, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = palette.crownGem;
  ctx.fill();
  ctx.restore();
}

/** Plush velvet beret + gold headband + jeweled 3/5-point royal crown (front & back). */
function drawRoyalPastelHeadwear(
  ctx: CanvasRenderingContext2D,
  palette: RoyalOwnerPaletteSpec,
  tier: Exclude<RoyalOwnerSkinTier, 'NONE'>,
  sparklePhase: number,
  isBackView: boolean
): void {
  const R = ROYAL_HEADWEAR;
  // Hair dome under headwear so forehead bangs / back head blend smoothly
  ctx.beginPath();
  ctx.arc(0, -10, 36.5, Math.PI * 1.04, Math.PI * 1.96, false);
  ctx.closePath();
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  const tilt = isBackView ? -R.BERET_TILT_RAD : R.BERET_TILT_RAD;
  ctx.save();
  ctx.rotate(tilt);

  // Soft velvet royal beret crown
  ctx.beginPath();
  ctx.ellipse(0, R.BERET_CY, R.BERET_RX, R.BERET_RY, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.beretFill;
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Gentle pastel puff sheen along top-left
  ctx.beginPath();
  ctx.ellipse(-10, R.BERET_CY - 7, 17, 5, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = palette.beretHighlight;
  ctx.fill();

  // Golden beret headband rim curving cleanly above forehead / back head
  ctx.beginPath();
  ctx.moveTo(-36.5, -18.5);
  ctx.quadraticCurveTo(0, -25, 36.5, -18.5);
  ctx.lineTo(35.5, -13);
  ctx.quadraticCurveTo(0, -19.5, -35.5, -13);
  ctx.closePath();
  ctx.fillStyle = palette.beretBand;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  if (isBackView) {
    // Dainty ruby jewel clasp on the back beret band
    ctx.beginPath();
    ctx.arc(0, -18.5, 3.3, 0, Math.PI * 2);
    ctx.fillStyle = palette.crownGem;
    ctx.fill();
    ctx.stroke();
  }

  // Jeweled royal crown perched centered on the beret
  drawRoyalCrownGraphic(ctx, 0, R.CROWN_BASE_Y, tier, {
    width: palette.crownWidth,
    height: palette.crownHeight,
    tiltRad: -tilt * 0.35,
    sparklePhase,
  });

  ctx.restore();
}

function getBaristaTheme() {
  return getDrinkBarTheme(baristaOutfit.themeId);
}

function getBaristaHatVariant() {
  return getBaristaTheme().slots.characterHat;
}

function hasBaristaThemeHat(): boolean {
  return getBaristaHatVariant() !== 'none';
}

/** Three-point gold crown in head-local coordinates. */
function drawPartyCrown(ctx: CanvasRenderingContext2D): void {
  const P = PARTY_OUTFIT;
  const base = P.CROWN_BASE_Y;
  const top = base - P.CROWN_HEIGHT;
  const w = P.CROWN_HALF_WIDTH;
  ctx.beginPath();
  ctx.moveTo(-w, base);
  ctx.lineTo(-w - 1, top + 3);
  ctx.lineTo(-w * 0.5, base - P.CROWN_HEIGHT * 0.45);
  ctx.lineTo(0, top);
  ctx.lineTo(w * 0.5, base - P.CROWN_HEIGHT * 0.45);
  ctx.lineTo(w + 1, top + 3);
  ctx.lineTo(w, base);
  ctx.closePath();
  ctx.fillStyle = P.CROWN_FILL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = P.CROWN_GEM;
  ctx.beginPath();
  ctx.arc(0, base - 4, 2.4, 0, Math.PI * 2);
  ctx.arc(-w * 0.62, base - 3.5, 1.8, 0, Math.PI * 2);
  ctx.arc(w * 0.62, base - 3.5, 1.8, 0, Math.PI * 2);
  ctx.fill();
}
const OUTLINE_W = 2.6;
const BARISTA_SKIN = DRINK_BAR_PALETTE.SKIN;

export function isCupPickupSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      drink.progress < CUP_PICKUP_END_PROGRESS
  );
}

export function isMatchaGrabSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'matcha' &&
      drink.progress >= MATCHA_MILK_PREP_END_PROGRESS &&
      drink.progress < MATCHA_GRAB_END_PROGRESS
  );
}

export function isMatchaScoopSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'matcha' &&
      drink.progress >= MATCHA_GRAB_END_PROGRESS &&
      drink.progress < MATCHA_SCOOP_END_PROGRESS
  );
}

export function isMatchaReturnSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'matcha' &&
      drink.progress >= MATCHA_SCOOP_END_PROGRESS &&
      drink.progress < MATCHA_SHELF_END_PROGRESS
  );
}

export function isMatchaShelfSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'matcha' &&
      drink.progress >= MATCHA_MILK_PREP_END_PROGRESS &&
      drink.progress < MATCHA_SHELF_END_PROGRESS
  );
}

export function isCacaoGrabSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'cacao' &&
      drink.progress >= MATCHA_MILK_PREP_END_PROGRESS &&
      drink.progress < MATCHA_GRAB_END_PROGRESS
  );
}

export function isCacaoScoopSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'cacao' &&
      drink.progress >= MATCHA_GRAB_END_PROGRESS &&
      drink.progress < MATCHA_SCOOP_END_PROGRESS
  );
}

export function isCacaoReturnSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'cacao' &&
      drink.progress >= MATCHA_SCOOP_END_PROGRESS &&
      drink.progress < MATCHA_SHELF_END_PROGRESS
  );
}

export function isCacaoShelfSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].recipeType === 'cacao' &&
      drink.progress >= MATCHA_MILK_PREP_END_PROGRESS &&
      drink.progress < MATCHA_SHELF_END_PROGRESS
  );
}

export function isSugarButtonSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING') return false;
  return (
    recipeUsesSugarButton(RECIPE_MAP[drink.recipeId]) &&
    drink.progress >= SUGAR_PRESS_START_PROGRESS &&
    drink.progress < DISPENSE_END_PROGRESS
  );
}

const reusableBartenderPourPhysics: PourPhysicsState = {
  tiltFactor: 0,
  streamHeadT: 0,
  streamTailT: 0,
  fillRatio: 0,
  isStreamHittingSurface: false,
};

const reusableBartenderScoopMotion: ScoopMotionState = {
  batchIndex: 0,
  batchCount: 1,
  stepProgress: 0,
  cycleT: 0,
  carryT: 0,
  tipFactor: 0,
  isLoaded: false,
};

const reusableScoopArcPoint: Point2D = { x: 0, y: 0 };

/** Ordered bottom toppings for the cup (built-in pearls, ordered pearls, and sinking jellies). */
export function resolveBottomToppingsForDrink(drink: ActiveDrink): ToppingId[] {
  const recipe = RECIPE_MAP[drink.recipeId];
  const hasBuiltInBoba = Boolean(recipe.hasBoba) && !drink.noBuiltInPearls;
  if (drink.mishap?.kind === 'forgot_topping') {
    return hasBuiltInBoba ? ['boba_pearls'] : [];
  }
  return resolveCupBottomToppings(hasBuiltInBoba, drink.toppings);
}

/**
 * Resolves the active bottom-topping kind and shared progress-driven scoop motion
 * (shared cleanly between `drawBartender.ts` and `drinkBarLoop.ts` tray highlight).
 */
export function resolveBottomScoopState(
  drink: ActiveDrink,
  outMotion: ScoopMotionState = reusableBartenderScoopMotion
): ToppingId | null {
  const bottomToppings = resolveBottomToppingsForDrink(drink);
  if (bottomToppings.length === 0) return null;

  const isShakerOrder = drinkUsesShaker(drink);
  const [basePearlStart, basePearlEnd] = resolvePearlScoopWindow(drink.recipeId);
  const shakerToolPrepEnd = resolveShakerToolPrepEnd(drink.recipeId);
  if (isShakerOrder && drink.progress < shakerToolPrepEnd) {
    const shakerStart = resolveShakerMachineStartProgress(drink.recipeId);
    const shakerBottomEnd = drink.iceLevel !== 'NONE' ? (shakerStart + shakerToolPrepEnd) * 0.5 : shakerToolPrepEnd;
    fillScoopMotionOut(drink.progress, shakerStart, shakerBottomEnd, 1, outMotion);
    return bottomToppings[0];
  }

  if (isShakerOrder && bottomToppings.length >= 2) {
    const remaining = bottomToppings.length - 1;
    fillScoopMotionOut(drink.progress, basePearlStart, basePearlEnd, remaining, outMotion);
    return bottomToppings[Math.min(bottomToppings.length - 1, outMotion.batchIndex + 1)];
  }

  let batchCount = 1;
  if (!isShakerOrder) {
    batchCount = bottomToppings.length >= 2 ? bottomToppings.length : 2;
  }
  fillScoopMotionOut(drink.progress, basePearlStart, basePearlEnd, batchCount, outMotion);
  return bottomToppings.length >= 2
    ? bottomToppings[Math.min(bottomToppings.length - 1, outMotion.batchIndex)]
    : bottomToppings[0];
}

export function isBobaScoopSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING') return false;
  if (resolveBottomToppingsForDrink(drink).length === 0) return false;
  const [startProgress, endProgress] = resolvePearlScoopWindow(drink.recipeId);
  return drink.progress >= startProgress && drink.progress < endProgress;
}

export function isBrownSugarCoatSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      RECIPE_MAP[drink.recipeId].hasTigerStripe &&
      drink.progress >= BROWN_SUGAR_COAT_START_PROGRESS &&
      drink.progress < BROWN_SUGAR_COAT_END_PROGRESS
  );
}

export function isFridgeGrabSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING') return false;
  const recipe = RECIPE_MAP[drink.recipeId];
  if (
    (recipe.recipeType === 'juice_smoothie' || recipe.id === 'coconut_coffee') &&
    drink.progress >= CUP_PICKUP_END_PROGRESS &&
    drink.progress < TEA_URN_DISPENSE_END_PROGRESS
  ) {
    return true;
  }
  if (
    (recipe.id === 'strawberry_milk_tea' || recipe.id === 'lychee_tea') &&
    drink.progress >= 78 &&
    drink.progress < 81
  ) {
    return true;
  }
  // Fridge cream fetch: door opens just before the barista arrives and closes as they leave
  if (
    getRecipeCreamSpec(recipe.id) &&
    drink.progress >= CREAM_FRIDGE_ARRIVE_PROGRESS - 0.5 &&
    drink.progress < CREAM_FRIDGE_LEAVE_PROGRESS
  ) {
    return true;
  }
  return false;
}

export function isShakerLiftSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      drinkUsesShaker(drink) &&
      drink.progress >= 56 &&
      drink.progress < SHAKER_LIFT_END_PROGRESS
  );
}

export function isShakerDetachedSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING') return false;
  if (!drinkUsesShaker(drink)) return false;
  if (drink.recipeId === 'coconut_coffee') {
    return drink.progress >= 56 && drink.progress < 70;
  }
  // Back in its clamp once the main pour is done (milk teas 74%, cream drinks 67%, fruit teas 78%)
  return drink.progress >= 56 && drink.progress < resolveMainPourEndProgress(drink.recipeId);
}

const SHAKER_FULL_RATIO = 0.94;
/** Level after the prep jug is poured in; the ice brings it up to full. */
const SHAKER_POURED_RATIO = 0.72;
/** Coconut coffee step 1: ice first (to this level), then the coconut cream. */
const COCONUT_SHAKER_ICE_RATIO = 0.3;
const COCONUT_SHAKER_ICE_END_PROGRESS = 15.5;
/** Share of the lid beat after which the lid sits on the shaker. */
const SHAKER_LID_ON_AT = 0.5;
/** Open mouth of the shaker in the machine's right clamp. */
const SHAKER_MOUTH_Y = BAR_STATION_COORDS.SHAKER_CLAMPED_CENTER_Y - 16;

/**
 * Liquid level (0..1) in the shaker clamped in the machine: rises while the barista fills it (start of step 2,
 * coconut coffee in step 1), stays full while it shakes, and is 0 once it is lifted out to pour.
 */
export function resolveShakerMachineFillRatio(drink: ActiveDrink | null): number {
  if (!drink || drink.phase !== 'BREWING' || !drinkUsesShaker(drink)) return 0;
  const p = drink.progress;
  if (p >= 56) return 0;
  if (drink.recipeId === 'coconut_coffee') {
    if (p < COCONUT_SHAKER_FILL_START_PROGRESS) return 0;
    if (p < COCONUT_SHAKER_ICE_END_PROGRESS) {
      return (
        (COCONUT_SHAKER_ICE_RATIO * (p - COCONUT_SHAKER_FILL_START_PROGRESS)) /
        (COCONUT_SHAKER_ICE_END_PROGRESS - COCONUT_SHAKER_FILL_START_PROGRESS)
      );
    }
    if (p < DISPENSE_END_PROGRESS) {
      return (
        COCONUT_SHAKER_ICE_RATIO +
        ((SHAKER_FULL_RATIO - COCONUT_SHAKER_ICE_RATIO) * (p - COCONUT_SHAKER_ICE_END_PROGRESS)) /
          (DISPENSE_END_PROGRESS - COCONUT_SHAKER_ICE_END_PROGRESS)
      );
    }
    return SHAKER_FULL_RATIO;
  }
  const loadStart = resolveShakerLoadStartProgress(drink.recipeId);
  if (p < loadStart) return 0;
  const beat = resolveShakerLoadBeat(drink);
  if (beat === 'pour') {
    const pouredTo = drink.iceLevel === 'NONE' ? SHAKER_FULL_RATIO : SHAKER_POURED_RATIO;
    return pouredTo * resolveShakerLoadBeatT(drink, 'pour');
  }
  if (beat === 'ice') {
    return SHAKER_POURED_RATIO + (SHAKER_FULL_RATIO - SHAKER_POURED_RATIO) * resolveShakerLoadBeatT(drink, 'ice');
  }
  return SHAKER_FULL_RATIO;
}

/** The machine shakes once the shaker is loaded and started, until the end of step 2. */
export function isShakerMachineRunning(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      drinkUsesShaker(drink) &&
      getBrewStep(drink.progress, drink.recipeId).action === 'tool_prep' &&
      drink.progress >= resolveShakerMachineStartProgress(drink.recipeId)
  );
}

/** Lid off while the shaker is being filled (coconut coffee from its step-1 ice), back on halfway through the lid beat. */
export function isShakerLidOffSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING' || !drinkUsesShaker(drink)) return false;
  if (
    drink.recipeId === 'coconut_coffee' &&
    drink.progress >= COCONUT_SHAKER_FILL_START_PROGRESS &&
    drink.progress < DISPENSE_END_PROGRESS
  ) {
    return true;
  }
  const beat = resolveShakerLoadBeat(drink);
  if (beat === 'pour' || beat === 'ice') return true;
  return beat === 'lid' && resolveShakerLoadBeatT(drink, 'lid') < SHAKER_LID_ON_AT;
}

export function isLidPickupSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      drink.progress >= resolveLidPickupStartProgress(drink) &&
      drink.progress < LID_PICKUP_END_PROGRESS
  );
}

/** Spooning jelly / flan onto the drink (84–87.5%), before the lid. */
export function isTopToppingScoopSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      hasTopToppingScoop(drink) &&
      drink.progress >= TOP_TOPPING_SCOOP_START_PROGRESS &&
      drink.progress < TOP_TOPPING_SCOOP_END_PROGRESS
  );
}

export function isStrawInsertSubstep(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.phase === 'BREWING' &&
      !isHotDrinkOrder(drink) &&
      drink.progress >= STRAW_INSERT_START_PROGRESS &&
      drink.progress < 100
  );
}

export function isHoldingOatsideSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING') {
    return false;
  }
  const recipe = RECIPE_MAP[drink.recipeId];
  if (recipe.id === 'brown_sugar_milk') {
    return drink.progress >= CUP_PICKUP_END_PROGRESS && drink.progress < DISPENSE_END_PROGRESS;
  }
  if (recipe.id === 'taro_milk_tea') {
    return (
      drink.progress >= CUP_PICKUP_END_PROGRESS &&
      drink.progress < TEA_URN_DISPENSE_END_PROGRESS
    );
  }
  if (recipe.recipeType === 'cacao') {
    return (
      drink.progress >= CUP_PICKUP_END_PROGRESS &&
      drink.progress < MATCHA_MILK_PREP_END_PROGRESS
    );
  }
  if (recipe.recipeType !== 'matcha') {
    return false;
  }
  if (
    drink.progress >= CUP_PICKUP_END_PROGRESS &&
    drink.progress < MATCHA_MILK_PREP_END_PROGRESS
  ) {
    return true;
  }
  const action = getBrewStep(drink.progress, drink.recipeId).action;
  if (action !== 'pour_mix') return false;
  return resolvePourRatio(drink) <= MATCHA_MILK_SPLIT_RATIO + 0.05;
}

export function isHoldingSodaBottleSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING' || RECIPE_MAP[drink.recipeId].recipeType !== 'soda') {
    return false;
  }
  const action = getBrewStep(drink.progress, drink.recipeId).action;
  if (action !== 'pour_mix') return false;
  return resolveSodaPourRatio(drink) > SODA_SYRUP_SPLIT_RATIO && drink.progress < 78;
}

function computeDozeBlend(
  idle: Readonly<IdleFrame> | null
): number {
  if (!idle || idle.phase !== 'DOZE') return 0;
  const enterSec = 1.0;
  const inT = clamp01(idle.phaseElapsed / enterSec);
  return inT * inT * (3 - 2 * inT);
}

const reusableIdlePose = {
  bobOffset: 0,
  headTilt: 0,
  dozeBlend: 0,
  yawnPeak: 0,
  yawnSettle: 0,
  lookOffsetX: 0,
  lookOffsetY: 0,
};

function computeIdlePoseSnapshot(
  idle: Readonly<IdleFrame> | null,
  elapsedSec: number
): typeof reusableIdlePose {
  reusableIdlePose.bobOffset = 0;
  reusableIdlePose.headTilt = Math.sin(elapsedSec * 1.45) * 0.024;
  reusableIdlePose.dozeBlend = 0;
  reusableIdlePose.yawnPeak = 0;
  reusableIdlePose.yawnSettle = 0;
  reusableIdlePose.lookOffsetX = 0;
  reusableIdlePose.lookOffsetY = 0;

  if (!idle) return reusableIdlePose;

  if (applyExtraIdlePoseMotion(idle, elapsedSec, reusableIdlePose)) {
    return reusableIdlePose;
  }

  if (idle.phase === 'WIPE') {
    const p = clamp01(idle.phaseElapsed / idle.phaseDuration);
    const inLean = clamp01(p / 0.14);
    const outLean = clamp01((1 - p) / 0.14);
    const leanBlend = Math.min(
      inLean * inLean * (3 - 2 * inLean),
      outLean * outLean * (3 - 2 * outLean)
    );
    const sweep = Math.sin(idle.phaseElapsed * 4.2);
    // Lean gently forward toward counter while wiping so shoulders connect cleanly to counter top
    reusableIdlePose.bobOffset = leanBlend * 36 + Math.abs(sweep) * 2.5 * leanBlend;
    reusableIdlePose.headTilt = sweep * 0.055 * leanBlend;
    return reusableIdlePose;
  }

  if (idle.phase === 'STRETCH_YAWN') {
    const p = clamp01(idle.phaseElapsed / idle.phaseDuration);
    if (p < 0.5) {
      // First ~1.15s: cute stretch up
      const stretchT = p / 0.5;
      const lift = Math.sin(stretchT * Math.PI);
      reusableIdlePose.bobOffset = -lift * 4.0;
      reusableIdlePose.headTilt = -lift * 0.06;
    } else {
      // Second ~1.15s: hand covers mouth for yawn
      const yawnT = (p - 0.5) / 0.5;
      const yawnPeak = Math.sin(yawnT * Math.PI);
      reusableIdlePose.yawnPeak = yawnPeak;
      reusableIdlePose.yawnSettle = yawnT;
      reusableIdlePose.bobOffset = -yawnPeak * 2.0;
      reusableIdlePose.headTilt = 0.06 * yawnPeak;
    }
    return reusableIdlePose;
  }

  if (idle.phase === 'WAVE_CALL') {
    reusableIdlePose.bobOffset = Math.sin(elapsedSec * 3.6) * -2.2;
    reusableIdlePose.headTilt = Math.sin(elapsedSec * 2.4) * 0.08;
    return reusableIdlePose;
  }

  if (idle.phase === 'STAND_READY') {
    // Gentle breathing sway while waiting to serve
    reusableIdlePose.bobOffset = Math.sin(idle.phaseElapsed * CHIBI_REST_ARMS.BREATH_SPEED) * 1.2;
    reusableIdlePose.headTilt = Math.sin(idle.phaseElapsed * 1.4) * 0.035;
    return reusableIdlePose;
  }

  if (idle.phase === 'SIP_DRINK') {
    const sipPulse = Math.max(0, Math.sin(idle.phaseElapsed * 2.1));
    reusableIdlePose.bobOffset = sipPulse * 1.8;
    reusableIdlePose.headTilt = 0.06 * sipPulse;
    return reusableIdlePose;
  }

  if (idle.phase === 'PET_NEKO') {
    reusableIdlePose.bobOffset = Math.sin(idle.phaseElapsed * 3.5) * -1.8;
    reusableIdlePose.headTilt = 0.08 + Math.sin(idle.phaseElapsed * 4.0) * 0.04;
    return reusableIdlePose;
  }

  if (idle.phase === 'IDLE_GROOVE') {
    reusableIdlePose.bobOffset = Math.abs(Math.sin(elapsedSec * 4.4)) * -4.2;
    reusableIdlePose.headTilt = Math.sin(elapsedSec * 2.2) * 0.11;
    return reusableIdlePose;
  }

  if (idle.phase === 'CHECK_PHONE') {
    reusableIdlePose.bobOffset = 4.5 + Math.sin(elapsedSec * 1.8) * 0.8;
    reusableIdlePose.headTilt = 0.07 + Math.sin(idle.phaseElapsed * 1.5) * 0.025;
    return reusableIdlePose;
  }

  if (idle.phase === 'CHIN_REST') {
    reusableIdlePose.bobOffset = 10 + Math.sin(elapsedSec * 1.6) * 1.2;
    reusableIdlePose.headTilt = -0.09 + Math.sin(idle.phaseElapsed * 1.2) * 0.03;
    return reusableIdlePose;
  }

  if (idle.phase === 'OPENING_PREP') {
    const stretch = Math.sin(clamp01(idle.phaseElapsed / 1.4) * Math.PI);
    reusableIdlePose.bobOffset = -stretch * 3.5;
    reusableIdlePose.headTilt = Math.sin(idle.phaseElapsed * 2.5) * 0.06;
    return reusableIdlePose;
  }

  if (idle.phase === 'POLISH_CUP') {
    reusableIdlePose.bobOffset = Math.sin(idle.phaseElapsed * 3.2) * 1.4;
    reusableIdlePose.headTilt = 0.06 + Math.sin(idle.phaseElapsed * 2.4) * 0.03;
    return reusableIdlePose;
  }

  if (idle.phase === 'CHECK_MACHINE') {
    reusableIdlePose.bobOffset = 2.0 + Math.sin(idle.phaseElapsed * 2.0) * 1.0;
    reusableIdlePose.headTilt = -0.08 + Math.sin(idle.phaseElapsed * 1.6) * 0.025;
    return reusableIdlePose;
  }

  if (idle.phase === 'LOOK_OUTSIDE') {
    reusableIdlePose.bobOffset = Math.sin(idle.phaseElapsed * 1.4) * 1.0;
    reusableIdlePose.headTilt = -0.11 + Math.sin(idle.phaseElapsed * 1.1) * 0.03;
    return reusableIdlePose;
  }

  if (idle.phase === 'ADJUST_APRON') {
    reusableIdlePose.bobOffset = Math.abs(Math.sin(elapsedSec * 4.2)) * -1.8;
    reusableIdlePose.headTilt = Math.sin(elapsedSec * 2.1) * 0.05;
    return reusableIdlePose;
  }

  if (idle.phase === 'DOZE') {
    const dozeBlend = computeDozeBlend(idle);
    const breathe = Math.sin(elapsedSec * 2.0) * 1.8 * dozeBlend;
    reusableIdlePose.dozeBlend = dozeBlend;
    reusableIdlePose.bobOffset = dozeBlend * 104 + breathe;
    reusableIdlePose.headTilt = dozeBlend * 0.24;
    return reusableIdlePose;
  }

  if (idle.phase === 'WAKE_LOOK') {
    const startleHop = -7.0 * Math.exp(-idle.phaseElapsed * 4.5);
    reusableIdlePose.bobOffset = startleHop;
    reusableIdlePose.headTilt = Math.sin(idle.phaseElapsed * 5.2) * 0.15;
    return reusableIdlePose;
  }

  return reusableIdlePose;
}

function resolveShakerMultitaskKind(drink: ActiveDrink): 'pearls' | 'ice' | 'cup' {
  const hasBottom = resolveBottomToppingsForDrink(drink).length > 0;
  const startProg = resolveShakerMachineStartProgress(drink.recipeId);
  const toolPrepEnd = resolveShakerToolPrepEnd(drink.recipeId);
  const shakeT = clamp01((drink.progress - startProg) / Math.max(1, toolPrepEnd - startProg));
  if (hasBottom && (drink.iceLevel === 'NONE' || shakeT < 0.5)) {
    return 'pearls';
  }
  if (drink.iceLevel !== 'NONE') {
    return 'ice';
  }
  return 'cup';
}

export function resolveTargetBaristaX(
  drink: ActiveDrink | null,
  isDancing: boolean,
  isWaving = false,
  idleFrame: Readonly<IdleFrame> | null = null
): number {
  if (isDancing) {
    return BARISTA_CENTER_X;
  }
  if (!drink || drink.phase !== 'BREWING') {
    if (!isWaving && !drink) {
      if (idleFrame?.phase === 'PET_NEKO') {
        return 516;
      }
      if (idleFrame) {
        const extraX = resolveExtraIdleTargetX(idleFrame.phase, idleFrame.phaseElapsed, idleFrame);
        if (extraX !== null) return extraX;
      }
    }
    return BARISTA_CENTER_X;
  }

  if (isMishapHolding(drink) && drink.mishap) {
    return MISHAP_STAND_X[drink.mishap.kind];
  }

  // Sub-step 0..7%: Walk right to Cup Stack (x=502), pick cup, then carry back to center coaster (x=360)
  if (isCupPickupSubstep(drink)) {
    const pickupT = clamp01(drink.progress / CUP_PICKUP_END_PROGRESS);
    return pickupT < 0.45 ? 452 : BARISTA_CENTER_X;
  }

  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  const action = getBrewStep(drink.progress, drink.recipeId).action;
  if (action === 'dispense') {
    if (isMatchaGrabSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_MILK_PREP_END_PROGRESS) /
          (MATCHA_GRAB_END_PROGRESS - MATCHA_MILK_PREP_END_PROGRESS)
      );
      return t < 0.45 ? 448 : 408;
    }
    if (isMatchaScoopSubstep(drink)) return 408;
    if (isMatchaReturnSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_SCOOP_END_PROGRESS) /
          (MATCHA_SHELF_END_PROGRESS - MATCHA_SCOOP_END_PROGRESS)
      );
      return t < 0.4 ? 408 : 448;
    }
    if (isSugarButtonSubstep(drink)) return 194;
    if (isCacaoGrabSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_MILK_PREP_END_PROGRESS) /
          (MATCHA_GRAB_END_PROGRESS - MATCHA_MILK_PREP_END_PROGRESS)
      );
      return t < 0.45 ? 290 : 408;
    }
    if (isCacaoScoopSubstep(drink)) return 408;
    if (isCacaoReturnSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_SCOOP_END_PROGRESS) /
          (MATCHA_SHELF_END_PROGRESS - MATCHA_SCOOP_END_PROGRESS)
      );
      return t < 0.4 ? 408 : 290;
    }
    if (recipe.id === 'thai_tea') return BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X + 8;
    if (recipe.id === 'thai_green_tea') return BAR_STATION_COORDS.TEA_URN_2_SPIGOT_X + 8;
    if (recipe.id === 'thai_red_tea') return BAR_STATION_COORDS.TEA_URN_3_SPIGOT_X + 8;
    if (recipe.id === 'strawberry_milk_tea') {
      return drink.progress < 13.76 ? BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X + 8 : 346;
    }
    if (recipe.id === 'taro_milk_tea') {
      return drink.progress < TEA_URN_DISPENSE_END_PROGRESS ? 408 : 418;
    }
    if (recipe.id === 'brown_sugar_milk') return 408;
    if (recipe.id === 'coconut_coffee') {
      if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) return 556;
      // Ice from the bin, then coconut cream, both go into the shaker in the machine
      if (drink.progress < COCONUT_SHAKER_ICE_END_PROGRESS) return 160;
      return 148;
    }
    if (pipeline === 'fruit_tea') {
      if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) return BAR_STATION_COORDS.TEA_URN_4_SPIGOT_X;
      return SYRUP_BOTTLE_POSITIONS[recipe.syrupSlot ?? 2].standX;
    }
    // Cà phê sữa: the machine extracts on its own while the barista pours condensed milk into the cup
    if (recipe.milkFirstWhisk) return BARISTA_CENTER_X;
    if (pipeline === 'coffee') return 508;
    if (pipeline === 'cacao') return 408;
    if (pipeline === 'soda') return SYRUP_BOTTLE_POSITIONS[recipe.syrupSlot ?? 2].standX;
    if (pipeline === 'matcha') return 408;
    if (pipeline === 'juice_smoothie') {
      return isFridgeGrabSubstep(drink) ? 556 : 296;
    }
    return 296;
  }

  if (action === 'tool_prep') {
    if (recipe.milkFirstWhisk) return BARISTA_CENTER_X;
    if (isJuiceJuicingSubstep(drink)) return 296;
    if (drinkUsesShaker(drink)) {
      if (isShakerMachineRunning(drink)) {
        const task = resolveShakerMultitaskKind(drink);
        if (task === 'pearls') return 286;
        if (task === 'ice') return 304;
        return BARISTA_CENTER_X;
      }
      return 148;
    }
    if (pipeline === 'juice_smoothie') return 296;
    return 408;
  }

  if (action === 'add_ice') {
    // Coconut coffee extracts its espresso here; ordered bottom toppings get scooped first
    if (recipe.id === 'coconut_coffee' && !isBobaScoopSubstep(drink)) return 508;
    if (isBobaScoopSubstep(drink)) return 286;
    if (isBrownSugarCoatSubstep(drink)) return BARISTA_CENTER_X;
    if (drink.iceLevel === 'NONE') return BARISTA_CENTER_X;
    return 304;
  }

  if (
    action === 'pour_mix' &&
    getRecipeCreamSpec(drink.recipeId) &&
    drink.progress >= CREAM_POUR_END_PROGRESS &&
    drink.progress < CREAM_FRIDGE_LEAVE_PROGRESS
  ) {
    return CREAM_FRIDGE_STAND_X;
  }

  if (action === 'pour_mix' && isShakerLiftSubstep(drink)) {
    const liftT = clamp01((drink.progress - 56) / (SHAKER_LIFT_END_PROGRESS - 56));
    return liftT < 0.45 ? 188 : BARISTA_CENTER_X;
  }

  if (
    action === 'pour_mix' &&
    recipe.id === 'coconut_coffee' &&
    drink.progress >= 70 &&
    drink.progress < 73
  ) {
    return 508;
  }

  if (isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress)) {
    return 508;
  }

  if (
    action === 'pour_mix' &&
    (recipe.id === 'strawberry_milk_tea' || recipe.id === 'lychee_tea') &&
    drink.progress >= 78 &&
    drink.progress < 81
  ) {
    return 556;
  }

  if (action === 'seal' && isTopToppingScoopSubstep(drink)) {
    return TOPPING_TRAY_STAND_X;
  }

  if (action === 'seal' && isLidPickupSubstep(drink)) {
    const lidStart = resolveLidPickupStartProgress(drink);
    const lidT = clamp01((drink.progress - lidStart) / (LID_PICKUP_END_PROGRESS - lidStart));
    return lidT < 0.45 ? 468 : BARISTA_CENTER_X;
  }

  return BARISTA_CENTER_X;
}

/** Bắn Tim draw / release counts mirrored once (bow in the right hand) for targets right of the barista. */
const CUPID_MIRRORED_POSES: ReadonlyMap<number, DanceKeyPose> = new Map(
  [DANCE_CUES.CUPID.DRAW_COUNT, DANCE_CUES.CUPID.RELEASE_COUNT].flatMap((count) => {
    const p = DANCE_KEY_POSES.heart_sway?.[count];
    return p ? [[count, mirrorKeyPose(p)] as const] : [];
  })
);

function resolveKeyPose(poses: readonly DanceKeyPose[], index: number, isCupidMirrored: boolean): DanceKeyPose {
  return (isCupidMirrored && CUPID_MIRRORED_POSES.get(index)) || poses[index];
}

/** Direction of the bow arm in the authored draw pose (left / mirrored right), the zero of the aim rotation. */
const CUPID_BOW_POSE = DANCE_KEY_POSES.heart_sway?.[DANCE_CUES.CUPID.DRAW_COUNT];
const CUPID_BOW_BASE_ANGLE_LEFT = CUPID_BOW_POSE ? Math.atan2(CUPID_BOW_POSE.ly, CUPID_BOW_POSE.lx) : Math.PI;
const CUPID_BOW_BASE_ANGLE_RIGHT = CUPID_BOW_POSE ? Math.atan2(CUPID_BOW_POSE.ly, -CUPID_BOW_POSE.lx) : 0;

function isCupidBowCount(index: number): boolean {
  return index === DANCE_CUES.CUPID.DRAW_COUNT || index === DANCE_CUES.CUPID.RELEASE_COUNT;
}

// One beat = PI radians of beat phase; tempo comes from the dance catalog (same as the music track)
const DANCE_BPM_OMEGA: Readonly<Record<DanceStyle, number>> = Object.fromEntries(
  DANCE_CATALOG.map((entry) => [entry.style, (entry.bpm / 60) * Math.PI])
) as Record<DanceStyle, number>;

const DANCE_AMP_MAP: Readonly<Record<DanceStyle, number>> = {
  heart_sway: 0.9,
  groove_wave: 1.05,
  party_hype: 1.25,
  super_spin: 1.35,
  hay_hay: 1.15,
  lang_la: 1.1,
  meo_meo: 1.0,
  rua_tay: 1.0,
  chat_thit: 1.1,
  tinh_tang: 1.0,
  cuoi_ngua: 1.1,
  apt: 1.1,
};

/** Dances whose arms reach overhead / wide (longer wrist reach than the compact groove moves). */
const WIDE_REACH_DANCE_STYLES: ReadonlySet<DanceStyle> = new Set<DanceStyle>([
  'heart_sway',
  'super_spin',
  'hay_hay',
  'lang_la',
  'meo_meo',
  'tinh_tang',
  'cuoi_ngua',
  'apt',
]);

/** Dances evaluated one key per beat, drawn with articulated legs (planted feet, knees, hops and kicks). */
const BEAT_LEVEL_DANCE_STYLES: ReadonlySet<DanceStyle> = new Set<DanceStyle>(['lang_la', 'cuoi_ngua', 'apt', 'hay_hay']);

const PARTY_HYPE_CHOREO = {
  BEAT_HZ: 138 / 60,
  CYCLE_BEATS: 8,
  FRONT_END_BEAT: 2.8,
  SPIN_TO_BACK_END_BEAT: 3.55,
  HIP_STAGE_ONE_END_BEAT: 5.2,
  BACK_END_BEAT: 7.25,
  PEEK_RIGHT_START_BEAT: 4.05,
  PEEK_RIGHT_END_BEAT: 5.15,
  PEEK_LEFT_START_BEAT: 5.65,
  PEEK_LEFT_END_BEAT: 6.85,
  MIN_BODY_SCALE_X: 0.24,
  FRONT_SWAY_X: 11.5,
  FRONT_BOUNCE_Y: 11.0,
  HIP_SHAKE_X: 14.5,
  HIP_TILT_RAD: 0.19,
  BACK_BOUNCE_Y: 8.8,
  LEG_HOP_PX: 8.5,
} as const;

const MAX_DANCE_ARM_REACH = 60;
const MAX_HEART_ARCH_ARM_REACH = 98;
const MIN_DANCE_ARM_REACH = 18;
const MAX_ELBOW_BEND_PX = 32;

/**
 * Chibi resting arms: hands rest at the bottom edge of the apron (about 64 px from the shoulder,
 * ~40% shorter than the old counter-reaching idle pose), elbows bowed slightly outward.
 */
const CHIBI_REST_ARMS = {
  /** Hand height below the shoulder joint. */
  HAND_DROP_PX: 64,
  /** Hand distance from the body center line (hands sit in front of the apron). */
  HAND_INSET_X: 19,
  BREATH_AMPLITUDE_PX: 1.6,
  BREATH_SPEED: 2.2,
} as const;

/**
 * Reach & retract smoothing: when an arm's target jumps (new brew sub-step, task finished), the hand glides
 * there instead of teleporting. Continuous motions (pumping, scooping, shaking) pass through untouched.
 */
const ARM_REACH_SMOOTHING = {
  /** Target moves larger than this within one frame count as a jump. */
  JUMP_PX: 18,
  /** Exponential glide rate (1/s); ~0.18 s to cover 95% of a jump. */
  GLIDE_RATE: 16,
  /** A side that was not drawn for this long restarts without smoothing. */
  STALE_SEC: 0.3,
} as const;
const MAX_CHIBI_ARM_REACH = 200;

const baristaRigSpring = {
  smoothWalkVel: 0,
  hairLagX: 0,
  hairBobY: 0,
  bodyLeanRad: 0,
  faceShiftX: 0,
};

function stepBaristaRigSpring(walkVelocity: number, bob: number, isDancing: boolean): void {
  const targetVel = isDancing ? 0 : walkVelocity;
  baristaRigSpring.smoothWalkVel += (targetVel - baristaRigSpring.smoothWalkVel) * 0.22;
  const vel = baristaRigSpring.smoothWalkVel;
  baristaRigSpring.bodyLeanRad = Math.max(-0.055, Math.min(0.055, vel * 0.00042));
  baristaRigSpring.faceShiftX = Math.max(-3.2, Math.min(3.2, vel * 0.014));
  const targetLagX = Math.max(-6, Math.min(6, -vel * 0.028));
  baristaRigSpring.hairLagX += (targetLagX - baristaRigSpring.hairLagX) * 0.24;
  const targetHairBob = Math.max(-3, Math.min(3, -bob * 0.28));
  baristaRigSpring.hairBobY += (targetHairBob - baristaRigSpring.hairBobY) * 0.28;
}
const DANCE_COUNTER_CLEAR_Y = STAGE_METRICS.COUNTER_TOP_Y - 12;

const DANCE_NOTE_X_OFFSETS: readonly number[] = [-68, -42, 42, 68];
const DANCE_NOTE_SYMBOLS: readonly string[] = ['♪', '♫', '♫', '♪'];
const DANCE_NOTE_COLORS: readonly string[] = ['#F0788C', '#F7C95B', '#7FC8D9', '#A7D397'];

// Reusable mutable dance & joint-clamp buffers (zero per-frame allocations at 30 FPS)
const reusableDanceMotion: DanceMotion = {
  isMirrored: false,
  accentColors: DANCE_CATALOG[0].accentColors,
  fxSpeedScale: 1,
  isDancing: false,
  style: 'heart_sway',
  blend: 0,
  swayX: 0,
  bounceY: 0,
  headTiltRad: 0,
  beatPhase: 0,
  beatPulse: 0,
  beatIndex: 0,
  leftHandX: BARISTA_CENTER_X - 46,
  leftHandY: BARISTA_HEAD_Y - 8,
  rightHandX: BARISTA_CENTER_X + 46,
  rightHandY: BARISTA_HEAD_Y - 8,
  leftElbowBiasX: -12,
  leftElbowBiasY: 14,
  rightElbowBiasX: 12,
  rightElbowBiasY: 14,
  leftForearmX: 0,
  leftForearmY: 0,
  rightForearmX: 0,
  rightForearmY: 0,
  showCenterHeart: false,
  heartPulseScale: 1,
  heartArchCubic: {
    enabled: false,
    cp1Lx: 0,
    cp1Ly: 0,
    cp2Lx: 0,
    cp2Ly: 0,
    endLx: 0,
    endLy: 0,
    cp1Rx: 0,
    cp1Ry: 0,
    cp2Rx: 0,
    cp2Ry: 0,
    endRx: 0,
    endRy: 0,
  },
  leftHandShape: 'round',
  rightHandShape: 'round',
  face: 'happy',
  leftHandPop: 0,
  rightHandPop: 0,
  poseCount: 0,
  countFrac: 0,
  beatFrac: 0,
  spinProgress: -1,
  turnScaleX: 1,
  isBackFacing: false,
  hipShakeX: 0,
  hipTiltRad: 0,
  legBeatOffset: 0,
  peekDir: 0,
  bodyLeanRad: 0,
  ninjaPhase: 0,
  ninjaCloneSeal: 0,
  ninjaPoof: 0,
  ninjaPhase3Sec: 0,
  ninjaSnap: 0,
  ninjaSmokeCue: false,
  danceLegs: createDanceLegFrame(),
};

/** Articulated leg targets of this frame (smoothed into reusableDanceMotion.danceLegs). */
const reusableDanceLegTarget = createDanceLegFrame();

const reusableTargetMotion = {
  swayX: 0,
  bounceY: 0,
  headTiltRad: 0,
  leftHandX: BARISTA_CENTER_X - 46,
  leftHandY: BARISTA_HEAD_Y - 8,
  rightHandX: BARISTA_CENTER_X + 46,
  rightHandY: BARISTA_HEAD_Y - 8,
  leftElbowBiasX: -12,
  leftElbowBiasY: 14,
  rightElbowBiasX: 12,
  rightElbowBiasY: 14,
  leftForearmX: 0,
  leftForearmY: 0,
  rightForearmX: 0,
  rightForearmY: 0,
  turnScaleX: 1,
  hipShakeX: 0,
  hipTiltRad: 0,
  legBeatOffset: 0,
  peekDir: 0,
  bodyLeanRad: 0,
};

const clampedWristScratch = { x: 0, y: 0 };

function clampDanceWristTarget(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  out: { x: number; y: number },
  maxReach = MAX_DANCE_ARM_REACH
): void {
  let dx = tx - sx;
  let dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxReach && dist > 0.001) {
    const scale = maxReach / dist;
    dx *= scale;
    dy *= scale;
  } else if (dist < MIN_DANCE_ARM_REACH && dist > 0.001) {
    const scale = MIN_DANCE_ARM_REACH / dist;
    dx *= scale;
    dy *= scale;
  }
  out.x = sx + dx;
  out.y = Math.min(DANCE_COUNTER_CLEAR_Y, sy + dy);
}

export function resetDanceJointTransition(): void {
  reusableDanceMotion.blend = 0;
  reusableDanceMotion.turnScaleX = 1;
  reusableDanceMotion.isBackFacing = false;
  reusableDanceMotion.hipShakeX = 0;
  reusableDanceMotion.hipTiltRad = 0;
  reusableDanceMotion.legBeatOffset = 0;
  reusableDanceMotion.peekDir = 0;
  reusableDanceMotion.bodyLeanRad = 0;
  reusableDanceMotion.ninjaPhase = 0;
  reusableDanceMotion.ninjaCloneSeal = 0;
  reusableDanceMotion.ninjaPoof = 0;
}

function computePartyHypeTurnScaleX(cycleBeat: number): number {
  if (cycleBeat < PARTY_HYPE_CHOREO.FRONT_END_BEAT) {
    return 1;
  }
  if (cycleBeat < PARTY_HYPE_CHOREO.SPIN_TO_BACK_END_BEAT) {
    const u =
      (cycleBeat - PARTY_HYPE_CHOREO.FRONT_END_BEAT) /
      (PARTY_HYPE_CHOREO.SPIN_TO_BACK_END_BEAT - PARTY_HYPE_CHOREO.FRONT_END_BEAT);
    return Math.cos(u * Math.PI);
  }
  if (cycleBeat < PARTY_HYPE_CHOREO.BACK_END_BEAT) {
    return -1;
  }
  const u =
    (cycleBeat - PARTY_HYPE_CHOREO.BACK_END_BEAT) /
    (PARTY_HYPE_CHOREO.CYCLE_BEATS - PARTY_HYPE_CHOREO.BACK_END_BEAT);
  return -Math.cos(u * Math.PI);
}

function populatePartyHypeTargets(
  danceLocalSec: number,
  beatPhase: number,
  halfBeatSin: number,
  beatSin: number,
  beatCos: number,
  amp: number
): void {
  const cycleBeat = (danceLocalSec * PARTY_HYPE_CHOREO.BEAT_HZ) % PARTY_HYPE_CHOREO.CYCLE_BEATS;
  const turnScaleX = computePartyHypeTurnScaleX(cycleBeat);
  reusableTargetMotion.turnScaleX = turnScaleX;

  const isBackHold =
    cycleBeat >= PARTY_HYPE_CHOREO.SPIN_TO_BACK_END_BEAT &&
    cycleBeat < PARTY_HYPE_CHOREO.BACK_END_BEAT;

  if (isBackHold) {
    const hipWave = Math.sin(beatPhase * 2);
    const hipBounce = Math.pow(Math.abs(hipWave), 0.72);
    reusableTargetMotion.swayX = hipWave * 4.5 * amp;
    reusableTargetMotion.bounceY = -hipBounce * PARTY_HYPE_CHOREO.BACK_BOUNCE_Y * amp;
    reusableTargetMotion.hipShakeX = hipWave * PARTY_HYPE_CHOREO.HIP_SHAKE_X * amp;
    reusableTargetMotion.hipTiltRad = hipWave * PARTY_HYPE_CHOREO.HIP_TILT_RAD * amp;
    reusableTargetMotion.headTiltRad = -hipWave * 0.14 * amp;
    reusableTargetMotion.legBeatOffset = hipWave * PARTY_HYPE_CHOREO.LEG_HOP_PX * amp;

    let peekDir = 0;
    if (
      cycleBeat >= PARTY_HYPE_CHOREO.PEEK_RIGHT_START_BEAT &&
      cycleBeat < PARTY_HYPE_CHOREO.PEEK_RIGHT_END_BEAT
    ) {
      peekDir = 1;
    } else if (
      cycleBeat >= PARTY_HYPE_CHOREO.PEEK_LEFT_START_BEAT &&
      cycleBeat < PARTY_HYPE_CHOREO.PEEK_LEFT_END_BEAT
    ) {
      peekDir = -1;
    }
    reusableTargetMotion.peekDir = peekDir;

    const cx = BARISTA_CENTER_X + reusableTargetMotion.swayX;
    const headY = BARISTA_HEAD_Y + reusableTargetMotion.bounceY;
    const torsoY = BARISTA_TORSO_Y + reusableTargetMotion.bounceY;
    const hipBaseX = cx + reusableTargetMotion.hipShakeX * 0.78;
    const hipHandY = torsoY + 72;

    // Screen LEFT shoulder (anatomical right) holds swaying left hip
    reusableTargetMotion.rightHandX = hipBaseX - 31;
    reusableTargetMotion.rightHandY = hipHandY;
    reusableTargetMotion.rightElbowBiasX = -18;
    reusableTargetMotion.rightElbowBiasY = -2;

    // Screen RIGHT shoulder (anatomical left) pumps overhead first, then doubles on swaying hips
    if (cycleBeat < PARTY_HYPE_CHOREO.HIP_STAGE_ONE_END_BEAT) {
      reusableTargetMotion.leftHandX = cx + 46 + hipWave * 8;
      reusableTargetMotion.leftHandY = headY - 26 + Math.abs(beatCos) * 14;
      reusableTargetMotion.leftElbowBiasX = 14;
      reusableTargetMotion.leftElbowBiasY = 14;
    } else {
      reusableTargetMotion.leftHandX = hipBaseX + 31;
      reusableTargetMotion.leftHandY = hipHandY;
      reusableTargetMotion.leftElbowBiasX = 18;
      reusableTargetMotion.leftElbowBiasY = -2;
    }
    return;
  }

  const isSpinning = cycleBeat >= PARTY_HYPE_CHOREO.FRONT_END_BEAT;
  const spinLift = isSpinning ? -Math.sin((1 - Math.abs(turnScaleX)) * Math.PI * 0.5) * 12 * amp : 0;
  reusableTargetMotion.swayX = isSpinning ? 0 : halfBeatSin * PARTY_HYPE_CHOREO.FRONT_SWAY_X * amp;
  reusableTargetMotion.bounceY =
    -Math.pow(Math.abs(beatSin), 0.68) * PARTY_HYPE_CHOREO.FRONT_BOUNCE_Y * amp + spinLift;
  reusableTargetMotion.headTiltRad = isSpinning ? turnScaleX * 0.08 : beatSin * 0.12 * amp;
  reusableTargetMotion.hipShakeX = 0;
  reusableTargetMotion.hipTiltRad = 0;
  reusableTargetMotion.legBeatOffset = beatSin * 6.5 * amp;
  reusableTargetMotion.peekDir = 0;

  const cx = BARISTA_CENTER_X + reusableTargetMotion.swayX;
  const headY = BARISTA_HEAD_Y + reusableTargetMotion.bounceY;
  const pumpMix = 0.5 - 0.5 * Math.cos(beatPhase * 0.5);
  const upPumpL = headY - 30 + Math.abs(beatCos) * 14;
  const upPumpR = headY - 30 + Math.abs(beatSin) * 14;
  const crossPumpL = headY - 6 + beatSin * 20;
  const crossPumpR = headY - 6 - beatSin * 20;
  const localLx = -38 - pumpMix * 8 + beatSin * 6;
  const localRx = 38 + pumpMix * 8 + beatSin * 6;

  reusableTargetMotion.leftHandX = cx + localLx * turnScaleX;
  reusableTargetMotion.leftHandY = upPumpL + (crossPumpL - upPumpL) * pumpMix;
  reusableTargetMotion.rightHandX = cx + localRx * turnScaleX;
  reusableTargetMotion.rightHandY = upPumpR + (crossPumpR - upPumpR) * pumpMix;
  reusableTargetMotion.leftElbowBiasX = -15 * turnScaleX;
  reusableTargetMotion.leftElbowBiasY = 13 + Math.abs(beatSin) * 5;
  reusableTargetMotion.rightElbowBiasX = 15 * turnScaleX;
  reusableTargetMotion.rightElbowBiasY = 13 + Math.abs(beatCos) * 5;
}

function setHandTargets(lx: number, ly: number, rx: number, ry: number): void {
  reusableTargetMotion.leftHandX = lx;
  reusableTargetMotion.leftHandY = ly;
  reusableTargetMotion.rightHandX = rx;
  reusableTargetMotion.rightHandY = ry;
}

function setElbowBias(outX: number, downY: number): void {
  reusableTargetMotion.leftElbowBiasX = -outX;
  reusableTargetMotion.leftElbowBiasY = downY;
  reusableTargetMotion.rightElbowBiasX = outX;
  reusableTargetMotion.rightElbowBiasY = downY;
}

const reusableLangLaOut: LangLaFrameOutput = {
  ninjaPhase: 0,
  ninjaCloneSeal: 0,
  ninjaPoof: 0,
  ninjaPhase3Sec: 0,
  ninjaSnap: 0,
  ninjaSmokeCue: false,
  legs: createDanceLegFrame(),
  leftHandShape: 'round',
  rightHandShape: 'round',
  face: 'happy',
  poseCount: 0,
  countFrac: 0,
  leftHandPop: 0,
  rightHandPop: 0,
  turnScaleX: 1,
  spinProgress: -1,
  bodyLeanRad: 0,
  swayX: 0,
  bounceY: 0,
  headTiltRad: 0,
  hipShakeX: 0,
  hipTiltRad: 0,
  legBeatOffset: 0,
  leftHandX: 0,
  leftHandY: 0,
  rightHandX: 0,
  rightHandY: 0,
  leftElbowBiasX: -14,
  leftElbowBiasY: 12,
  rightElbowBiasX: 14,
  rightElbowBiasY: 12,
};

const reusableMoveState: SignatureMoveMutableState = {
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  headTilt: 0,
  swayExtra: 0,
  hipLean: 0,
  leftHandPop: 0,
  rightHandPop: 0,
  customBobPulse: null,
};

const reusableCowboyOut: BeatDanceFrame = createCowboyFrame();
const reusableAptOut: BeatDanceFrame = createAptFrame();
const reusableHeyHeyOut: BeatDanceFrame = createHeyHeyFrame();

/** Copies a beat-level dance frame (Ảo thuật Ninja, Vũ Điệu Cao Bồi, Tháp Tay Funky, Cổ Động Vui) into this frame's motion targets. */
function applyBeatDanceFrame(frame: BeatDanceFrame): void {
  reusableDanceMotion.showCenterHeart = false;
  copyDanceLegFrame(frame.legs, reusableDanceLegTarget);
  reusableDanceMotion.leftHandShape = frame.leftHandShape;
  reusableDanceMotion.rightHandShape = frame.rightHandShape;
  reusableDanceMotion.face = frame.face;
  reusableDanceMotion.poseCount = frame.poseCount;
  reusableDanceMotion.countFrac = frame.countFrac;
  reusableDanceMotion.leftHandPop = frame.leftHandPop;
  reusableDanceMotion.rightHandPop = frame.rightHandPop;
  reusableDanceMotion.spinProgress = frame.spinProgress;
  reusableTargetMotion.turnScaleX = frame.turnScaleX;
  reusableTargetMotion.peekDir = 0;
  reusableTargetMotion.bodyLeanRad = frame.bodyLeanRad;
  reusableTargetMotion.swayX = frame.swayX;
  reusableTargetMotion.bounceY = frame.bounceY;
  reusableTargetMotion.headTiltRad = frame.headTiltRad;
  reusableTargetMotion.hipShakeX = frame.hipShakeX;
  reusableTargetMotion.hipTiltRad = frame.hipTiltRad;
  reusableTargetMotion.legBeatOffset = frame.legBeatOffset;
  setHandTargets(frame.leftHandX, frame.leftHandY, frame.rightHandX, frame.rightHandY);
  reusableTargetMotion.leftElbowBiasX = frame.leftElbowBiasX;
  reusableTargetMotion.leftElbowBiasY = frame.leftElbowBiasY;
  reusableTargetMotion.rightElbowBiasX = frame.rightElbowBiasX;
  reusableTargetMotion.rightElbowBiasY = frame.rightElbowBiasY;
  reusableTargetMotion.leftForearmX = frame.leftForearmX ?? 0;
  reusableTargetMotion.leftForearmY = frame.leftForearmY ?? 0;
  reusableTargetMotion.rightForearmX = frame.rightForearmX ?? 0;
  reusableTargetMotion.rightForearmY = frame.rightForearmY ?? 0;
}

/**
 * "Ảo thuật Ninja" (style `lang_la`): delegates to the beat-level choreography in danceProfiles.ts.
 */
function populateLangLaTargets(clock: DanceBeatClock, amp: number): void {
  evaluateLangLaChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableLangLaOut);
  applyBeatDanceFrame(reusableLangLaOut);
  reusableDanceMotion.ninjaPhase = reusableLangLaOut.ninjaPhase;
  reusableDanceMotion.ninjaCloneSeal = reusableLangLaOut.ninjaCloneSeal;
  reusableDanceMotion.ninjaPoof = reusableLangLaOut.ninjaPoof;
  reusableDanceMotion.ninjaPhase3Sec = reusableLangLaOut.ninjaPhase3Sec;
  reusableDanceMotion.ninjaSnap = reusableLangLaOut.ninjaSnap;
  reusableDanceMotion.ninjaSmokeCue = reusableLangLaOut.ninjaSmokeCue;
}

/** "Vũ Điệu Cao Bồi" (style `cuoi_ngua`): delegates to the beat-level choreography in danceCowboy.ts. */
function populateCowboyTargets(clock: DanceBeatClock, amp: number): void {
  evaluateCowboyChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableCowboyOut);
  applyBeatDanceFrame(reusableCowboyOut);
}

/** "Tháp Tay Funky" (style `apt`): delegates to the beat-level choreography in danceApt.ts. */
function populateAptTargets(clock: DanceBeatClock, amp: number): void {
  evaluateAptChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableAptOut);
  applyBeatDanceFrame(reusableAptOut);
}

/** "Cổ Động Vui" (style `hay_hay`): delegates to the beat-level choreography in danceHeyHey.ts. */
function populateHeyHeyTargets(clock: DanceBeatClock, amp: number): void {
  evaluateHeyHeyChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableHeyHeyOut);
  applyBeatDanceFrame(reusableHeyHeyOut);
}

/** Rotates the canvas around the hips by the dance's forward lean (shared by the body and arm layers). */
function applyDanceBodyLean(ctx: CanvasRenderingContext2D, dance: DanceMotion): void {
  if (Math.abs(dance.bodyLeanRad) < 0.001) return;
  const pivotX = BARISTA_CENTER_X + dance.swayX;
  const pivotY = STAGE_METRICS.COUNTER_TOP_Y - LANG_LA_DANCE.RUN_LEAN_PIVOT_ABOVE_COUNTER_PX;
  ctx.translate(pivotX, pivotY);
  ctx.rotate(dance.bodyLeanRad);
  ctx.translate(-pivotX, -pivotY);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Key-pose dances (Bắn Tim, Vũ Đạo Idol + the parked ones): one pose per
 * count (2 beats) with a smooth glide between them, plus on-beat knee bounce, hip sway, leg kicks, the signature
 * micro-move of each pose (Pikki thumbs, fist stack, wotagei, bow draw...), hand shapes and faces.
 */
function populatePatternDanceTargets(
  style: DanceStyle,
  clock: DanceBeatClock,
  amp: number
): void {
  const poses = DANCE_KEY_POSES[style];
  if (!poses) return;
  const T = DANCE_KEY_POSE_TIMING;
  const M = DANCE_MOVE_TUNING;
  const motion = reusableDanceMotion;
  const target = reusableTargetMotion;
  const { beatPhase, halfBeatSin, beatSin, beatPos, doubleSin, doubleCos } = clock;
  const countPos = beatPos / T.BEATS_PER_COUNT;
  const count = Math.floor(countPos);
  const countFrac = countPos - count;
  const beatInCount = Math.floor(countFrac * T.BEATS_PER_COUNT);
  const poseCount = count % poses.length;
  // Bắn Tim: the bow turns toward the arrow's target, so the draw / release counts mirror for right targets
  const isCupidMirrored = style === 'heart_sway' && getCupidAim().aimSign > 0;
  const cur = resolveKeyPose(poses, poseCount, isCupidMirrored);
  const prev = count === 0 ? cur : resolveKeyPose(poses, (count - 1) % poses.length, isCupidMirrored);
  const glide = clamp01(countFrac / T.GLIDE_SHARE);
  const g = glide * glide * (3 - 2 * glide);
  const absBeat = Math.abs(beatSin);

  motion.poseCount = poseCount;
  motion.countFrac = countFrac;
  const shapePose = glide >= T.SHAPE_SWITCH_GLIDE ? cur : prev;
  motion.leftHandShape = shapePose.leftHand;
  motion.rightHandShape = shapePose.rightHand;
  motion.face = shapePose.face;
  const archMix = lerpNum(prev.arch ? 1 : 0, cur.arch ? 1 : 0, g);
  motion.heartArchCubic.enabled = archMix >= 0.5;
  motion.showCenterHeart = archMix >= 0.9;
  motion.heartPulseScale = 1.05 + clock.beatPulse * 0.28;

  const bounce = lerpNum(prev.bounce, cur.bounce, g);
  const hipSway = lerpNum(prev.hipSway, cur.hipSway, g);
  let hipLean = lerpNum(prev.hipLean, cur.hipLean, g);
  const kick = lerpNum(prev.kick, cur.kick, g);
  const crouch = lerpNum(prev.crouch, cur.crouch, g);
  const isDoubleTime = cur.move === 'run';
  const stepWave = isDoubleTime ? doubleSin : beatSin;
  let bobPulse = isDoubleTime ? Math.abs(doubleSin) : clock.downbeatSnap;

  let turnScaleX = cur.back ? -1 : 1;
  let spinHop = 0;
  motion.spinProgress = -1;
  if (cur.move === 'spin') {
    const raw = Math.cos(countFrac * Math.PI * 2);
    turnScaleX = Math.abs(raw) < M.SPIN_MIN_SCALE_X ? Math.sign(raw || 1) * M.SPIN_MIN_SCALE_X : raw;
    spinHop = Math.sin(countFrac * Math.PI) * M.SPIN_HOP_PX;
    motion.spinProgress = countFrac;
  }

  let lx = lerpNum(prev.lx, cur.lx, g);
  let ly = lerpNum(prev.ly, cur.ly, g);
  let rx = lerpNum(prev.rx, cur.rx, g);
  let ry = lerpNum(prev.ry, cur.ry, g);
  let headTilt = lerpNum(prev.tilt, cur.tilt, g) + halfBeatSin * 0.05 * amp;
  let swayExtra = 0;

  const m = g;
  reusableMoveState.lx = lx;
  reusableMoveState.ly = ly;
  reusableMoveState.rx = rx;
  reusableMoveState.ry = ry;
  reusableMoveState.headTilt = headTilt;
  reusableMoveState.swayExtra = swayExtra;
  reusableMoveState.hipLean = hipLean;
  reusableMoveState.leftHandPop = 0;
  reusableMoveState.rightHandPop = 0;
  reusableMoveState.customBobPulse = null;

  const handledSignature = applySignatureMoveMotion(
    cur.move,
    clock,
    beatInCount,
    amp,
    m,
    reusableMoveState
  );

  if (handledSignature) {
    lx = reusableMoveState.lx;
    ly = reusableMoveState.ly;
    rx = reusableMoveState.rx;
    ry = reusableMoveState.ry;
    headTilt = reusableMoveState.headTilt;
    swayExtra = reusableMoveState.swayExtra;
    hipLean = reusableMoveState.hipLean;
    if (reusableMoveState.leftHandPop > 0) motion.leftHandPop = reusableMoveState.leftHandPop;
    if (reusableMoveState.rightHandPop > 0) motion.rightHandPop = reusableMoveState.rightHandPop;
    if (reusableMoveState.customBobPulse !== null) bobPulse = reusableMoveState.customBobPulse;
  } else {
    const isLeftHigher = ly < ry;
    switch (cur.move) {
      case 'wiper': {
        const sweep = Math.sin(beatPhase) * 26 * m;
        const lift = Math.abs(Math.cos(beatPhase)) * 6 * m;
        lx += sweep;
        rx += sweep;
        ly -= lift;
        ry -= lift;
        headTilt += Math.sin(beatPhase) * 0.1 * m;
        break;
      }
      case 'run':
        lx += doubleSin * 3 * m;
        rx -= doubleSin * 3 * m;
        break;
      case 'seal': {
        const flip = (Math.floor(beatPos) % 2 === 0 ? 1 : -1) * 6 * m;
        ly += flip;
        ry -= flip;
        break;
      }
      case 'pump':
        if (ly < 0) ly -= clock.downbeatSnap * 9 * m;
        if (ry < 0) ry -= clock.downbeatSnap * 9 * m;
        break;
      case 'clap':
        lx += absBeat * 9 * m;
        rx -= absBeat * 9 * m;
        break;
      case 'rub':
        lx += doubleCos * 6 * m;
        ly += doubleSin * 5 * m;
        rx -= doubleCos * 6 * m;
        ry -= doubleSin * 5 * m;
        break;
      case 'scrub':
        lx += doubleSin * 9 * m;
        rx -= doubleSin * 9 * m;
        break;
      case 'chop':
        if (isLeftHigher) ly += (1 - absBeat) * 30 * m;
        else ry += (1 - absBeat) * 30 * m;
        break;
      case 'wag':
        if (isLeftHigher) lx += doubleSin * 8 * m;
        else rx += doubleSin * 8 * m;
        break;
      case 'shake': {
        const shake = Math.sin(beatPhase * 4) * 4 * m;
        lx += shake;
        ly -= shake;
        rx += shake;
        ry += shake;
        break;
      }
      case 'roll':
        lx += Math.cos(beatPhase) * 9 * m;
        ly += Math.sin(beatPhase) * 7 * m;
        rx -= Math.cos(beatPhase) * 9 * m;
        ry -= Math.sin(beatPhase) * 7 * m;
        break;
      case 'shimmy':
        swayExtra += Math.sin(beatPhase * 4) * 3 * m;
        break;
      case 'pikki': {
        if (beatInCount % 2 === 1) {
          const highX = rx;
          const highY = ry;
          rx = -lx;
          ry = ly;
          lx = -highX;
          ly = highY;
        }
        const isRightRaised = ry < ly;
        const pump = clock.downbeatSnap * M.PIKKI_PUMP_PX * m;
        if (isRightRaised) {
          ry -= pump;
          motion.rightHandPop = clock.downbeatSnap;
        } else {
          ly -= pump;
          motion.leftHandPop = clock.downbeatSnap;
        }
        hipLean = (isRightRaised ? 1 : -1) * M.PIKKI_HIP_LEAN * m;
        break;
      }
      // The drawing hand is the right one, or the left one when the shot is mirrored toward a right target
      case 'draw':
        if (isCupidMirrored) lx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX * m;
        else rx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX * m;
        break;
      case 'release':
        if (countFrac >= DANCE_CUES.CUPID.RELEASE_AT) {
          if (isCupidMirrored) {
            lx -= M.RELEASE_SNAP_PX;
            ly -= M.RELEASE_LIFT_PX;
          } else {
            rx += M.RELEASE_SNAP_PX;
            ry -= M.RELEASE_LIFT_PX;
          }
        } else if (isCupidMirrored) {
          lx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX;
        } else {
          rx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX;
        }
        break;
      case 'flick': {
        const leftPop = beatSin > 0 ? beatSin * beatSin : 0;
        const rightPop = beatSin < 0 ? beatSin * beatSin : 0;
        motion.leftHandPop = leftPop;
        motion.rightHandPop = rightPop;
        ly -= leftPop * M.FLICK_PX * m;
        ry -= rightPop * M.FLICK_PX * m;
        headTilt += (rightPop - leftPop) * 0.12 * amp;
        break;
      }
      case 'hug':
        headTilt += halfBeatSin * 0.1 * m;
        swayExtra += halfBeatSin * 4 * m;
        break;
      default:
        break;
    }
  }

  target.bounceY = (-bobPulse * bounce + crouch - spinHop) * amp;
  target.swayX = (hipLean * T.BODY_LEAN_PX + halfBeatSin * 3 + swayExtra) * amp;
  target.headTiltRad = headTilt;
  target.turnScaleX = turnScaleX;
  const hipWave = cur.back ? doubleSin * T.BOOTY_SHAKE_PX : halfBeatSin * T.HIP_SWAY_PX;
  target.hipShakeX = (hipLean * T.HIP_LEAN_PX + hipWave * hipSway) * amp;
  target.hipTiltRad = (target.hipShakeX / T.BOOTY_SHAKE_PX) * 0.16;
  target.legBeatOffset = stepWave * kick * T.LEG_KICK_PX * amp;
  target.peekDir = cur.back ? (halfBeatSin >= 0 ? 1 : -1) : 0;

  const cx = BARISTA_CENTER_X + target.swayX;
  const torsoY = BARISTA_TORSO_Y + target.bounceY;
  if (style === 'heart_sway') {
    // Bắn Tim: both arms turn around the torso so the bow points at the target (also up / down)
    const prevIndex = count === 0 ? poseCount : (count - 1) % poses.length;
    const isCurBow = isCupidBowCount(poseCount);
    const isPrevBow = isCupidBowCount(prevIndex);
    const aimWeight = isCurBow && isPrevBow ? 1 : isCurBow ? g : isPrevBow ? 1 - g : 0;
    if (aimWeight > 0) {
      const base = isCupidMirrored ? CUPID_BOW_BASE_ANGLE_RIGHT : CUPID_BOW_BASE_ANGLE_LEFT;
      const rot = wrapAngleRad(resolveCupidAimAngle(cx, torsoY) - base) * aimWeight;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const nlx = lx * cos - ly * sin;
      ly = lx * sin + ly * cos;
      lx = nlx;
      const nrx = rx * cos - ry * sin;
      ry = rx * sin + ry * cos;
      rx = nrx;
    }
  }
  setHandTargets(cx + lx * turnScaleX, torsoY + ly, cx + rx * turnScaleX, torsoY + ry);
  const isRaised = ly < 0 || ry < 0;
  setElbowBias(isRaised ? 16 : 12, isRaised ? 10 : 14);
}

/** Overhead heart arch (cubic arms from the shoulders, hands meeting above the head), from the smoothed hands. */
function writeHeartArchFromHands(motion: DanceMotion): void {
  const c = motion.heartArchCubic;
  const cx = BARISTA_CENTER_X + motion.swayX;
  const headY = BARISTA_HEAD_Y + motion.bounceY;
  c.cp1Lx = cx - HEART_ARCH.CP1_DX;
  c.cp1Ly = headY + HEART_ARCH.CP1_DY;
  c.cp2Lx = cx - HEART_ARCH.CP2_DX;
  c.cp2Ly = headY + HEART_ARCH.CP2_DY;
  c.endLx = motion.leftHandX;
  c.endLy = motion.leftHandY;
  c.cp1Rx = cx + HEART_ARCH.CP1_DX;
  c.cp1Ry = headY + HEART_ARCH.CP1_DY;
  c.cp2Rx = cx + HEART_ARCH.CP2_DX;
  c.cp2Ry = headY + HEART_ARCH.CP2_DY;
  c.endRx = motion.rightHandX;
  c.endRy = motion.rightHandY;
}

const HEART_ARCH = {
  CP1_DX: 96,
  CP1_DY: 6,
  CP2_DX: 52,
  CP2_DY: -80,
} as const;

/**
 * Mirrors this frame's dance targets around the barista's center (dance variant): hands, elbows, hand shapes,
 * pops, sway, tilts, kicks and peeks swap sides. Done on the targets, so the joint smoothing stays continuous.
 */
function mirrorDanceTargets(motion: DanceMotion): void {
  const t = reusableTargetMotion;
  const leftX = t.leftHandX;
  const leftY = t.leftHandY;
  t.leftHandX = 2 * BARISTA_CENTER_X - t.rightHandX;
  t.leftHandY = t.rightHandY;
  t.rightHandX = 2 * BARISTA_CENTER_X - leftX;
  t.rightHandY = leftY;
  const leftBiasX = t.leftElbowBiasX;
  const leftBiasY = t.leftElbowBiasY;
  t.leftElbowBiasX = -t.rightElbowBiasX;
  t.leftElbowBiasY = t.rightElbowBiasY;
  t.rightElbowBiasX = -leftBiasX;
  t.rightElbowBiasY = leftBiasY;
  const leftForeX = t.leftForearmX;
  const leftForeY = t.leftForearmY;
  t.leftForearmX = -t.rightForearmX;
  t.leftForearmY = t.rightForearmY;
  t.rightForearmX = -leftForeX;
  t.rightForearmY = leftForeY;
  t.swayX = -t.swayX;
  t.headTiltRad = -t.headTiltRad;
  t.hipShakeX = -t.hipShakeX;
  t.hipTiltRad = -t.hipTiltRad;
  t.legBeatOffset = -t.legBeatOffset;
  t.peekDir = -t.peekDir;
  t.bodyLeanRad = -t.bodyLeanRad;
  mirrorDanceLegFrame(reusableDanceLegTarget);
  const leftShape = motion.leftHandShape;
  motion.leftHandShape = motion.rightHandShape;
  motion.rightHandShape = leftShape;
  const leftPop = motion.leftHandPop;
  motion.leftHandPop = motion.rightHandPop;
  motion.rightHandPop = leftPop;
}

export function stepDanceKinematics(
  isDancing: boolean,
  danceStyle: DanceStyle,
  danceStartedAt: number,
  elapsedSec: number,
  dtSec: number
): DanceMotion {
  const motion = reusableDanceMotion;
  motion.style = danceStyle;
  motion.leftHandPop = 0;
  motion.rightHandPop = 0;
  motion.leftHandShape = 'round';
  motion.rightHandShape = 'round';
  motion.face = 'happy';
  motion.poseCount = 0;
  motion.countFrac = 0;
  motion.spinProgress = -1;
  motion.showCenterHeart = false;
  motion.heartArchCubic.enabled = false;
  motion.ninjaPhase = 0;
  motion.ninjaCloneSeal = 0;
  motion.ninjaPoof = 0;
  motion.ninjaPhase3Sec = 0;
  motion.ninjaSnap = 0;
  motion.ninjaSmokeCue = false;
  // Forearm locks are set only by the beat dances that author them (applyBeatDanceFrame)
  reusableTargetMotion.leftForearmX = 0;
  reusableTargetMotion.leftForearmY = 0;
  reusableTargetMotion.rightForearmX = 0;
  reusableTargetMotion.rightForearmY = 0;
  const variant = resolveDanceVariant(danceStyle, isDancing ? danceStartedAt : 0);
  motion.isMirrored = variant.isMirrored;
  motion.accentColors = variant.accentColors;
  motion.fxSpeedScale = variant.fxSpeedScale;

  if (!isDancing) {
    motion.isDancing = false;
    motion.blend = 0;
    motion.swayX = 0;
    motion.bounceY = 0;
    motion.headTiltRad = 0;
    motion.beatPhase = 0;
    motion.beatPulse = 0;
    motion.beatIndex = 0;
    motion.beatFrac = 0;
    motion.turnScaleX = 1;
    motion.isBackFacing = false;
    motion.hipShakeX = 0;
    motion.hipTiltRad = 0;
    motion.legBeatOffset = 0;
    motion.peekDir = 0;
    motion.bodyLeanRad = 0;
    resetDanceLegFrame(motion.danceLegs);
    return motion;
  }

  const blend =
    danceStartedAt > 0
      ? clamp01((Date.now() - danceStartedAt) / GAMEPLAY_LIMITS.DANCE_TRANSITION_MS)
      : 1;

  const amp = DANCE_AMP_MAP[danceStyle] * blend;
  const audioCurrentTimeSec = sharedSoundEngine.getDanceAudioCurrentTimeSec(danceStyle);
  const clock = resolveDanceBeatClock(danceStyle, audioCurrentTimeSec, danceStartedAt, elapsedSec);
  const { danceLocalSec, beatPhase, halfBeatSin, beatSin, beatCos } = clock;

  motion.isDancing = true;
  motion.blend = blend;
  motion.beatPhase = beatPhase;
  motion.beatPulse = clock.beatPulse;
  motion.beatIndex = clock.beatIndex;
  motion.beatFrac = clock.beatFrac;
  reusableTargetMotion.bodyLeanRad = 0;

  if (danceStyle === 'groove_wave') {
    reusableTargetMotion.swayX = halfBeatSin * 15 * amp;
    reusableTargetMotion.bounceY = -Math.abs(beatSin) * 6.0 * amp;
    reusableTargetMotion.headTiltRad = Math.cos(beatPhase * 0.5) * 0.1 * amp;

    const cx = BARISTA_CENTER_X + reusableTargetMotion.swayX;
    const headY = BARISTA_HEAD_Y + reusableTargetMotion.bounceY;
    // Cascading wave: shoulder -> elbow -> wrist offset across left & right arms (never crosses face)
    const sweepX = Math.sin(beatPhase * 0.5) * 14;
    const leftElbowWave = Math.sin(beatPhase - 0.55);
    const leftWristWave = Math.sin(beatPhase - 1.15);
    const rightElbowWave = Math.sin(beatPhase - 1.85);
    const rightWristWave = Math.sin(beatPhase - 2.45);

    reusableTargetMotion.leftHandX = Math.min(cx - 34, cx - 44 + sweepX);
    reusableTargetMotion.leftHandY = headY - 4 + leftWristWave * 18;
    reusableTargetMotion.rightHandX = Math.max(cx + 34, cx + 44 + sweepX);
    reusableTargetMotion.rightHandY = headY - 4 + rightWristWave * 18;
    reusableTargetMotion.leftElbowBiasX = -14 + leftElbowWave * 4;
    reusableTargetMotion.leftElbowBiasY = 12 + leftElbowWave * 9;
    reusableTargetMotion.rightElbowBiasX = 14 + rightElbowWave * 4;
    reusableTargetMotion.rightElbowBiasY = 12 + rightElbowWave * 9;

    reusableTargetMotion.turnScaleX = 1;
    reusableTargetMotion.hipShakeX = 0;
    reusableTargetMotion.hipTiltRad = 0;
    reusableTargetMotion.legBeatOffset = 0;
    reusableTargetMotion.peekDir = 0;
  } else if (danceStyle === 'lang_la') {
    populateLangLaTargets(clock, amp);
  } else if (danceStyle === 'cuoi_ngua') {
    populateCowboyTargets(clock, amp);
  } else if (danceStyle === 'apt') {
    populateAptTargets(clock, amp);
  } else if (danceStyle === 'hay_hay') {
    populateHeyHeyTargets(clock, amp);
  } else if (danceStyle === 'party_hype') {
    // 138 BPM EDM/Phonk: crisp beat-locked front pumps + spin turn + back hip/booty shake
    populatePartyHypeTargets(danceLocalSec, beatPhase, halfBeatSin, beatSin, beatCos, amp);
  } else {
    populatePatternDanceTargets(danceStyle, clock, amp);
  }
  if (variant.isMirrored) mirrorDanceTargets(motion);

  // Clamp wrist targets strictly within anatomical shoulder reach & counter boundary
  const isTurnScaled =
    danceStyle === 'party_hype' ||
    BEAT_LEVEL_DANCE_STYLES.has(danceStyle) ||
    DANCE_KEY_POSES[danceStyle] !== undefined;
  const shoulderSpan = 36 * (isTurnScaled ? reusableTargetMotion.turnScaleX : 1);
  const targetLeftShoulderX = BARISTA_CENTER_X + reusableTargetMotion.swayX - shoulderSpan;
  const targetRightShoulderX = BARISTA_CENTER_X + reusableTargetMotion.swayX + shoulderSpan;
  const targetShoulderY = BARISTA_TORSO_Y + reusableTargetMotion.bounceY + 22;

  const maxArmReach = WIDE_REACH_DANCE_STYLES.has(danceStyle)
    ? MAX_HEART_ARCH_ARM_REACH
    : MAX_DANCE_ARM_REACH;

  clampDanceWristTarget(
    targetLeftShoulderX,
    targetShoulderY,
    reusableTargetMotion.leftHandX,
    reusableTargetMotion.leftHandY,
    clampedWristScratch,
    maxArmReach
  );
  reusableTargetMotion.leftHandX = clampedWristScratch.x;
  reusableTargetMotion.leftHandY = clampedWristScratch.y;

  clampDanceWristTarget(
    targetRightShoulderX,
    targetShoulderY,
    reusableTargetMotion.rightHandX,
    reusableTargetMotion.rightHandY,
    clampedWristScratch,
    maxArmReach
  );
  reusableTargetMotion.rightHandX = clampedWristScratch.x;
  reusableTargetMotion.rightHandY = clampedWristScratch.y;

  // Smooth joint reset interpolation (~120ms settle when switching styles)
  const smoothAlpha = dtSec > 0 ? clamp01(1 - Math.exp(-18 * dtSec)) : 1;
  const t = reusableTargetMotion;
  motion.swayX += (t.swayX - motion.swayX) * smoothAlpha;
  motion.bounceY += (t.bounceY - motion.bounceY) * smoothAlpha;
  motion.headTiltRad += (t.headTiltRad - motion.headTiltRad) * smoothAlpha;
  motion.leftHandX += (t.leftHandX - motion.leftHandX) * smoothAlpha;
  motion.leftHandY += (t.leftHandY - motion.leftHandY) * smoothAlpha;
  motion.rightHandX += (t.rightHandX - motion.rightHandX) * smoothAlpha;
  motion.rightHandY += (t.rightHandY - motion.rightHandY) * smoothAlpha;
  motion.leftElbowBiasX += (t.leftElbowBiasX - motion.leftElbowBiasX) * smoothAlpha;
  motion.leftElbowBiasY += (t.leftElbowBiasY - motion.leftElbowBiasY) * smoothAlpha;
  motion.rightElbowBiasX += (t.rightElbowBiasX - motion.rightElbowBiasX) * smoothAlpha;
  motion.rightElbowBiasY += (t.rightElbowBiasY - motion.rightElbowBiasY) * smoothAlpha;
  motion.leftForearmX += (t.leftForearmX - motion.leftForearmX) * smoothAlpha;
  motion.leftForearmY += (t.leftForearmY - motion.leftForearmY) * smoothAlpha;
  motion.rightForearmX += (t.rightForearmX - motion.rightForearmX) * smoothAlpha;
  motion.rightForearmY += (t.rightForearmY - motion.rightForearmY) * smoothAlpha;
  motion.turnScaleX += (t.turnScaleX - motion.turnScaleX) * smoothAlpha;
  motion.hipShakeX += (t.hipShakeX - motion.hipShakeX) * smoothAlpha;
  motion.hipTiltRad += (t.hipTiltRad - motion.hipTiltRad) * smoothAlpha;
  motion.legBeatOffset += (t.legBeatOffset - motion.legBeatOffset) * smoothAlpha;
  motion.peekDir += (t.peekDir - motion.peekDir) * smoothAlpha;
  motion.bodyLeanRad += (t.bodyLeanRad - motion.bodyLeanRad) * smoothAlpha * 0.6;
  if (BEAT_LEVEL_DANCE_STYLES.has(danceStyle)) smoothDanceLegFrame(motion.danceLegs, reusableDanceLegTarget, smoothAlpha);
  motion.isBackFacing = motion.turnScaleX < 0;
  if (motion.heartArchCubic.enabled) writeHeartArchFromHands(motion);

  return motion;
}

function computeDanceMotion(
  isDancing: boolean,
  danceStyle: DanceStyle,
  danceStartedAt: number,
  elapsedSec: number
): DanceMotion {
  if (reusableDanceMotion.isDancing === isDancing && reusableDanceMotion.style === danceStyle) {
    return reusableDanceMotion;
  }
  return stepDanceKinematics(isDancing, danceStyle, danceStartedAt, elapsedSec, 1 / 30);
}

function computeCharacterBob(
  dance: DanceMotion,
  isWorking: boolean,
  elapsedSec: number,
  rhythmFreq: number
): number {
  if (dance.isDancing) {
    return dance.bounceY;
  }
  if (isWorking) {
    return Math.sin(elapsedSec * rhythmFreq) * 3.4;
  }
  return Math.sin(elapsedSec * 2.05) * 2.0;
}

function resolvePourRatio(drink: ActiveDrink): number {
  const pourPhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  const pourSpan = Math.max(10, (pourPhase?.maxProgress ?? 84) - pourStart);
  return clamp01((drink.progress - pourStart) / pourSpan);
}

function resolveSodaPourRatio(drink: ActiveDrink): number {
  const pourPhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  const pourEnd = 78;
  return clamp01((drink.progress - pourStart) / Math.max(8, pourEnd - pourStart));
}

function resolveStepProgress(drink: ActiveDrink): number {
  const step = getBrewStep(drink.progress, drink.recipeId);
  const span = Math.max(1, step.maxProgress - step.minProgress);
  return clamp01((drink.progress - step.minProgress) / span);
}

function resolveActivePourColor(drink: ActiveDrink): string {
  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  const pourRatio = resolvePourRatio(drink);

  if (pipeline === 'matcha') {
    return pourRatio > MATCHA_MILK_SPLIT_RATIO
      ? (recipe.layers.topColor ?? recipe.baseColor)
      : recipe.layers.bottomColor;
  }
  if (pipeline === 'soda') {
    return resolveSodaPourRatio(drink) > SODA_SYRUP_SPLIT_RATIO
      ? (recipe.layers.topColor ?? recipe.baseColor)
      : recipe.layers.bottomColor;
  }
  if (recipe.id === 'coconut_coffee') {
    return drink.progress < 70 ? recipe.layers.bottomColor : (recipe.layers.topColor ?? recipe.baseColor);
  }
  if (pipeline === 'coffee' || pipeline === 'cacao') {
    return recipe.layers.topColor ?? recipe.layers.bottomColor;
  }
  if (pipeline === 'milktea_boba') {
    return recipe.layers.bottomColor;
  }
  return recipe.baseColor;
}

function resolveActivePourVessel(drink: ActiveDrink): PourVesselKind {
  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  const pourRatio = resolvePourRatio(drink);

  if (pipeline === 'matcha') {
    return pourRatio <= MATCHA_MILK_SPLIT_RATIO ? 'oatside_milk' : 'chasen';
  }
  if (recipe.id === 'coconut_coffee') {
    return drink.progress < 70 ? 'shaker' : 'steel_pitcher';
  }
  if (recipe.milkFirstWhisk) {
    return 'measuring_jug';
  }
  if (drinkUsesShaker(drink)) {
    return 'shaker';
  }
  if (pipeline === 'coffee' || pipeline === 'cacao') {
    return 'steel_pitcher';
  }
  if (pipeline === 'soda') {
    return resolveSodaPourRatio(drink) <= SODA_SYRUP_SPLIT_RATIO ? 'measuring_jug' : 'soda_pour';
  }
  if (pipeline === 'juice_smoothie') {
    return 'measuring_jug';
  }
  if (pipeline === 'fruit_tea' && !recipe.usesShaker) {
    return 'measuring_jug';
  }
  return 'shaker';
}

function resolveBrewAction(drink: ActiveDrink | null): BrewPhaseAction | null {
  if (!drink || drink.phase !== 'BREWING') {
    return null;
  }
  return getBrewStep(drink.progress, drink.recipeId).action;
}

function computeRushMoodMotion(
  isTiredPose: boolean,
  rushAction: RushBanterKind,
  elapsedSec: number
): { bobOffset: number; headTilt: number } {
  if (!isTiredPose) {
    return { bobOffset: 0, headTilt: 0 };
  }
  if (rushAction === 'SELF_CHEER') {
    return {
      bobOffset: -Math.abs(Math.sin(elapsedSec * 7.2)) * 5.5,
      headTilt: Math.sin(elapsedSec * 5) * 0.05,
    };
  }
  return {
    bobOffset: 3.5 + Math.sin(elapsedSec * 4.2) * 2.2,
    headTilt: Math.sin(elapsedSec * 2.2) * 0.06,
  };
}

export function drawBartenderBody(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  activeDrink: ActiveDrink | null,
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
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const effectiveIsDancing = isDancing && wakeUpProgress <= 0;
  const dance = computeDanceMotion(effectiveIsDancing, danceStyle, danceStartedAt, elapsedSec);
  const fxMotion = computeExpressionMotion(fx, elapsedSec);
  const isWorking = !isDancing && Boolean(activeDrink && activeDrink.phase === 'BREWING');
  const isCelebrating =
    isWaving ||
    Boolean(activeDrink && (activeDrink.phase === 'SHOWCASE' || activeDrink.progress >= 94));
  const rhythmFreq = isFastBoost ? 9.5 : 5.2;

  const isTrueIdle = !isDancing && !isWorking && !isCelebrating;
  const idle = isTrueIdle ? idleFrame : null;
  const idlePose = computeIdlePoseSnapshot(idle, elapsedSec);
  const idleBobOffset = idle ? idlePose.bobOffset : 0;
  const idleHeadTilt = idlePose.headTilt;

  const effectiveMood: BartenderMood = dance.isDancing ? 'TIKTOK_DANCE' : mood;
  const isTiredPose = effectiveMood === 'TIRED' && !isCelebrating && wakeUpProgress <= 0;
  const { bobOffset: tiredSlouchBob, headTilt: tiredHeadTilt } = computeRushMoodMotion(
    isTiredPose,
    rushAction,
    elapsedSec
  );

  const walkSpeedNorm = clamp01(Math.abs(walkVelocity) / 42);
  const walkHop = -Math.abs(Math.sin(elapsedSec * 14)) * 4.5 * walkSpeedNorm;
  const wakeUpHop = wakeUpProgress > 0 ? -Math.sin(wakeUpProgress * Math.PI) * 14 : 0;
  const bob =
    computeCharacterBob(dance, isWorking, elapsedSec, rhythmFreq) +
    (dance.isDancing ? 0 : walkHop + idleBobOffset + wakeUpHop + tiredSlouchBob + fxMotion.bob);
  const walkTilt = Math.sign(walkVelocity) * 0.045 * walkSpeedNorm;
  const headTilt = dance.isDancing
    ? dance.headTiltRad
    : idleHeadTilt + walkTilt + tiredHeadTilt + fxMotion.tilt;

  const cx = dance.isDancing ? BARISTA_CENTER_X + dance.swayX : baristaPosX + fxMotion.dx;

  const danceModule = dance.isDancing ? getDanceModule(dance.style) : null;
  if (danceModule) {
    // Stage layers of the dance module: its light (default sweep beams), shared stage FX, aura, behind-body FX
    const env = fillDanceStageEnv(cx, danceTier, elapsedSec);
    if (danceModule.drawStageBackdrop) danceModule.drawStageBackdrop(ctx, dance, env);
    else drawDanceSweepBeams(ctx, dance, elapsedSec);
    drawUniversalDanceStageFx(ctx, dance, cx);
    drawDanceBackAura(ctx, cx, BARISTA_HEAD_Y + 26, danceTier, dance.style, elapsedSec);
    danceModule.drawBehindBody?.(ctx, dance, env);
  } else if (isFastBoost) {
    drawTurboEnergyAura(ctx, cx, BARISTA_HEAD_Y + 28, elapsedSec);
  }

  stepBaristaRigSpring(walkVelocity, bob, dance.isDancing);
  const walkStride = Math.sin(elapsedSec * 14) * walkSpeedNorm;

  // Rigged dances draw the whole dancer here, behind the counter items: cups and machines stay in front of it
  if (danceModule && isRiggedDance(danceModule)) {
    resetLegacyArmPaint();
    syncRigOutfitOverlay();
    const input = riggedDanceInput;
    input.env.restCenterX = BARISTA_CENTER_X;
    input.env.restTorsoY = BARISTA_TORSO_Y;
    input.env.elapsedSec = elapsedSec;
    input.leanPivotX = BARISTA_CENTER_X + dance.swayX;
    input.leanPivotY = STAGE_METRICS.COUNTER_TOP_Y - LANG_LA_DANCE.RUN_LEAN_PIVOT_ABOVE_COUNTER_PX;
    input.fx = fx;
    drawRiggedDancer(ctx, dance, danceModule, input);
    ctx.restore();
    return;
  }
  if (CHARACTER_RIG.ENABLED && !dance.isDancing) {
    drawRiggedIdleBarista(
      ctx,
      effectiveMood,
      isCelebrating,
      cx,
      bob,
      headTilt,
      walkStride,
      walkSpeedNorm,
      isWorking,
      elapsedSec,
      idle,
      wakeUpProgress,
      rushAction,
      fx,
      activeDrink
    );
    ctx.restore();
    return;
  }

  const drawBody = (target: CanvasRenderingContext2D): void => {
    drawCentralBaristaTorsoAndHead(
      target,
      effectiveMood,
      isCelebrating,
      cx,
      bob,
      headTilt,
      elapsedSec,
      idle,
      walkStride,
      wakeUpProgress,
      dance,
      rushAction,
      fx,
      activeDrink
    );
  };

  // Làng Lá phase 3: two tinted shadow clones (same pose) appear beside the barista once the smoke clears
  if (dance.isDancing && dance.ninjaPhase === 3 && dance.ninjaPoof >= 1) {
    drawShadowClones(ctx, dance, drawBody);
  }

  ctx.save();
  if (dance.isDancing) applyDanceBodyLean(ctx, dance);
  drawBody(ctx);
  ctx.restore();

  ctx.restore();
}

/** Idle / brewing barista through the character rig (body, head, face, hair, skin); arms stay legacy. */
function drawRiggedIdleBarista(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  isCelebrating: boolean,
  cx: number,
  bob: number,
  headTilt: number,
  walkStride: number,
  walkSpeedNorm: number,
  isWorking: boolean,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress: number,
  rushAction: RushBanterKind,
  fx: Readonly<BaristaFxFrame>,
  activeDrink: ActiveDrink | null
): void {
  syncRigOutfitOverlay();
  const dozeBlend = computeDozeBlend(idle);
  const input = riggedBodyInput;
  input.cx = cx;
  input.restTorsoY = BARISTA_TORSO_Y;
  input.bob = bob;
  input.headTilt = headTilt;
  input.bodyLean = baristaRigSpring.bodyLeanRad;
  input.dozeBlend = dozeBlend;
  input.walkStride = walkStride;
  input.walkSpeedNorm = walkSpeedNorm;
  input.isWorking = isWorking;
  input.elapsedSec = elapsedSec;
  input.fx = fx;
  fillRigFaceContext(input.face, mood, isCelebrating, idle, wakeUpProgress, rushAction, fx, activeDrink, dozeBlend);
  drawRiggedBaristaBody(ctx, input);
  drawBaristaHeadStatusOverlays(ctx, cx, BARISTA_HEAD_Y + bob + dozeBlend * 22, elapsedSec, idle, wakeUpProgress);
}

/** The legacy face decisions (drawCharacterFace) as flags for the rig's layered face. */
function fillRigFaceContext(
  face: RigFaceContext,
  mood: BartenderMood,
  isCelebrating: boolean,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress: number,
  rushAction: RushBanterKind,
  fx: Readonly<BaristaFxFrame>,
  activeDrink: ActiveDrink | null,
  dozeBlend: number
): void {
  const isExcited = mood === 'TIKTOK_DANCE' || isCelebrating;
  const isYawning = Boolean(!isExcited && idle?.phase === 'STRETCH_YAWN' && idle.phaseElapsed >= 1.15);
  const isBrewing = Boolean(!isExcited && mood === 'BREWING' && activeDrink);
  face.fx = fx;
  face.mood = mood;
  face.rushAction = rushAction;
  face.isCelebrating = isCelebrating;
  face.isYawning = isYawning;
  face.yawnOpen = isYawning && idle ? Math.sin((idle.phaseElapsed / idle.phaseDuration) * Math.PI) : 0;
  face.isDozingEyesClosed = Boolean(!isExcited && idle?.phase === 'DOZE') && dozeBlend > 0.35 && wakeUpProgress <= 0;
  face.isSipping = Boolean(
    !isExcited && idle?.phase === 'SIP_DRINK' && Math.max(0, Math.sin(idle.phaseElapsed * 2.1)) > 0.45
  );
  face.isBrewFocused = Boolean(
    isBrewing && activeDrink!.phase === 'BREWING' && activeDrink!.progress >= 20 && activeDrink!.progress < 42
  );
  const isBrewFinishing = Boolean(isBrewing && activeDrink!.progress >= 84);
  face.isIdleHappyEyes =
    (!isExcited &&
      (idle?.phase === 'SIP_DRINK' ||
        idle?.phase === 'PET_NEKO' ||
        idle?.phase === 'IDLE_GROOVE' ||
        idle?.phase === 'POLISH_CUP' ||
        idle?.phase === 'LOOK_OUTSIDE')) ||
    isBrewFinishing;
  face.isWaveWink = Boolean(
    (!isExcited && idle?.phase === 'WAVE_CALL' && Math.floor(idle.phaseElapsed * 1.4) % 2 === 1) ||
      (isCelebrating && greetingVariant === 3)
  );
  face.isStartledWake =
    wakeUpProgress > 0 || Boolean(!isExcited && idle?.phase === 'WAKE_LOOK' && idle.phaseElapsed < 0.75);
  face.danceFace = null;
  face.lookX = baristaRigSpring.faceShiftX;
}

/** Sleepy zzz + dream bubble while dozing / chin-resting, and the "!" of a startled wake-up. */
function drawBaristaHeadStatusOverlays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress: number
): void {
  if (idle?.phase === 'DOZE' && wakeUpProgress <= 0) {
    drawSleepyZzzGlyphs(ctx, cx + 40, headY - 32, idle.phaseElapsed);
    if (idle.phaseElapsed >= DREAM_BUBBLE_TIMING.DOZE_DELAY_SEC) {
      drawDreamBubble(
        ctx,
        cx,
        headY,
        idle.phaseElapsed - DREAM_BUBBLE_TIMING.DOZE_DELAY_SEC,
        elapsedSec,
        idle.dreamSeed
      );
    }
  } else if (idle?.phase === 'CHIN_REST' && wakeUpProgress <= 0) {
    drawDreamBubble(ctx, cx, headY, idle.phaseElapsed, elapsedSec, idle.dreamSeed);
  }

  if (wakeUpProgress > 0) {
    drawWakeUpExclamationMark(ctx, cx, headY, wakeUpProgress);
  } else if (idle?.phase === 'WAKE_LOOK' && idle.phaseElapsed < 0.75) {
    drawWakeUpExclamationMark(ctx, cx, headY, 1 - idle.phaseElapsed / 0.75);
  }
}

let shadowCloneLayer: HTMLCanvasElement | null = null;

function getShadowCloneLayer(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!shadowCloneLayer) shadowCloneLayer = document.createElement('canvas');
  if (shadowCloneLayer.width !== width || shadowCloneLayer.height !== height) {
    shadowCloneLayer.width = width;
    shadowCloneLayer.height = height;
  }
  return shadowCloneLayer.getContext('2d');
}

/**
 * Renders the barista (body + dance arms) once into a reused offscreen layer, tints it into a soft shadow
 * and stamps it left / right of the real barista. One extra render per frame, no allocations.
 */
function drawShadowClones(
  ctx: CanvasRenderingContext2D,
  dance: DanceMotion,
  drawBody: (target: CanvasRenderingContext2D) => void
): void {
  const L = LANG_LA_DANCE;
  const layer = getShadowCloneLayer(ctx.canvas.width, ctx.canvas.height);
  if (!layer || !shadowCloneLayer) return;
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, shadowCloneLayer.width, shadowCloneLayer.height);
  layer.setTransform(ctx.getTransform());
  layer.lineCap = 'round';
  layer.lineJoin = 'round';
  drawBody(layer);
  drawSynchronizedTikTokDanceArms(
    layer,
    BARISTA_CENTER_X + dance.swayX,
    BARISTA_HEAD_Y + dance.bounceY,
    BARISTA_TORSO_Y + dance.bounceY,
    dance
  );
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalCompositeOperation = 'source-atop';
  layer.fillStyle = L.CLONE_TINT;
  layer.fillRect(0, 0, shadowCloneLayer.width, shadowCloneLayer.height);
  layer.globalCompositeOperation = 'source-over';

  const fadeIn = clamp01((dance.ninjaPhase3Sec - L.POOF_SEC) / 0.2);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = L.CLONE_ALPHA * fadeIn * dance.blend;
  const scaleX = ctx.canvas.width / STAGE_METRICS.WIDTH;
  for (let i = 0; i < L.CLONE_COUNT; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const ring = Math.floor(i / 2) + 1;
    ctx.drawImage(shadowCloneLayer, side * ring * L.CLONE_OFFSET_X * scaleX, 0);
  }
  ctx.restore();
}

function drawTurboEnergyAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  elapsedSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9);
  const radius = 78 + pulse * 10;
  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, radius);
  grad.addColorStop(0, 'rgba(255, 224, 120, 0.42)');
  grad.addColorStop(0.55, 'rgba(255, 148, 186, 0.22)');
  grad.addColorStop(1, 'rgba(255, 148, 186, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDanceBackAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tier: GiftTier,
  style: DanceStyle,
  elapsedSec: number
): void {
  const pulse = 0.92 + Math.sin(elapsedSec * 7) * 0.08;
  const radius = (tier === 'SUPER' ? 112 : tier === 'LARGE' ? 96 : 82) * pulse;
  const grad = ctx.createRadialGradient(cx, cy, 14, cx, cy, radius);
  if (style === 'super_spin') {
    grad.addColorStop(0, 'rgba(255, 235, 120, 0.58)');
    grad.addColorStop(0.5, 'rgba(255, 130, 180, 0.35)');
    grad.addColorStop(1, 'rgba(255, 235, 120, 0)');
  } else if (style === 'party_hype') {
    grad.addColorStop(0, 'rgba(247, 201, 91, 0.45)');
    grad.addColorStop(1, 'rgba(247, 201, 91, 0)');
  } else if (style === 'groove_wave') {
    grad.addColorStop(0, 'rgba(127, 200, 217, 0.38)');
    grad.addColorStop(1, 'rgba(127, 200, 217, 0)');
  } else {
    grad.addColorStop(0, 'rgba(240, 120, 140, 0.36)');
    grad.addColorStop(1, 'rgba(240, 120, 140, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'groove_wave') {
    const waveR = 52 + ((elapsedSec * 30) % 34);
    const waveAlpha = Math.max(0, 1 - (waveR - 52) / 34) * 0.46;
    ctx.beginPath();
    ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(127, 200, 217, ${waveAlpha.toFixed(2)})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
}

const BACK_APRON_STRAP_SEGMENTS: readonly [number, number, number, number][] = [
  [-19, -37, 28, 28],
  [19, -37, -28, 28],
];

function drawBackTurnedPartyHypeBarista(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  headTiltRad: number,
  dance: DanceMotion
): void {
  const legW = 14;
  const legH = 54;
  const leftLegKick = Math.max(0, dance.legBeatOffset);
  const rightLegKick = Math.max(0, -dance.legBeatOffset);
  const legXShift = dance.hipShakeX * 0.24;
  const leftLegY = torsoY + 100 - leftLegKick;
  const rightLegY = torsoY + 100 - rightLegKick;

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // 1. Alternating tip-toe hopping legs behind counter + cream sock cuffs
  roundedRectPath(ctx, cx - 22 + legXShift, leftLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx - 22 + legXShift, leftLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, cx + 8 + legXShift, rightLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx + 8 + legXShift, rightLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  // 2. Swaying flared cocoa skirt ("lắc mông") + motion wiggle arcs
  const skirtCenterX = cx + dance.hipShakeX * 0.85;
  ctx.save();
  ctx.translate(skirtCenterX, torsoY + 74);
  ctx.rotate(dance.hipTiltRad);
  ctx.beginPath();
  ctx.moveTo(-33, 0);
  ctx.lineTo(-42, 33);
  ctx.quadraticCurveTo(0, 39, 42, 33);
  ctx.lineTo(33, 0);
  ctx.closePath();
  ctx.fillStyle = '#6E483B';
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-20, 12);
  ctx.lineTo(-25, 31);
  ctx.moveTo(0, 14);
  ctx.lineTo(dance.hipShakeX * 0.14, 32);
  ctx.moveTo(20, 12);
  ctx.lineTo(25, 31);
  ctx.stroke();
  ctx.restore();

  if (Math.abs(dance.hipShakeX) > 2.2) {
    ctx.save();
    ctx.strokeStyle = '#F0788C';
    ctx.lineWidth = 2.6;
    const motionShift = dance.hipShakeX * 0.25;
    // Left (( motion arcs
    ctx.beginPath();
    ctx.arc(skirtCenterX - 44 + motionShift, torsoY + 90, 9, Math.PI * 0.68, Math.PI * 1.32);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(skirtCenterX - 50 + motionShift, torsoY + 90, 13, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
    // Right )) motion arcs
    ctx.beginPath();
    ctx.arc(skirtCenterX + 44 + motionShift, torsoY + 90, 9, -Math.PI * 0.32, Math.PI * 0.32);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(skirtCenterX + 50 + motionShift, torsoY + 90, 13, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }

  // 3. White shirt back + pink crisscross apron straps + fluttering waist ribbon bow
  ctx.save();
  ctx.translate(cx + dance.hipShakeX * 0.28, torsoY + 40);
  ctx.rotate(dance.hipTiltRad * 0.35);

  ctx.beginPath();
  ctx.moveTo(-25, -40);
  ctx.quadraticCurveTo(-44, -34, -42, -6);
  ctx.lineTo(-37, 40);
  ctx.quadraticCurveTo(0, 44, 37, 40);
  ctx.lineTo(42, -6);
  ctx.quadraticCurveTo(44, -34, 25, -40);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Shirt back collar seam
  ctx.beginPath();
  ctx.moveTo(-16, -39);
  ctx.quadraticCurveTo(0, -32, 16, -39);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.28)';
  ctx.stroke();

  // Royal shoulder cape + crisscross themed apron back straps
  const backColors = resolveBaristaApronColors();
  for (let i = 0; i < BACK_APRON_STRAP_SEGMENTS.length; i += 1) {
    const seg = BACK_APRON_STRAP_SEGMENTS[i];
    ctx.beginPath();
    ctx.moveTo(seg[0], seg[1]);
    ctx.lineTo(seg[2], seg[3]);
    ctx.lineWidth = 12.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 7.4;
    ctx.strokeStyle = backColors.apronTrim;
    ctx.stroke();
  }
  if (backColors.royalPalette) {
    drawRoyalBackShoulderCape(ctx, backColors.royalPalette);
  }

  // Waist apron band
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -36, 26, 72, 9.5, 4.5);
  ctx.fillStyle = backColors.apronFill;
  ctx.fill();
  ctx.stroke();

  // Cute waist ribbon bow dancing with hip sway
  ctx.save();
  ctx.translate(dance.hipShakeX * 0.14, 31);
  ctx.rotate(dance.hipTiltRad * 0.55);

  ctx.fillStyle = backColors.apronTrim;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(-16, 24);
  ctx.lineTo(-6, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.lineTo(16, 24);
  ctx.lineTo(6, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = backColors.apronBow;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-20, -12, -18, 4);
  ctx.quadraticCurveTo(-15, 13, 0, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(20, -12, 18, 4);
  ctx.quadraticCurveTo(15, 13, 0, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 1, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#F7C95B';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // 4. Back head, swaying hair silhouette, cheeky over-shoulder peek & baseball cap back strap
  ctx.save();
  ctx.translate(cx, headY);
  ctx.rotate(headTiltRad);

  // Swaying cocoa pigtails behind shoulders
  const hairSwingX = dance.hipTiltRad * 14;
  ctx.fillStyle = '#4B3227';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  ctx.beginPath();
  ctx.arc(-30 + hairSwingX, 20, 18.5, 0, Math.PI * 2);
  ctx.arc(30 + hairSwingX, 20, 18.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cheeky over-shoulder peek wink
  if (Math.abs(dance.peekDir) > 0.35) {
    const peekSign = dance.peekDir >= 0 ? 1 : -1;
    ctx.beginPath();
    ctx.ellipse(peekSign * 26, 5, 15, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = BARISTA_SKIN;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(peekSign * 31, 9, 4.8, 2.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#F9A8B8';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(peekSign * 28, 2, 3.8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  }

  // Ears
  ctx.fillStyle = BARISTA_SKIN;
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(-36, 4, 7.5, 0, Math.PI * 2);
  ctx.arc(36, 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Full rounded cocoa back hair bob
  ctx.beginPath();
  ctx.ellipse(0, 3, 37.5, 33, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.stroke();

  // Subtle hair highlight strands
  ctx.beginPath();
  ctx.arc(-10, 6, 22, Math.PI * 0.2, Math.PI * 0.72);
  ctx.strokeStyle = 'rgba(255, 232, 214, 0.18)';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Replace uniform cap (and theme hat when Royal Owner skin is active)
  const backRoyalPalette = getRoyalOwnerPalette();
  if (backRoyalPalette && baristaOutfit.ownerTier !== 'NONE') {
    drawRoyalPastelHeadwear(ctx, backRoyalPalette, baristaOutfit.ownerTier, dance.beatPhase * 0.5, true);
  } else if (hasBaristaThemeHat()) {
    drawThemeCharacterHat(
      ctx,
      getBaristaHatVariant(),
      'barista_dance',
      0,
      0,
      dance.beatPhase * 0.5,
      null,
      dance.hipTiltRad * 0.25 + Math.sin(dance.beatPhase) * 0.04
    );
  } else {
    // Subtle visor side edge hints
    ctx.fillStyle = '#F4A6BE';
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = OUTLINE_W;
    ctx.beginPath();
    ctx.ellipse(-36, -11, 5.5, 2.8, -0.2, 0, Math.PI * 2);
    ctx.ellipse(36, -11, 5.5, 2.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Barista cap back crown
    ctx.beginPath();
    ctx.arc(0, -10, 38, Math.PI * 1.02, Math.PI * 1.98, false);
    ctx.quadraticCurveTo(0, -4, -38, -10);
    ctx.closePath();
    ctx.fillStyle = '#7D4D4A';
    ctx.fill();
    ctx.stroke();

    // Cap back keyhole cutout revealing hair + pastel pink adjustable strap
    ctx.beginPath();
    ctx.arc(0, -11, 14, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#4B3227';
    ctx.fill();
    ctx.stroke();

    roundedRectPath(ctx, -16, -15, 32, 7.5, 3.5);
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(5, -11.2, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();

    // Cap top golden button
    ctx.beginPath();
    ctx.arc(0, -49, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Front-facing legs behind the counter: stride when walking, beat hop / kick while dancing. */
function drawBaristaStandingLegs(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  dance: DanceMotion | null,
  walkStride: number
): void {
  const isDanceLegHop = Boolean(dance && dance.isDancing);
  const legHopL = isDanceLegHop ? Math.max(0, dance!.legBeatOffset) : Math.max(0, walkStride) * 4.5;
  const legHopR = isDanceLegHop ? Math.max(0, -dance!.legBeatOffset) : Math.max(0, -walkStride) * 4.5;
  const leftLegY = torsoY + 100 - legHopL;
  const rightLegY = torsoY + 100 - legHopR;
  const legW = 14;
  const legH = 54;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // Left leg + cozy cream sock cuff
  roundedRectPath(ctx, cx - 22 - walkStride * 2.5, leftLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx - 22 - walkStride * 2.5, leftLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  // Right leg + cozy cream sock cuff
  roundedRectPath(ctx, cx + 8 + walkStride * 2.5, rightLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx + 8 + walkStride * 2.5, rightLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();
}

/**
 * Articulated dance legs (front view; Ảo thuật Ninja, Vũ Điệu Cao Bồi, Tháp Tay Funky, Cổ Động Vui): the hips ride with the body (sway, bounce,
 * skirt swing) while the feet stand on the floor behind the counter unless lifted, so the knees bow out / knock in,
 * the legs lean as the weight shifts and a hop or kick lifts them (leg moves: danceProfiles NINJA_LEG_STYLES,
 * danceCowboy COWBOY_LEG_MOVES, danceApt / danceHeyHey leg moves). Drawn before the skirt: the skirt always covers the thighs, even with a knee
 * raised (crane, trot hop), and the shins show under the hem.
 */
function drawArticulatedDanceLegs(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  dance: DanceMotion
): void {
  const R = DANCE_LEG_RIG;
  const legs = dance.danceLegs;
  const hipX = cx + dance.hipShakeX * 0.6;
  const hipY = torsoY + R.HIP_DY;
  const floorY = BARISTA_TORSO_Y + R.FLOOR_DY;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const footLX = BARISTA_CENTER_X + legs.footLX;
  const footRX = BARISTA_CENTER_X + legs.footRX;
  drawArticulatedLeg(ctx, -1, hipX - R.HIP_HALF_SPAN_PX, hipY, footLX, floorY, legs.liftL, legs.kneeOutL, legs.kneeUpL);
  drawArticulatedLeg(ctx, 1, hipX + R.HIP_HALF_SPAN_PX, hipY, footRX, floorY, legs.liftR, legs.kneeOutR, legs.kneeUpR);
}

/** Knee bend of a leg standing at rest height (straight down), subtracted so only a crouch adds bend. */
const LEG_REST_BEND_PX = Math.sqrt(
  Math.max(0, DANCE_LEG_RIG.SEGMENT_PX ** 2 - ((DANCE_LEG_RIG.FLOOR_DY - DANCE_LEG_RIG.HIP_DY) * 0.5) ** 2)
);

/**
 * One leg as hip -> knee -> foot strokes: outlined skin, then the cream sock from just under the knee. `side` is
 * -1 for the screen-left leg; `kneeOut` pushes the knee away from the body center (- = in). When the hips sink
 * toward the planted foot the knee bends further its way (two-segment IK), so every knee dip shows in the legs.
 */
function drawArticulatedLeg(
  ctx: CanvasRenderingContext2D,
  side: number,
  hipX: number,
  hipY: number,
  footX: number,
  floorY: number,
  lift: number,
  kneeOut: number,
  kneeUp: number
): void {
  const R = DANCE_LEG_RIG;
  const footY = floorY - lift;
  const halfReach = Math.hypot(footX - hipX, floorY - hipY) * 0.5;
  const seg = R.SEGMENT_PX;
  const bend = halfReach < seg ? Math.sqrt(seg * seg - halfReach * halfReach) : 0;
  const bendDir = Math.max(-1, Math.min(1, kneeOut / R.BEND_DIR_PX));
  const crouchBend =
    Math.min(R.MAX_CROUCH_BEND_PX, Math.max(0, bend - LEG_REST_BEND_PX)) * bendDir * R.CROUCH_KNEE_GAIN;
  const kneeX = (hipX + footX) * 0.5 + side * (kneeOut + crouchBend);
  const kneeY = (hipY + footY) * 0.5 - kneeUp;
  const upperDx = kneeX - hipX;
  const upperDy = kneeY - hipY;
  const upperLen = Math.hypot(upperDx, upperDy);
  const lowerDx = footX - kneeX;
  const lowerDy = footY - kneeY;
  const lowerLen = Math.hypot(lowerDx, lowerDy);
  const kneePad = Math.min(LEGACY_KNEE_RADIUS_PX, upperLen * 0.4, lowerLen * 0.4);
  const sockShare = lowerLen > 0.001 ? Math.max(R.SOCK_START, kneePad / lowerLen) : R.SOCK_START;
  const sockX = kneeX + lowerDx * sockShare;
  const sockY = kneeY + lowerDy * sockShare;
  const outlineW = R.WIDTH_PX + OUTLINE_W * 2;
  const S = LIMB_RENDER_STYLE;

  // Pass 1: unified continuous outer stroke with rounded knee bend
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  if (upperLen > 0.001 && lowerLen > 0.001 && kneePad > 0.5) {
    ctx.lineTo(kneeX - (upperDx / upperLen) * kneePad, kneeY - (upperDy / upperLen) * kneePad);
    ctx.quadraticCurveTo(kneeX, kneeY, kneeX + (lowerDx / lowerLen) * kneePad, kneeY + (lowerDy / lowerLen) * kneePad);
  } else {
    ctx.lineTo(kneeX, kneeY);
  }
  ctx.lineTo(footX, footY);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // Pass 2: interior skin fill + seamless sock fill (open C-arc sock top, no dark cut line)
  ctx.strokeStyle = BARISTA_SKIN;
  ctx.lineWidth = R.WIDTH_PX;
  ctx.stroke();

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sockX, sockY);
  ctx.lineTo(footX, footY);
  ctx.strokeStyle = LEGACY_SOCK_FILL;
  ctx.lineWidth = R.WIDTH_PX;
  ctx.stroke();
  drawOpenCurvedCuff(
    ctx,
    sockX,
    sockY,
    lowerDx,
    lowerDy,
    R.WIDTH_PX,
    DRINK_BAR_PALETTE.OUTLINE,
    LEGACY_SOCK_FILL,
    S.SOCK_CUFF_SPAN_SCALE,
    S.SOCK_CUFF_ARCH_PX,
    BODY_OUTLINE_W * S.SOCK_CUFF_OUTLINE_SCALE,
    0
  );
  ctx.lineCap = 'round';
}

function drawCentralBaristaTorsoAndHead(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  isCelebrating: boolean,
  cx: number,
  bob: number,
  headTiltRad: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null = null,
  walkStride = 0,
  wakeUpProgress = 0,
  dance: DanceMotion | null = null,
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX,
  activeDrink: ActiveDrink | null = null
): void {
  const dozeBlend = computeDozeBlend(idle);
  const headY = BARISTA_HEAD_Y + bob + dozeBlend * 22;
  const torsoY = BARISTA_TORSO_Y + bob;

  // Party spin, key-pose spins and any pose that turns around (booty shake) scale the body on x
  const isTurnScaleActive = Boolean(
    dance && dance.isDancing && (dance.style === 'party_hype' || dance.turnScaleX < 0.98)
  );
  if (isTurnScaleActive) {
    const minScale =
      dance!.style === 'party_hype' ? PARTY_HYPE_CHOREO.MIN_BODY_SCALE_X : DANCE_MOVE_TUNING.SPIN_MIN_SCALE_X;
    const absTurnScaleX = Math.max(minScale, Math.abs(dance!.turnScaleX));
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(absTurnScaleX, 1);
    ctx.translate(-cx, 0);
    if (dance!.isBackFacing) {
      drawBackTurnedPartyHypeBarista(ctx, cx, headY, torsoY, headTiltRad, dance!);
      ctx.restore();
      return;
    }
  }

  const hasBodyLean = !isTurnScaleActive && Math.abs(baristaRigSpring.bodyLeanRad) > 0.002;
  if (hasBodyLean) {
    ctx.save();
    ctx.translate(cx, torsoY + 95);
    ctx.rotate(baristaRigSpring.bodyLeanRad);
    ctx.translate(-cx, -(torsoY + 95));
  }

  // Back hair silhouette framing neck & shoulders (with secondary spring trail!)
  ctx.fillStyle = '#4B3227';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  ctx.beginPath();
  ctx.arc(cx - 28 + baristaRigSpring.hairLagX, headY + 20 + baristaRigSpring.hairBobY, 19, 0, Math.PI * 2);
  ctx.arc(cx + 28 + baristaRigSpring.hairLagX, headY + 20 + baristaRigSpring.hairBobY, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 1. Cute legs behind the counter (animated stride when walking, beat hop / kick while dancing)
  // (Ảo thuật Ninja, Vũ Điệu Cao Bồi: articulated legs with planted feet instead)
  const hasArticulatedLegs = Boolean(dance && dance.isDancing && BEAT_LEVEL_DANCE_STYLES.has(dance.style));
  if (hasArticulatedLegs) drawArticulatedDanceLegs(ctx, cx, torsoY, dance!);
  else drawBaristaStandingLegs(ctx, cx, torsoY, dance, walkStride);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // 2. Flared cocoa café skirt framing the waist and legs; while dancing it swings with the hips
  const isHipSwinging = Boolean(dance && dance.isDancing);
  ctx.save();
  if (isHipSwinging) {
    ctx.translate(cx + dance!.hipShakeX * 0.6, torsoY + 74);
    ctx.rotate(dance!.hipTiltRad * 0.7);
    ctx.translate(-cx, -(torsoY + 74));
  }
  ctx.beginPath();
  ctx.moveTo(cx - 33, torsoY + 74);
  ctx.lineTo(cx - 40, torsoY + 106);
  ctx.quadraticCurveTo(cx, torsoY + 111, cx + 40, torsoY + 106);
  ctx.lineTo(cx + 33, torsoY + 74);
  ctx.closePath();
  ctx.fillStyle = '#6E483B';
  ctx.fill();
  ctx.stroke();

  // Subtle skirt pleat lines
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 22, torsoY + 86);
  ctx.lineTo(cx - 25, torsoY + 104);
  ctx.moveTo(cx + 22, torsoY + 86);
  ctx.lineTo(cx + 25, torsoY + 104);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // 3. Optional royal shoulder cape (behind torso), raglan white shirt & royal apron
  const apronColors = resolveBaristaApronColors();
  const { apronFill, apronTrim, royalPalette } = apronColors;
  if (royalPalette) {
    drawRoyalFrontShoulderCape(ctx, cx, torsoY, royalPalette);
  }

  ctx.beginPath();
  ctx.moveTo(cx - 25, torsoY);
  ctx.quadraticCurveTo(cx - 44, torsoY + 6, cx - 42, torsoY + 34);
  ctx.lineTo(cx - 37, torsoY + 80);
  ctx.quadraticCurveTo(cx, torsoY + 84, cx + 37, torsoY + 80);
  ctx.lineTo(cx + 42, torsoY + 34);
  ctx.quadraticCurveTo(cx + 44, torsoY + 6, cx + 25, torsoY);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // 4. Themed barista apron overlapping skirt waist (Royal Pastel, party gold, or active theme)
  roundedRectPath(ctx, cx - 29, torsoY + 25, 58, 74, 13);
  ctx.fillStyle = apronFill;
  ctx.fill();

  if (royalPalette) {
    drawApronScallopedHem(ctx, cx, torsoY, royalPalette.apronLace, royalPalette.apronTrim, 1.8);
  } else if (apronColors.hasFurTrim) {
    drawApronScallopedHem(ctx, cx, torsoY, '#FFFDF9', DRINK_BAR_PALETTE.OUTLINE, 1.9);
  }

  roundedRectPath(ctx, cx - 29, torsoY + 25, 58, 74, 13);
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Apron straps
  ctx.fillStyle = apronTrim;
  roundedRectPath(ctx, cx - 22, torsoY + 2, 9.5, 27, 4);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx + 12.5, torsoY + 2, 9.5, 27, 4);
  ctx.fill();
  ctx.stroke();

  // Chest badge pin (Royal crown pin > Holiday star pin > Coffee leaf)
  if (royalPalette) {
    drawRoyalApronChestAccents(ctx, cx, torsoY, royalPalette);
  } else if (apronColors.hasFurTrim) {
    ctx.beginPath();
    ctx.arc(cx - 17, torsoY + 38, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx - 17, torsoY + 38, 5.8, 3.6, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#89C073';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Stitched apron front pocket
  ctx.lineWidth = OUTLINE_W;
  roundedRectPath(ctx, cx - 16, torsoY + 52, 32, 22, 7);
  ctx.fillStyle = apronTrim;
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 253, 249, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(cx - 10, torsoY + 58);
  ctx.lineTo(cx + 10, torsoY + 58);
  ctx.stroke();
  ctx.setLineDash([]);
  if (royalPalette) {
    ctx.beginPath();
    ctx.arc(cx, torsoY + 65.5, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = royalPalette.crownGem;
    ctx.fill();
  }
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // Neck bow tie
  ctx.fillStyle = apronColors.apronBow;
  ctx.beginPath();
  ctx.moveTo(cx, torsoY + 12);
  ctx.lineTo(cx - 11, torsoY + 6);
  ctx.lineTo(cx - 11, torsoY + 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, torsoY + 12);
  ctx.lineTo(cx + 11, torsoY + 6);
  ctx.lineTo(cx + 11, torsoY + 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, torsoY + 11.5, royalPalette ? 4.8 : 4.2, 0, Math.PI * 2);
  ctx.fillStyle = royalPalette ? royalPalette.capeGold : '#F7C95B';
  ctx.fill();
  ctx.stroke();
  if (royalPalette) {
    ctx.beginPath();
    ctx.arc(cx, torsoY + 11.5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = royalPalette.crownGem;
    ctx.fill();
  }

  // Head + Chibi Face + Energetic Barista Baseball Cap
  ctx.save();
  ctx.translate(cx, headY);
  ctx.rotate(headTiltRad);

  ctx.fillStyle = BARISTA_SKIN;
  ctx.beginPath();
  ctx.arc(-36, 4, 7.5, 0, Math.PI * 2);
  ctx.arc(36, 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 2, 37, 33, 0, 0, Math.PI * 2);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4B3227';
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.quadraticCurveTo(-22, -22, 0, -20);
  ctx.quadraticCurveTo(22, -22, 36, -6);
  ctx.quadraticCurveTo(26, -1, 14, -7);
  ctx.quadraticCurveTo(0, 0, -14, -7);
  ctx.quadraticCurveTo(-26, -1, -36, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Headwear: Royal Pastel beret + crown > theme hat > uniform cap
  if (royalPalette && baristaOutfit.ownerTier !== 'NONE') {
    const sparklePhase = dance && dance.isDancing ? dance.beatPhase * 0.5 : elapsedSec;
    drawRoyalPastelHeadwear(ctx, royalPalette, baristaOutfit.ownerTier, sparklePhase, false);
  } else if (hasBaristaThemeHat()) {
    // Cozy hair dome beneath the brim so there is no gap above the bangs
    ctx.beginPath();
    ctx.arc(0, -10, 36.5, Math.PI * 1.04, Math.PI * 1.96, false);
    ctx.closePath();
    ctx.fillStyle = '#4B3227';
    ctx.fill();
    ctx.lineWidth = OUTLINE_W;
    ctx.stroke();

    const isActivelyDancing = Boolean(dance && dance.isDancing);
    drawThemeCharacterHat(
      ctx,
      getBaristaHatVariant(),
      isActivelyDancing ? 'barista_dance' : 'barista_pose',
      0,
      0,
      isActivelyDancing ? dance!.beatPhase * 0.5 : elapsedSec * 3.2,
      null,
      isActivelyDancing ? dance!.headTiltRad * 0.16 + Math.sin(dance!.beatPhase) * 0.04 : 0
    );
    if (baristaOutfit.isParty) drawPartyCrown(ctx);
  } else {
    // Barista Cap crown
    ctx.beginPath();
    ctx.arc(0, -10, 38, Math.PI * 1.03, Math.PI * 1.97, false);
    ctx.closePath();
    ctx.fillStyle = '#7D4D4A';
    ctx.fill();
    ctx.lineWidth = OUTLINE_W;
    ctx.stroke();

    // Cap top button
    ctx.beginPath();
    ctx.arc(0, -49, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();
    ctx.stroke();

    if (baristaOutfit.isParty) drawPartyCrown(ctx);

    // Pastel visor brim
    ctx.beginPath();
    ctx.moveTo(-38, -11);
    ctx.quadraticCurveTo(0, -22, 42, -11);
    ctx.quadraticCurveTo(10, -3, -38, -11);
    ctx.closePath();
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.stroke();

    // Emblem badge
    ctx.beginPath();
    ctx.arc(0, -26, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF9FA';
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.fillStyle = '#F0788C';
    ctx.beginPath();
    ctx.arc(0, -26, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const danceFace: DanceFace | null = dance && dance.isDancing ? dance.face : null;
  ctx.save();
  if (!dance?.isDancing && Math.abs(baristaRigSpring.faceShiftX) > 0.1) {
    ctx.translate(baristaRigSpring.faceShiftX, 0);
  }
  drawCharacterFace(
    ctx,
    mood,
    isCelebrating,
    elapsedSec,
    idle,
    wakeUpProgress,
    danceFace,
    rushAction,
    fx,
    activeDrink
  );
  ctx.restore();
  drawExpressionHeadIcons(ctx, fx, elapsedSec);
  if (dance && dance.isDancing && dance.ninjaPhase > 0) drawNinjaHeadExtras(ctx, dance);
  ctx.restore();
  if (hasBodyLean) {
    ctx.restore();
  }

  drawBaristaHeadStatusOverlays(ctx, cx, headY, elapsedSec, idle, wakeUpProgress);

  if (isTurnScaleActive) {
    ctx.restore();
  }
}

function drawWakeUpExclamationMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  progress: number
): void {
  const bounceY = Math.sin(progress * Math.PI) * 12;
  const markX = cx;
  const markY = headY - 62 - bounceY;
  const scale = 0.85 + Math.sin(progress * Math.PI) * 0.35;

  ctx.save();
  ctx.translate(markX, markY);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF9E6';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.font = '900 18px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.strokeText('!', 0, 1);
  ctx.fillStyle = '#FF4757';
  ctx.fillText('!', 0, 1);

  ctx.restore();
}

function drawDreamBubble(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  dreamElapsed: number,
  elapsedSec: number,
  dreamSeed: number
): void {
  const cycleSec = DREAM_BUBBLE_TIMING.CYCLE_SEC;
  const visibleSec = DREAM_BUBBLE_TIMING.VISIBLE_SEC;
  const cycleIndex = resolveDreamPictureIndex(
    dreamSeed,
    Math.floor(dreamElapsed / cycleSec),
    DREAM_BUBBLE_TIMING.PICTURE_COUNT
  );
  const localSec = dreamElapsed % cycleSec;

  if (localSec >= visibleSec) return;

  const visibleT = localSec / visibleSec;
  let scale = 1;
  let alpha = 1;
  if (visibleT < 0.12) {
    const inT = visibleT / 0.12;
    scale = inT * inT * (3 - 2 * inT);
    alpha = scale;
  } else if (visibleT > 0.86) {
    const outT = (1 - visibleT) / 0.14;
    scale = outT;
    alpha = outT;
  } else {
    scale = 1 + Math.sin(elapsedSec * 3.2) * 0.04;
    alpha = 0.96;
  }

  if (scale <= 0.01) return;

  const floatY = Math.sin(elapsedSec * 2.5) * 3;
  const bubble1X = headX - 28;
  const bubble1Y = headY - 14 + floatY * 0.3;
  const bubble2X = headX - 44;
  const bubble2Y = headY - 26 + floatY * 0.6;
  const mainX = headX - 74;
  const mainY = headY - 46 + floatY;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // Trail 1
  ctx.beginPath();
  ctx.arc(bubble1X, bubble1Y, 3.8 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.fill();
  ctx.stroke();

  // Trail 2
  ctx.beginPath();
  ctx.arc(bubble2X, bubble2Y, 6.0 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.fill();
  ctx.stroke();

  // Main cloud bubble
  ctx.save();
  ctx.translate(mainX, mainY);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(-14, 2, 13, Math.PI * 0.6, Math.PI * 1.5);
  ctx.arc(-4, -10, 14, Math.PI * 0.95, Math.PI * 1.85);
  ctx.arc(14, -8, 13, Math.PI * 1.25, Math.PI * 0.05);
  ctx.arc(16, 6, 12, Math.PI * 1.8, Math.PI * 0.65);
  ctx.arc(0, 12, 13, Math.PI * 0.1, Math.PI * 0.95);
  ctx.closePath();

  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  if (cycleIndex === 0) {
    drawDreamMilkTea(ctx);
  } else if (cycleIndex === 1) {
    drawDreamRose(ctx);
  } else {
    drawDreamCrown(ctx);
  }

  ctx.restore();
  ctx.restore();
}

function drawDreamMilkTea(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Straw
  ctx.beginPath();
  ctx.moveTo(1, -7);
  ctx.lineTo(5, -16);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#F0788C';
  ctx.stroke();
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Cup body
  ctx.beginPath();
  ctx.moveTo(-7, -6);
  ctx.lineTo(-5, 9);
  ctx.lineTo(5, 9);
  ctx.lineTo(7, -6);
  ctx.closePath();
  ctx.fillStyle = '#E8A265';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Cream dome lid
  ctx.beginPath();
  ctx.arc(0, -6, 7.2, Math.PI, 0);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Boba pearls
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(-2.5, 6, 1.4, 0, Math.PI * 2);
  ctx.arc(1.5, 6.5, 1.4, 0, Math.PI * 2);
  ctx.arc(3.5, 4.5, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDreamRose(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Stem & leaf
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, 11);
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = '#81C784';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(3.5, 8, 3.2, 1.8, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#A5D6A7';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Rose bloom
  ctx.beginPath();
  ctx.arc(0, -1, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#F48FB1';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Petal swirl
  ctx.beginPath();
  ctx.arc(0, -1, 3.2, 0.2, Math.PI * 1.6);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#C2185B';
  ctx.stroke();
  ctx.restore();
}

function drawDreamCrown(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Crown base & 3 peaks
  ctx.beginPath();
  ctx.moveTo(-9, 7);
  ctx.lineTo(9, 7);
  ctx.lineTo(10, -2);
  ctx.lineTo(5, 2);
  ctx.lineTo(0, -6);
  ctx.lineTo(-5, 2);
  ctx.lineTo(-10, -2);
  ctx.closePath();
  ctx.fillStyle = '#FFD54F';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // 3 peak tip jewels
  ctx.fillStyle = '#E91E63';
  ctx.beginPath();
  ctx.arc(-10, -2.5, 1.4, 0, Math.PI * 2);
  ctx.arc(0, -6.5, 1.6, 0, Math.PI * 2);
  ctx.arc(10, -2.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Center jewel
  ctx.beginPath();
  ctx.arc(0, 3.5, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#4FC3F7';
  ctx.fill();
  ctx.restore();
}

const ZZZ_FONT_STYLES: readonly string[] = [
  '900 12px "Fredoka", "Nunito", sans-serif',
  '900 15px "Fredoka", "Nunito", sans-serif',
  '900 17px "Fredoka", "Nunito", sans-serif',
];

function drawSleepyZzzGlyphs(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  phaseElapsed: number
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i += 1) {
    const t = ((phaseElapsed * 0.55 + i * 0.33) % 1);
    const zx = originX + i * 10 + Math.sin(phaseElapsed * 2.2 + i) * 4;
    const zy = originY - t * 38;
    const alpha = Math.sin(t * Math.PI) * 0.9;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = ZZZ_FONT_STYLES[i];
    ctx.lineWidth = 3;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.strokeText('z', zx, zy);
    ctx.fillStyle = '#E8F7FA';
    ctx.fillText('z', zx, zy);
  }
  ctx.restore();
}

function drawTiredExpressionAndSweat(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number
): void {
  // Rosy flushed cheeks from working hard
  ctx.fillStyle = 'rgba(244, 139, 163, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.6;

  // Worried/pleading eyebrows tilted up toward center
  ctx.beginPath();
  ctx.moveTo(-21, -2);
  ctx.lineTo(-10, -5);
  ctx.moveTo(21, -2);
  ctx.lineTo(10, -5);
  ctx.stroke();

  // Squeezed (> <) tired eyes
  ctx.beginPath();
  ctx.moveTo(-19, 2);
  ctx.lineTo(-11, 5.5);
  ctx.lineTo(-19, 9);
  ctx.moveTo(19, 2);
  ctx.lineTo(11, 5.5);
  ctx.lineTo(19, 9);
  ctx.stroke();

  // Wavy panting mouth
  const pantScale = 1 + Math.sin(elapsedSec * 9) * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, 15.5, 4.4, 3.2 * pantScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E47B92';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Animated anime sweat drop on the right temple
  const sweatSlide = (elapsedSec * 1.4) % 1;
  const dropY = -12 + sweatSlide * 11;
  const dropAlpha = 1 - sweatSlide * 0.65;
  ctx.save();
  ctx.globalAlpha = dropAlpha;
  ctx.beginPath();
  ctx.moveTo(26, dropY);
  ctx.quadraticCurveTo(31, dropY + 7, 26, dropY + 10);
  ctx.quadraticCurveTo(21, dropY + 7, 26, dropY);
  ctx.closePath();
  ctx.fillStyle = '#B8E8F5';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();

  // Pulsing low-battery badge beside temple
  const blinkAlpha = 0.55 + Math.sin(elapsedSec * 7.5) * 0.45;
  ctx.save();
  ctx.translate(-36, -26);
  ctx.globalAlpha = blinkAlpha;
  roundedRectPath(ctx, -10, -6, 18, 11, 2.5);
  ctx.fillStyle = '#FFF5F5';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#D93848';
  ctx.stroke();
  // Battery cap
  ctx.fillStyle = '#D93848';
  ctx.fillRect(8, -3, 2.5, 5);
  // Single critical red bar
  ctx.fillRect(-7.5, -3.5, 4.5, 6);
  ctx.restore();
}

function drawRaisePayExpression(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number
): void {
  ctx.fillStyle = 'rgba(244, 139, 163, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pleading upturned brows
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-21, -3);
  ctx.lineTo(-9, -6);
  ctx.moveTo(21, -3);
  ctx.lineTo(9, -6);
  ctx.stroke();

  // Shiny puppy eyes
  for (const ex of [-14, 14]) {
    ctx.beginPath();
    ctx.arc(ex, 4.5, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - 1.8, 2.5, 2.2, 0, Math.PI * 2);
    ctx.arc(ex + 1.8, 6.5, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Cute pleading 'w' mouth
  ctx.beginPath();
  ctx.moveTo(-6, 14);
  ctx.quadraticCurveTo(-3, 18, 0, 14.5);
  ctx.quadraticCurveTo(3, 18, 6, 14);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Bouncing golden coin beside temple
  const coinFloat = Math.sin(elapsedSec * 6.5) * 3;
  ctx.save();
  ctx.translate(-37, -26 + coinFloat);
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFD54F';
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = '#9A5B00';
  ctx.stroke();
  ctx.fillStyle = '#9A5B00';
  ctx.font = '900 10px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₫', 0, 0.8);
  ctx.restore();
}

function drawSelfCheerExpression(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number
): void {
  ctx.fillStyle = 'rgba(244, 139, 163, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-20, 11.5, 8.5, 4.8, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 11.5, 8.5, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Confident determined brows
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-21, -5.5);
  ctx.lineTo(-9, -2.5);
  ctx.moveTo(21, -5.5);
  ctx.lineTo(9, -2.5);
  ctx.stroke();

  // Bright starry wide eyes
  for (const ex of [-14, 14]) {
    ctx.beginPath();
    ctx.arc(ex, 4, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - 1.5, 2, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF7D6';
    ctx.fill();
  }

  // Cheerful determined grin
  ctx.beginPath();
  ctx.arc(0, 12.5, 7, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#E47B92';
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Warm red/gold Tết sparkle badge beside temple
  const pulse = 1 + Math.sin(elapsedSec * 9) * 0.14;
  ctx.save();
  ctx.translate(36, -24);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#E11D48';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#FCD34D';
  ctx.stroke();
  ctx.fillStyle = '#FEF08A';
  ctx.font = '900 9.5px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, 0.6);
  ctx.restore();
}

function drawRushModeFaceExpression(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  rushAction: RushBanterKind
): void {
  if (rushAction === 'RAISE_PAY') {
    drawRaisePayExpression(ctx, elapsedSec);
    return;
  }
  if (rushAction === 'SELF_CHEER') {
    drawSelfCheerExpression(ctx, elapsedSec);
    return;
  }
  drawTiredExpressionAndSweat(ctx, elapsedSec);
}

/** In head-local coordinates: leaf headband once the phase-3 smoke clears (keeps cute dance face, no angry brows). */
function drawNinjaHeadExtras(ctx: CanvasRenderingContext2D, dance: DanceMotion): void {
  if (!(dance.ninjaPhase === 3 && dance.ninjaPoof >= 1)) return;
  ctx.save();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  // Cloth band across the forehead with tails at the back
  ctx.beginPath();
  ctx.moveTo(-37, -12);
  ctx.quadraticCurveTo(0, -17, 37, -12);
  ctx.lineTo(37, -5);
  ctx.quadraticCurveTo(0, -10, -37, -5);
  ctx.closePath();
  ctx.fillStyle = '#4C6FB5';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, -10);
  ctx.quadraticCurveTo(48, -6, 52, 4);
  ctx.lineTo(46, 6);
  ctx.quadraticCurveTo(43, -1, 35, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Metal plate with a simple leaf emblem
  roundedRectPath(ctx, -12, -17, 24, 13, 3);
  ctx.fillStyle = '#D9DEE7';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 6, 3, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#7BD389';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4.5, -8);
  ctx.lineTo(4.5, -13);
  ctx.stroke();
  ctx.restore();
}

function drawCharacterFace(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  isCelebrating: boolean,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null = null,
  wakeUpProgress = 0,
  danceFace: DanceFace | null = null,
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX,
  activeDrink: ActiveDrink | null = null
): void {
  // Dances keep their own signature face (star wink, deadpan, sunglasses...) over the happy expression
  if (fx.expression !== 'normal' && !(danceFace && fx.expression === 'happy')) {
    drawExpressionFace(ctx, fx.expression, elapsedSec, fx.mouthOpen);
    return;
  }
  if (danceFace && danceFace !== 'happy') {
    drawDanceFace(ctx, danceFace, elapsedSec, fx.mouthOpen);
    return;
  }
  const isBlinking = resolveNaturalBlink(elapsedSec);
  const isExcited = mood === 'TIKTOK_DANCE' || isCelebrating;
  const isTired = mood === 'TIRED' && !isExcited;
  const isYawning = Boolean(!isExcited && idle?.phase === 'STRETCH_YAWN' && idle.phaseElapsed >= 1.15);
  const isDozing = Boolean(!isExcited && idle?.phase === 'DOZE');
  const isDozingEyesClosed = isDozing && computeDozeBlend(idle) > 0.35 && wakeUpProgress <= 0;
  const isTastePhase = !isExcited && idle?.phase === 'TASTE_TEST';
  const tasteP = isTastePhase && idle ? clamp01(idle.phaseElapsed / Math.max(0.2, idle.phaseDuration)) : 0;
  const isSippingNow = Boolean(
    (!isExcited && idle?.phase === 'SIP_DRINK' && Math.max(0, Math.sin(idle.phaseElapsed * 2.1)) > 0.45) ||
      (isTastePhase && tasteP >= 0.16 && tasteP < 0.44)
  );
  const isBrewFocused = Boolean(
    !isExcited &&
      mood === 'BREWING' &&
      activeDrink &&
      activeDrink.phase === 'BREWING' &&
      activeDrink.progress >= 20 &&
      activeDrink.progress < 42
  );
  const isBrewFinishing = Boolean(
    !isExcited &&
      mood === 'BREWING' &&
      activeDrink &&
      activeDrink.progress >= 84
  );
  if (isTastePhase && tasteP >= 0.45 && idle && idle.dreamSeed < 0.5) {
    drawExpressionFace(ctx, 'shaking', elapsedSec, fx.mouthOpen);
    return;
  }
  const juggleP =
    !isExcited && idle?.phase === 'JUGGLE_SHAKER'
      ? clamp01(idle.phaseElapsed / Math.max(0.2, idle.phaseDuration))
      : 0;
  if (juggleP > 0.74 && juggleP < 0.9) {
    drawExpressionFace(ctx, 'panicked', elapsedSec, fx.mouthOpen);
    return;
  }

  const crouchP =
    !isExcited && idle?.phase === 'CROUCH_SEARCH'
      ? clamp01(idle.phaseElapsed / Math.max(0.2, idle.phaseDuration))
      : 0;
  const isIdleHappyEyes = Boolean(
    (!isExcited &&
      (idle?.phase === 'SIP_DRINK' ||
        idle?.phase === 'PET_NEKO' ||
        idle?.phase === 'IDLE_GROOVE' ||
        idle?.phase === 'POLISH_CUP' ||
        idle?.phase === 'LOOK_OUTSIDE' ||
        idle?.phase === 'HIGHFIVE_FROG' ||
        (isTastePhase && tasteP >= 0.48 && (idle?.dreamSeed ?? 0) >= 0.5) ||
        crouchP >= 0.72)) ||
      isBrewFinishing
  );
  const isIdleWaveWink = Boolean(
    (!isExcited && idle?.phase === 'WAVE_CALL' && Math.floor(idle.phaseElapsed * 1.4) % 2 === 1) ||
      (isCelebrating && greetingVariant === 3)
  );
  const isStartledWake =
    wakeUpProgress > 0 ||
    Boolean(!isExcited && idle?.phase === 'WAKE_LOOK' && idle.phaseElapsed < 0.75);

  if (isTired && wakeUpProgress <= 0) {
    drawRushModeFaceExpression(ctx, elapsedSec, rushAction);
    return;
  }

  if (isStartledWake) {
    // Startled shocked face (O.O) with exclamation
    ctx.fillStyle = 'rgba(244, 139, 163, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wide white open eyes
    ctx.beginPath();
    ctx.arc(-14, 4, 6.2, 0, Math.PI * 2);
    ctx.arc(14, 4, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    // Small black pupils
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.arc(-14, 4, 2.6, 0, Math.PI * 2);
    ctx.arc(14, 4, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Startled open mouth
    ctx.beginPath();
    ctx.ellipse(0, 15, 3.8, 5.0, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    return;
  }

  ctx.fillStyle = 'rgba(244, 139, 163, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.6;

  if (isExcited || isIdleHappyEyes) {
    ctx.beginPath();
    ctx.arc(-14, 5, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(14, 5, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
    ctx.stroke();
  } else if (isIdleWaveWink) {
    // Cheerful wink calling viewers to order
    ctx.beginPath();
    ctx.arc(-14, 5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-15.5, 3.4, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(19, 2);
    ctx.lineTo(10, 5.5);
    ctx.lineTo(19, 9);
    ctx.stroke();
  } else if (isYawning || isDozingEyesClosed) {
    // Cozy downward sleepy closed-eye arcs (︶ ︶)
    ctx.beginPath();
    ctx.arc(-14, 4, 5.2, Math.PI * 0.12, Math.PI * 0.88, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(14, 4, 5.2, Math.PI * 0.12, Math.PI * 0.88, false);
    ctx.stroke();
  } else if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(-19, 5);
    ctx.lineTo(-9, 5);
    ctx.moveTo(9, 5);
    ctx.lineTo(19, 5);
    ctx.stroke();
  } else {
    const eyeDx = !isExcited && idle ? reusableIdlePose.lookOffsetX : 0;
    const eyeDy = !isExcited && idle ? reusableIdlePose.lookOffsetY : 0;
    ctx.beginPath();
    ctx.arc(-14 + eyeDx, 5 + eyeDy, 4.6, 0, Math.PI * 2);
    ctx.arc(14 + eyeDx, 5 + eyeDy, 4.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-15.5 + eyeDx * 1.15, 3.4 + eyeDy * 1.15, 1.8, 0, Math.PI * 2);
    ctx.arc(12.5 + eyeDx * 1.15, 3.4 + eyeDy * 1.15, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isYawning && idle) {
    const yawnOpen = Math.sin((idle.phaseElapsed / idle.phaseDuration) * Math.PI);
    const rx = 3.2 + yawnOpen * 2.6;
    const ry = 3.5 + yawnOpen * 4.4;
    ctx.beginPath();
    ctx.ellipse(0, 15, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else if (isDozingEyesClosed) {
    // Tiny cute O-mouth + gentle pastel sleep bubble
    ctx.beginPath();
    ctx.arc(0, 14.5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const bubbleR = 3.2 + Math.sin(elapsedSec * 2.6) * 1.4;
    ctx.beginPath();
    ctx.arc(4, 16.5, bubbleR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(232, 247, 250, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (drawTalkingMouth(ctx, fx.mouthOpen, elapsedSec)) {
    // Speaking wins over the excited grin / sip / focus mouths: the mouth follows the voice
  } else if (isExcited) {
    ctx.beginPath();
    ctx.arc(0, 14, 6.5, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else if (isSippingNow) {
    // Cute small pursed O-mouth while sipping through the straw
    ctx.beginPath();
    ctx.arc(1, 14.5, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else if (isBrewFocused) {
    // Cute concentrated mouth (small wavy/pursed focus line with tiny cheek focus)
    ctx.beginPath();
    ctx.moveTo(-4, 14);
    ctx.quadraticCurveTo(0, 12.5, 4, 14);
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 13, 5.5, 0.15 * Math.PI, 0.85 * Math.PI, false);
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
}

let greetingVariant: 0 | 1 | 2 | 3 = 0;
let wasWavingPrevFrame = false;
let lastToolParticleSec = -1;

function emitGreetingParticles(cx: number, headY: number, variant: 0 | 1 | 2 | 3): void {
  if (variant === 0) {
    for (let i = 0; i < 3; i += 1) {
      drinkParticles.spawnDanceParticle(
        i % 2 === 0 ? 'star' : 'heart',
        cx - 32 + i * 24,
        headY - 10,
        (i - 1) * 18,
        -38 - i * 8,
        6.5,
        0.9,
        i % 2 === 0 ? '#F7C95B' : '#F48BA3'
      );
    }
  } else if (variant === 2) {
    for (let i = 0; i < 2; i += 1) {
      drinkParticles.spawnDanceParticle(
        'heart',
        cx - 8 + i * 16,
        headY - 6,
        (i === 0 ? -1 : 1) * 14,
        -42 - i * 8,
        7.5,
        1.0,
        '#F0788C'
      );
    }
  }
}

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

/** Barista stands between the topping tray and the cup while spooning top toppings. */
const TOPPING_TRAY_STAND_X = 268;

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

const EXTRA_ARM_KIT: ExtraArmRenderKit = {
  drawArm: drawCartoonArm,
  drawHand: drawHandCircle,
  roundedRectPath,
};

/** Where the barista stands while fixing each mishap (next to the station involved). */
const MISHAP_STAND_X: Readonly<Record<MishapKind, number>> = {
  forgot_topping: 268,
  bonus_topping: 268,
  wrong_ice: 304,
  dropped_ice: 304,
  too_much_sugar: 194,
  shaker_overflow: 148,
  power_flicker: EXTRA_MISHAP_STAND_X.power_flicker ?? 344,
  foam_volcano: EXTRA_MISHAP_STAND_X.foam_volcano ?? 382,
  spoon_drop: EXTRA_MISHAP_STAND_X.spoon_drop ?? 306,
};

const MISHAP_ICE_FILL = '#E8F7FA';

function easeInOut01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** Small ice cube (dropped on the counter / fished out of the cup). */
function drawLooseIceCube(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  roundedRectPath(ctx, -4.5, -4.5, 9, 9, 2.2);
  ctx.fillStyle = MISHAP_ICE_FILL;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillRect(-2.8, -2.8, 2.2, 2.2);
  ctx.restore();
}

/** Spoon scooping a topping dollop; `flip` 0..1 tips it over the cup. */
function drawToppingSpoon(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  flip: number,
  dollopColor: string | null
): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(-0.35 - flip * 1.5);
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-12, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-16.5, 2.6, 5, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E3E8EE';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (dollopColor) {
    ctx.beginPath();
    ctx.arc(-16.5, 0.6, 3.8, Math.PI, 0);
    ctx.fillStyle = dollopColor;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Two-beat scoop from a source point onto the cup: dip → carry → tip → return. Returns the right-hand point. */
function resolveScoopPath(
  cycleT: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  out: { x: number; y: number; tip: number; loaded: boolean }
): void {
  if (cycleT < 0.3) {
    out.x = fromX;
    out.y = fromY + Math.sin((cycleT / 0.3) * Math.PI) * 5;
    out.tip = 0;
    out.loaded = cycleT > 0.15;
  } else if (cycleT < 0.6) {
    const u = easeInOut01((cycleT - 0.3) / 0.3);
    out.x = fromX + (toX - fromX) * u;
    out.y = fromY + (toY - fromY) * u - Math.sin(u * Math.PI) * 12;
    out.tip = 0;
    out.loaded = true;
  } else if (cycleT < 0.85) {
    out.x = toX;
    out.y = toY;
    out.tip = Math.sin(((cycleT - 0.6) / 0.25) * Math.PI);
    out.loaded = cycleT < 0.72;
  } else {
    const u = easeInOut01((cycleT - 0.85) / 0.15);
    out.x = toX + (fromX - toX) * u;
    out.y = toY + (fromY - toY) * u;
    out.tip = 0;
    out.loaded = false;
  }
}

const reusableScoop = { x: 0, y: 0, tip: 0, loaded: false };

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
      if (!wasWavingPrevFrame) {
        greetingVariant = Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3;
        emitGreetingParticles(cx, headY, greetingVariant);
      }
      wasWavingPrevFrame = true;

      if (greetingVariant === 1) {
        // Polite café bow: both hands tucked gently in front of apron
        const bowDip = Math.sin(elapsedSec * 4) * 2;
        const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 14, torsoY + 52 + bowDip, -1);
        const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 14, torsoY + 52 + bowDip, 1);
        drawHandCircle(ctx, armL.x, armL.y);
        drawHandCircle(ctx, armR.x, armR.y);
        return;
      }

      if (greetingVariant === 2) {
        // Finger-heart pose: right hand raised near chest/cheek with tiny heart
        const armL = drawCartoonArm(ctx, leftShoulderX, leftShoulderY, cx - 34, torsoY + 50 + bob, -1);
        drawHandCircle(ctx, armL.x, armL.y);
        const armR = drawCartoonArm(ctx, rightShoulderX, rightShoulderY, cx + 24, headY + 26 + bob, 1);
        drawHandCircle(ctx, armR.x, armR.y);
        return;
      }

      // Variant 0 (energetic wave) & Variant 3 (friendly wink + wave)
      const waveSpeed = greetingVariant === 0 ? 7.2 : 4.8;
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
    wasWavingPrevFrame = false;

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
const CREAM_FRIDGE_STAND_X = 556;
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
function drawFridgeCreamAction(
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
function drawCreamScoopAction(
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

function drawCreamSpoon(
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

function drawCreamStream(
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

function drawStrawInsertAction(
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

function drawLidPickupAction(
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

function drawShakerLiftAction(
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


function drawSodaTwoColorSwapAction(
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

function drawPutAwayMilkAndPickVesselAction(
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

function drawCupPickupAction(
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

function resolveSyrupStationCoords(syrupSlot: SyrupSlot = 1): number {
  return SYRUP_BOTTLE_POSITIONS[syrupSlot].x;
}

/** Pump hand height for the recipe's syrup bottle (fridge-top bottles sit higher and are smaller). */
function resolveRecipePumpHandY(syrupSlot: SyrupSlot = 1): number {
  return resolveSyrupPumpHandY(syrupSlot);
}

function drawCoconutMilkCarton(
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

function drawOatsideMilkPourPrep(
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

const MILK_TEA_URN_SPIGOT_X: Readonly<Partial<Record<RecipeId, number>>> = {
  thai_tea: BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X,
  thai_green_tea: BAR_STATION_COORDS.TEA_URN_2_SPIGOT_X,
  thai_red_tea: BAR_STATION_COORDS.TEA_URN_3_SPIGOT_X,
};

function drawStep1DispenseAction(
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
const MATCHA_CHAWAN_COUNTER_X = BAR_STATION_COORDS.PREP_PAD_X; // 420
const MATCHA_CHAWAN_COUNTER_BOTTOM_Y = STAGE_METRICS.COUNTER_TOP_Y + 12;
const MATCHA_TIN_COUNTER_X = 466;
const MATCHA_TIN_COUNTER_CY = STAGE_METRICS.COUNTER_TOP_Y - 13;

function drawHeldMatchaChawan(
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

function drawCounterChawanWithPowder(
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

function drawCacaoCanister(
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

function drawCounterPrepVesselForPowder(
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

function drawCanisterShelfTransferAction(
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

function drawPowderScoopSpoon(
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

function drawPowderDust(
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

function drawPowderScoopAction(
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
function drawShakerLidInHand(ctx: CanvasRenderingContext2D, x: number, y: number): void {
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
function drawShakerMachineStep(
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
    if (elapsedSec - lastToolParticleSec >= 0.38) {
      lastToolParticleSec = elapsedSec;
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

function drawStep2PrepAction(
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
    if (elapsedSec - lastToolParticleSec >= 0.35) {
      lastToolParticleSec = elapsedSec;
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
    if (elapsedSec - lastToolParticleSec >= 0.32) {
      lastToolParticleSec = elapsedSec;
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
function drawCondensedMilkPourAction(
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
function drawStirInCupAction(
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
function drawCupSideBottomToppingScoop(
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
function drawCupSideIceScoop(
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

function drawBobaLadleScoopAction(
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

function drawIceScoopAndCubes(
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

function drawBrownSugarWallBrushAction(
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


function drawPlaceFruitGarnishAction(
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

function drawSynchronizedTikTokDanceArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  dance: DanceMotion
): void {
  const usesTurnScale = dance.style === 'party_hype' || dance.turnScaleX < 0.98;
  const shoulderSpan = 36 * (usesTurnScale ? dance.turnScaleX : 1);
  const shoulderShiftX = usesTurnScale && dance.isBackFacing ? dance.hipShakeX * 0.28 : 0;
  const shoulderAnchorX = cx + shoulderShiftX;
  const leftShoulderX = shoulderAnchorX - shoulderSpan;
  const shoulderY = torsoY + 22;
  const rightShoulderX = shoulderAnchorX + shoulderSpan;

  if (dance.heartArchCubic.enabled) {
    // Big overhead heart: both arms curve up from the shoulders and the hands meet above the head
    const c = dance.heartArchCubic;
    drawCubicBezierArm(ctx, leftShoulderX, shoulderY, c.cp1Lx, c.cp1Ly, c.cp2Lx, c.cp2Ly, c.endLx, c.endLy, -1);
    drawCubicBezierArm(ctx, rightShoulderX, shoulderY, c.cp1Rx, c.cp1Ry, c.cp2Rx, c.cp2Ry, c.endRx, c.endRy, 1);
    if (dance.showCenterHeart) {
      const crownY = headY - 34;
      drawFloatingHeart(ctx, cx, crownY, 13.5 * dance.heartPulseScale);
      if (dance.style === 'super_spin') {
        drawDanceSparkleStar(ctx, cx, crownY - 22, 6.5 * dance.heartPulseScale, '#FFD166');
      }
    }
    return;
  }

  const leftForearm = drawArticulatedDanceArm(
    ctx,
    leftShoulderX,
    shoulderY,
    dance.leftHandX,
    dance.leftHandY,
    dance.leftElbowBiasX,
    dance.leftElbowBiasY,
    -1
  );
  drawDanceHand(ctx, dance.leftHandShape, dance.leftHandX, dance.leftHandY, leftForearm, -1, dance.leftHandPop);
  if (dance.leftHandShape === 'finger_heart') {
    drawRisingFingerHearts(ctx, dance.leftHandX, dance.leftHandY, -1, dance.beatPhase, 1);
  }

  const rightForearm = drawArticulatedDanceArm(
    ctx,
    rightShoulderX,
    shoulderY,
    dance.rightHandX,
    dance.rightHandY,
    dance.rightElbowBiasX,
    dance.rightElbowBiasY,
    1
  );
  drawDanceHand(ctx, dance.rightHandShape, dance.rightHandX, dance.rightHandY, rightForearm, 1, dance.rightHandPop);
  if (dance.rightHandShape === 'finger_heart') {
    drawRisingFingerHearts(ctx, dance.rightHandX, dance.rightHandY, 1, dance.beatPhase + Math.PI, 1);
  }
}

function drawTwoPassCubicArmBody(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  cp1x: number,
  cp1y: number,
  cp2x: number,
  cp2y: number,
  hx: number,
  hy: number,
  sleeveT: number,
  side: -1 | 1
): void {
  const S = LIMB_RENDER_STYLE;
  const blendShoulder = legacyArmPaint.sleeve === legacyArmPaint.shirt;
  const roundShoulder = !blendShoulder;
  const chordLen = Math.hypot(hx - sx, hy - sy);
  const cp1Dx = cp1x - sx;
  const cp1Dy = cp1y - sy;
  const isCrossedInward = blendShoulder && side * cp1Dx < -S.CROSSED_SHOULDER_INWARD_PX && cp1Dy > S.CROSSED_SHOULDER_DOWN_PX;
  const startT = isCrossedInward && chordLen > 0.001 ? Math.min(S.SHOULDER_CURVE_INSET_MAX_T, S.CROSSED_SHOULDER_OUTLINE_INSET_PX / chordLen) : 0;
  let startX = sx;
  let startY = sy;
  let startCp1x = cp1x;
  let startCp1y = cp1y;
  let startCp2x = cp2x;
  let startCp2y = cp2y;
  if (startT > 0) {
    const q0x = sx + (cp1x - sx) * startT;
    const q0y = sy + (cp1y - sy) * startT;
    const q1x = cp1x + (cp2x - cp1x) * startT;
    const q1y = cp1y + (cp2y - cp1y) * startT;
    const q2x = cp2x + (hx - cp2x) * startT;
    const q2y = cp2y + (hy - cp2y) * startT;
    const r0x = q0x + (q1x - q0x) * startT;
    const r0y = q0y + (q1y - q0y) * startT;
    const r1x = q1x + (q2x - q1x) * startT;
    const r1y = q1y + (q2y - q1y) * startT;
    startX = r0x + (r1x - r0x) * startT;
    startY = r0y + (r1y - r0y) * startT;
    startCp1x = r1x;
    startCp1y = r1y;
    startCp2x = q2x;
    startCp2y = q2y;
  }

  // Pass 1: continuous outer stroke (`butt` at wrist prevents dark outline ring poking around hands)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(startCp1x, startCp1y, startCp2x, startCp2y, hx, hy);
  ctx.lineWidth = LEGACY_ARM_OUTLINE_PX;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_OUTLINE_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
  }

  // Pass 2: interior skin fill + butt-capped De Casteljau sleeve sub-curve
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(startCp1x, startCp1y, startCp2x, startCp2y, hx, hy);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.skin;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_WIDTH_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = legacyArmPaint.skin;
    ctx.fill();
  }

  const p01x = sx + (cp1x - sx) * sleeveT;
  const p01y = sy + (cp1y - sy) * sleeveT;
  const p12x = cp1x + (cp2x - cp1x) * sleeveT;
  const p12y = cp1y + (cp2y - cp1y) * sleeveT;
  const p23x = cp2x + (hx - cp2x) * sleeveT;
  const p23y = cp2y + (hy - cp2y) * sleeveT;
  const p012x = p01x + (p12x - p01x) * sleeveT;
  const p012y = p01y + (p12y - p01y) * sleeveT;
  const p123x = p12x + (p23x - p12x) * sleeveT;
  const p123y = p12y + (p23y - p12y) * sleeveT;
  const cuffX = p012x + (p123x - p012x) * sleeveT;
  const cuffY = p012y + (p123y - p012y) * sleeveT;

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(p01x, p01y, p012x, p012y, cuffX, cuffY);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.sleeve;
  ctx.stroke();

  if (blendShoulder) {
    drawShoulderBlendAndCrease(ctx, sx, sy, cp1x - sx, cp1y - sy, LEGACY_ARM_WIDTH_PX, legacyArmPaint.sleeve, 1);
  }
  const midX = 0.125 * sx + 0.375 * cp1x + 0.375 * cp2x + 0.125 * hx;
  const midY = 0.125 * sy + 0.375 * cp1y + 0.375 * cp2y + 0.125 * hy;
  const bendSign = drawArmElbowCrease(ctx, midX, midY, sx, sy, midX, midY, hx, hy, LEGACY_ARM_WIDTH_PX, 1);
  drawOpenCurvedCuff(
    ctx,
    cuffX,
    cuffY,
    p123x - p012x,
    p123y - p012y,
    LEGACY_ARM_WIDTH_PX,
    DRINK_BAR_PALETTE.OUTLINE,
    legacyArmPaint.sleeve,
    S.CUFF_SPAN_SCALE,
    S.CUFF_ARCH_PX,
    BODY_OUTLINE_W * S.CUFF_OUTLINE_SCALE,
    bendSign * S.CUFF_BEND_LEAN_PX
  );
  ctx.lineCap = 'round';
}

function drawTwoPassQuadraticArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  elbowX: number,
  elbowY: number,
  hx: number,
  hy: number,
  sleeveT: number,
  side: -1 | 1
): void {
  const S = LIMB_RENDER_STYLE;
  const blendShoulder = legacyArmPaint.sleeve === legacyArmPaint.shirt;
  const roundShoulder = !blendShoulder;
  const upperDx = elbowX - sx;
  const upperDy = elbowY - sy;
  const upperLen = Math.hypot(upperDx, upperDy);
  const isCrossedInward = blendShoulder && side * upperDx < -S.CROSSED_SHOULDER_INWARD_PX && upperDy > S.CROSSED_SHOULDER_DOWN_PX;
  const startT = isCrossedInward && upperLen > 0.001 ? Math.min(0.28, S.CROSSED_SHOULDER_OUTLINE_INSET_PX / upperLen) : 0;
  let startX = sx;
  let startY = sy;
  let startCtrlX = elbowX;
  let startCtrlY = elbowY;
  if (startT > 0) {
    const aX = sx + (elbowX - sx) * startT;
    const aY = sy + (elbowY - sy) * startT;
    const bX = elbowX + (hx - elbowX) * startT;
    const bY = elbowY + (hy - elbowY) * startT;
    startX = aX + (bX - aX) * startT;
    startY = aY + (bY - aY) * startT;
    startCtrlX = bX;
    startCtrlY = bY;
  }

  // Pass 1: unified outer contour across shoulder -> elbow -> wrist (`butt` at wrist prevents dark ring around hands)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(startCtrlX, startCtrlY, hx, hy);
  ctx.lineWidth = LEGACY_ARM_OUTLINE_PX;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_OUTLINE_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
  }

  // Pass 2: interior skin fill + butt-capped De Casteljau sleeve sub-curve
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(startCtrlX, startCtrlY, hx, hy);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.skin;
  ctx.stroke();
  if (roundShoulder) {
    ctx.beginPath();
    ctx.arc(sx, sy, LEGACY_ARM_WIDTH_PX * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = legacyArmPaint.skin;
    ctx.fill();
  }

  const q0x = sx + (elbowX - sx) * sleeveT;
  const q0y = sy + (elbowY - sy) * sleeveT;
  const q1x = elbowX + (hx - elbowX) * sleeveT;
  const q1y = elbowY + (hy - elbowY) * sleeveT;
  const sleeveEndX = q0x + (q1x - q0x) * sleeveT;
  const sleeveEndY = q0y + (q1y - q0y) * sleeveT;

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(q0x, q0y, sleeveEndX, sleeveEndY);
  ctx.lineWidth = LEGACY_ARM_WIDTH_PX;
  ctx.strokeStyle = legacyArmPaint.sleeve;
  ctx.stroke();

  if (blendShoulder) {
    drawShoulderBlendAndCrease(ctx, sx, sy, elbowX - sx, elbowY - sy, LEGACY_ARM_WIDTH_PX, legacyArmPaint.sleeve, 1);
  }
  const midX = 0.25 * sx + 0.5 * elbowX + 0.25 * hx;
  const midY = 0.25 * sy + 0.5 * elbowY + 0.25 * hy;
  const bendSign = drawArmElbowCrease(ctx, midX, midY, sx, sy, elbowX, elbowY, hx, hy, LEGACY_ARM_WIDTH_PX, 1);
  drawOpenCurvedCuff(
    ctx,
    sleeveEndX,
    sleeveEndY,
    q1x - q0x,
    q1y - q0y,
    LEGACY_ARM_WIDTH_PX,
    DRINK_BAR_PALETTE.OUTLINE,
    legacyArmPaint.sleeve,
    S.CUFF_SPAN_SCALE,
    S.CUFF_ARCH_PX,
    BODY_OUTLINE_W * S.CUFF_OUTLINE_SCALE,
    bendSign * S.CUFF_BEND_LEAN_PX
  );
  ctx.lineCap = 'round';
}

function drawCubicBezierArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  cp1x: number,
  cp1y: number,
  cp2x: number,
  cp2y: number,
  hx: number,
  hy: number,
  side: -1 | 1 = -1
): void {
  drawTwoPassCubicArmBody(ctx, sx, sy, cp1x, cp1y, cp2x, cp2y, hx, hy, 0.42, side);
  // 3. Cute chibi hand aligned to the forearm end tangent
  drawChibiHand(ctx, hx, hy, Math.atan2(hy - cp2y, hx - cp2x), side);
}

/** Draws a bent dance arm and returns the forearm direction (elbow -> wrist, radians) for the hand shape. */
function drawArticulatedDanceArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hx: number,
  hy: number,
  elbowBiasX: number,
  elbowBiasY: number,
  side: -1 | 1
): number {
  const clampedBiasX = Math.max(-MAX_ELBOW_BEND_PX, Math.min(MAX_ELBOW_BEND_PX, elbowBiasX));
  const clampedBiasY = Math.max(-MAX_ELBOW_BEND_PX, Math.min(MAX_ELBOW_BEND_PX, elbowBiasY));
  const elbowX = (sx + hx) * 0.5 + clampedBiasX;
  const elbowY = Math.min(DANCE_COUNTER_CLEAR_Y, (sy + hy) * 0.5 + clampedBiasY);
  drawTwoPassQuadraticArm(ctx, sx, sy, elbowX, elbowY, hx, hy, 0.44, side);
  return Math.atan2(hy - elbowY, hx - elbowX);
}

function drawTikTokDanceMusicNotesAndSparkles(
  ctx: CanvasRenderingContext2D,
  dance: DanceMotion,
  danceModule: Readonly<DanceModule>,
  tier: GiftTier,
  elapsedSec: number
): void {
  const floatA = Math.sin(elapsedSec * 5.2) * 8;
  const floatB = Math.cos(elapsedSec * 4.6) * 8;

  ctx.save();
  ctx.globalAlpha = dance.blend;

  // The dance module's own front FX (shout bubbles, hearts, leaves...) replace the default music notes
  if (danceModule.drawFrontEffects) {
    danceModule.drawFrontEffects(ctx, dance, fillDanceStageEnv(BARISTA_CENTER_X + dance.swayX, tier, elapsedSec));
    ctx.restore();
    return;
  }

  ctx.font = '900 22px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const cx = BARISTA_CENTER_X;
  for (let i = 0; i < 4; i += 1) {
    const nx = cx + DANCE_NOTE_X_OFFSETS[i] + dance.swayX * 0.35;
    let baseNoteY = 412 - floatA;
    if (i === 0) {
      baseNoteY = 414 + floatA;
    } else if (i === 1) {
      baseNoteY = 392 - floatB;
    } else if (i === 2) {
      baseNoteY = 394 + floatB;
    }
    const ny = baseNoteY + dance.bounceY * 0.35;
    ctx.strokeText(DANCE_NOTE_SYMBOLS[i], nx, ny);
    ctx.fillStyle = DANCE_NOTE_COLORS[i];
    ctx.fillText(DANCE_NOTE_SYMBOLS[i], nx, ny);
  }

  if (tier === 'SUPER') {
    drawDanceSparkleStar(ctx, cx - 84, 380 + floatB, 8.5, '#F7C95B');
    drawDanceSparkleStar(ctx, cx + 84, 382 - floatA, 8.5, '#FF7EB6');
    drawDanceSparkleStar(ctx, cx - 44, 360 - floatA, 7.0, '#70D6FF');
    drawDanceSparkleStar(ctx, cx + 44, 360 + floatB, 7.0, '#FFD166');
  } else if (tier === 'LARGE' || dance.style === 'party_hype') {
    drawDanceSparkleStar(ctx, cx - 78, 382 + floatB, 6.5, '#F7C95B');
    drawDanceSparkleStar(ctx, cx + 78, 384 - floatA, 6.5, '#F0788C');
  }
  ctx.restore();
}

/** Shout words of the dance bubbles (set from the stage language by the render loop). */
const danceOverlayText = { hayShout: 'YEAH!', aptShout: 'FUNK!' };

export function setDanceShoutTexts(hayShout: string, aptShout: string): void {
  danceOverlayText.hayShout = hayShout;
  danceOverlayText.aptShout = aptShout;
}

/**
 * Clean anatomically-aligned quadratic Bezier arm with exact De Casteljau sleeve subdivision
 * so the white shirt sleeve lies 100.00% on the arm curve with ZERO stray strokes or floating lines.
 */
interface ArmGlideState {
  prevTargetX: number;
  prevTargetY: number;
  offsetX: number;
  offsetY: number;
  lastSec: number;
  drawnThisFrame: boolean;
}

const armGlideBySide: Record<-1 | 1, ArmGlideState> = {
  [-1]: { prevTargetX: 0, prevTargetY: 0, offsetX: 0, offsetY: 0, lastSec: -1, drawnThisFrame: false },
  [1]: { prevTargetX: 0, prevTargetY: 0, offsetX: 0, offsetY: 0, lastSec: -1, drawnThisFrame: false },
};
let armGlideFrameSec = 0;
let armGlideDtSec = 0;

/** Call once per frame before drawing arms so reach smoothing knows the frame time. */
function beginArmGlideFrame(elapsedSec: number): void {
  armGlideDtSec = Math.max(0, Math.min(0.1, elapsedSec - armGlideFrameSec));
  armGlideFrameSec = elapsedSec;
  armGlideBySide[-1].drawnThisFrame = false;
  armGlideBySide[1].drawnThisFrame = false;
}

/** Applies jump smoothing to the first arm drawn per side each frame; extra arms on that side stay exact. */
function glideArmTarget(side: -1 | 1, tx: number, ty: number, out: { x: number; y: number }): void {
  const glide = armGlideBySide[side];
  if (glide.drawnThisFrame) {
    out.x = tx;
    out.y = ty;
    return;
  }
  glide.drawnThisFrame = true;
  // Stale when unused for a while, or when the clock restarted (a new canvas loop)
  const isStale =
    glide.lastSec < 0 ||
    armGlideFrameSec < glide.lastSec ||
    armGlideFrameSec - glide.lastSec > ARM_REACH_SMOOTHING.STALE_SEC;
  if (isStale) {
    glide.offsetX = 0;
    glide.offsetY = 0;
  } else if (Math.hypot(tx - glide.prevTargetX, ty - glide.prevTargetY) > ARM_REACH_SMOOTHING.JUMP_PX) {
    // Keep the drawn hand where it was and glide the difference away
    glide.offsetX += glide.prevTargetX - tx;
    glide.offsetY += glide.prevTargetY - ty;
  }
  const decay = Math.exp(-ARM_REACH_SMOOTHING.GLIDE_RATE * armGlideDtSec);
  glide.offsetX *= decay;
  glide.offsetY *= decay;
  glide.prevTargetX = tx;
  glide.prevTargetY = ty;
  glide.lastSec = armGlideFrameSec;
  out.x = tx + glide.offsetX;
  out.y = ty + glide.offsetY;
}

const reusableGlideTarget = { x: 0, y: 0 };

/** Ready-to-serve stance: short chibi arms, hands resting in front of the apron's lower edge, breathing sway. */
function drawChibiRestArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  leftShoulderX: number,
  leftShoulderY: number,
  rightShoulderX: number,
  rightShoulderY: number,
  elapsedSec: number
): void {
  const breath = Math.sin(elapsedSec * CHIBI_REST_ARMS.BREATH_SPEED) * CHIBI_REST_ARMS.BREATH_AMPLITUDE_PX;
  const handL = drawCartoonArm(
    ctx,
    leftShoulderX,
    leftShoulderY,
    cx - CHIBI_REST_ARMS.HAND_INSET_X,
    leftShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX + breath,
    -1
  );
  drawHandCircle(ctx, handL.x, handL.y);
  const handR = drawCartoonArm(
    ctx,
    rightShoulderX,
    rightShoulderY,
    cx + CHIBI_REST_ARMS.HAND_INSET_X,
    rightShoulderY + CHIBI_REST_ARMS.HAND_DROP_PX - breath,
    1
  );
  drawHandCircle(ctx, handR.x, handR.y);
}

function drawCartoonArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  side: -1 | 1,
  maxReach = MAX_CHIBI_ARM_REACH
): { x: number; y: number } {
  glideArmTarget(side, tx, ty, reusableGlideTarget);
  tx = reusableGlideTarget.x;
  ty = reusableGlideTarget.y;
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  let hx = tx;
  let hy = ty;
  if (dist > maxReach && dist > 0.001) {
    const scale = maxReach / dist;
    hx = sx + dx * scale;
    hy = sy + dy * scale;
  }
  const elbowX = (sx + hx) * 0.5 + side * 10;
  const elbowY = (sy + hy) * 0.5 + 10;
  const sleeveT = Math.min(0.45, Math.max(0.28, 30 / Math.max(1, dist)));
  drawTwoPassQuadraticArm(ctx, sx, sy, elbowX, elbowY, hx, hy, sleeveT, side);

  recordRecentArmEndpoint(hx, hy, Math.atan2(hy - elbowY, hx - elbowX), side);
  return { x: hx, y: hy };
}

interface RecentArmEndpoint {
  x: number;
  y: number;
  angle: number;
  side: -1 | 1;
}

/** Static 4-slot ring buffer so every `drawHandCircle` picks up its arm's forearm angle and side with zero allocations. */
const RECENT_ARM_ENDPOINTS: readonly RecentArmEndpoint[] = [
  { x: 0, y: 0, angle: Math.PI / 2, side: -1 },
  { x: 0, y: 0, angle: Math.PI / 2, side: 1 },
  { x: 0, y: 0, angle: Math.PI / 2, side: -1 },
  { x: 0, y: 0, angle: Math.PI / 2, side: 1 },
];
let recentArmCursor = 0;

function recordRecentArmEndpoint(x: number, y: number, angle: number, side: -1 | 1): void {
  const slot = RECENT_ARM_ENDPOINTS[recentArmCursor];
  slot.x = x;
  slot.y = y;
  slot.angle = angle;
  slot.side = side;
  recentArmCursor = (recentArmCursor + 1) & 3;
}

function findRecentArmEndpoint(x: number, y: number): RecentArmEndpoint | null {
  for (let i = 0; i < RECENT_ARM_ENDPOINTS.length; i += 1) {
    const slot = RECENT_ARM_ENDPOINTS[i];
    if (Math.abs(slot.x - x) < 0.05 && Math.abs(slot.y - y) < 0.05) {
      return slot;
    }
  }
  return null;
}

function drawHandCircle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const matched = findRecentArmEndpoint(x, y);
  if (matched) {
    drawChibiHand(ctx, x, y, matched.angle, matched.side);
    return;
  }
  const fallbackSide: -1 | 1 = x < BARISTA_CENTER_X ? -1 : 1;
  drawChibiHand(ctx, x, y, Math.PI / 2, fallbackSide);
}

const SPEECH_BANNER_STYLE = {
  MIN_WIDTH: 200,
  /** Keeps x >= 253 and x + w <= 467 so there is a >= 7px gap from both pendant lamp cords (x=246, 474). */
  MAX_WIDTH: 214,
  PAD_X: 14,
  HEIGHT: 32,
  TOP_Y: 91,
  RADIUS: 15,
  OUTLINE_WIDTH: 2.2,
  SHADOW_OFFSET_Y: 3,
  SHADOW_COLOR: 'rgba(59, 40, 32, 0.16)',
  TEXT_FONT: '800 13px "Nunito", "Fredoka", sans-serif',
  ELLIPSIS: '...',
  CHARM_INSET_X: 10,
  CHARM_SIZE: 4,
  CHARM_EXTRA_PAD: 12,
  AVATAR_R: 10,
  AVATAR_GAP: 6,
  AVATAR_STROKE_WIDTH: 1.8,
  AVATAR_FILL: '#FFE4EC',
  AVATAR_GOLD_FILL: '#FFE27A',
  AVATAR_INITIAL_FONT: '900 10px "Fredoka", "Nunito", sans-serif',
  NORMAL_GRAD_TOP: '#FFFDF9',
  NORMAL_GRAD_BOTTOM: '#FFF1F6',
  NORMAL_STITCH: 'rgba(244, 139, 163, 0.55)',
  THANKS_GRAD_TOP: '#FFF8FB',
  THANKS_GRAD_BOTTOM: '#FFE2ED',
  THANKS_STITCH: 'rgba(232, 74, 111, 0.5)',
  GOLD_GRAD_TOP: '#FFF9D8',
  GOLD_GRAD_BOTTOM: '#FFE296',
  GOLD_STITCH: 'rgba(217, 149, 38, 0.65)',
} as const;

function fitBannerTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string {
  const normalized = rawText.trim();
  if (!normalized || ctx.measureText(normalized).width <= maxWidth) {
    return normalized;
  }
  const chars = Array.from(normalized);
  let endIdx = chars.length;
  while (endIdx > 1) {
    endIdx -= 1;
    const candidate = `${chars.slice(0, endIdx).join('').trimEnd()}${SPEECH_BANNER_STYLE.ELLIPSIS}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      return candidate;
    }
  }
  return SPEECH_BANNER_STYLE.ELLIPSIS;
}

// Nunito first: Fredoka has no Vietnamese glyphs
const SUBTITLE_FONT = SPEECH_BANNER_STYLE.TEXT_FONT;
const SUBTITLE_SPOKEN_COLOR = '#3B2820';
const SUBTITLE_CURRENT_COLOR = '#E84A6F';
const SUBTITLE_UPCOMING_COLOR = 'rgba(59, 40, 32, 0.42)';
/** Share of the window kept for words already spoken (the rest shows what comes next). */
const SUBTITLE_HISTORY_SHARE = 0.6;

/** Layout cache: word widths per line, visible window per spoken word (recomputed only when they change). */
const subtitleLayout = {
  lineId: -1,
  widths: [] as number[],
  spaceW: 0,
  forIndex: -2,
  start: 0,
  end: -1,
  windowW: 0,
};

function layoutSubtitleWindow(maxW: number, activeIndex: number): void {
  const widths = subtitleLayout.widths;
  const anchor = Math.max(0, Math.min(widths.length - 1, activeIndex));
  let start = anchor;
  let end = anchor;
  let width = widths[anchor] ?? 0;
  const gap = subtitleLayout.spaceW;
  // Words already spoken on the left (up to the history share), then upcoming words, then fill the rest
  while (start > 0 && width + gap + widths[start - 1] <= maxW * SUBTITLE_HISTORY_SHARE) {
    start -= 1;
    width += gap + widths[start];
  }
  while (end < widths.length - 1 && width + gap + widths[end + 1] <= maxW) {
    end += 1;
    width += gap + widths[end];
  }
  while (start > 0 && width + gap + widths[start - 1] <= maxW) {
    start -= 1;
    width += gap + widths[start];
  }
  subtitleLayout.start = start;
  subtitleLayout.end = end;
  subtitleLayout.windowW = width;
  subtitleLayout.forIndex = activeIndex;
}

function resolveSpeechBubblePalette(
  isHighlightTier: boolean,
  isThanksLine: boolean
): { top: string; bottom: string; stitch: string; charmColor: string } {
  if (isHighlightTier) {
    return {
      top: SPEECH_BANNER_STYLE.GOLD_GRAD_TOP,
      bottom: SPEECH_BANNER_STYLE.GOLD_GRAD_BOTTOM,
      stitch: SPEECH_BANNER_STYLE.GOLD_STITCH,
      charmColor: '#F59E0B',
    };
  }
  if (isThanksLine) {
    return {
      top: SPEECH_BANNER_STYLE.THANKS_GRAD_TOP,
      bottom: SPEECH_BANNER_STYLE.THANKS_GRAD_BOTTOM,
      stitch: SPEECH_BANNER_STYLE.THANKS_STITCH,
      charmColor: '#F48BA3',
    };
  }
  return {
    top: SPEECH_BANNER_STYLE.NORMAL_GRAD_TOP,
    bottom: SPEECH_BANNER_STYLE.NORMAL_GRAD_BOTTOM,
    stitch: SPEECH_BANNER_STYLE.NORMAL_STITCH,
    charmColor: '#F7C95B',
  };
}

function drawBubbleSparkleCharm(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Shared chibi café pill banner with gradient fill, dashed inner stitch, glossy rim and optional charms. */
function drawSpeechBubbleShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isHighlightTier: boolean,
  isThanksLine: boolean,
  showLeftCharm = true
): void {
  const S = SPEECH_BANNER_STYLE;
  const palette = resolveSpeechBubblePalette(isHighlightTier, isThanksLine);
  const bottomY = y + h;

  // Drop shadow
  roundedRectPath(ctx, x, y + S.SHADOW_OFFSET_Y, w, h, S.RADIUS);
  ctx.fillStyle = S.SHADOW_COLOR;
  ctx.fill();

  // Main body gradient
  const grad = ctx.createLinearGradient(0, y, 0, bottomY);
  grad.addColorStop(0, palette.top);
  grad.addColorStop(1, palette.bottom);
  roundedRectPath(ctx, x, y, w, h, S.RADIUS);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = S.OUTLINE_WIDTH;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Glossy top inner rim
  roundedRectPath(ctx, x + 8, y + 2, w - 16, 4.5, 2.25);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fill();

  // Dashed pastel stitch inside the bubble
  ctx.save();
  ctx.setLineDash([2, 3.5]);
  ctx.lineCap = 'round';
  roundedRectPath(ctx, x + 3.5, y + 3.5, w - 7, h - 7, S.RADIUS - 3.5);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = palette.stitch;
  ctx.stroke();
  ctx.restore();

  // Corner sparkle accents on thank-you & highlight bubbles
  if (isThanksLine || isHighlightTier) {
    if (showLeftCharm) {
      drawBubbleSparkleCharm(ctx, x + S.CHARM_INSET_X, y + h * 0.5, S.CHARM_SIZE, palette.charmColor);
    }
    drawBubbleSparkleCharm(ctx, x + w - S.CHARM_INSET_X, y + h * 0.5, S.CHARM_SIZE, palette.charmColor);
  }
}

/** Karaoke bubble: spoken words dark, the current word pink, upcoming words faded. */
function drawSpokenSubtitleBanner(
  ctx: CanvasRenderingContext2D,
  subtitle: Readonly<TtsSubtitleFrame>,
  tier: GiftTier
): void {
  if (subtitle.words.length === 0) return;
  const S = SPEECH_BANNER_STYLE;
  ctx.save();
  ctx.font = SUBTITLE_FONT;
  const maxTextW = S.MAX_WIDTH - S.PAD_X * 2;
  if (subtitleLayout.lineId !== subtitle.lineId) {
    subtitleLayout.lineId = subtitle.lineId;
    subtitleLayout.widths = subtitle.words.map((word) => ctx.measureText(word).width);
    subtitleLayout.spaceW = ctx.measureText(' ').width;
    subtitleLayout.forIndex = -2;
  }
  if (subtitleLayout.forIndex !== subtitle.activeIndex) {
    layoutSubtitleWindow(maxTextW, subtitle.activeIndex);
  }
  const w = Math.min(
    S.MAX_WIDTH,
    Math.max(S.MIN_WIDTH, subtitleLayout.windowW + S.PAD_X * 2)
  );
  const h = S.HEIGHT;
  const x = STAGE_WORK_CENTER_X - w * 0.5;
  const y = S.TOP_Y;
  const isHighlightTier = tier === 'LARGE' || tier === 'SUPER';

  drawSpeechBubbleShell(ctx, x, y, w, h, isHighlightTier, false);

  ctx.save();
  roundedRectPath(ctx, x + 6, y + 2, w - 12, h - 4, S.RADIUS - 2);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let cursorX = STAGE_WORK_CENTER_X - subtitleLayout.windowW * 0.5;
  const textY = y + h * 0.5 + 0.5;
  for (let i = subtitleLayout.start; i <= subtitleLayout.end; i += 1) {
    if (i < subtitle.activeIndex) ctx.fillStyle = SUBTITLE_SPOKEN_COLOR;
    else if (i === subtitle.activeIndex) ctx.fillStyle = SUBTITLE_CURRENT_COLOR;
    else ctx.fillStyle = SUBTITLE_UPCOMING_COLOR;
    ctx.fillText(subtitle.words[i], cursorX, textY);
    cursorX += subtitleLayout.widths[i] + subtitleLayout.spaceW;
  }
  ctx.restore();
  ctx.restore();
}

function isThankYouSpeechText(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return lower.includes('cảm ơn') || lower.includes('thank') || lower.includes('chủ quán');
}

function drawBannerDonorAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  isHighlightTier: boolean,
  nickname: string | undefined,
  avatarUrl: string | undefined
): void {
  const S = SPEECH_BANNER_STYLE;
  const r = S.AVATAR_R;
  const avatarImg = resolveCachedAvatarImage(avatarUrl);
  ctx.save();
  if (avatarImg) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatarImg, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.save();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = isHighlightTier ? S.AVATAR_GOLD_FILL : S.AVATAR_FILL;
    ctx.fill();

    const initial = (nickname || 'V').trim().charAt(0).toUpperCase() || 'V';
    ctx.font = S.AVATAR_INITIAL_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fillText(initial, cx, cy + 0.6);
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = S.AVATAR_STROKE_WIDTH;
  ctx.strokeStyle = isHighlightTier ? '#D99526' : DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawCelebrationSpeechBanner(
  ctx: CanvasRenderingContext2D,
  speech: BartenderSpeech,
  tier: GiftTier
): void {
  const S = SPEECH_BANNER_STYLE;
  const text = speech.text;
  const hasDonorAvatar = Boolean(speech.donorNickname || speech.donorAvatarUrl);
  ctx.save();
  ctx.font = S.TEXT_FONT;
  const isHighlightTier = tier === 'LARGE' || tier === 'SUPER';
  const isThanksLine = isThankYouSpeechText(text);
  const hasRightCharm = isThanksLine || isHighlightTier;
  const leftCharmPad = hasRightCharm && !hasDonorAvatar ? S.CHARM_EXTRA_PAD * 0.5 : 0;
  const rightCharmPad = hasRightCharm ? S.CHARM_EXTRA_PAD * 0.6 : 0;
  const avatarExtraW = hasDonorAvatar ? S.AVATAR_R * 2 + S.AVATAR_GAP : 0;
  const naturalW =
    ctx.measureText(text.trim()).width + S.PAD_X * 2 + leftCharmPad + rightCharmPad + avatarExtraW;
  const w = Math.min(S.MAX_WIDTH, Math.max(S.MIN_WIDTH, naturalW));
  const maxTextWidth = w - S.PAD_X * 2 - leftCharmPad - rightCharmPad - avatarExtraW;
  const displayText = fitBannerTextWithEllipsis(ctx, text, maxTextWidth);
  const h = S.HEIGHT;
  const x = STAGE_WORK_CENTER_X - w * 0.5;
  const y = S.TOP_Y;

  drawSpeechBubbleShell(ctx, x, y, w, h, isHighlightTier, isThanksLine, !hasDonorAvatar);

  // Clip content strictly inside inner padding so avatar/glyphs never bleed past the pill outline
  ctx.save();
  roundedRectPath(ctx, x + 6, y + 2, w - 12, h - 4, S.RADIUS - 2);
  ctx.clip();
  const textColor = isThanksLine && !isHighlightTier ? '#7A2340' : DRINK_BAR_PALETTE.TEXT_PRIMARY;
  const textY = y + h * 0.5 + 0.5;
  if (hasDonorAvatar) {
    const textW = ctx.measureText(displayText).width;
    const groupW = S.AVATAR_R * 2 + S.AVATAR_GAP + textW;
    const innerLeft = x + S.PAD_X;
    const innerRight = x + w - S.PAD_X - rightCharmPad;
    const innerCenter = (innerLeft + innerRight) * 0.5;
    const groupX = Math.max(innerLeft, innerCenter - groupW * 0.5);
    drawBannerDonorAvatar(
      ctx,
      groupX + S.AVATAR_R,
      y + h * 0.5,
      isHighlightTier,
      speech.donorNickname,
      speech.donorAvatarUrl
    );
    ctx.fillStyle = textColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayText, groupX + S.AVATAR_R * 2 + S.AVATAR_GAP, textY);
  } else {
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayText, STAGE_WORK_CENTER_X, textY);
  }
  ctx.restore();
  ctx.restore();
}
