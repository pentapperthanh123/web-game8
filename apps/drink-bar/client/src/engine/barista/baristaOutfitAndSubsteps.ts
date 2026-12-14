import { CHARACTER_RIG, DRINK_BAR_PALETTE } from '@shared/config';
import { getRecipeCreamSpec } from '@shared/ingredients';
import {
  COCONUT_SHAKER_FILL_START_PROGRESS,
  drinkUsesShaker,
  getBrewStep,
  isHotDrinkOrder,
  RECIPE_BREW_PHASES,
  RECIPE_MAP,
  recipeUsesSugarButton,
  resolveShakerLoadBeat,
  resolveShakerLoadBeatT,
  resolveShakerLoadStartProgress,
  resolveShakerMachineStartProgress,
} from '@shared/recipes';
import { DEFAULT_DRINK_BAR_THEME_ID, getDrinkBarTheme, type DrinkBarThemeId } from '@shared/themes';
import { resolveCupBottomToppings } from '@shared/toppings';
import type { ActiveDrink, GiftTier, ToppingId } from '@shared/types';
import { applyExtraIdlePoseMotion } from '../bartenderExtraAnimations';
import {
  BROWN_SUGAR_COAT_END_PROGRESS,
  BROWN_SUGAR_COAT_START_PROGRESS,
  clamp01,
  CREAM_FRIDGE_ARRIVE_PROGRESS,
  CREAM_FRIDGE_LEAVE_PROGRESS,
  CUP_PICKUP_END_PROGRESS,
  DISPENSE_END_PROGRESS,
  fillScoopMotionOut,
  hasTopToppingScoop,
  LID_PICKUP_END_PROGRESS,
  MATCHA_GRAB_END_PROGRESS,
  MATCHA_MILK_PREP_END_PROGRESS,
  MATCHA_MILK_SPLIT_RATIO,
  MATCHA_SCOOP_END_PROGRESS,
  MATCHA_SHELF_END_PROGRESS,
  resolveLidPickupStartProgress,
  resolveMainPourEndProgress,
  resolvePearlScoopWindow,
  resolveShakerToolPrepEnd,
  SHAKER_LIFT_END_PROGRESS,
  SODA_SYRUP_SPLIT_RATIO,
  STRAW_INSERT_START_PROGRESS,
  SUGAR_PRESS_START_PROGRESS,
  TEA_URN_DISPENSE_END_PROGRESS,
  TOP_TOPPING_SCOOP_END_PROGRESS,
  TOP_TOPPING_SCOOP_START_PROGRESS,
  type Point2D,
  type PourPhysicsState,
  type ScoopMotionState,
} from '../brewEffects';
import { BAR_STATION_COORDS, roundedRectPath } from '../drawBarScene';
import type { DanceModule, DanceStageEnv } from '../../features/dances';
import type { IdleFrame } from '../idleDirector';
import {
  createRiggedBodyInput,
  createRiggedDanceInput,
  getRigOutfitOverlay,
  setRigStageTheme,
  type LegacyArmPaint,
} from '../riggedBarista';
import {
  drawRoyalCrownGraphic,
  ROYAL_OWNER_PALETTES,
  type RoyalOwnerPaletteSpec,
  type RoyalOwnerSkinTier,
} from '../themeDecorRegistry';

export const BARISTA_CENTER_X = 360;
export const BARISTA_HEAD_Y = 486;
export const BARISTA_DOZE_NOSE_Y = BARISTA_HEAD_Y + 126 + 16;
export const WAKE_UP_DURATION_MS = 380;
export const BARISTA_TORSO_Y = 516;
export const STAGE_WORK_CENTER_X = 360;
export const TOPPING_TRAY_STAND_X = 268;

/**
 * Chibi resting arms: hands rest at the bottom edge of the apron (about 64 px from the shoulder,
 * ~40% shorter than the old counter-reaching idle pose), elbows bowed slightly outward.
 */
export const CHIBI_REST_ARMS = {
  /** Hand height below the shoulder joint. */
  HAND_DROP_PX: 64,
  /** Hand distance from the body center line (hands sit in front of the apron). */
  HAND_INSET_X: 19,
  BREATH_AMPLITUDE_PX: 1.6,
  BREATH_SPEED: 2.2,
} as const;

/** Big-gift party look: gold apron and a small crown on the cap (set by the canvas loop every frame). */
export const PARTY_OUTFIT = {
  APRON: '#F7C95B',
  APRON_TRIM: '#E0A93A',
  CROWN_FILL: '#FFD24A',
  CROWN_GEM: '#FF7EB6',
  /** Crown base and height in head-local coordinates (sits on the cap's top button). */
  CROWN_BASE_Y: -50,
  CROWN_HEIGHT: 15,
  CROWN_HALF_WIDTH: 15,
} as const;

export const baristaOutfit: {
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

export const rigApronOverride = { fill: '', trim: '', bow: '', hasFurTrim: false };
let rigRoyalPalette: RoyalOwnerPaletteSpec | null = null;

export function drawRigRoyalHeadwear(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
  const tier = baristaOutfit.ownerTier;
  if (rigRoyalPalette && tier !== 'NONE') drawRoyalPastelHeadwear(ctx, rigRoyalPalette, tier, elapsedSec, false);
}

export function drawRigRoyalCape(ctx: CanvasRenderingContext2D): void {
  if (rigRoyalPalette) drawRoyalFrontShoulderCape(ctx, 0, 0, rigRoyalPalette);
}

export function drawRigRoyalApronAccents(ctx: CanvasRenderingContext2D): void {
  if (!rigRoyalPalette) return;
  drawApronScallopedHem(ctx, 0, 0, rigRoyalPalette.apronLace, rigRoyalPalette.apronTrim, 1.8);
  drawRoyalApronChestAccents(ctx, 0, 0, rigRoyalPalette);
}

/** Mirrors the legacy outfit state (royal owner skin, party gold) into the rig overlay; once per frame, no allocation. */
export function syncRigOutfitOverlay(): void {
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
export const LEGACY_ARM_SLEEVE = '#FFFDF9';
export const LEGACY_ARM_WIDTH_PX = 10.4;
export const LEGACY_ARM_OUTLINE_PX = 15.0;
export const LEGACY_SOCK_FILL = '#FFF9FA';
export const LEGACY_KNEE_RADIUS_PX = 6;
export const legacyArmPaint: LegacyArmPaint = {
  shirt: LEGACY_ARM_SLEEVE,
  sleeve: LEGACY_ARM_SLEEVE,
  skin: DRINK_BAR_PALETTE.SKIN,
};

export function resetLegacyArmPaint(): void {
  legacyArmPaint.shirt = LEGACY_ARM_SLEEVE;
  legacyArmPaint.sleeve = LEGACY_ARM_SLEEVE;
  legacyArmPaint.skin = DRINK_BAR_PALETTE.SKIN;
}

/** A dance drawn by the skeleton rig (unless the rig kill switch is off). */
export function isRiggedDance(danceModule: Readonly<DanceModule>): boolean {
  return CHARACTER_RIG.ENABLED && danceModule.renderMode === 'rigged' && Boolean(danceModule.rig);
}

/** Shout words of the dance bubbles (set from the stage language by the render loop). */
export const danceOverlayText = { hayShout: 'YEAH!', aptShout: 'FUNK!' };

export const danceStageEnv: DanceStageEnv = {
  cx: 0,
  restHeadY: 0,
  tier: 'SMALL',
  elapsedSec: 0,
  hayShout: '',
  aptShout: '',
};

export function fillDanceStageEnv(cx: number, tier: GiftTier, elapsedSec: number): DanceStageEnv {
  danceStageEnv.cx = cx;
  danceStageEnv.restHeadY = BARISTA_HEAD_Y;
  danceStageEnv.tier = tier;
  danceStageEnv.elapsedSec = elapsedSec;
  danceStageEnv.hayShout = danceOverlayText.hayShout;
  danceStageEnv.aptShout = danceOverlayText.aptShout;
  return danceStageEnv;
}

export const riggedBodyInput = createRiggedBodyInput();
export const riggedDanceInput = createRiggedDanceInput();

export function getRoyalOwnerPalette(): RoyalOwnerPaletteSpec | null {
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

export function resolveBaristaApronColors(): ResolvedApronColors {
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

export const ROYAL_HEADWEAR = {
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
export function drawRoyalFrontShoulderCape(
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
export function drawRoyalBackShoulderCape(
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
export function drawApronScallopedHem(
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
export function drawRoyalApronChestAccents(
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
export function drawRoyalPastelHeadwear(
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

export function getBaristaTheme() {
  return getDrinkBarTheme(baristaOutfit.themeId);
}

export function getBaristaHatVariant() {
  return getBaristaTheme().slots.characterHat;
}

export function hasBaristaThemeHat(): boolean {
  return getBaristaHatVariant() !== 'none';
}

/** Three-point gold crown in head-local coordinates. */
export function drawPartyCrown(ctx: CanvasRenderingContext2D): void {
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
export const OUTLINE_W = 2.6;
export const BARISTA_SKIN = DRINK_BAR_PALETTE.SKIN;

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

export const reusableBartenderPourPhysics: PourPhysicsState = {
  tiltFactor: 0,
  streamHeadT: 0,
  streamTailT: 0,
  fillRatio: 0,
  isStreamHittingSurface: false,
};

export const reusableBartenderScoopMotion: ScoopMotionState = {
  batchIndex: 0,
  batchCount: 1,
  stepProgress: 0,
  cycleT: 0,
  carryT: 0,
  tipFactor: 0,
  isLoaded: false,
};

export const reusableScoopArcPoint: Point2D = { x: 0, y: 0 };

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

export const SHAKER_FULL_RATIO = 0.94;
/** Level after the prep jug is poured in; the ice brings it up to full. */
export const SHAKER_POURED_RATIO = 0.72;
/** Coconut coffee step 1: ice first (to this level), then the coconut cream. */
export const COCONUT_SHAKER_ICE_RATIO = 0.3;
export const COCONUT_SHAKER_ICE_END_PROGRESS = 15.5;
/** Share of the lid beat after which the lid sits on the shaker. */
export const SHAKER_LID_ON_AT = 0.5;
/** Open mouth of the shaker in the machine's right clamp. */
export const SHAKER_MOUTH_Y = BAR_STATION_COORDS.SHAKER_CLAMPED_CENTER_Y - 16;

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

export function computeDozeBlend(
  idle: Readonly<IdleFrame> | null
): number {
  if (!idle || idle.phase !== 'DOZE') return 0;
  const enterSec = 1.0;
  const inT = clamp01(idle.phaseElapsed / enterSec);
  return inT * inT * (3 - 2 * inT);
}

export const reusableIdlePose = {
  bobOffset: 0,
  headTilt: 0,
  dozeBlend: 0,
  yawnPeak: 0,
  yawnSettle: 0,
  lookOffsetX: 0,
  lookOffsetY: 0,
};

export function computeIdlePoseSnapshot(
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

export function resolveShakerMultitaskKind(drink: ActiveDrink): 'pearls' | 'ice' | 'cup' {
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

export function resolvePourRatio(drink: ActiveDrink): number {
  const pourPhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  const pourSpan = Math.max(10, (pourPhase?.maxProgress ?? 84) - pourStart);
  return clamp01((drink.progress - pourStart) / pourSpan);
}

export function resolveSodaPourRatio(drink: ActiveDrink): number {
  const pourPhase = RECIPE_BREW_PHASES[drink.recipeId].find((p) => p.action === 'pour_mix');
  const pourStart = pourPhase?.minProgress ?? 56;
  const pourEnd = 78;
  return clamp01((drink.progress - pourStart) / Math.max(8, pourEnd - pourStart));
}

export function resolveStepProgress(drink: ActiveDrink): number {
  const step = getBrewStep(drink.progress, drink.recipeId);
  const span = Math.max(1, step.maxProgress - step.minProgress);
  return clamp01((drink.progress - step.minProgress) / span);
}

/** Barista stands here while reaching into the fridge (same spot as the fruit grab). */
export const CREAM_FRIDGE_STAND_X = 556;
