import {
  DRINK_BAR_PALETTE,
  FROG_MASCOT,
  SHAKER_MACHINE_MOTION,
  SHOP_PLAQUE_TITLE,
  STAGE_METRICS,
} from '@shared/config';
import type { FrogMascotTestMode } from '@shared/frogMascot';
import {
  COUNTER_BULLETIN_LABEL,
  COUNTER_BULLETIN_PAUSED_PAIR,
  COUNTER_BULLETIN_TIMING,
  getDefaultBulletinSlides,
  resolveBulletinTextLines,
  type BulletinPair,
} from '@shared/bulletin';
import { getMessages } from '@shared/i18n';
import {
  CHOCO_SAUCE_INGREDIENT,
  getRecipeCreamSpec,
  CREAM_INGREDIENT_LIST,
  SYRUP_INGREDIENTS,
  type CreamIngredientId,
  type CreamIngredientSpec,
  type SyrupIngredientSpec,
  type SyrupSlot,
} from '@shared/ingredients';
import { getFruitArt } from '@shared/fruitArt';
import { DRINK_CATEGORIES, RECIPE_MAP, type BrewPhaseAction } from '@shared/recipes';
import { TOPPING_SWATCH } from '@shared/toppings';
import type {
  DanceStyle,
  DrinkCategoryId,
  FruitGarnishType,
  Language,
  RecipeId,
  ToppingId,
  VipLeaderEntry,
  WeatherKind,
} from '@shared/types';
import { resolveCachedAvatarImage } from './avatarImageCache';
import {
  clamp01,
  drawChibiFruitPiece,
  drawMatchaCanister,
  drawMotionArcs,
  drawRealisticBobaShaker,
} from './brewEffects';
import { drawSunglasses } from './drawDanceEffects';
import { drawFloatingHeart } from './drawDanceHands';
import { drawFrogMascot } from './drawFrogMascot';
import {
  isFrogMascotEnabled,
  resolveFrogMascotMode,
  type FrogCheerFrame,
  type FrogCupidHitFrame,
} from './frogMascotState';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  getDrinkBarTheme,
  type DrinkBarThemeConfig,
  type DrinkBarThemeId,
  type ThemeCharacterHatVariant,
  type ThemeCharacterNeckVariant,
  type ThemeSurfaceCapVariant,
} from '@shared/themes';
import {
  drawRoyalCrownGraphic,
  drawThemeCharacterHat,
  drawThemeCharacterNeck,
  drawThemeCornerProp,
  drawThemeCounterFront,
  drawThemeForegroundLights,
  drawThemePlaqueFrame,
  drawThemeShelfAccent,
  drawThemeSurfaceCap,
  drawThemeWallRight,
  drawThemeWallTop,
  drawThemeWindowScene,
  drawThemeWindowSkyLife,
  drawThemeWindowMullions,
  stepThemeAmbientParticles,
  type RoyalOwnerSkinTier,
} from './themeDecorRegistry';
import { drawJuicerSplashFx, drawShakerSpeedLines } from './toolFx';
import { getWindowTimeScene, getWindowWeatherMode } from './windowTimeState';

const { WIDTH, HEIGHT, COUNTER_TOP_Y, COUNTER_END_Y } = STAGE_METRICS;
const COUNTER_SURFACE_HEIGHT = 48;
const OUTLINE_THICK = 3.0;
const OUTLINE_MEDIUM = 2.5;

const TEA_URN_LAYOUT = {
  START_X: 162,
  Y: 326,
  WIDTH: 39,
  HEIGHT: 72,
  GAP: 3,
} as const;

function teaUrnX(index: number): number {
  return TEA_URN_LAYOUT.START_X + index * (TEA_URN_LAYOUT.WIDTH + TEA_URN_LAYOUT.GAP);
}

function teaUrnSpigotX(index: number): number {
  return Math.round(teaUrnX(index) + TEA_URN_LAYOUT.WIDTH * 0.5);
}

// Exported exact station coordinates shared with drawBartender.ts so hands align 1:1 with props
export const BAR_STATION_COORDS = {
  SHAKER_X: 56,
  SHAKER_RIGHT_CLAMP_X: 76,
  /** Shaker machine start button (panel at the top-left of the machine) and its right edge. */
  SHAKER_START_BTN_X: 25,
  SHAKER_START_BTN_Y: COUNTER_TOP_Y - 72,
  SHAKER_MACHINE_RIGHT_X: 100,
  /** Center of the shaker held in the machine's right clamp (its open mouth is 16px above). */
  SHAKER_CLAMPED_CENTER_Y: COUNTER_TOP_Y - 24,
  SUGAR_JAR_X: 126,
  SUGAR_BTN_X: 126,
  SUGAR_BTN_Y: COUNTER_TOP_Y - 34,
  BOBA_JAR_X: 191,
  ICE_BIN_X: 241,
  MENU_STAND_X: 299,
  JUICER_X: 294,
  CENTER_CUP_X: 360,
  PREP_PAD_X: 420,
  CUP_STACK_X: 502,
  LID_STACK_X: 530,
  ESPRESSO_X: 595,
  FROTHER_STAND_X: 666,
  SHELF_Y: 398,
  TEA_URN_1_SPIGOT_X: teaUrnSpigotX(0),
  TEA_URN_2_SPIGOT_X: teaUrnSpigotX(1),
  TEA_URN_3_SPIGOT_X: teaUrnSpigotX(2),
  TEA_URN_4_SPIGOT_X: teaUrnSpigotX(3),
  SYRUP_1_X: 346,
  SYRUP_2_X: 370,
  SYRUP_3_X: 394,
  SYRUP_4_X: 418,
  SYRUP_5_X: 442,
  MATCHA_TIN_X: 472,
  MATCHA_TIN_Y: 372,
  CACAO_TIN_X: 280,
  CACAO_TIN_Y: 266,
  BROWN_SUGAR_BOTTLE_X: 156,
  FRIDGE_X: 602,
  FRIDGE_TOP_Y: 446,
} as const;

const FRIDGE_WIDTH = 106;

export interface SyrupBottlePosition {
  /** Bottle center x. */
  x: number;
  /** Surface the bottle stands on. */
  shelfY: number;
  /** Draw scale (fridge-top bottles are compact). */
  scale: number;
  /** Where the barista stands to pump it. */
  standX: number;
}

/** Fridge-top syrup row (slots 6–10): compact bottles lined up across the fridge roof. */
const FRIDGE_TOP_SYRUP = { FIRST_X: 621, STEP_X: 17, SCALE: 0.74, STAND_X: 590 } as const;

function fridgeTopSyrup(index: number): SyrupBottlePosition {
  return {
    x: FRIDGE_TOP_SYRUP.FIRST_X + index * FRIDGE_TOP_SYRUP.STEP_X,
    shelfY: BAR_STATION_COORDS.FRIDGE_TOP_Y,
    scale: FRIDGE_TOP_SYRUP.SCALE,
    standX: FRIDGE_TOP_SYRUP.STAND_X,
  };
}

/** Every syrup bottle's home: slots 1–5 on the back shelf, 6–10 on top of the fridge. */
export const SYRUP_BOTTLE_POSITIONS: Readonly<Record<SyrupSlot, SyrupBottlePosition>> = {
  1: { x: BAR_STATION_COORDS.SYRUP_1_X, shelfY: BAR_STATION_COORDS.SHELF_Y, scale: 1, standX: 346 },
  2: { x: BAR_STATION_COORDS.SYRUP_2_X, shelfY: BAR_STATION_COORDS.SHELF_Y, scale: 1, standX: 370 },
  3: { x: BAR_STATION_COORDS.SYRUP_3_X, shelfY: BAR_STATION_COORDS.SHELF_Y, scale: 1, standX: 394 },
  4: { x: BAR_STATION_COORDS.SYRUP_4_X, shelfY: BAR_STATION_COORDS.SHELF_Y, scale: 1, standX: 418 },
  5: { x: BAR_STATION_COORDS.SYRUP_5_X, shelfY: BAR_STATION_COORDS.SHELF_Y, scale: 1, standX: 436 },
  6: fridgeTopSyrup(0),
  7: fridgeTopSyrup(1),
  8: fridgeTopSyrup(2),
  9: fridgeTopSyrup(3),
  10: fridgeTopSyrup(4),
};

/** Height of the pump head above the bottle's shelf at full scale (the barista's pumping hand lands here). */
const SYRUP_PUMP_HAND_LIFT_PX = 48;

export function resolveSyrupPumpHandY(slot: SyrupSlot): number {
  const pos = SYRUP_BOTTLE_POSITIONS[slot];
  return pos.shelfY - SYRUP_PUMP_HAND_LIFT_PX * pos.scale;
}

/** Shaker machine placement (x, base y) and its left column, where the frog mascot's second shaker sits. */
const SHAKER_MACHINE_X = 12;
const SHAKER_MACHINE_BASE_Y = COUNTER_TOP_Y + 14;
const SHAKER_MACHINE_LEFT_COL_X = SHAKER_MACHINE_X + 24;
const SHAKER_MACHINE_LEFT_LIQUID = '#D89E68';
/** Top clamp bracket height (shaker-local) while the shaker is open for filling. */
const SHAKER_OPEN_CLAMP_Y = -44;

const ESPRESSO_MACHINE_X = 554;
const ESPRESSO_MACHINE_W = 82;
const ESPRESSO_MACHINE_H = 98;
const ESPRESSO_MACHINE_TOP_Y = COUNTER_TOP_Y + 16 - ESPRESSO_MACHINE_H;

export const MANEKI_NEKO_ANCHOR = {
  X: ESPRESSO_MACHINE_X + ESPRESSO_MACHINE_W * 0.5,
  BASE_Y: ESPRESSO_MACHINE_TOP_Y,
  BELL_Y: ESPRESSO_MACHINE_TOP_Y - 21,
} as const;

/** Oscillator phase of the machine's shaker (the frog mascot reads the same phase to shake in sync). */
export function resolveShakerMachinePhase(isFastBoost: boolean, elapsedSec: number): number {
  return (
    elapsedSec *
    (isFastBoost ? SHAKER_MACHINE_MOTION.BOOST_FREQ_RAD_PER_SEC : SHAKER_MACHINE_MOTION.FREQ_RAD_PER_SEC)
  );
}

export interface BarEquipmentState {
  activeRecipeId: RecipeId | null;
  activeAction: BrewPhaseAction | null;
  stepProgress: number; // 0..1 within current step
  isFastBoost: boolean;
  isPickingCup: boolean;
  isPickingLid: boolean;
  isTakingMatchaFromShelf: boolean;
  isTakingCacaoFromShelf: boolean;
  isHoldingOatside: boolean;
  isHoldingSodaBottle: boolean;
  isHoldingBrownSugarBottle: boolean;
  isShakerDetached: boolean;
  shakerFillRatio: number; // 0..1 visible milk tea level inside machine shaker (stays 0 after pouring!)
  /** Shaker in the machine has its lid off while the barista fills it. */
  isShakerLidOff: boolean;
  /** The shaker machine is running (after the barista loads it and presses start). */
  isShakerRunning: boolean;
  isBlenderDetached: boolean;
  blenderFillRatio: number; // 0..1 visible smoothie puree inside blender jar (stays 0 when idle/pouring/done!)
  /** True while the countertop juicer/blender motor is actively crushing/extracting (stops when juice moves to shaker). */
  isJuicerRunning: boolean;
  isPressingSugarButton: boolean;
  isUsingFrother: boolean;
  isScoopingBoba: boolean;
  isScoopingIce: boolean;
  isOpeningFridge: boolean;
  danceStyle: DanceStyle | null;
  danceBeatPulse: number;
  danceBeatPhase: number;
  /** First accent color of the running dance's variant palette (arch rim of the newer dances). */
  danceAccentColor: string;
  /** True while the barista has sunglasses on so frog & maneki-neko match the cool vibe. */
  areMascotShadesOn: boolean;
  manekiExcitedProgress: number;
  hasQueuedGuests: boolean;
  vipLeaderboard?: VipLeaderEntry[];
  showVipLeaderboard: boolean;
  language: Language;
  /** Cream being fetched from the fridge right now (slot glows), null otherwise. */
  activeCreamIngredient: CreamIngredientId | null;
  /** True while the active drink's cream container is out of its fridge slot. */
  isCreamContainerAway: boolean;
  /** Pastel wall lights pulse during the 1000-heart like party dance. */
  isLikePartyLights: boolean;
  /** Topping-tray compartment being scooped from right now (glows; its spoon is in the barista's hand). */
  activeTrayTopping: ToppingId | null;
  /** Fridge flan cups: highlighted while being fetched, one missing until it lands on the drink. */
  isFetchingFlan: boolean;
  isFlanTaken: boolean;
  /** Admin frog test running now (also runs the shaker machine), null otherwise. */
  frogTestMode: FrogMascotTestMode | null;
  /** Gift cheer playing now (Admin test or a real gift), null otherwise. */
  frogCheer: FrogCheerFrame | null;
  /** Cupid arrow hit swoon animation playing now, null otherwise. */
  frogCupidHit: FrogCupidHitFrame | null;
  /** Maneki-neko hit by the Cupid arrow: reaction progress 0..1, or -1 when none plays. */
  catCupidHitT: number;
  /** A brewing mishap is playing (the frog panics while shaking). */
  isMishapActive: boolean;
  /** Active visual concept theme (`default` | `noel`, extensible). */
  themeId: DrinkBarThemeId;
  /** Currently visible MENU category tab for synced Slide 3 recommendations. */
  activeMenuCategory: DrinkCategoryId;
  /** High-priority bilingual bulletin override (topping unlock), or null for default loop. */
  activeBulletinPair: BulletinPair | null;
  /** Active Honorary Owner / Owner royal skin tier (`NONE` | `HONORARY` | `OWNER`). */
  ownerTier: RoyalOwnerSkinTier;
  /** Shared stage gaze coordinate (e.g. chasing bubble / juggling), or null. */
  gazeTargetX: number | null;
  gazeTargetY: number | null;
  /** Frog raises a paw for an idle high-five with the barista. */
  isFrogHighFiving: boolean;
  /** Café brownout spotlight gag active now (`power_flicker` mishap). */
  isPowerFlicker: boolean;
}

const IDLE_EQUIPMENT_STATE: BarEquipmentState = {
  activeRecipeId: null,
  activeAction: null,
  stepProgress: 0,
  isFastBoost: false,
  isPickingCup: false,
  isPickingLid: false,
  isTakingMatchaFromShelf: false,
  isTakingCacaoFromShelf: false,
  isHoldingOatside: false,
  isHoldingSodaBottle: false,
  isHoldingBrownSugarBottle: false,
  isShakerDetached: false,
  shakerFillRatio: 0,
  isShakerLidOff: false,
  isShakerRunning: false,
  isBlenderDetached: false,
  blenderFillRatio: 0,
  isJuicerRunning: false,
  isPressingSugarButton: false,
  isUsingFrother: false,
  isScoopingBoba: false,
  isScoopingIce: false,
  isOpeningFridge: false,
  danceStyle: null,
  danceBeatPulse: 0,
  danceBeatPhase: 0,
  danceAccentColor: '',
  areMascotShadesOn: false,
  manekiExcitedProgress: 0,
  hasQueuedGuests: false,
  vipLeaderboard: [],
  showVipLeaderboard: true,
  language: 'VI',
  activeCreamIngredient: null,
  isCreamContainerAway: false,
  isLikePartyLights: false,
  activeTrayTopping: null,
  isFetchingFlan: false,
  isFlanTaken: false,
  frogTestMode: null,
  frogCheer: null,
  frogCupidHit: null,
  catCupidHitT: -1,
  isMishapActive: false,
  themeId: DEFAULT_DRINK_BAR_THEME_ID,
  activeMenuCategory: DRINK_CATEGORIES[0].id,
  activeBulletinPair: null,
  ownerTier: 'NONE',
  gazeTargetX: null,
  gazeTargetY: null,
  isFrogHighFiving: false,
  isPowerFlicker: false,
};

const reusableLookDelta = { dx: 0, dy: 0 };

function resolveNormalizedLookDelta(
  originX: number,
  originY: number,
  targetX: number | null,
  targetY: number | null,
  maxDx: number,
  maxDy: number
): typeof reusableLookDelta {
  if (targetX === null || targetY === null) {
    reusableLookDelta.dx = 0;
    reusableLookDelta.dy = 0;
    return reusableLookDelta;
  }
  const vx = targetX - originX;
  const vy = targetY - originY;
  const dist = Math.hypot(vx, vy);
  if (dist < 1) {
    reusableLookDelta.dx = 0;
    reusableLookDelta.dy = 0;
    return reusableLookDelta;
  }
  reusableLookDelta.dx = Math.max(-maxDx, Math.min(maxDx, (vx / dist) * maxDx));
  reusableLookDelta.dy = Math.max(-maxDy, Math.min(maxDy, (vy / dist) * maxDy));
  return reusableLookDelta;
}

export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.min(radius, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

let cachedRestingBackdropCanvas: HTMLCanvasElement | null = null;
let cachedBackdropThemeId: DrinkBarThemeId | null = null;
/** Time-of-day scene the cached backdrop was baked with (window sky + lamp glow): re-baked when it changes. */
let cachedBackdropWindowKey = '';
const cachedCounterStructureByLang: Partial<Record<Language, HTMLCanvasElement>> = {};
let cachedCounterThemeId: DrinkBarThemeId | null = null;
let cachedRestingCounterPropsCanvas: HTMLCanvasElement | null = null;
let cachedCounterPropsThemeId: DrinkBarThemeId | null = null;

function createOffscreenLayer(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = WIDTH;
  c.height = HEIGHT;
  return c;
}

function renderBackdropInternal(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  equip: BarEquipmentState,
  includeTwinkleSparkles: boolean,
  skipVipLeaderboard = false
): void {
  const theme = getDrinkBarTheme(equip.themeId);
  const { palette, slots } = theme;
  const windowScene = getWindowTimeScene();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Soft themed café wall gradient
  const wallGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  wallGrad.addColorStop(0, palette.wallTop);
  wallGrad.addColorStop(0.74, palette.wallBottom);
  wallGrad.addColorStop(1, palette.wallEdge);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Tall, airy panoramic warm pastel café arch alcove (y: 196 -> COUNTER_TOP_Y, centered at x = 360)
  ctx.save();
  const archGrad = ctx.createLinearGradient(360, 196, 360, COUNTER_TOP_Y);
  archGrad.addColorStop(0, palette.archTop);
  archGrad.addColorStop(0.58, palette.archMid);
  archGrad.addColorStop(1, palette.archBottom);
  ctx.fillStyle = archGrad;
  ctx.beginPath();
  ctx.ellipse(360, 344, 272, 148, 0, Math.PI, 0, false);
  ctx.lineTo(632, COUNTER_TOP_Y);
  ctx.lineTo(88, COUNTER_TOP_Y);
  ctx.closePath();
  ctx.fill();

  const archBeat = equip.danceStyle ? equip.danceBeatPulse : 0;

  // Soft warm ambient light halo behind back shelves (syncs gently to beat during Quẩy Nhiệt / Vũ Đạo Idol)
  const isHighEnergyDance = equip.danceStyle === 'party_hype' || equip.danceStyle === 'super_spin';
  const haloBoost = isHighEnergyDance ? archBeat * 0.28 : archBeat * 0.1;
  const archGlow = ctx.createRadialGradient(360, 326, 28, 360, 326, 210);
  if (equip.danceStyle === 'super_spin') {
    archGlow.addColorStop(0, `rgba(255, 240, 180, ${(0.6 + haloBoost).toFixed(2)})`);
    archGlow.addColorStop(0.5, `rgba(255, 140, 200, ${(0.28 + haloBoost * 0.8).toFixed(2)})`);
  } else if (equip.danceStyle === 'party_hype') {
    archGlow.addColorStop(0, `rgba(255, 234, 175, ${(0.5 + haloBoost).toFixed(2)})`);
    archGlow.addColorStop(0.6, `rgba(244, 166, 190, ${(0.18 + haloBoost * 0.7).toFixed(2)})`);
  } else {
    archGlow.addColorStop(0, `rgba(255, 246, 224, ${(0.52 + haloBoost).toFixed(2)})`);
    archGlow.addColorStop(0.6, 'rgba(255, 236, 240, 0.18)');
  }
  archGlow.addColorStop(1, 'rgba(255, 236, 240, 0)');
  ctx.fillStyle = archGlow;
  ctx.beginPath();
  ctx.arc(360, 326, 210, 0, Math.PI * 2);
  ctx.fill();

  if (includeTwinkleSparkles) {
    const twinkleA = 0.52 + Math.sin(elapsedSec * 2.2) * 0.35;
    const twinkleB = 0.52 + Math.cos(elapsedSec * 2.5 + 1.1) * 0.35;
    drawSoftArchSparkle(ctx, 210, 238, 5.2, twinkleA, '#F7C95B');
    drawSoftArchSparkle(ctx, 510, 238, 4.8, twinkleB, '#F4A6BE');
    drawSoftArchSparkle(ctx, 360, 210, 4.4, twinkleA, '#FFFDF9');
  }

  // 2.5 VIP Leaderboard (Drawn dynamically in drawBarBackdrop or by caller after spotlights)
  if (includeTwinkleSparkles) {
    if (!skipVipLeaderboard) {
      drawVipLeaderboard(ctx, equip.vipLeaderboard, equip.showVipLeaderboard, elapsedSec, equip.language, theme);
    }
    if (equip.isLikePartyLights) {
      drawLikePartyWallLights(ctx, elapsedSec);
    }
  }

  // 2.8 Theme hero wall anchors (baked in offscreen cache)
  drawThemeWindowScene(ctx, slots.windowScene, windowScene);
  drawThemeCornerProp(ctx, slots.cornerProp, 166, 638);
  drawThemeWallRight(ctx, slots.wallRight, 548, 486);

  // 3. Upper Decorative Cafe Shelf (y: 282, x: 222 -> 498): Cute cafe charm props + CACAO canister
  drawBackEquipmentShelf(ctx, 222, 282, 276, theme);
  drawUpperShelfDecor(ctx, 236, 282, equip.isTakingCacaoFromShelf, theme);
  drawThemeWallTop(ctx, slots.wallTop, 222, 282, 276);

  // 4. Lower Reachable Bar Equipment Shelf (y: 398, x: 158 -> 562):
  //    4 Tea Urns (TRÀ SỮA, THÁI XANH, THÁI ĐỎ, TRÀ NỀN) + 5 Syrup Pump Bottles + Matcha Tin + Oatside Carton + Soda
  drawBackEquipmentShelf(ctx, 158, BAR_STATION_COORDS.SHELF_Y, 404, theme);

  const activeRecipe = equip.activeRecipeId ? RECIPE_MAP[equip.activeRecipeId] : null;
  const activePipeline = activeRecipe?.recipeType ?? null;
  const isDispensingReady =
    equip.activeAction === 'dispense' &&
    !equip.isPickingCup &&
    !equip.isPressingSugarButton;
  const isDispensingThaiMilkTea =
    isDispensingReady &&
    (activeRecipe?.id === 'thai_tea' ||
      (activeRecipe?.id === 'strawberry_milk_tea' && equip.stepProgress < 0.52));
  const isDispensingThaiGreenTea = activeRecipe?.id === 'thai_green_tea' && isDispensingReady;
  const isDispensingThaiRedTea = activeRecipe?.id === 'thai_red_tea' && isDispensingReady;
  const isTeaBaseRecipe = activePipeline === 'fruit_tea';
  const isDispensingTeaBase =
    isTeaBaseRecipe && isDispensingReady && equip.stepProgress < 0.575;
  const isSyrupStepReady =
    isDispensingReady &&
    (activePipeline === 'soda' ||
      (isTeaBaseRecipe && equip.stepProgress >= 0.575) ||
      (activeRecipe?.id === 'taro_milk_tea' && equip.stepProgress >= 0.52) ||
      (activeRecipe?.id === 'strawberry_milk_tea' && equip.stepProgress >= 0.52));
  const activeSyrupSlot = isSyrupStepReady ? activeRecipe?.syrupSlot ?? null : null;

  const teaUrnConfigs: readonly {
    lines: readonly [string, string];
    isDispensing: boolean;
    streamColor: string;
  }[] = [
    { lines: ['TRÀ', 'SỮA'], isDispensing: isDispensingThaiMilkTea, streamColor: '#D89E68' },
    { lines: ['THÁI', 'XANH'], isDispensing: isDispensingThaiGreenTea, streamColor: '#6DC698' },
    { lines: ['THÁI', 'ĐỎ'], isDispensing: isDispensingThaiRedTea, streamColor: '#E56D3B' },
    { lines: ['TRÀ', 'NỀN'], isDispensing: isDispensingTeaBase, streamColor: '#C98A4B' },
  ];
  teaUrnConfigs.forEach((urn, idx) => {
    drawStainlessTeaUrn(
      ctx,
      teaUrnX(idx),
      TEA_URN_LAYOUT.Y,
      urn.lines,
      urn.isDispensing,
      urn.streamColor
    );
  });

  // 5 labelled syrup pump bottles beside the tea urns; bottle centers sit on BAR_STATION_COORDS.SYRUP_n_X
  // so the barista's pump hand lands on the right bottle. The bottle in use glows and lifts.
  const pumpPress = Math.abs(Math.sin(elapsedSec * 8)) * 4;
  for (const syrup of SYRUP_INGREDIENTS) {
    const isActive = activeSyrupSlot === syrup.slot;
    const pos = SYRUP_BOTTLE_POSITIONS[syrup.slot];
    ctx.save();
    if (pos.scale !== 1) {
      ctx.translate(pos.x, pos.shelfY);
      ctx.scale(pos.scale, pos.scale);
      ctx.translate(-pos.x, -pos.shelfY);
    }
    drawSyrupShelfBottle(
      ctx,
      pos.x - SYRUP_BOTTLE_W / 2,
      pos.shelfY,
      syrup,
      isActive ? pumpPress : 0,
      isActive,
      elapsedSec
    );
    ctx.restore();
  }

  // Prominent Shelf Matcha Tin ("MATCHA" ceramic canister with bamboo lid — hides while barista lifts it!)
  if (!equip.isTakingMatchaFromShelf) {
    drawShelfMatchaTin(ctx, 458, 348);
  } else {
    roundedRectPath(ctx, 462, 394, 28, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // Cute resting OATSIDE milk carton on lower shelf (hides when barista is pouring/holding it!)
  if (!equip.isHoldingOatside) {
    drawShelfOatsideCarton(ctx, 496, 354);
  } else {
    roundedRectPath(ctx, 499, 394, 22, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // Refreshing sparkling SODA bottle on lower shelf (hides when barista is pouring/holding it!)
  if (!equip.isHoldingSodaBottle) {
    drawShelfSodaBottle(ctx, 532, 352, elapsedSec);
  } else {
    roundedRectPath(ctx, 534, 394, 18, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // 5. Two balanced warm pastel pendant lamps centered symmetrically between left/right boards & above shelf
  const glowPulse = includeTwinkleSparkles ? 0.92 + Math.sin(elapsedSec * 1.8) * 0.08 : 0.96;
  drawPendantLamp(ctx, PENDANT_LAMPS.LEFT_X, PENDANT_LAMPS.ANCHOR_Y, PENDANT_LAMPS.CORD_LEN, glowPulse, theme, windowScene.lampLevel, windowScene.lampWarmth);
  drawPendantLamp(ctx, PENDANT_LAMPS.RIGHT_X, PENDANT_LAMPS.ANCHOR_Y, PENDANT_LAMPS.CORD_LEN, glowPulse, theme, windowScene.lampLevel, windowScene.lampWarmth);

  // Subtle warm pastel wainscot accent near counter top
  const wainscotGrad = ctx.createLinearGradient(0, 558, 0, COUNTER_TOP_Y);
  wainscotGrad.addColorStop(0, palette.wainscotTop);
  wainscotGrad.addColorStop(1, palette.wainscotBottom);
  ctx.fillStyle = wainscotGrad;
  ctx.fillRect(0, 558, WIDTH, COUNTER_TOP_Y - 558);

  // 6. Right-Corner Glass-Door Chiller Fridge ("TỦ LẠNH"): stores fresh oranges, watermelon, avocado, strawberry, mango & chilled reserve
  drawBackCornerFridge(
    ctx,
    BAR_STATION_COORDS.FRIDGE_X,
    BAR_STATION_COORDS.FRIDGE_TOP_Y,
    equip.isOpeningFridge,
    activeRecipe,
    elapsedSec,
    equip.activeCreamIngredient,
    equip.isCreamContainerAway && activeRecipe ? getRecipeCreamSpec(activeRecipe.id)?.ingredient ?? null : null,
    equip.isFetchingFlan,
    equip.isFlanTaken
  );
  drawThemeSurfaceCap(ctx, slots.surfaceCap, BAR_STATION_COORDS.FRIDGE_X, BAR_STATION_COORDS.FRIDGE_TOP_Y, FRIDGE_WIDTH, 10);
  ctx.restore();
}

const WEATHER_ORDER: readonly WeatherKind[] = ['clear', 'sunset', 'rain', 'cozy_night'];
const WEATHER_MIN_SEC = 150;
const WEATHER_MAX_SEC = 240;

const weatherCycleState: {
  index: number;
  phaseStartSec: number;
  phaseDurationSec: number;
} = {
  index: 0,
  phaseStartSec: 0,
  phaseDurationSec: WEATHER_MIN_SEC + Math.random() * (WEATHER_MAX_SEC - WEATHER_MIN_SEC),
};

export function resolveCurrentWeatherKind(elapsedSec: number): WeatherKind {
  const override = getWindowWeatherMode();
  if (override !== 'auto') {
    return override;
  }
  if (elapsedSec - weatherCycleState.phaseStartSec >= weatherCycleState.phaseDurationSec) {
    weatherCycleState.index = (weatherCycleState.index + 1) % WEATHER_ORDER.length;
    weatherCycleState.phaseStartSec = elapsedSec;
    weatherCycleState.phaseDurationSec =
      WEATHER_MIN_SEC + Math.random() * (WEATHER_MAX_SEC - WEATHER_MIN_SEC);
  }
  return WEATHER_ORDER[weatherCycleState.index];
}

// Pre-allocated zero-GC rain streaks & window glass droplets
const RAIN_COUNT = 28;
const RAIN_FIELDS = 4; // x, y, speed, len
const RAIN_DATA = new Float32Array(RAIN_COUNT * RAIN_FIELDS);
for (let i = 0; i < RAIN_COUNT; i += 1) {
  const base = i * RAIN_FIELDS;
  RAIN_DATA[base] = 92 + ((i * 53) % 536);
  RAIN_DATA[base + 1] = 196 + ((i * 37) % 240);
  RAIN_DATA[base + 2] = 220 + (i % 5) * 35;
  RAIN_DATA[base + 3] = 10 + (i % 4) * 3;
}

const GLASS_DROP_COUNT = 6;
const GLASS_DROP_X = new Float32Array([148, 224, 312, 418, 492, 578]);
const GLASS_DROP_Y = new Float32Array([230, 290, 250, 310, 240, 275]);
const GLASS_DROP_SPEED = new Float32Array([14, 18, 12, 16, 15, 13]);

type AmbientPasserbyKind = 0 | 1 | 2 | 3;

interface OutdoorViewportBounds {
  glassX: number;
  glassY: number;
  glassW: number;
  glassH: number;
  glassR: number;
  leftEdgeX: number;
  rightEdgeX: number;
  skyMinY: number;
  skySpanY: number;
  sillY: number;
  scale: number;
  sunbeamXs: readonly number[];
  sunbeamTopY: number;
  sunbeamBotY: number;
  fireflyXMin: number;
  fireflyXSpan: number;
  fireflyYMin: number;
  fireflyYSpan: number;
  rainXMin: number;
  rainXSpan: number;
  rainTopY: number;
  rainBotY: number;
}

const FRAMED_OUTDOOR_BOUNDS: OutdoorViewportBounds = {
  glassX: 231,
  glassY: 437,
  glassW: 258,
  glassH: 190,
  glassR: 23,
  leftEdgeX: 204,
  rightEdgeX: 516,
  skyMinY: 454,
  skySpanY: 44,
  sillY: 622,
  scale: 0.86,
  sunbeamXs: [284, 360, 434],
  sunbeamTopY: 437,
  sunbeamBotY: 627,
  fireflyXMin: 242,
  fireflyXSpan: 236,
  fireflyYMin: 448,
  fireflyYSpan: 162,
  rainXMin: 232,
  rainXSpan: 256,
  rainTopY: 437,
  rainBotY: 627,
};

const OPEN_ARCH_OUTDOOR_BOUNDS: OutdoorViewportBounds = {
  glassX: 92,
  glassY: 196,
  glassW: 536,
  glassH: COUNTER_TOP_Y - 196,
  glassR: 0,
  leftEdgeX: 70,
  rightEdgeX: 650,
  skyMinY: 235,
  skySpanY: 55,
  sillY: 444,
  scale: 1,
  sunbeamXs: [185, 340, 485],
  sunbeamTopY: 196,
  sunbeamBotY: COUNTER_TOP_Y,
  fireflyXMin: 135,
  fireflyXSpan: 450,
  fireflyYMin: 265,
  fireflyYSpan: 150,
  rainXMin: 100,
  rainXSpan: 520,
  rainTopY: 192,
  rainBotY: COUNTER_TOP_Y,
};

const AMBIENT_PASSERBY_RULES = {
  MIN_DURATION_SEC: 5.5,
  DURATION_SPAN_SEC: 3.5,
  MIN_PAUSE_SEC: 10,
  PAUSE_SPAN_SEC: 14,
  FIREFLY_COUNT: 5,
  SUNBEAM_COLOR: 'rgba(255, 245, 200, 0.09)',
} as const;

interface AmbientDriftState {
  active: boolean;
  startSec: number;
  durationSec: number;
  nextTriggerSec: number;
  kind: AmbientPasserbyKind;
  direction: 1 | -1;
  yOffset: number;
}

const ambientDriftState: AmbientDriftState = {
  active: false,
  startSec: 0,
  durationSec: 6.5,
  nextTriggerSec: 3 + Math.random() * 6,
  kind: 0,
  direction: 1,
  yOffset: 280,
};

function drawPasserbyCloud(ctx: CanvasRenderingContext2D, x: number, y: number, fade: number): void {
  ctx.fillStyle = `rgba(255, 253, 245, ${(0.22 * fade).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.arc(x + 20, y - 6, 18, 0, Math.PI * 2);
  ctx.arc(x - 18, y + 2, 16, 0, Math.PI * 2);
  ctx.fill();
}

function drawPasserbyBirds(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  direction: 1 | -1,
  fade: number,
  elapsedSec: number
): void {
  ctx.save();
  ctx.globalAlpha *= fade * 0.72;
  ctx.strokeStyle = '#53414B';
  ctx.lineWidth = 1.9;
  for (let i = 0; i < 3; i += 1) {
    const bx = x - direction * i * 19;
    const by = y + (i === 1 ? -11 : i * 7) + Math.sin(elapsedSec * 4.2 + i * 1.3) * 3.5;
    const flap = Math.sin(elapsedSec * 11.5 + i * 1.8) * 3.6;
    ctx.beginPath();
    ctx.moveTo(bx - 6.5, by - flap);
    ctx.quadraticCurveTo(bx - 3, by - 3.5, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 3.5, bx + 6.5, by - flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPasserbyWindowCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  sillY: number,
  scale: number,
  direction: 1 | -1,
  fade: number,
  elapsedSec: number
): void {
  const walkBob = Math.abs(Math.sin(elapsedSec * 7.5)) * 2.5 * scale;
  ctx.save();
  ctx.translate(x, sillY - walkBob);
  ctx.scale(direction * scale, scale);
  ctx.globalAlpha *= fade * 0.85;
  ctx.fillStyle = '#5C444E';
  ctx.strokeStyle = '#3B2820';
  ctx.lineWidth = 1.6;
  // Silhouette cat strolling on outer window sill
  ctx.beginPath();
  ctx.ellipse(0, -7, 11, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(9.5, -13, 6, 0, Math.PI * 2);
  ctx.fill();
  // Pointed cat ears
  ctx.beginPath();
  ctx.moveTo(5.5, -17);
  ctx.lineTo(7, -23);
  ctx.lineTo(10.5, -18);
  ctx.lineTo(13, -23);
  ctx.lineTo(14.5, -17);
  ctx.fill();
  // Curled tail wagging gently
  const tailSway = Math.sin(elapsedSec * 5.2) * 3;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#5C444E';
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.quadraticCurveTo(-17, -18 + tailSway, -12, -23 + tailSway);
  ctx.stroke();
  ctx.restore();
}

function drawPasserbyUmbrellaWalker(
  ctx: CanvasRenderingContext2D,
  x: number,
  sillY: number,
  scale: number,
  direction: 1 | -1,
  fade: number,
  isRaining: boolean,
  elapsedSec: number
): void {
  const pathY = sillY - 2;
  const strideBob = Math.abs(Math.sin(elapsedSec * 6.2)) * 2.8 * scale;
  ctx.save();
  ctx.translate(x, pathY - strideBob);
  ctx.scale(direction * scale, scale);
  ctx.globalAlpha *= fade * 0.56;
  // Silhouette head + coat gliding outside window
  ctx.fillStyle = '#4B3E52';
  ctx.beginPath();
  ctx.arc(0, -24, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-5, -18);
  ctx.lineTo(5, -18);
  ctx.lineTo(7, 0);
  ctx.closePath();
  ctx.fill();
  if (isRaining) {
    // Open pastel umbrella over walker during rain
    ctx.beginPath();
    ctx.arc(1, -29, 15, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#F28B9E';
    ctx.fill();
    ctx.strokeStyle = '#4B3E52';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1, -29);
    ctx.lineTo(1, -17);
    ctx.stroke();
  }
  ctx.restore();
}

function pickNextPasserbyKind(weather: WeatherKind): AmbientPasserbyKind {
  const roll = Math.random();
  if (weather === 'rain') {
    if (roll < 0.48) return 3;
    if (roll < 0.78) return 2;
    return 0;
  }
  if (roll < 0.34) return 1;
  if (roll < 0.64) return 2;
  if (roll < 0.85) return 3;
  return 0;
}

function drawWindowSunbeamsAndFireflies(
  ctx: CanvasRenderingContext2D,
  weather: WeatherKind,
  hour: number,
  elapsedSec: number,
  bounds: OutdoorViewportBounds
): void {
  if (weather === 'clear' && hour >= 6 && hour < 17) {
    // Subtle diagonal warm sunbeams gently swaying strictly within the outdoor glass area
    const sway = Math.sin(elapsedSec * 0.55) * 10;
    ctx.save();
    ctx.fillStyle = AMBIENT_PASSERBY_RULES.SUNBEAM_COLOR;
    for (let i = 0; i < bounds.sunbeamXs.length; i += 1) {
      const baseX = bounds.sunbeamXs[i];
      ctx.beginPath();
      ctx.moveTo(baseX + sway, bounds.sunbeamTopY);
      ctx.lineTo(baseX + 36 + sway, bounds.sunbeamTopY);
      ctx.lineTo(baseX - 28 + sway * 0.7, bounds.sunbeamBotY);
      ctx.lineTo(baseX - 64 + sway * 0.7, bounds.sunbeamBotY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  if (weather === 'cozy_night' || hour >= 19 || hour < 5) {
    // Soft glowing fireflies drifting asynchronously outside the window
    ctx.save();
    for (let i = 0; i < AMBIENT_PASSERBY_RULES.FIREFLY_COUNT; i += 1) {
      const fx =
        bounds.fireflyXMin +
        ((i * 97) % bounds.fireflyXSpan) +
        Math.sin(elapsedSec * (0.9 + i * 0.17) + i) * 18;
      const fy =
        bounds.fireflyYMin +
        ((i * 53) % bounds.fireflyYSpan) +
        Math.cos(elapsedSec * (1.1 + i * 0.13) + i * 2) * 12;
      const glow = 0.25 + 0.55 * Math.max(0, Math.sin(elapsedSec * 2.4 + i * 1.7));
      ctx.fillStyle = `rgba(255, 240, 150, ${glow.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

let cachedClockHour = new Date().getHours();
let lastHourCheckMs = Date.now();

function resolveCurrentHourCached(): number {
  const now = Date.now();
  if (now - lastHourCheckMs >= 15000) {
    lastHourCheckMs = now;
    cachedClockHour = new Date(now).getHours();
  }
  return cachedClockHour;
}

function clipOutdoorWindowPane(
  ctx: CanvasRenderingContext2D,
  hasFramedWindow: boolean,
  bounds: OutdoorViewportBounds
): void {
  ctx.beginPath();
  if (hasFramedWindow) {
    ctx.roundRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH, bounds.glassR);
  } else {
    ctx.ellipse(360, 344, 268, 144, 0, Math.PI, 0, false);
    ctx.lineTo(628, COUNTER_TOP_Y);
    ctx.lineTo(92, COUNTER_TOP_Y);
    ctx.closePath();
  }
  ctx.clip();
}

function drawNonLoopingAmbientVariation(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  dtSec = 1 / 30,
  hasFramedWindow = false
): void {
  const hour = resolveCurrentHourCached();
  const weather = resolveCurrentWeatherKind(elapsedSec);
  const bounds = hasFramedWindow ? FRAMED_OUTDOOR_BOUNDS : OPEN_ARCH_OUTDOOR_BOUNDS;
  // Incommensurate frequencies prevent short-cycle AI loop detection
  const lampPulse =
    0.5 +
    0.25 * Math.sin(elapsedSec * 1.13) +
    0.25 * Math.sin(elapsedSec * 1.79 + 0.85);

  ctx.save();
  // Clip ambient outdoor sky, weather, sunbeams, birds, cat & walkers strictly inside the window glass
  clipOutdoorWindowPane(ctx, hasFramedWindow, bounds);

  // 1. Real-time hour + weather ambient tone inside the outdoor window glass
  if (weather === 'sunset') {
    ctx.fillStyle = `rgba(255, 196, 124, ${(0.11 + lampPulse * 0.03).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (weather === 'rain') {
    ctx.fillStyle = `rgba(118, 148, 188, ${(0.11 + (1 - lampPulse) * 0.02).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (weather === 'cozy_night') {
    ctx.fillStyle = `rgba(56, 46, 102, ${(0.12 + (1 - lampPulse) * 0.02).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (hour >= 5 && hour < 12) {
    ctx.fillStyle = `rgba(255, 248, 220, ${(0.05 + lampPulse * 0.03).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (hour >= 12 && hour < 18) {
    ctx.fillStyle = `rgba(255, 218, 165, ${(0.06 + lampPulse * 0.03).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else {
    ctx.fillStyle = `rgba(74, 58, 118, ${(0.06 + (1 - lampPulse) * 0.02).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  }

  // 1b. Soft sunbeams/fireflies & gentle rain streaks locked inside outdoor window
  drawWindowSunbeamsAndFireflies(ctx, weather, hour, elapsedSec, bounds);

  if (weather === 'rain') {
    const rainOpacity = hasFramedWindow ? 0.24 : 0.38;
    ctx.strokeStyle = `rgba(224, 240, 255, ${rainOpacity.toFixed(2)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      const base = i * RAIN_FIELDS;
      RAIN_DATA[base] -= RAIN_DATA[base + 2] * 0.16 * dtSec;
      RAIN_DATA[base + 1] += RAIN_DATA[base + 2] * dtSec;
      if (
        RAIN_DATA[base + 1] > bounds.rainBotY ||
        RAIN_DATA[base] < bounds.rainXMin - 8 ||
        RAIN_DATA[base] > bounds.rainXMin + bounds.rainXSpan + 8
      ) {
        RAIN_DATA[base + 1] = bounds.rainTopY + ((i * 19) % 24);
        RAIN_DATA[base] = bounds.rainXMin + ((i * 61 + elapsedSec * 19) % bounds.rainXSpan);
      }
      const rx = RAIN_DATA[base];
      const ry = RAIN_DATA[base + 1];
      const rlen = RAIN_DATA[base + 3];
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - rlen * 0.18, ry + rlen);
    }
    ctx.stroke();

    if (!hasFramedWindow) {
      ctx.fillStyle = 'rgba(235, 246, 255, 0.45)';
      for (let i = 0; i < GLASS_DROP_COUNT; i += 1) {
        GLASS_DROP_Y[i] += GLASS_DROP_SPEED[i] * dtSec;
        if (GLASS_DROP_Y[i] > COUNTER_TOP_Y - 10) {
          GLASS_DROP_Y[i] = 204 + (i % 3) * 14;
        }
        ctx.beginPath();
        ctx.arc(GLASS_DROP_X[i], GLASS_DROP_Y[i], 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Living passerby outside window (clouds, birds, strolling neighbor cat, umbrella walker)
  if (!ambientDriftState.active && elapsedSec >= ambientDriftState.nextTriggerSec) {
    ambientDriftState.active = true;
    ambientDriftState.startSec = elapsedSec;
    ambientDriftState.durationSec =
      AMBIENT_PASSERBY_RULES.MIN_DURATION_SEC +
      Math.random() * AMBIENT_PASSERBY_RULES.DURATION_SPAN_SEC;
    ambientDriftState.kind = pickNextPasserbyKind(weather);
    ambientDriftState.direction = Math.random() < 0.5 ? 1 : -1;
    ambientDriftState.yOffset = bounds.skyMinY + Math.random() * bounds.skySpanY;
  }

  if (ambientDriftState.active) {
    const progress =
      (elapsedSec - ambientDriftState.startSec) / ambientDriftState.durationSec;
    if (progress >= 1) {
      ambientDriftState.active = false;
      ambientDriftState.nextTriggerSec =
        elapsedSec +
        AMBIENT_PASSERBY_RULES.MIN_PAUSE_SEC +
        Math.random() * AMBIENT_PASSERBY_RULES.PAUSE_SPAN_SEC;
    } else {
      const startX =
        ambientDriftState.direction > 0 ? bounds.leftEdgeX : bounds.rightEdgeX;
      const endX =
        ambientDriftState.direction > 0 ? bounds.rightEdgeX : bounds.leftEdgeX;
      const x = startX + (endX - startX) * progress;
      const fade = Math.sin(progress * Math.PI);
      // Clamp airborne y inside current viewport bounds (handles theme switches smoothly)
      const skyY = Math.max(
        bounds.skyMinY,
        Math.min(bounds.skyMinY + bounds.skySpanY, ambientDriftState.yOffset)
      );

      if (ambientDriftState.kind === 1) {
        drawPasserbyBirds(ctx, x, skyY, ambientDriftState.direction, fade, elapsedSec);
      } else if (ambientDriftState.kind === 2) {
        drawPasserbyWindowCat(
          ctx,
          x,
          bounds.sillY,
          bounds.scale,
          ambientDriftState.direction,
          fade,
          elapsedSec
        );
      } else if (ambientDriftState.kind === 3) {
        drawPasserbyUmbrellaWalker(
          ctx,
          x,
          bounds.sillY,
          bounds.scale,
          ambientDriftState.direction,
          fade,
          weather === 'rain',
          elapsedSec
        );
      } else {
        drawPasserbyCloud(ctx, x, skyY, fade);
      }
    }
  }

  ctx.restore();

  // 3. Soft warm non-periodic lamp breathing halos indoors centered on the two pendant bulbs
  ctx.save();
  const lampBoost = weather === 'rain' || weather === 'cozy_night' ? 0.05 : 0;
  const lampAlpha = (0.08 + lampBoost + lampPulse * 0.07).toFixed(3);
  const haloRadius = 54 + lampPulse * 6;
  ctx.fillStyle = `rgba(255, 232, 168, ${lampAlpha})`;
  ctx.beginPath();
  ctx.arc(PENDANT_LAMPS.LEFT_X, PENDANT_LAMPS.BULB_CENTER_Y, haloRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PENDANT_LAMPS.RIGHT_X, PENDANT_LAMPS.BULB_CENTER_Y, haloRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderLiveBackdropOverlays(
  ctx: CanvasRenderingContext2D,
  theme: ReturnType<typeof getDrinkBarTheme>,
  windowScene: ReturnType<typeof getWindowTimeScene>,
  ambientParticle: ReturnType<typeof getDrinkBarTheme>['slots']['ambientParticle'],
  elapsedSec: number,
  dtSec: number
): void {
  const hasFramedWindow = theme.slots.windowScene !== 'none';
  const isWeatherRaining = resolveCurrentWeatherKind(elapsedSec) === 'rain';
  drawNonLoopingAmbientVariation(ctx, elapsedSec, dtSec, hasFramedWindow);
  drawThemeWindowSkyLife(ctx, theme.slots.windowScene, windowScene, elapsedSec, dtSec, isWeatherRaining);
  stepThemeAmbientParticles(ctx, ambientParticle, dtSec, elapsedSec);
  if (hasFramedWindow) {
    drawThemeWindowMullions(ctx, theme.slots.windowScene);
  }
  drawThemeForegroundLights(ctx, theme.slots.foregroundLights, elapsedSec, windowScene.lampWarmth);
}

export function drawBarBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  equip: BarEquipmentState = IDLE_EQUIPMENT_STATE,
  dtSec = 1 / 30,
  skipVipLeaderboard = false
): void {
  const theme = getDrinkBarTheme(equip.themeId);
  const windowScene = getWindowTimeScene();
  if (cachedBackdropThemeId !== theme.id || cachedBackdropWindowKey !== windowScene.key) {
    cachedRestingBackdropCanvas = null;
    cachedBackdropThemeId = theme.id;
    cachedBackdropWindowKey = windowScene.key;
  }
  // Noel snow falls from the night sky only; the clouds / stars of the other phases move instead
  const ambientParticle =
    theme.slots.ambientParticle === 'snow' && !windowScene.isSnowing ? 'none' : theme.slots.ambientParticle;
  const activeRecipe = equip.activeRecipeId ? RECIPE_MAP[equip.activeRecipeId] : null;
  const activePipeline = activeRecipe?.recipeType ?? null;
  const isDispensingReady =
    equip.activeAction === 'dispense' &&
    !equip.isPickingCup &&
    !equip.isPressingSugarButton;
  const isTeaOrSyrupActive =
    isDispensingReady &&
    (activeRecipe?.id === 'thai_tea' ||
      activeRecipe?.id === 'thai_green_tea' ||
      activeRecipe?.id === 'thai_red_tea' ||
      activePipeline === 'fruit_tea' ||
      activePipeline === 'soda' ||
      (activeRecipe?.id === 'taro_milk_tea' && equip.stepProgress >= 0.52) ||
      (activeRecipe?.id === 'strawberry_milk_tea' && equip.stepProgress >= 0.52));

  const isShelfAtRest =
    !equip.danceStyle &&
    !isTeaOrSyrupActive &&
    !equip.isTakingCacaoFromShelf &&
    !equip.isTakingMatchaFromShelf &&
    !equip.isHoldingOatside &&
    !equip.isHoldingSodaBottle &&
    !equip.isOpeningFridge &&
    !equip.isCreamContainerAway &&
    equip.activeCreamIngredient === null &&
    !equip.isFetchingFlan &&
    !equip.isFlanTaken;

  if (isShelfAtRest) {
    if (!cachedRestingBackdropCanvas) {
      const off = createOffscreenLayer();
      const offCtx = off?.getContext('2d');
      if (off && offCtx) {
        renderBackdropInternal(
          offCtx,
          0,
          { ...IDLE_EQUIPMENT_STATE, themeId: theme.id },
          false
        );
        cachedRestingBackdropCanvas = off;
      }
    }
    if (cachedRestingBackdropCanvas) {
      ctx.drawImage(cachedRestingBackdropCanvas, 0, 0);
      const twinkleA = 0.52 + Math.sin(elapsedSec * 2.2) * 0.35;
      const twinkleB = 0.52 + Math.cos(elapsedSec * 2.5 + 1.1) * 0.35;
      drawSoftArchSparkle(ctx, 210, 238, 5.2, twinkleA, '#F7C95B');
      drawSoftArchSparkle(ctx, 510, 238, 4.8, twinkleB, '#F4A6BE');
      drawSoftArchSparkle(ctx, 360, 210, 4.4, twinkleA, '#FFFDF9');
      // Draw live VIP leaderboard on top of cached resting backdrop
      if (!skipVipLeaderboard) {
        drawVipLeaderboard(ctx, equip.vipLeaderboard, equip.showVipLeaderboard, elapsedSec, equip.language, theme);
      }
      if (equip.isLikePartyLights) {
        drawLikePartyWallLights(ctx, elapsedSec);
      }
      renderLiveBackdropOverlays(ctx, theme, windowScene, ambientParticle, elapsedSec, dtSec);
      return;
    }
  }

  renderBackdropInternal(ctx, elapsedSec, equip, true, skipVipLeaderboard);
  renderLiveBackdropOverlays(ctx, theme, windowScene, ambientParticle, elapsedSec, dtSec);
}

// Café-menu styled VIP podium board (rank 2 | rank 1 | rank 3), tuned to the pastel bar palette
const VIP_BOARD_LAYOUT = {
  CENTER_X: 360,
  // Centered under the lamps; right edge (512) keeps a 16px gap to the dance board DOM panel at x=528
  X: 208,
  // Top edge sits clear below the pendant bulbs; bottom keeps the same gap above the shelf decor
  Y: 178,
  W: 304,
  H: 54,
  RIBBON_W: 150,
  RIBBON_H: 20,
  // Cards share one horizontal centerline in the band below the ribbon
  CARD_MID_Y: 209,
} as const;

const VIP_RANK_STYLES = {
  1: { cardTop: '#FFF8DF', cardBottom: '#FFE6A3', stroke: '#E0A33A', medal: '#F7C95B', medalShine: '#FFF1C2', name: '#7A4300', score: '#C27400' },
  2: { cardTop: '#FBFCFE', cardBottom: '#E7ECF3', stroke: '#AEB9C8', medal: '#CBD5E1', medalShine: '#F1F5F9', name: '#3B2820', score: '#64748B' },
  3: { cardTop: '#FFF5EC', cardBottom: '#F8D9C2', stroke: '#D39A76', medal: '#E3A57D', medalShine: '#FBE3D2', name: '#3B2820', score: '#9A5B3A' },
} as const;

type VipRank = keyof typeof VIP_RANK_STYLES;

// Equal 8px side padding and 6px gaps: 8 + 78 + 6 + 120 + 6 + 78 + 8 = 304
const VIP_SLOTS: ReadonlyArray<{ rank: VipRank; index: number; x: number; w: number; h: number }> = [
  { rank: 2, index: 1, x: 216, w: 78, h: 28 },
  { rank: 1, index: 0, x: 300, w: 120, h: 32 },
  { rank: 3, index: 2, x: 426, w: 78, h: 28 },
];
const VIP_MEDAL_TEXT_GAP = 5;
const VIP_CARD_PAD_X = 6;

function fitTextToWidth(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxW) {
    chars.pop();
  }
  return `${chars.join('')}…`;
}

function drawVipRibbon(
  ctx: CanvasRenderingContext2D,
  title: string,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const { CENTER_X, Y, RIBBON_W, RIBBON_H } = VIP_BOARD_LAYOUT;
  const left = CENTER_X - RIBBON_W / 2;
  const top = Y - RIBBON_H / 2;
  const tail = 10;

  // Folded tails tucked behind the banner
  ctx.fillStyle = theme.palette.vipRibbonTail;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1] as const) {
    const edgeX = side < 0 ? left + 6 : left + RIBBON_W - 6;
    ctx.beginPath();
    ctx.moveTo(edgeX, top + 3);
    ctx.lineTo(edgeX + side * tail * 1.6, top + 3);
    ctx.lineTo(edgeX + side * tail * 1.05, top + RIBBON_H / 2 + 3);
    ctx.lineTo(edgeX + side * tail * 1.6, top + RIBBON_H + 3);
    ctx.lineTo(edgeX, top + RIBBON_H + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main banner
  roundedRectPath(ctx, left, top, RIBBON_W, RIBBON_H, 6);
  const ribbonGrad = ctx.createLinearGradient(0, top, 0, top + RIBBON_H);
  ribbonGrad.addColorStop(0, theme.palette.vipRibbonTop);
  ribbonGrad.addColorStop(1, theme.palette.vipRibbonBottom);
  ctx.fillStyle = ribbonGrad;
  ctx.fill();
  ctx.stroke();

  // Stitched seam inside the banner
  ctx.save();
  ctx.setLineDash([3, 2.5]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1;
  roundedRectPath(ctx, left + 3, top + 3, RIBBON_W - 6, RIBBON_H - 6, 4);
  ctx.stroke();
  ctx.restore();

  ctx.font = '900 10px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = theme.palette.vipRibbonStroke;
  ctx.strokeText(title, CENTER_X, Y + 0.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(title, CENTER_X, Y + 0.5);

  // Tiny gold crown perched on the banner
  const cy = top - 1;
  ctx.beginPath();
  ctx.moveTo(CENTER_X - 9, cy);
  ctx.lineTo(CENTER_X - 10, cy - 8);
  ctx.lineTo(CENTER_X - 4.5, cy - 4);
  ctx.lineTo(CENTER_X, cy - 10);
  ctx.lineTo(CENTER_X + 4.5, cy - 4);
  ctx.lineTo(CENTER_X + 10, cy - 8);
  ctx.lineTo(CENTER_X + 9, cy);
  ctx.closePath();
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.fillStyle = DRINK_BAR_PALETTE.ROSE_ACCENT;
  ctx.beginPath();
  ctx.arc(CENTER_X, cy - 3.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

const VIP_POP_DURATION_SEC = 0.36;
const vipSlotTracker: Record<VipRank, { userId: string; totalCoins: number; popStartSec: number }> = {
  1: { userId: '', totalCoins: 0, popStartSec: -10 },
  2: { userId: '', totalCoins: 0, popStartSec: -10 },
  3: { userId: '', totalCoins: 0, popStartSec: -10 },
};

function resolveSlotPopScale(rank: VipRank, entry: VipLeaderEntry | undefined, elapsedSec: number): number {
  const track = vipSlotTracker[rank];
  const nextId = entry?.userId ?? '';
  const nextCoins = entry?.totalCoins ?? 0;
  if (nextId !== track.userId || nextCoins !== track.totalCoins) {
    track.userId = nextId;
    track.totalCoins = nextCoins;
    if (nextId) {
      track.popStartSec = elapsedSec;
    }
  }
  const dt = elapsedSec - track.popStartSec;
  if (dt < 0 || dt > VIP_POP_DURATION_SEC) return 1;
  return 1 + 0.07 * Math.sin((dt / VIP_POP_DURATION_SEC) * Math.PI);
}

function drawMiniCrownOnAvatar(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 5.5, topY);
  ctx.lineTo(cx - 6, topY - 4.8);
  ctx.lineTo(cx - 2.6, topY - 2.2);
  ctx.lineTo(cx, topY - 6);
  ctx.lineTo(cx + 2.6, topY - 2.2);
  ctx.lineTo(cx + 6, topY - 4.8);
  ctx.lineTo(cx + 5.5, topY);
  ctx.closePath();
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawVipAvatarBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rank: VipRank,
  entry: VipLeaderEntry | undefined
): void {
  const style = VIP_RANK_STYLES[rank];
  const isEmpty = !entry;
  ctx.save();

  if (isEmpty) {
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#FDF4F7';
    ctx.fill();
    ctx.setLineDash([2.2, 2]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#DFB6C4';
    ctx.stroke();
    ctx.setLineDash([]);

    // Soft silhouette (head + shoulders)
    ctx.fillStyle = '#D7B0BD';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.18, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.68, r * 0.56, Math.PI, 0, false);
    ctx.fill();
  } else {
    const avatarImg = resolveCachedAvatarImage(entry.avatarUrl);
    if (avatarImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = style.medal;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - r * 0.28, cy - r * 0.32, r * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = style.medalShine;
      ctx.fill();
      const initial = (entry.nickname || 'V').trim().charAt(0).toUpperCase() || 'V';
      ctx.font = `900 ${rank === 1 ? 10 : 8.5}px "Fredoka", "Nunito", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.fillText(initial, cx, cy + 0.6);
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = rank === 1 ? 2 : 1.6;
    ctx.strokeStyle = style.stroke;
    ctx.stroke();

    if (rank === 1) {
      drawMiniCrownOnAvatar(ctx, cx, cy - r + 1.5);
    }
  }

  // Bottom-right rank badge (1, 2, 3)
  const badgeR = rank === 1 ? 4.8 : 4.2;
  const bx = cx + r * 0.68;
  const by = cy + r * 0.68;
  ctx.globalAlpha = isEmpty ? 0.7 : 1;
  ctx.beginPath();
  ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = style.medal;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.font = `900 ${rank === 1 ? 7 : 6.2}px "Fredoka", "Nunito", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillText(String(rank), bx, by + 0.4);
  ctx.restore();
}

/** Soft pastel wall spots for the 1000-heart party dance (alpha range kept low so the scene stays readable). */
const LIKE_PARTY_LIGHT_SPOTS: readonly { x: number; y: number; r: number; color: string; phase: number }[] = [
  { x: 120, y: 170, r: 70, color: '#F48BA3', phase: 0 },
  { x: 600, y: 170, r: 70, color: '#8FD3E6', phase: 1.6 },
  { x: 230, y: 250, r: 56, color: '#F7C95B', phase: 3.1 },
  { x: 490, y: 250, r: 56, color: '#C9A7E8', phase: 4.4 },
  { x: 110, y: 470, r: 62, color: '#9BD17E', phase: 2.3 },
  { x: 610, y: 470, r: 62, color: '#F9A8BE', phase: 5.2 },
];
const LIKE_PARTY_LIGHT_MIN_ALPHA = 0.08;
const LIKE_PARTY_LIGHT_PULSE_ALPHA = 0.14;
const LIKE_PARTY_LIGHT_PULSE_SPEED = 4.2;

function drawLikePartyWallLights(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
  ctx.save();
  for (const spot of LIKE_PARTY_LIGHT_SPOTS) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * LIKE_PARTY_LIGHT_PULSE_SPEED + spot.phase);
    const alpha = LIKE_PARTY_LIGHT_MIN_ALPHA + LIKE_PARTY_LIGHT_PULSE_ALPHA * pulse;
    ctx.fillStyle = spot.color;
    // Two stacked discs give a soft edge without allocating a gradient every frame
    ctx.globalAlpha = alpha * 0.55;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r * 0.58, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawVipLeaderboard(
  ctx: CanvasRenderingContext2D,
  leaderboard: readonly VipLeaderEntry[] | undefined,
  isEnabledByHost: boolean,
  elapsedSec: number,
  language: Language = 'VI',
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  // An empty board ("Tặng Hoa để lên Top 1…") makes the stream look flopped, so it stays hidden until a first VIP
  if (!isEnabledByHost || !leaderboard || leaderboard.length === 0) {
    return;
  }
  const msg = getMessages(language);
  const { X, Y, W, H } = VIP_BOARD_LAYOUT;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft drop shadow + cream menu card with cartoon outline
  roundedRectPath(ctx, X, Y + 3, W, H, 12);
  ctx.fillStyle = 'rgba(181, 115, 120, 0.22)';
  ctx.fill();

  roundedRectPath(ctx, X, Y, W, H, 12);
  const boardGrad = ctx.createLinearGradient(0, Y, 0, Y + H);
  boardGrad.addColorStop(0, theme.palette.boardBodyFrom);
  boardGrad.addColorStop(1, theme.palette.boardBodyTo);
  ctx.fillStyle = boardGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Stitched inner border, like the menu boards on the wall
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = theme.palette.vipDashBorder;
  roundedRectPath(ctx, X + 4, Y + 4, W - 8, H - 8, 9);
  ctx.stroke();
  ctx.restore();

  drawVipRibbon(ctx, msg.vipBoardTitle, theme);

  for (const slot of VIP_SLOTS) {
    const { rank, x, w, h } = slot;
    const y = VIP_BOARD_LAYOUT.CARD_MID_Y - h / 2;
    const entry = leaderboard[slot.index];
    const style = VIP_RANK_STYLES[rank];
    const isTop1 = rank === 1;
    const avatarR = isTop1 ? 10.5 : 8.5;
    const midY = VIP_BOARD_LAYOUT.CARD_MID_Y;
    // Widest text the card allows next to the avatar
    const maxTextW = w - VIP_CARD_PAD_X * 2 - avatarR * 2 - VIP_MEDAL_TEXT_GAP;
    const popScale = resolveSlotPopScale(rank, entry, elapsedSec);

    ctx.save();
    if (popScale !== 1) {
      const cardCx = x + w * 0.5;
      ctx.translate(cardCx, midY);
      ctx.scale(popScale, popScale);
      ctx.translate(-cardCx, -midY);
    }

    if (!entry) {
      roundedRectPath(ctx, x, y, w, h, 9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();
      ctx.save();
      ctx.setLineDash([3, 2.5]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#E9C3CF';
      ctx.stroke();
      ctx.restore();
      ctx.font = '700 7.5px "Fredoka", "Nunito", sans-serif';
      const waitText = fitTextToWidth(ctx, msg.vipBoardWaiting, maxTextW);
      const groupW = avatarR * 2 + VIP_MEDAL_TEXT_GAP + ctx.measureText(waitText).width;
      const groupX = x + (w - groupW) / 2;
      drawVipAvatarBadge(ctx, groupX + avatarR, midY, avatarR, rank, undefined);
      ctx.font = '700 7.5px "Fredoka", "Nunito", sans-serif';
      ctx.fillStyle = '#C8A2AE';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(waitText, groupX + avatarR * 2 + VIP_MEDAL_TEXT_GAP, midY + 0.5);
      ctx.restore();
      continue;
    }

    // Filled tier card; rank 1 gets a breathing gold glow + diagonal shimmer sweep
    roundedRectPath(ctx, x, y, w, h, 9);
    const cardGrad = ctx.createLinearGradient(0, y, 0, y + h);
    cardGrad.addColorStop(0, style.cardTop);
    cardGrad.addColorStop(1, style.cardBottom);
    ctx.fillStyle = cardGrad;
    if (isTop1) {
      ctx.save();
      ctx.shadowColor = 'rgba(247, 194, 66, 0.85)';
      ctx.shadowBlur = 6 + Math.sin(elapsedSec * 3.2) * 3;
      ctx.fill();
      ctx.restore();

      // Diagonal light shimmer sweep every 3.4s
      const sweepPhase = (elapsedSec % 3.4) / 3.4;
      if (sweepPhase < 0.42) {
        const t = sweepPhase / 0.42;
        const sx = x - 28 + (w + 56) * t;
        ctx.save();
        roundedRectPath(ctx, x, y, w, h, 9);
        ctx.clip();
        const shimmerGrad = ctx.createLinearGradient(sx - 16, y, sx + 16, y + h);
        shimmerGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        shimmerGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
        shimmerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = shimmerGrad;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
    } else {
      ctx.fill();
    }
    ctx.lineWidth = isTop1 ? 1.9 : 1.5;
    ctx.strokeStyle = style.stroke;
    ctx.stroke();

    // Measure name + score so the avatar/text group is centered inside the card
    const nameFont = isTop1
      ? '800 10px "Fredoka", "Nunito", sans-serif'
      : '700 8.5px "Fredoka", "Nunito", sans-serif';
    const scoreFont = `800 ${isTop1 ? 8.5 : 8}px "Fredoka", "Nunito", sans-serif`;
    ctx.font = nameFont;
    const displayNick = fitTextToWidth(ctx, entry.nickname || msg.vipBoardFallbackName, maxTextW);
    const nameW = ctx.measureText(displayNick).width;
    const scoreText = `💎 ${entry.totalCoins}`;
    ctx.font = scoreFont;
    const scoreW = ctx.measureText(scoreText).width;
    const groupW = avatarR * 2 + VIP_MEDAL_TEXT_GAP + Math.max(nameW, scoreW);
    const groupX = x + (w - groupW) / 2;
    const textX = groupX + avatarR * 2 + VIP_MEDAL_TEXT_GAP;

    drawVipAvatarBadge(ctx, groupX + avatarR, midY + (isTop1 ? 1 : 0), avatarR, rank, entry);

    // Two text lines balanced around the card's centerline
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = nameFont;
    ctx.fillStyle = style.name;
    ctx.fillText(displayNick, textX, midY - (isTop1 ? 5.5 : 5));
    ctx.font = scoreFont;
    ctx.fillStyle = style.score;
    ctx.fillText(scoreText, textX, midY + (isTop1 ? 6.5 : 6));

    if (isTop1) {
      const twinkleA = 0.55 + Math.sin(elapsedSec * 2.6) * 0.4;
      const twinkleB = 0.55 + Math.cos(elapsedSec * 2.9 + 0.8) * 0.4;
      drawSoftArchSparkle(ctx, x + w - 4, y + 2, 4.2, twinkleA, '#FFFFFF');
      drawSoftArchSparkle(ctx, x + 3, y + h - 2, 3.4, twinkleB, DRINK_BAR_PALETTE.VIP_GOLD);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawUpperShelfDecor(
  ctx: CanvasRenderingContext2D,
  x: number,
  shelfY: number,
  isTakingCacao: boolean,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // 1. Mini potted plant on left end (falls back to default pastel pot when slot is 'none')
  if (!drawThemeShelfAccent(ctx, theme.slots.shelfAccent, x, shelfY)) {
    roundedRectPath(ctx, x, shelfY - 22, 22, 22, 5);
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8BC478';
    ctx.beginPath();
    ctx.ellipse(x + 5, shelfY - 27, 6.5, 4.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + 17, shelfY - 27, 6.5, 4.2, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + 11, shelfY - 32, 5, 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#A7D397';
    ctx.fill();
    ctx.stroke();
  }

  // 1b. "CACAO" chocolate-brown canister beside plant (hides while barista lifts it!)
  const cacaoX = 266;
  if (!isTakingCacao) {
    roundedRectPath(ctx, cacaoX, shelfY - 28, 28, 28, 6);
    ctx.fillStyle = '#7B462B';
    ctx.fill();
    ctx.stroke();

    roundedRectPath(ctx, cacaoX + 3, shelfY - 19, 22, 11, 2.5);
    ctx.fillStyle = '#F3DFCE';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '900 5.4px "Fredoka", "Nunito", sans-serif';
    ctx.fillStyle = '#4E2918';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CACAO', cacaoX + 14, shelfY - 13.5);

    ctx.lineWidth = 2.1;
    roundedRectPath(ctx, cacaoX + 2, shelfY - 33, 24, 6, 3);
    ctx.fillStyle = '#D99B66';
    ctx.fill();
    ctx.stroke();
  } else {
    roundedRectPath(ctx, cacaoX + 2, shelfY - 4, 24, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // 2. Cute pastel wooden café plaque in center (falls back to clean wood plaque when slot is 'none')
  const signX = 304;
  if (!drawThemePlaqueFrame(ctx, theme.slots.plaqueFrame, signX, shelfY - 30, 112, 28, theme.palette.plaqueInnerBg)) {
    roundedRectPath(ctx, signX, shelfY - 30, 112, 28, 8);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.stroke();
    roundedRectPath(ctx, signX + 4, shelfY - 26, 104, 20, 5);
    ctx.fillStyle = theme.palette.plaqueInnerBg;
    ctx.fill();
  }

  ctx.font = '900 10px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = theme.palette.plaqueText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(SHOP_PLAQUE_TITLE, signX + 56, shelfY - 15.5);

  // 3. Coffee beans glass canister on right
  const beanX = 434;
  roundedRectPath(ctx, beanX, shelfY - 32, 28, 32, 6);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.9)';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, beanX + 3, shelfY - 18, 22, 16, 3.5);
  ctx.fillStyle = '#6F4732';
  ctx.fill();
  roundedRectPath(ctx, beanX + 4, shelfY - 37, 20, 6, 3);
  ctx.fillStyle = '#D99B66';
  ctx.fill();
  ctx.stroke();

  // 4. Chocolate sauce squeeze bottle on far right (shelf decoration)
  drawChocoSauceBottle(ctx, 481, shelfY);

  ctx.restore();
}

function drawChocoSauceBottle(ctx: CanvasRenderingContext2D, cx: number, baseY: number): void {
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  // Nozzle cap
  ctx.beginPath();
  ctx.moveTo(cx - 4.5, baseY - 26);
  ctx.lineTo(cx + 4.5, baseY - 26);
  ctx.lineTo(cx + 1.2, baseY - 35);
  ctx.lineTo(cx - 1.2, baseY - 35);
  ctx.closePath();
  ctx.fillStyle = CHOCO_SAUCE_INGREDIENT.capColor;
  ctx.fill();
  ctx.stroke();
  // Soft squeeze body
  roundedRectPath(ctx, cx - 8, baseY - 27, 16, 27, 6);
  ctx.fillStyle = CHOCO_SAUCE_INGREDIENT.bodyColor;
  ctx.fill();
  ctx.stroke();
  // Label: cream oval with a chocolate drip
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 13, 5.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF1DC';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 3, baseY - 16);
  ctx.quadraticCurveTo(cx, baseY - 18, cx + 3, baseY - 16);
  ctx.lineTo(cx + 3, baseY - 14);
  ctx.quadraticCurveTo(cx + 1.5, baseY - 12, cx + 0.5, baseY - 14);
  ctx.quadraticCurveTo(cx - 0.8, baseY - 10, cx - 1.8, baseY - 13.5);
  ctx.quadraticCurveTo(cx - 3, baseY - 12.5, cx - 3, baseY - 14);
  ctx.closePath();
  ctx.fillStyle = CHOCO_SAUCE_INGREDIENT.bodyColor;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(cx - 5.5, baseY - 24, 2, 8);
  ctx.restore();
}

function drawShelfMatchaTin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  drawMatchaCanister(ctx, x + 18, y + 25, false);
}

function drawSoftArchSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  alpha: number,
  fill: string
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.18, cy - r * 0.18, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.18, cy + r * 0.18, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.18, cy + r * 0.18, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.18, cy - r * 0.18, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBackEquipmentShelf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  roundedRectPath(ctx, x + 6, y + 8, w - 12, 9, 4.5);
  ctx.fillStyle = 'rgba(181, 115, 120, 0.16)';
  ctx.fill();

  ctx.fillStyle = theme.palette.shelfBracket;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2;
  roundedRectPath(ctx, x + 22, y + 10, 11, 11, 4);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, x + w - 33, y + 10, 11, 11, 4);
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x, y, w, 13, 6.5);
  ctx.fillStyle = theme.palette.shelfBg;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.stroke();

  roundedRectPath(ctx, x + 7, y + 2.4, w - 14, 3, 1.5);
  ctx.fillStyle = theme.palette.shelfHighlight;
  ctx.fill();
}

function drawStainlessTeaUrn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  labelLines: readonly [string, string],
  isDispensing: boolean,
  streamColor: string
): void {
  const w = TEA_URN_LAYOUT.WIDTH;
  const h = TEA_URN_LAYOUT.HEIGHT;
  const cx = x + w * 0.5;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Black insulated base stand
  roundedRectPath(ctx, x + 4, y + h - 7, w - 8, 9, 3);
  ctx.fillStyle = '#4B3630';
  ctx.fill();
  ctx.stroke();

  // Brushed stainless cylinder body
  const bodyGrad = ctx.createLinearGradient(x, y, x + w, y);
  bodyGrad.addColorStop(0, '#CBD3DC');
  bodyGrad.addColorStop(0.28, '#F6F8FA');
  bodyGrad.addColorStop(0.65, '#DCE3EA');
  bodyGrad.addColorStop(1, '#B8C2CC');
  roundedRectPath(ctx, x, y + 10, w, h - 16, 7);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.stroke();

  // Black domed top insulated lid
  roundedRectPath(ctx, x + 2.5, y + 3, w - 5, 10, 5);
  ctx.fillStyle = '#4B3630';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx - 6, y, 12, 4.5, 2.2);
  ctx.fillStyle = '#6A5149';
  ctx.fill();
  ctx.stroke();

  // Crisp 2-line white tape label strip with color-coded accent bar
  roundedRectPath(ctx, x + 3, y + 18, w - 6, 19, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();

  roundedRectPath(ctx, x + 5, y + 19.8, w - 10, 2.3, 1.1);
  ctx.fillStyle = streamColor;
  ctx.fill();

  ctx.font = '900 6.5px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelLines[0], cx, y + 26.2);
  ctx.fillText(labelLines[1], cx, y + 33);

  // Subtle vertical specular streak along left barrel edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(x + 3.5, y + 13, 2, 4);

  // Prominent black spigot housing & lever
  ctx.lineWidth = 2.0;
  roundedRectPath(ctx, cx - 5, y + 42, 10, 11, 2.8);
  ctx.fillStyle = '#3B2820';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, cx - 3, y + 51, 6, 8, 2);
  ctx.fillStyle = '#2B1B14';
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, y + 44);
  ctx.rotate(isDispensing ? -0.35 : 0);
  roundedRectPath(ctx, -10, -3, 13.5, 5, 2.2);
  ctx.fillStyle = '#3B2820';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (isDispensing) {
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(cx, y + 59);
    ctx.lineTo(cx, y + 84);
    ctx.stroke();

    ctx.strokeStyle = streamColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  ctx.restore();
}

/** Syrup bottle width at full scale; the bottle center sits on SYRUP_BOTTLE_POSITIONS[slot].x. */
const SYRUP_BOTTLE_W = 20;
const SYRUP_ACTIVE_LIFT_PX = 3;

/**
 * Syrup pump bottle with its own silhouette and a hand-drawn fruit label (no text, so no i18n needed).
 * `shelfY` is the shelf top; bottles stand on it.
 */
function drawSyrupShelfBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  shelfY: number,
  spec: SyrupIngredientSpec,
  pressOffset: number,
  isActive: boolean,
  elapsedSec: number
): void {
  const w = SYRUP_BOTTLE_W;
  const cx = x + w * 0.5;
  const lift = isActive ? SYRUP_ACTIVE_LIFT_PX : 0;
  const baseY = shelfY - lift;
  // Silhouette: body height + corner radius per shape
  const bodyH = spec.shape === 'tall' ? 36 : spec.shape === 'square' ? 30 : 32;
  const bodyR = spec.shape === 'square' ? 3.5 : spec.shape === 'round' ? 9 : 6;
  const bodyTopY = baseY - bodyH;
  const neckH = spec.shape === 'tall' ? 5 : 7;

  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  if (isActive) {
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(elapsedSec * 6) * 0.2;
    ctx.fillStyle = DRINK_BAR_PALETTE.SIGNATURE_GLOW;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - bodyH * 0.55, w * 0.95, bodyH * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pump head + stem (pressed down while pumping)
  const stemTopY = bodyTopY - neckH;
  const headY = stemTopY - 12 + pressOffset;
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(cx - 2, headY + 4, 4, stemTopY - headY - 4);
  ctx.strokeRect(cx - 2, headY + 4, 4, stemTopY - headY - 4);
  roundedRectPath(ctx, cx - 5, headY, 14, 5.5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Neck collar
  roundedRectPath(ctx, cx - 5, stemTopY, 10, neckH + 2, 2);
  ctx.fillStyle = spec.syrupColor;
  ctx.fill();
  ctx.stroke();

  // Glass body + syrup level + curved meniscus highlight
  roundedRectPath(ctx, x, bodyTopY, w, bodyH, bodyR);
  ctx.fillStyle = spec.bodyColor;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const levelY = bodyTopY + bodyH * 0.42;
  ctx.fillStyle = spec.syrupColor;
  ctx.fillRect(x, levelY, w, bodyH);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(x, levelY, w, 1.8);
  ctx.restore();
  roundedRectPath(ctx, x, bodyTopY, w, bodyH, bodyR);
  ctx.stroke();

  // Cream label with fruit icon (slightly larger for mobile readability)
  const labelCy = bodyTopY + bodyH * 0.52;
  ctx.beginPath();
  ctx.arc(cx, labelCy, 6.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawSyrupFruitIcon(ctx, cx, labelCy, spec);

  // Crisp glass specular reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fillRect(x + 3.2, bodyTopY + 4, 2.2, Math.max(6, bodyH * 0.32));
  ctx.restore();
}

/** Chibi fruit drawn inside the round syrup label (label radius 6.2px). */
const SYRUP_LABEL_FRUIT_SCALE = 0.4;

function drawSyrupFruitIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spec: SyrupIngredientSpec
): void {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  switch (spec.fruit) {
    case 'strawberry': {
      ctx.beginPath();
      ctx.moveTo(cx - 3.6, cy - 1.6);
      ctx.quadraticCurveTo(cx, cy - 3.2, cx + 3.6, cy - 1.6);
      ctx.quadraticCurveTo(cx + 2.6, cy + 2.8, cx, cy + 4);
      ctx.quadraticCurveTo(cx - 2.6, cy + 2.8, cx - 3.6, cy - 1.6);
      ctx.fillStyle = '#E04F6D';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7FB86B';
      ctx.fillRect(cx - 2.4, cy - 3.8, 4.8, 1.6);
      ctx.fillStyle = '#FFF1C2';
      ctx.fillRect(cx - 1.4, cy - 0.2, 0.9, 0.9);
      ctx.fillRect(cx + 0.8, cy + 1.2, 0.9, 0.9);
      break;
    }
    case 'peach': {
      ctx.beginPath();
      ctx.arc(cx, cy + 0.6, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFB38A';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy - 3.2, 2.2, 1.1, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7FB86B';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'lime': {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#9BD17E';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#4E8A3A';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let i = 0; i < 3; i += 1) {
        const angle = (i / 3) * Math.PI;
        ctx.moveTo(cx - Math.cos(angle) * 2.8, cy - Math.sin(angle) * 2.8);
        ctx.lineTo(cx + Math.cos(angle) * 2.8, cy + Math.sin(angle) * 2.8);
      }
      ctx.stroke();
      break;
    }
    case 'taro': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 0.4, 3.2, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#B48BCB';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#7A4F95';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - 2.6, cy - 0.8);
      ctx.lineTo(cx + 2.6, cy - 0.8);
      ctx.moveTo(cx - 2.8, cy + 1.6);
      ctx.lineTo(cx + 2.8, cy + 1.6);
      ctx.stroke();
      break;
    }
    case 'blueberry': {
      ctx.fillStyle = '#5B6FD8';
      ctx.beginPath();
      ctx.arc(cx - 1.8, cy + 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 1.9, cy + 0.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 2.4, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = '#3F4FB0';
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      // Fruits added later (guava, soursop, mint, mulberry, kiwi) reuse the shared chibi fruit art
      drawChibiFruitPiece(ctx, cx, cy, SYRUP_LABEL_FRUIT_SCALE, spec.fruit as FruitGarnishType);
      break;
    }
  }
  ctx.restore();
}

function drawShelfOatsideCarton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  const w = 26;
  const h = 44;
  const bodyY = y + 3;
  const bodyH = h - 3;
  const sideW = 7;

  ctx.save();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // White ribbed twist screw cap on top-right of carton
  roundedRectPath(ctx, x + w - 11, y - 2, 7.5, 5.5, 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();

  // Main tall crisp white Tetra Pak 1L OATSIDE carton body
  roundedRectPath(ctx, x, bodyY, w, bodyH, 2.5);
  ctx.fillStyle = '#FAFAFC';
  ctx.fill();
  ctx.stroke();

  // Left shaded 3D side panel + tiny comic art squares (matching photo)
  ctx.save();
  roundedRectPath(ctx, x, bodyY, w, bodyH, 2.5);
  ctx.clip();
  ctx.fillStyle = '#E4E8EE';
  ctx.fillRect(x, bodyY, sideW, bodyH);

  // Triangular top flap crease on side panel
  ctx.beginPath();
  ctx.moveTo(x, bodyY);
  ctx.lineTo(x + sideW, bodyY);
  ctx.lineTo(x + sideW * 0.5, bodyY + 7);
  ctx.closePath();
  ctx.fillStyle = '#D5DBE3';
  ctx.fill();

  // Miniature colorful comic panels on side panel
  const comicColors = ['#8ECAE6', '#A7D397', '#FFD166'];
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = comicColors[i];
    ctx.fillRect(x + 1.5, bodyY + 11 + i * 9, sideW - 3, 6.5);
  }
  ctx.restore();

  // Side-edge divider crease line
  ctx.beginPath();
  ctx.moveTo(x + sideW, bodyY + 1);
  ctx.lineTo(x + sideW, bodyY + bodyH - 1);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
  ctx.stroke();

  // Outer crisp border
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, x, bodyY, w, bodyH, 2.5);
  ctx.stroke();

  // Tiny yellow Barista Blend diamond badge on right side
  const diaX = x + w - 4.2;
  const diaY = bodyY + 21;
  ctx.beginPath();
  ctx.moveTo(diaX, diaY - 2.6);
  ctx.lineTo(diaX + 2.6, diaY);
  ctx.lineTo(diaX, diaY + 2.6);
  ctx.lineTo(diaX - 2.6, diaY);
  ctx.closePath();
  ctx.fillStyle = '#F7C95B';
  ctx.fill();

  // Bold vertical "OATSIDE" black lettering on crisp white front panel
  ctx.save();
  ctx.translate(x + sideW + (w - sideW) * 0.45, bodyY + bodyH * 0.54);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '900 6.2px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#241D1B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OATSIDE', 0, 0);
  ctx.restore();

  ctx.restore();
}

/** Shared coordinates for the two hanging pendant lamps so the lamp bodies and breathing halos stay aligned. */
const PENDANT_LAMPS = {
  LEFT_X: 246,
  RIGHT_X: 474,
  ANCHOR_Y: 86,
  CORD_LEN: 46,
  DOME_HEIGHT: 19,
  BULB_OFFSET_Y: 6,
  BULB_CENTER_Y: 86 + 46 + 19 + 6,
} as const;

/** Extra amber halo the pendant lamps add once the sun goes down (scaled by the scene's lamp warmth). */
const PENDANT_WARM_GLOW = {
  RADIUS_SCALE: 1.2,
  ALPHA: 0.3,
} as const;

function drawPendantLamp(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  cordLen: number,
  glowPulse: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID),
  lampLevel = 1,
  lampWarmth = 1
): void {
  const { palette } = theme;
  const lampX = anchorX;
  const domeTopY = anchorY + cordLen;
  const domeRadiusX = 22;
  const domeHeight = 19;
  const rimY = domeTopY + domeHeight;
  const bulbCenterY = rimY + 6;

  // Halo + light cone follow the window's time of day: soft in daylight, full and amber-warm after sunset
  const haloRadius = 74 * glowPulse;
  ctx.save();
  ctx.globalAlpha = lampLevel;
  const glow = ctx.createRadialGradient(lampX, bulbCenterY, 5, lampX, bulbCenterY, haloRadius);
  glow.addColorStop(0, palette.lampGlowInner);
  glow.addColorStop(0.45, palette.lampGlowMid);
  glow.addColorStop(1, palette.lampGlowOuter);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lampX, bulbCenterY, haloRadius, 0, Math.PI * 2);
  ctx.fill();
  if (lampWarmth > 0.02) {
    const warmRadius = haloRadius * PENDANT_WARM_GLOW.RADIUS_SCALE;
    const warm = ctx.createRadialGradient(lampX, bulbCenterY, 4, lampX, bulbCenterY, warmRadius);
    warm.addColorStop(0, `rgba(255, 196, 112, ${(PENDANT_WARM_GLOW.ALPHA * lampWarmth).toFixed(3)})`);
    warm.addColorStop(1, 'rgba(255, 196, 112, 0)');
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(lampX, bulbCenterY, warmRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  const coneGrad = ctx.createLinearGradient(lampX, rimY + 2, lampX, rimY + 190);
  coneGrad.addColorStop(0, 'rgba(255, 245, 212, 0.12)');
  coneGrad.addColorStop(1, 'rgba(255, 245, 212, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(lampX - 16, rimY + 2);
  ctx.lineTo(lampX + 16, rimY + 2);
  ctx.lineTo(lampX + 74, rimY + 190);
  ctx.lineTo(lampX - 74, rimY + 190);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.beginPath();
  ctx.moveTo(lampX, anchorY);
  ctx.lineTo(lampX, domeTopY - 4);
  ctx.stroke();

  const bulbGrad = ctx.createRadialGradient(
    lampX - 2,
    bulbCenterY - 1,
    1.5,
    lampX,
    bulbCenterY,
    8.2
  );
  bulbGrad.addColorStop(0, '#FFFDF5');
  bulbGrad.addColorStop(0.65, '#FFF2B2');
  bulbGrad.addColorStop(1, '#FCD97D');
  ctx.beginPath();
  ctx.ellipse(lampX, bulbCenterY, 7.2, 7.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = bulbGrad;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(lampX, rimY - 2, domeRadiusX, domeHeight, 0, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = palette.lampShade;
  ctx.fill();
  if (palette.lampStripe) {
    // Festive candy-cane pastel stripes clipped inside the dome shade
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = palette.lampStripe;
    ctx.lineWidth = 4.5;
    for (let sx = -26; sx <= 26; sx += 12) {
      ctx.beginPath();
      ctx.moveTo(lampX + sx - 8, rimY + 2);
      ctx.lineTo(lampX + sx + 10, domeTopY - 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(lampX, rimY - 2, domeRadiusX, domeHeight, 0, Math.PI, 0, false);
    ctx.closePath();
  }
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(
    lampX,
    rimY - 2,
    domeRadiusX - 5.5,
    domeHeight - 5,
    0,
    Math.PI * 1.12,
    Math.PI * 1.48,
    false
  );
  ctx.strokeStyle = 'rgba(255, 251, 253, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  roundedRectPath(ctx, lampX - domeRadiusX - 0.5, rimY - 4.5, domeRadiusX * 2 + 1, 5.5, 2.75);
  ctx.fillStyle = palette.lampTrim;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  roundedRectPath(ctx, lampX - 5.5, domeTopY - 5, 11, 6, 2.5);
  ctx.fillStyle = palette.lampTrim;
  ctx.fill();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function renderCounterStructure(
  ctx: CanvasRenderingContext2D,
  language: Language,
  ordersPaused = false,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const { palette } = theme;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const bodyY = COUNTER_TOP_Y + COUNTER_SURFACE_HEIGHT;
  const bodyHeight = COUNTER_END_Y - bodyY;

  // 1. Main counter body
  ctx.fillStyle = palette.counterFront;
  ctx.fillRect(0, bodyY, WIDTH, bodyHeight);

  const downlight = ctx.createLinearGradient(0, bodyY, 0, bodyY + 76);
  downlight.addColorStop(0, 'rgba(255, 240, 245, 0.45)');
  downlight.addColorStop(1, 'rgba(255, 240, 245, 0)');
  ctx.fillStyle = downlight;
  ctx.fillRect(0, bodyY, WIDTH, 76);

  // Vertical fluted wood paneling
  const slatSpacing = 16;
  ctx.lineWidth = 1.4;
  for (let sx = 24; sx <= WIDTH - 24; sx += slatSpacing) {
    ctx.strokeStyle = 'rgba(59, 40, 32, 0.22)';
    ctx.beginPath();
    ctx.moveTo(sx, bodyY + 8);
    ctx.lineTo(sx, COUNTER_END_Y - 24);
    ctx.stroke();

    ctx.strokeStyle = palette.counterStripeLight;
    ctx.beginPath();
    ctx.moveTo(sx + 2.5, bodyY + 9);
    ctx.lineTo(sx + 2.5, COUNTER_END_Y - 25);
    ctx.stroke();
  }

  // Cute scalloped pastel trim rủ nhẹ beneath counter top ledge
  drawCounterScallopedTrim(ctx, bodyY, theme);

  // Horizontal trim rail + centered order plaque, kept high so front-row guests (y >= 746) never cover it
  const trimY = bodyY + COUNTER_GUIDE_RAIL_OFFSET_Y;
  roundedRectPath(ctx, 18, trimY, WIDTH - 36, 10, 4.5);
  ctx.fillStyle = palette.counterPanel;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(24, trimY + 2.5);
  ctx.lineTo(WIDTH - 24, trimY + 2.5);
  ctx.strokeStyle = 'rgba(255, 244, 248, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // The bulletin plaque is drawn live on top (drawCounterBulletin): its first line rotates

  // Bottom kickplate baseboard
  const kickY = COUNTER_END_Y - 18;
  ctx.fillStyle = palette.counterKickplate;
  ctx.fillRect(0, kickY, WIDTH, 18);
  ctx.beginPath();
  ctx.moveTo(0, kickY);
  ctx.lineTo(WIDTH, kickY);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.stroke();

  // Counter front slot decorations (swags, garlands, banners)
  drawThemeCounterFront(ctx, theme.slots.counterFront, bodyY, trimY, kickY);

  ctx.fillStyle = 'rgba(59, 40, 32, 0.16)';
  ctx.fillRect(0, bodyY, WIDTH, 12);

  // 2. Wooden counter top surface
  ctx.fillStyle = palette.counterTop;
  ctx.fillRect(0, COUNTER_TOP_Y, WIDTH, COUNTER_SURFACE_HEIGHT);

  ctx.fillStyle = palette.counterHighlight;
  ctx.fillRect(0, COUNTER_TOP_Y + 2, WIDTH, 11);

  // Centered barista rubber mat beneath compact ~70% primary cup (x = 318..402)
  roundedRectPath(ctx, 318, COUNTER_TOP_Y + 7, 84, 20, 7.5);
  ctx.fillStyle = palette.counterMatTint;
  ctx.fill();
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crisp #3B2820 counter edge lines
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_THICK;
  ctx.beginPath();
  ctx.moveTo(0, COUNTER_TOP_Y);
  ctx.lineTo(WIDTH, COUNTER_TOP_Y);
  ctx.moveTo(0, bodyY);
  ctx.lineTo(WIDTH, bodyY);
  ctx.moveTo(0, COUNTER_END_Y);
  ctx.lineTo(WIDTH, COUNTER_END_Y);
  ctx.stroke();

  drawCounterTissueBox(ctx, 446, COUNTER_TOP_Y + 16);
  ctx.restore();
}

function renderRestingCounterProps(ctx: CanvasRenderingContext2D, surfaceCap: ThemeSurfaceCapVariant): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawDoubleShakerMachine(ctx, 12, COUNTER_TOP_Y + 14, false, false, 0, '#D89E68', false, 0);
  drawSugarJarAndButton(ctx, 108, COUNTER_TOP_Y + 16, false, 0);
  drawCounterBrownSugarBottle(ctx, 148, COUNTER_TOP_Y + 16, false);
  drawCounterToppingTray(ctx, COUNTER_TOP_Y + 16, null);
  drawCounterIceBin(ctx, 219, COUNTER_TOP_Y + 16, false);
  drawCounterJuicerMachine(
    ctx,
    268,
    COUNTER_TOP_Y + 16,
    null,
    null,
    0,
    false,
    false,
    false,
    false,
    0,
    false,
    false,
    0
  );
  drawCupAndLidStacks(ctx, 486, COUNTER_TOP_Y + 16, false, false);
  drawCounterEspressoMachine(ctx, ESPRESSO_MACHINE_X, COUNTER_TOP_Y + 16, false, 0, 0);
  drawThemeSurfaceCap(ctx, surfaceCap, ESPRESSO_MACHINE_X, COUNTER_TOP_Y + 16 - ESPRESSO_MACHINE_H, ESPRESSO_MACHINE_W, 8.5);
  drawFrotherStandAndPlant(ctx, 646, COUNTER_TOP_Y + 16, false);
  ctx.restore();
}

export function drawBarCounter(
  ctx: CanvasRenderingContext2D,
  elapsedSec = 0,
  equip: BarEquipmentState = IDLE_EQUIPMENT_STATE,
  language: Language = 'VI',
  ordersPaused = false
): void {
  const theme = getDrinkBarTheme(equip.themeId);
  if (cachedCounterThemeId !== theme.id) {
    delete cachedCounterStructureByLang.VI;
    delete cachedCounterStructureByLang.EN;
    cachedCounterThemeId = theme.id;
  }
  if (cachedCounterPropsThemeId !== theme.id) {
    cachedRestingCounterPropsCanvas = null;
    cachedCounterPropsThemeId = theme.id;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let structureCanvas = cachedCounterStructureByLang[language];
  if (!structureCanvas) {
    const off = createOffscreenLayer();
    const offCtx = off?.getContext('2d');
    if (off && offCtx) {
      renderCounterStructure(offCtx, language, false, theme);
      cachedCounterStructureByLang[language] = off;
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
    if (!cachedRestingCounterPropsCanvas) {
      const off = createOffscreenLayer();
      const offCtx = off?.getContext('2d');
      if (off && offCtx) {
        renderRestingCounterProps(offCtx, theme.slots.surfaceCap);
        cachedRestingCounterPropsCanvas = off;
      }
    }
    if (cachedRestingCounterPropsCanvas) {
      ctx.drawImage(cachedRestingCounterPropsCanvas, 0, 0);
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

function drawSugarJarAndButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isPressing: boolean,
  elapsedSec: number
): void {
  const pressDepth = isPressing ? Math.abs(Math.sin(elapsedSec * 12)) * 4.5 : 0;
  const w = 36;
  const h = 40;
  const cx = x + w * 0.5;
  const bodyTopY = baseY - h;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // 1. Sleek 1-piece rounded glass sugar pump dispenser body (zero messy side pedestal!)
  roundedRectPath(ctx, x, bodyTopY, w, h, 8);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
  ctx.fill();
  ctx.stroke();

  // Warm golden liquid sugar / syrup inside lower 68% of bottle
  roundedRectPath(ctx, x + 2.5, bodyTopY + 13, w - 5, h - 15.5, 5.5);
  ctx.fillStyle = '#FCE397';
  ctx.fill();

  // Subtle amber depth band at bottom
  roundedRectPath(ctx, x + 2.5, baseY - 12, w - 5, 9.5, 4);
  ctx.fillStyle = 'rgba(224, 168, 72, 0.35)';
  ctx.fill();

  // Vertical glass highlight streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(x + 5, bodyTopY + 4, 3, h - 9);

  // Crisp centered "ĐƯỜNG" pastel label pill
  roundedRectPath(ctx, x + 3, bodyTopY + 15, w - 6, 11, 3.5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '900 6px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ĐƯỜNG', cx, bodyTopY + 20.8);

  // 2. Integrated metallic screw collar + centered press pump nozzle on top
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, cx - 10, bodyTopY - 5, 20, 6.5, 3);
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();

  // Pump stem
  const nozzleY = bodyTopY - 15 + pressDepth;
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(cx - 2.4, nozzleY + 4, 4.8, 11 - pressDepth * 0.6);
  ctx.lineWidth = 2.0;
  ctx.strokeRect(cx - 2.4, nozzleY + 4, 4.8, 11 - pressDepth * 0.6);

  // Ergonomic press-pump head & side spout pointing slightly right
  roundedRectPath(ctx, cx - 6, nozzleY, 17, 5.8, 2.8);
  ctx.fillStyle = isPressing ? '#F7C95B' : '#F4A6BE';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Subtle golden syrup drop + pulse ring when pressing pump!
  if (isPressing) {
    const pulseR = 6 + ((elapsedSec * 20) % 8);
    const pulseAlpha = Math.max(0, 1 - (pulseR - 6) / 8) * 0.72;
    ctx.beginPath();
    ctx.arc(cx, nozzleY + 2, pulseR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(247, 201, 91, ${pulseAlpha.toFixed(2)})`;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    const dropPhase = (elapsedSec * 5.2) % 1;
    const dropY = nozzleY + 7 + dropPhase * 15;
    ctx.fillStyle = '#F4B83E';
    ctx.beginPath();
    ctx.arc(cx + 10, dropY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Two-tier stainless topping tray (replaces the old single boba jar):
 * back row = 3 round pearl bins (black / white / golden), front row = 2 jelly bins (pudding / coffee).
 */
const TOPPING_TRAY = {
  X: 165,
  W: 52,
  BACK_BIN_W: 15.5,
  BACK_BIN_H: 12,
  BACK_GAP: 2,
  FRONT_BIN_W: 24.5,
  FRONT_BIN_H: 15,
  FRONT_GAP: 3,
  BASE_H: 5,
} as const;
const TOPPING_TRAY_BACK: readonly ToppingId[] = ['boba_pearls', 'white_pearls', 'golden_pearls'];
const TOPPING_TRAY_FRONT: readonly ToppingId[] = ['pudding_jelly', 'coffee_jelly'];

interface TrayBin {
  x: number;
  topY: number;
  w: number;
  h: number;
}

function resolveTrayBin(id: ToppingId, baseY: number): TrayBin | null {
  const back = TOPPING_TRAY_BACK.indexOf(id);
  if (back >= 0) {
    return {
      x: TOPPING_TRAY.X + 0.75 + back * (TOPPING_TRAY.BACK_BIN_W + TOPPING_TRAY.BACK_GAP),
      topY: baseY - TOPPING_TRAY.BASE_H - 8 - TOPPING_TRAY.BACK_BIN_H,
      w: TOPPING_TRAY.BACK_BIN_W,
      h: TOPPING_TRAY.BACK_BIN_H,
    };
  }
  const front = TOPPING_TRAY_FRONT.indexOf(id);
  if (front >= 0) {
    return {
      x: TOPPING_TRAY.X + front * (TOPPING_TRAY.FRONT_BIN_W + TOPPING_TRAY.FRONT_GAP),
      topY: baseY - TOPPING_TRAY.BASE_H - TOPPING_TRAY.FRONT_BIN_H + 1,
      w: TOPPING_TRAY.FRONT_BIN_W,
      h: TOPPING_TRAY.FRONT_BIN_H,
    };
  }
  return null;
}

/** Stage point (bin center x, just above its contents) the barista scoops a topping from. */
export function resolveToppingTraySlot(id: ToppingId): { x: number; y: number } {
  const bin = resolveTrayBin(id, COUNTER_TOP_Y + 16);
  if (!bin) return { x: TOPPING_TRAY.X + TOPPING_TRAY.W * 0.5, y: COUNTER_TOP_Y - 14 };
  return { x: bin.x + bin.w * 0.5, y: bin.topY - 4 };
}

function drawTrayBinContents(ctx: CanvasRenderingContext2D, id: ToppingId, bin: TrayBin): void {
  const { fill, shade } = TOPPING_SWATCH[id];
  const cx = bin.x + bin.w * 0.5;
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  if (TOPPING_TRAY_BACK.includes(id)) {
    for (const [ox, oy] of [[-4, 1], [0.5, -0.5], [4.5, 1]] as const) {
      ctx.beginPath();
      ctx.arc(cx + ox, bin.topY + oy, 3, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + ox - 0.9, bin.topY + oy - 0.9, 0.9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
    }
    return;
  }
  for (const [ox, oy, rot] of [[-7, 0.5, 0.15], [0, -1, -0.12], [7, 0.5, 0.2]] as const) {
    ctx.save();
    ctx.translate(cx + ox, bin.topY + oy);
    ctx.rotate(rot);
    roundedRectPath(ctx, -3, -3, 6, 6, 1.4);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shade;
    ctx.fillRect(-2.2, 1.2, 4.4, 1);
    ctx.restore();
  }
}

function drawTrayBin(ctx: CanvasRenderingContext2D, id: ToppingId, bin: TrayBin, isActive: boolean): void {
  if (isActive) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = DRINK_BAR_PALETTE.SIGNATURE_GLOW;
    ctx.beginPath();
    ctx.ellipse(bin.x + bin.w * 0.5, bin.topY + bin.h * 0.3, bin.w * 0.85, bin.h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawTrayBinContents(ctx, id, bin);
  roundedRectPath(ctx, bin.x, bin.topY, bin.w, bin.h, 3);
  const steel = ctx.createLinearGradient(bin.x, 0, bin.x + bin.w, 0);
  steel.addColorStop(0, '#F1F4F7');
  steel.addColorStop(1, '#CBD3DC');
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  // Color tab on the bin front + subtle top rim sheen so each compartment reads at a glance
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(bin.x + 2, bin.topY + 1.5, bin.w - 4, 1.5);
  roundedRectPath(ctx, bin.x + bin.w * 0.5 - 3.5, bin.topY + bin.h * 0.43, 7, 3.8, 1.2);
  ctx.fillStyle = TOPPING_SWATCH[id].fill;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawCounterToppingTray(ctx: CanvasRenderingContext2D, baseY: number, activeTopping: ToppingId | null): void {
  ctx.save();
  // Back row (raised behind), then front row, then the base plate
  for (const id of TOPPING_TRAY_BACK) {
    const bin = resolveTrayBin(id, baseY);
    if (bin) drawTrayBin(ctx, id, bin, id === activeTopping);
  }
  // Resting ladle in the black-pearl bin while nobody is scooping
  if (activeTopping === null) {
    const restBin = resolveTrayBin('boba_pearls', baseY);
    if (restBin) {
      ctx.save();
      ctx.translate(restBin.x + restBin.w * 0.7, restBin.topY - 3);
      ctx.rotate(0.42);
      roundedRectPath(ctx, -2.2, -10, 4.4, 12, 2);
      ctx.fillStyle = '#D99B66';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
  }
  for (const id of TOPPING_TRAY_FRONT) {
    const bin = resolveTrayBin(id, baseY);
    if (bin) drawTrayBin(ctx, id, bin, id === activeTopping);
  }
  roundedRectPath(ctx, TOPPING_TRAY.X - 1.5, baseY - TOPPING_TRAY.BASE_H, TOPPING_TRAY.W + 3, TOPPING_TRAY.BASE_H, 2.4);
  ctx.fillStyle = '#B8C2CC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawCounterIceBin(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isScooping: boolean
): void {
  const w = 44;
  const h = 28;
  const topY = baseY - h;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Gleaming ice cubes peeking above insulated bin rim
  ctx.fillStyle = '#FFFFFF';
  roundedRectPath(ctx, x + 5, topY - 7, 9, 9, 2.2);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, x + 16, topY - 9, 9, 9, 2.2);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, x + 27, topY - 6, 9, 9, 2.2);
  ctx.fill();
  ctx.stroke();

  // Resting stainless ice scoop handle peeking out when barista isn't holding it
  if (!isScooping) {
    ctx.save();
    ctx.translate(x + 34, topY - 6);
    ctx.rotate(0.45);
    roundedRectPath(ctx, -2.5, -10, 5.5, 13, 2.2);
    ctx.fillStyle = '#CBD3DC';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.restore();
  }

  // Insulated pastel-ice-blue bin body with subtle frost gradient
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, x, topY, w, h, 6);
  ctx.fillStyle = '#D9F1F7';
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(x + 3, topY + 6, 3.5, h - 10);
  ctx.stroke();

  // Subtle rim lip & crisp "ĐÁ VIÊN" badge
  roundedRectPath(ctx, x - 1.5, topY - 1, w + 3, 6.5, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 5, topY + 10.5, w - 10, 11.5, 3.5);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '900 6.8px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#274C5B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ĐÁ VIÊN', x + w * 0.5, topY + 16.5);

  ctx.restore();
}

function drawDoubleShakerMachine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isShaking: boolean,
  isShakerDetached: boolean,
  shakerFillRatio: number,
  shakerLiquidColor: string,
  isFastBoost: boolean,
  elapsedSec: number,
  isLidOff = false,
  shakerFoamColor?: string
): void {
  const w = 88;
  const h = 104;
  const topY = baseY - h;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  const metalGrad = ctx.createLinearGradient(x, topY, x + w, topY);
  metalGrad.addColorStop(0, '#D4DCE3');
  metalGrad.addColorStop(0.45, '#F3F6F9');
  metalGrad.addColorStop(1, '#C5CFD8');
  roundedRectPath(ctx, x, topY + 6, w, h - 6, 8);
  ctx.fillStyle = metalGrad;
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 6, topY + 12, 24, 12, 3);
  ctx.fillStyle = '#3B2820';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 13, topY + 18, 3, 0, Math.PI * 2);
  ctx.fillStyle = isShaking ? '#7FD972' : '#F7C95B';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 23, topY + 18, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#F4A6BE';
  ctx.fill();

  const leftColX = x + 24;
  const rightColX = x + 64;
  ctx.fillStyle = '#B4C0CB';
  ctx.fillRect(leftColX - 3, topY + 12, 6, h - 22);
  ctx.strokeRect(leftColX - 3, topY + 12, 6, h - 22);
  ctx.fillRect(rightColX - 3, topY + 12, 6, h - 22);
  ctx.strokeRect(rightColX - 3, topY + 12, 6, h - 22);

  roundedRectPath(ctx, leftColX - 12, baseY - 18, 24, 14, 4);
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, leftColX - 9, topY + 34, 18, 7, 3);
  ctx.fillStyle = '#CBD3DC';
  ctx.fill();
  ctx.stroke();

  // Right active shaker arm: empty clamp when barista detaches shaker to pour in P4!
  if (isShakerDetached) {
    roundedRectPath(ctx, rightColX - 12, baseY - 18, 24, 14, 4);
    ctx.fillStyle = '#E4E9EE';
    ctx.fill();
    ctx.stroke();
    roundedRectPath(ctx, rightColX - 9, topY + 34, 18, 7, 3);
    ctx.fillStyle = '#CBD3DC';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  drawClampedShaker(
    ctx,
    rightColX,
    baseY,
    isShaking,
    isFastBoost,
    shakerLiquidColor,
    shakerFillRatio,
    elapsedSec,
    isLidOff,
    shakerFoamColor
  );
  ctx.restore();
}

/** A boba shaker clamped in one column of the shaker machine; shakes while `isShaking` (same motion for both columns). */
function drawClampedShaker(
  ctx: CanvasRenderingContext2D,
  colX: number,
  baseY: number,
  isShaking: boolean,
  isFastBoost: boolean,
  liquidColor: string,
  fillRatio: number,
  elapsedSec: number,
  isLidOff = false,
  foamColor?: string
): void {
  const shakePhase = resolveShakerMachinePhase(isFastBoost, elapsedSec);
  const shakeDy = isShaking ? Math.sin(shakePhase) * SHAKER_MACHINE_MOTION.AMP_PX : 0;
  const shakeRot = isShaking ? Math.cos(shakePhase) * SHAKER_MACHINE_MOTION.ROT_RAD : 0;

  ctx.save();
  ctx.translate(colX, baseY - 38 + shakeDy);
  ctx.rotate(shakeRot);

  if (isShaking) {
    drawShakerSpeedLines(ctx, shakePhase);
  }

  // Realistic 3-piece tapered 700ml boba shaker clamped in the shaker arm
  drawRealisticBobaShaker(ctx, {
    liquidColor,
    fillRatio,
    isCapClosed: true,
    isPouringTilted: false,
    isShaking,
    elapsedSec,
    isLidOff,
    foamColor,
  });

  // Top & bottom mechanical stainless shaker machine clamping brackets (top clamp swings up while filling)
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -12, isLidOff ? SHAKER_OPEN_CLAMP_Y : -35.5, 24, 5.5, 2.5);
  ctx.fillStyle = '#B4C0CB';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, -12.5, 17, 25, 11, 4);
  ctx.fillStyle = '#E4E9EE';
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawShelfSodaBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsedSec: number
): void {
  const w = 22;
  const h = 46;

  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Slender glass bottle neck & lip at top
  roundedRectPath(ctx, x + 6, y + 4, 10, 11, 2.5);
  ctx.fillStyle = '#E8F7FA';
  ctx.fill();
  ctx.stroke();

  // Metallic golden crown cap on bottle mouth
  roundedRectPath(ctx, x + 5, y - 1, 12, 5.5, 2);
  ctx.fillStyle = '#F7C95B';
  ctx.fill();
  ctx.stroke();

  // Main glass bottle body
  roundedRectPath(ctx, x, y + 13, w, h - 13, 5);
  ctx.fillStyle = 'rgba(232, 247, 250, 0.95)';
  ctx.fill();
  ctx.stroke();

  // Refreshing turquoise soda liquid fill inside bottle
  roundedRectPath(ctx, x + 2.2, y + 15, w - 4.4, h - 17.5, 3.5);
  ctx.fillStyle = '#7FC8D9';
  ctx.fill();

  // Sparkling animated effervescent bubbles rising
  const b1Y = y + 38 - ((elapsedSec * 14) % 20);
  const b2Y = y + 36 - (((elapsedSec + 0.45) * 12) % 18);
  const b3Y = y + 34 - (((elapsedSec + 0.9) * 16) % 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.arc(x + 6, b1Y, 1.2, 0, Math.PI * 2);
  ctx.arc(x + 16, b2Y, 1.0, 0, Math.PI * 2);
  ctx.arc(x + 11, b3Y, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Vertical glass highlight shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(x + 3.5, y + 16, 2, 25);

  // Crisp retro soda label pill
  roundedRectPath(ctx, x + 1.8, y + 25, w - 3.6, 12.5, 3);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();

  roundedRectPath(ctx, x + 3.2, y + 26.5, w - 6.4, 9.5, 2);
  ctx.fillStyle = '#E2F4F7';
  ctx.fill();

  ctx.font = '900 5.4px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = '#2C6272';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SODA', x + w * 0.5, y + 31.5);

  ctx.restore();
}

function drawCounterTissueBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number
): void {
  const w = 34;
  const h = 19;
  const topY = baseY - h;
  const cx = x + w * 0.5;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Soft white pulled tissue peeking gracefully out of top slot
  ctx.beginPath();
  ctx.moveTo(cx - 7, topY + 2);
  ctx.quadraticCurveTo(cx - 11, topY - 12, cx - 2, topY - 11);
  ctx.quadraticCurveTo(cx + 3, topY - 15, cx + 9, topY - 9);
  ctx.quadraticCurveTo(cx + 8, topY - 3, cx + 6, topY + 2);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();

  // Subtle fold crease inside pulled tissue sheet
  ctx.beginPath();
  ctx.moveTo(cx - 1, topY - 10);
  ctx.quadraticCurveTo(cx + 1, topY - 4, cx + 1, topY + 1);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#C7D3DF';
  ctx.stroke();

  // Main pastel cream tissue box body
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, x, topY, w, h, 4.5);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Pastel sakura stripe band across front of tissue box
  ctx.fillStyle = '#F7D2DF';
  ctx.fillRect(x + 2, topY + 7, w - 4, 6);

  // Dispenser slot rim on top edge
  roundedRectPath(ctx, cx - 9, topY - 1, 18, 4, 2);
  ctx.fillStyle = '#6E483B';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Cute tiny mint dot accent on front band
  ctx.beginPath();
  ctx.arc(cx, topY + 10, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.restore();
}

function drawCupAndLidStacks(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isPickingCup: boolean,
  isPickingLid: boolean
): void {
  ctx.save();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  // Tray beneath cup & dome lid stacks
  roundedRectPath(ctx, x - 2, baseY - 6, 62, 12, 4.5);
  ctx.fillStyle = '#C48285';
  ctx.fill();
  ctx.stroke();

  // 1. Stack of clear takeaway plastic cups (drops from 4 -> 3 while barista lifts top cup!)
  const cupCount = isPickingCup ? 3 : 4;
  for (let c = 0; c < cupCount; c += 1) {
    const cy = baseY - 19 - c * 7.5;
    ctx.beginPath();
    ctx.moveTo(x + 2, cy);
    ctx.lineTo(x + 24, cy);
    ctx.lineTo(x + 21, cy + 16);
    ctx.lineTo(x + 5, cy + 16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 253, 249, 0.88)';
    ctx.fill();
    ctx.stroke();
  }

  // 2. Stack of dome lids beside cups (drops from 4 -> 3 while barista lifts top lid for P5!)
  const lidCount = isPickingLid ? 3 : 4;
  for (let l = 0; l < lidCount; l += 1) {
    const ly = baseY - 10 - l * 6;
    ctx.beginPath();
    ctx.arc(x + 44, ly, 10, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 250, 252, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.1;
    ctx.stroke();
  }

  ctx.restore();
}

function drawCounterEspressoMachine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isExtracting: boolean,
  stepProgress: number,
  elapsedSec: number
): void {
  const w = ESPRESSO_MACHINE_W;
  const h = ESPRESSO_MACHINE_H;
  const topY = baseY - h;
  const cx = x + w * 0.5;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  roundedRectPath(ctx, x, topY, w, h, 9);
  ctx.fillStyle = '#D48F59';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 6, topY + 6, w - 12, 24, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  // Pressure gauge + status LED
  ctx.beginPath();
  ctx.arc(x + 22, topY + 18, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FCEBF1';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 22, topY + 18);
  ctx.lineTo(x + 25.5, topY + 14);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + w - 16, topY + 18, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = isExtracting ? '#7FD972' : '#F4A6BE';
  ctx.fill();
  ctx.stroke();

  // Extraction recess bay
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, x + 10, topY + 36, w - 20, 48, 5);
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 8, baseY - 12, w - 16, 10, 3);
  ctx.fillStyle = '#E4E7EB';
  ctx.fill();
  ctx.stroke();

  // Grouphead & portafilter
  const spoutX = cx;
  const spoutY = topY + 48;
  roundedRectPath(ctx, cx - 10, topY + 38, 20, 9, 3);
  ctx.fillStyle = '#E4E7EB';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, cx - 24, topY + 40, 15, 5, 2.5);
  ctx.fillStyle = '#2B1B14';
  ctx.fill();
  ctx.stroke();

  // Graduated measuring cup on drip tray
  const jugW = 24;
  const jugH = 24;
  const jugX = cx - jugW * 0.5;
  const jugY = baseY - 12 - jugH;
  roundedRectPath(ctx, jugX, jugY, jugW, jugH, 4);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.stroke();

  const fillFrac = isExtracting ? 0.25 + stepProgress * 0.65 : 0.22;
  const fillH = Math.max(4, (jugH - 4) * fillFrac);
  const liquidTopY = baseY - 14 - fillH;
  roundedRectPath(ctx, jugX + 2, liquidTopY, jugW - 4, fillH, 2);
  ctx.fillStyle = '#5A321C';
  ctx.fill();

  ctx.strokeStyle = 'rgba(59, 40, 32, 0.55)';
  ctx.lineWidth = 1.2;
  for (let tick = 1; tick <= 3; tick += 1) {
    const ty = jugY + tick * 5.5;
    ctx.beginPath();
    ctx.moveTo(jugX + 3, ty);
    ctx.lineTo(jugX + 8.5, ty);
    ctx.stroke();
  }

  if (isExtracting) {
    ctx.strokeStyle = '#5A321C';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(spoutX, spoutY);
    ctx.lineTo(spoutX, liquidTopY + 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 232, 200, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(spoutX - 0.7, spoutY + 1);
    ctx.lineTo(spoutX - 0.7, liquidTopY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 253, 249, 0.72)';
    ctx.lineWidth = 2.0;
    for (let s = 0; s < 2; s += 1) {
      const phase = (elapsedSec * 1.4 + s * 0.5) % 1;
      const sx = cx + (s === 0 ? -28 : 28) + Math.sin(elapsedSec * 3.5 + s) * 3;
      const sy = topY - 4 - phase * 18;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.7;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 6);
      ctx.quadraticCurveTo(sx + 3, sy, sx - 2, sy - 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

const MANEKI_NEKO_SHADES = {
  OFFSET_Y: -35.0,
  SCALE: 0.42,
} as const;

const MANEKI_ROYAL_CROWN_SPECS = {
  OFFSET_Y: -43.5,
  DIMS: {
    HONORARY: { width: 15, height: 8.5 },
    OWNER: { width: 17.5, height: 10 },
  },
} as const;

function drawManekiNeko(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  elapsedSec: number,
  excitedProgress: number,
  danceStyle: DanceStyle | null,
  danceBeatPulse: number,
  danceBeatPhase: number,
  cupidHitT: number,
  hatVariant: ThemeCharacterHatVariant = 'none',
  neckVariant: ThemeCharacterNeckVariant = 'none',
  hasShades = false,
  ownerTier: RoyalOwnerSkinTier = 'NONE',
  lookDx = 0,
  lookDy = 0,
  isPowerFlicker = false
): void {
  const isExcited = excitedProgress > 0.01;
  const isDancing = danceStyle !== null;
  const isCupidHit = cupidHitT >= 0;

  // Smooth squash & bounce: dance BPM locks directly while dancing; otherwise regular excited/idle wave
  let bounceY = 0;
  let scaleX = 1;
  let scaleY = 1;
  if (isDancing) {
    bounceY = -danceBeatPulse * 4.2;
    scaleX = 1 + danceBeatPulse * 0.06;
    scaleY = 1 - danceBeatPulse * 0.05;
  } else if (isExcited) {
    const hop = Math.abs(Math.sin(elapsedSec * 14)) * excitedProgress;
    bounceY = -hop * 5.2;
    scaleX = 1 + hop * 0.08;
    scaleY = 1 - hop * 0.06;
  }

  const waveAngle = isDancing
    ? -0.35 + Math.sin(danceBeatPhase) * 0.46
    : -0.35 + Math.sin(elapsedSec * (isExcited ? 12.2 : 3.6)) * (isExcited ? 0.52 : 0.34);
  const isBlinking = !isExcited && !isDancing && elapsedSec % 4.4 > 4.22;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;

  // 1. Cozy pastel silk cushion sitting flush on top of espresso machine
  roundedRectPath(ctx, cx - 18, baseY - 5, 36, 6, 3);
  ctx.fillStyle = '#F0788C';
  ctx.fill();
  ctx.stroke();

  ctx.translate(cx, baseY - 3 + bounceY);
  if (isCupidHit) ctx.rotate(resolveManekiCupidSwoonAngle(cupidHitT));
  ctx.scale(scaleX, scaleY);

  // 2. Cute curved cream tail peeking from right side
  const tailWag = (isDancing ? Math.sin(danceBeatPhase * 0.5) : Math.sin(elapsedSec * (isExcited ? 10 : 2.6))) * 2.2;
  ctx.beginPath();
  ctx.moveTo(11, -5);
  ctx.quadraticCurveTo(21, -8 + tailWag, 19, -17 + tailWag);
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#FFFDF9';
  ctx.stroke();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;

  // 3. Plump chibi cream body
  ctx.beginPath();
  ctx.moveTo(-12, -21);
  ctx.quadraticCurveTo(-16, -8, -14, -1);
  ctx.quadraticCurveTo(0, 2, 14, -1);
  ctx.quadraticCurveTo(16, -8, 12, -21);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Soft warm belly tint
  ctx.beginPath();
  ctx.ellipse(0, -10, 9.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF2EC';
  ctx.fill();

  // Cute sitting feet/paws at bottom edge
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.ellipse(-8.5, -1.5, 4.8, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(8.5, -1.5, 4.8, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 4. Beckoning raised arm (left side, smoothly pivoted at shoulder)
  ctx.save();
  ctx.translate(-11.5, -16.5);
  ctx.rotate(waveAngle);
  roundedRectPath(ctx, -4, -15, 8, 16, 4);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -11.5, 2.1, 0, Math.PI * 2);
  ctx.fillStyle = '#F4A6BE';
  ctx.fill();
  ctx.restore();

  // 5. Right arm hugging a mini gold Koban lucky coin / plaque
  roundedRectPath(ctx, 5.5, -18, 10.5, 14.5, 4.5);
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#9E6610';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10.8, -14.5);
  ctx.lineTo(10.8, -7.2);
  ctx.moveTo(8.5, -11);
  ctx.lineTo(13.1, -11);
  ctx.stroke();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.beginPath();
  ctx.ellipse(12, -10.5, 4.2, 3.4, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // 6. Neck accessory slot (falls back to red collar ribbon when slot is 'none') + small golden bell
  if (!drawThemeCharacterNeck(ctx, neckVariant, 'maneki', 0, 0, elapsedSec * (isExcited ? 10 : 2.8))) {
    ctx.beginPath();
    ctx.moveTo(-11.5, -21);
    ctx.quadraticCurveTo(0, -17.5, 11.5, -21);
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#E85D75';
    ctx.stroke();
  }

  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(0, -18, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(0, -17.3, 1.0, 0, Math.PI * 2);
  ctx.fill();

  // 7. Chibi round cat head + light pink inner ears
  ctx.lineWidth = OUTLINE_MEDIUM;
  drawManekiNekoEar(ctx, -1);
  drawManekiNekoEar(ctx, 1);

  ctx.beginPath();
  ctx.ellipse(0, -31.5, 15.5, 12.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Soft pastel rosy cheeks
  ctx.fillStyle = 'rgba(244, 139, 163, 0.58)';
  ctx.beginPath();
  ctx.ellipse(-9.2, -28.5, 3.1, 1.9, 0, 0, Math.PI * 2);
  ctx.ellipse(9.2, -28.5, 3.1, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (happy crescents when excited, occasional blink in idle, bright glossy dots otherwise)
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  if (isCupidHit) {
    // Love-struck: heart eyes pulsing with the swoon
    const pulse = 1 + Math.sin(cupidHitT * Math.PI * 10) * 0.12;
    drawFloatingHeart(ctx, -6, -32.5, 3.4 * pulse, '#FF5E7E');
    drawFloatingHeart(ctx, 6, -32.5, 3.4 * pulse, '#FF5E7E');
  } else if (isPowerFlicker) {
    // Surprised wide eyes during power flicker brownout
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-6, -32.5, 3.0, 0, Math.PI * 2);
    ctx.arc(6, -32.5, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.arc(-6, -32.5, 1.3, 0, Math.PI * 2);
    ctx.arc(6, -32.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (hasShades) {
    ctx.save();
    ctx.translate(0, MANEKI_NEKO_SHADES.OFFSET_Y);
    drawSunglasses(ctx, MANEKI_NEKO_SHADES.SCALE);
    ctx.restore();
  } else if (isExcited) {
    ctx.beginPath();
    ctx.arc(-6, -32.2, 2.7, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6, -32.2, 2.7, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();
  } else if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(-8.4, -32.5);
    ctx.lineTo(-3.6, -32.5);
    ctx.moveTo(3.6, -32.5);
    ctx.lineTo(8.4, -32.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-6 + lookDx, -32.5 + lookDy, 2.2, 0, Math.PI * 2);
    ctx.arc(6 + lookDx, -32.5 + lookDy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-6.7 + lookDx, -33.2 + lookDy, 0.85, 0, Math.PI * 2);
    ctx.arc(5.3 + lookDx, -33.2 + lookDy, 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute pink kitty nose & ω smile
  ctx.fillStyle = '#F48BA3';
  ctx.beginPath();
  ctx.ellipse(0, -29.5, 1.8, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-2.1, -27.2, 2.0, 0.1 * Math.PI, 0.9 * Math.PI, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(2.1, -27.2, 2.0, 0.1 * Math.PI, 0.9 * Math.PI, false);
  ctx.stroke();

  // Delicate whisker lines
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-12.5, -31.5);
  ctx.lineTo(-16.5, -32.2);
  ctx.moveTo(-12.5, -28.8);
  ctx.lineTo(-16.5, -28.5);
  ctx.moveTo(12.5, -31.5);
  ctx.lineTo(16.5, -32.2);
  ctx.moveTo(12.5, -28.8);
  ctx.lineTo(16.5, -28.5);
  ctx.stroke();

  const manekiSway = isDancing ? danceBeatPhase * 0.5 : elapsedSec * (isExcited ? 10 : 3.2);
  const manekiTilt = isDancing ? Math.sin(danceBeatPhase * 0.5) * 0.06 : 0;
  if (ownerTier !== 'NONE') {
    const dim = MANEKI_ROYAL_CROWN_SPECS.DIMS[ownerTier];
    drawRoyalCrownGraphic(ctx, 0, MANEKI_ROYAL_CROWN_SPECS.OFFSET_Y, ownerTier, {
      width: dim.width,
      height: dim.height,
      tiltRad: manekiTilt,
      sparklePhase: manekiSway,
      showSparkles: false,
    });
  } else {
    drawThemeCharacterHat(
      ctx,
      hatVariant,
      'maneki',
      0,
      0,
      manekiSway,
      null,
      manekiTilt
    );
  }

  ctx.restore();

  if (isCupidHit) drawManekiCupidHearts(ctx, cx, baseY - 3 + bounceY, cupidHitT);
}

const MANEKI_CUPID_SWOON = {
  /** Head tilt peak (rad) and its wobble, both fading out over the reaction. */
  TILT_RAD: 0.22,
  WOBBLE_CYCLES: 3,
  HEARTS: 4,
  HEART_RISE_PX: 46,
  HEART_COLORS: ['#FF5E7E', '#F0788C', '#FF8FA3'],
} as const;

/** Dreamy side-to-side swoon after the Cupid hit, fading back to upright. */
function resolveManekiCupidSwoonAngle(t: number): number {
  const S = MANEKI_CUPID_SWOON;
  return Math.sin(t * Math.PI * 2 * S.WOBBLE_CYCLES) * S.TILT_RAD * (1 - t);
}

/** Small hearts floating up from the cat's head while it swoons. */
function drawManekiCupidHearts(ctx: CanvasRenderingContext2D, cx: number, baseY: number, t: number): void {
  const S = MANEKI_CUPID_SWOON;
  ctx.save();
  for (let i = 0; i < S.HEARTS; i += 1) {
    const local = (t * 2 + i / S.HEARTS) % 1;
    ctx.globalAlpha = Math.sin(local * Math.PI) * (1 - t * 0.6);
    const x = cx + Math.sin(local * Math.PI * 2 + i * 1.9) * 12 + (i - 1.5) * 7;
    const y = baseY - 48 - local * S.HEART_RISE_PX;
    drawFloatingHeart(ctx, x, y, 3.2 + (i % 2) * 1.2, S.HEART_COLORS[i % S.HEART_COLORS.length]);
  }
  ctx.restore();
}

function drawManekiNekoEar(ctx: CanvasRenderingContext2D, side: -1 | 1): void {
  ctx.beginPath();
  ctx.moveTo(side * 5, -40);
  ctx.quadraticCurveTo(side * 12, -49, side * 14.5, -36);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(side * 7.2, -39.2);
  ctx.quadraticCurveTo(side * 11.2, -44.2, side * 12.6, -37.2);
  ctx.closePath();
  ctx.fillStyle = '#F4A6BE';
  ctx.fill();
}

function drawFrotherStandAndPlant(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isUsingFrother: boolean
): void {
  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Slim coaster strip
  roundedRectPath(ctx, x, baseY - 4, 58, 9, 4);
  ctx.fillStyle = '#D99B9C';
  ctx.fill();
  ctx.stroke();

  // Pitcher + frother are in the barista's hands while frothing; the holder cup stays on the counter
  if (!isUsingFrother) {
    drawRestingMilkPitcher(ctx, x + 5, baseY - 4);
  }
  drawFrotherHolderCup(ctx, x + 43, baseY - 4, !isUsingFrother);

  ctx.restore();
}

/** Brushed stainless milk pitcher with a pointed spout (base-left corner at x, standing on baseY). */
function drawRestingMilkPitcher(ctx: CanvasRenderingContext2D, x: number, baseY: number): void {
  const w = 20;
  const h = 25;
  const topY = baseY - h;

  // Handle (right)
  ctx.beginPath();
  ctx.moveTo(x + w - 1, topY + 6);
  ctx.quadraticCurveTo(x + w + 8, topY + 7, x + w + 6, topY + 14);
  ctx.quadraticCurveTo(x + w + 5, topY + 19, x + w - 1, topY + 19);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Body: slightly tapered towards the rim, spout lip on the left
  ctx.beginPath();
  ctx.moveTo(x + 1, baseY);
  ctx.lineTo(x + 2.5, topY + 3);
  ctx.lineTo(x - 3, topY - 1);
  ctx.lineTo(x + 4, topY);
  ctx.lineTo(x + w - 2.5, topY);
  ctx.lineTo(x + w - 1, baseY);
  ctx.closePath();
  const steel = ctx.createLinearGradient(x, 0, x + w, 0);
  steel.addColorStop(0, '#F4F7FA');
  steel.addColorStop(0.55, '#DCE3EA');
  steel.addColorStop(1, '#C4CDD7');
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Rim band + specular streak
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 3, topY + 4);
  ctx.lineTo(x + w - 2.3, topY + 4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(x + 5, topY + 7, 2.2, 13);
}

/**
 * Pastel ceramic holder cup; when `hasFrother`, the handheld milk frother stands inside it
 * (whisk hidden in the cup, handle leaning out over the rim).
 */
function drawFrotherHolderCup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  hasFrother: boolean
): void {
  const bottomHalfW = 7.5;
  const topHalfW = 9.5;
  const h = 20;
  const rimY = baseY - h;

  // Inner back rim (dark opening)
  ctx.beginPath();
  ctx.ellipse(cx, rimY, topHalfW, 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#B57378';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (hasFrother) {
    // Frother leans right; its shaft disappears into the cup, the handle sticks out above
    ctx.save();
    ctx.translate(cx - 1, rimY + 6);
    ctx.rotate(0.16);

    // Steel shaft (from inside the cup up to the handle)
    ctx.strokeStyle = '#9BA7B4';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -14);
    ctx.stroke();

    // Handle body
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    roundedRectPath(ctx, -5, -38, 10, 25, 4.5);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pink grip band + power button
    roundedRectPath(ctx, -5, -21, 10, 5, 2);
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -31, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = '#E84A6F';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(-3, -35, 1.6, 9);
    ctx.restore();
  }

  // Cup body (front) covers the shaft and whisk
  ctx.beginPath();
  ctx.moveTo(cx - topHalfW, rimY);
  ctx.lineTo(cx - bottomHalfW, baseY - 2);
  ctx.quadraticCurveTo(cx - bottomHalfW, baseY, cx - bottomHalfW + 2, baseY);
  ctx.lineTo(cx + bottomHalfW - 2, baseY);
  ctx.quadraticCurveTo(cx + bottomHalfW, baseY, cx + bottomHalfW, baseY - 2);
  ctx.lineTo(cx + topHalfW, rimY);
  ctx.ellipse(cx, rimY, topHalfW, 2.6, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = '#FDEBF1';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Heart decal + glaze highlight
  const heartY = baseY - 10;
  ctx.beginPath();
  ctx.moveTo(cx, heartY + 3);
  ctx.bezierCurveTo(cx - 4.5, heartY - 0.5, cx - 2.5, heartY - 4, cx, heartY - 1.8);
  ctx.bezierCurveTo(cx + 2.5, heartY - 4, cx + 4.5, heartY - 0.5, cx, heartY + 3);
  ctx.fillStyle = '#F48BA3';
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(cx - topHalfW + 3, rimY + 4, 1.8, 9);
}

function drawCounterScallopedTrim(
  ctx: CanvasRenderingContext2D,
  bodyY: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const scallopW = 24;
  const scallopH = 7.5;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, bodyY);
  for (let sx = 0; sx < WIDTH; sx += scallopW) {
    ctx.quadraticCurveTo(sx + scallopW * 0.5, bodyY + scallopH, sx + scallopW, bodyY);
  }
  ctx.lineTo(WIDTH, bodyY);
  ctx.closePath();
  ctx.fillStyle = theme.palette.counterScallopFill;
  ctx.fill();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Subtle accent line along the counter ledge
  ctx.beginPath();
  ctx.moveTo(0, bodyY + 1.5);
  ctx.lineTo(WIDTH, bodyY + 1.5);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = theme.palette.counterScallopAccent;
  ctx.stroke();
  ctx.restore();
}

// Order call-to-action plaque on the counter front: a pastel pill tied to the rail with two ribbon bows.
// Only the order guide: an unanswered gift call-to-action makes a quiet stream look flopped.
const COUNTER_GUIDE_RAIL_OFFSET_Y = 21;
const COUNTER_GUIDE_BADGE_W = 80;
const COUNTER_GUIDE_BADGE_H = 21;
// Nunito first: Fredoka has no Vietnamese glyphs, so accented letters would fall back glyph by glyph
const COUNTER_GUIDE_TEXT_FONT = '800 11.2px "Nunito", "Fredoka", sans-serif';
const COUNTER_GUIDE_SUBTEXT_FONT = '700 9.6px "Nunito", "Fredoka", sans-serif';
const COUNTER_GUIDE_BADGE_FONT = '900 9.2px "Nunito", "Fredoka", sans-serif';
/** Two-line bulletin plaque: rotating line on top, fixed line in the other language below. */
const COUNTER_BULLETIN_PLAQUE_H = 40;
const COUNTER_BULLETIN_LINE_OFFSET_Y = 7.4;
const COUNTER_BULLETIN_MAIN_TEXT = '#3B2820';
const COUNTER_BULLETIN_SUB_TEXT = '#7A5C50';
const COUNTER_BULLETIN_TRIM_Y = COUNTER_TOP_Y + COUNTER_SURFACE_HEIGHT + COUNTER_GUIDE_RAIL_OFFSET_Y;
/** Plaque centre below the rail line: leaves room for the labels stacked under the served cup. */
const COUNTER_BULLETIN_CENTER_OFFSET_Y = 9;
/** Each cached plaque bitmap covers this band around the plaque (bows and shadow included). */
const COUNTER_BULLETIN_BAND_H = 66;
const COUNTER_BULLETIN_BAND_TOP = Math.round(
  COUNTER_BULLETIN_TRIM_Y + COUNTER_BULLETIN_CENTER_OFFSET_Y - COUNTER_BULLETIN_BAND_H / 2
);

const BULLETIN_EFFECT_STYLE = {
  RADIUS: 15,
  SIDE_CLEARANCE: 92,
  MIN_PLAQUE_W: 376,
  PROGRESS_BAR_H: 2.5,
  PROGRESS_INSET_X: 14,
  SHINE_WIDTH: 74,
  DOT_RADIUS: 2.1,
  ACTIVE_PILL_W: 11,
  DOT_GAP: 4.5,
  PRIORITY_GLOW: 'rgba(255, 206, 86, 0.34)',
  PRIORITY_SPARKLE: '#FFD44D',
  PAUSED_PLAQUE_BOTTOM: '#FFE8EE',
  OPEN_PLAQUE_BOTTOM: '#FFF4EA',
} as const;

interface CounterGuidePalette {
  plaqueFill: string;
  dotBorder: string;
  badgeTop: string;
  badgeBottom: string;
  badgeText: string;
  text: string;
  bow: string;
  heart: string;
}

const COUNTER_GUIDE_OPEN: CounterGuidePalette = {
  plaqueFill: '#FFFDF9',
  dotBorder: 'rgba(244, 139, 163, 0.55)',
  badgeTop: '#FFE0EA',
  badgeBottom: '#F7AFC4',
  badgeText: '#7A2340',
  text: '#5C2A3A',
  bow: '#F7A8BF',
  heart: '#F48BA3',
};

const COUNTER_GUIDE_PAUSED: CounterGuidePalette = {
  plaqueFill: '#FFF1F3',
  dotBorder: 'rgba(194, 59, 90, 0.45)',
  badgeTop: '#FBD3DC',
  badgeBottom: '#F29EB0',
  badgeText: '#881337',
  text: '#881337',
  bow: '#E88AA0',
  heart: '#D9667F',
};

/** Little cartoon heart (point down) centred on (cx, cy). */
function traceHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const s = size * 0.5;
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.05, cx - s * 0.75, cy - s * 0.95, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.75, cy - s * 0.95, cx + s * 1.25, cy + s * 0.05, cx, cy + s * 0.9);
}

/** Four-point sparkle star centred on (cx, cy). */
function traceSparkle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const inner = r * 0.32;
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + inner, cy - inner, cx + r, cy);
  ctx.quadraticCurveTo(cx + inner, cy + inner, cx, cy + r);
  ctx.quadraticCurveTo(cx - inner, cy + inner, cx - r, cy);
  ctx.quadraticCurveTo(cx - inner, cy - inner, cx, cy - r);
}

/** Ribbon bow tying the plaque to the rail. */
function drawRibbonBow(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = color;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + side * 9, cy - 8, cx + side * 9, cy - 1);
    ctx.quadraticCurveTo(cx + side * 9, cy + 6, cx, cy);
    ctx.fill();
    ctx.stroke();
    // Ribbon tail
    ctx.beginPath();
    ctx.moveTo(cx + side * 1.5, cy + 1);
    ctx.lineTo(cx + side * 5, cy + 9);
    ctx.lineTo(cx + side * 2.5, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const counterBulletinShellCache: Partial<Record<string, HTMLCanvasElement>> = {};
const counterBulletinWidthByLang: Partial<Record<Language, number>> = {};

interface BulletinTransitionState {
  currKey: string;
  currMainRaw: string;
  currSubRaw: string;
  currMainFit: string;
  currSubFit: string;
  prevMainFit: string;
  prevSubFit: string;
  lastWidth: number;
  transitionStartMs: number;
}

const bulletinTransition: BulletinTransitionState = {
  currKey: '',
  currMainRaw: '',
  currSubRaw: '',
  currMainFit: '',
  currSubFit: '',
  prevMainFit: '',
  prevSubFit: '',
  lastWidth: 0,
  transitionStartMs: 0,
};

function fitBulletinLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  maxWidth: number
): string {
  if (!text) return '';
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${text.slice(0, mid).trimEnd()}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${text.slice(0, lo).trimEnd()}${ellipsis}` : ellipsis;
}

function easeOutBackBulletin(t: number): number {
  const c1 = 1.15;
  const c3 = c1 + 1;
  const u = clamp01(t) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

function drawBulletinTextLines(
  ctx: CanvasRenderingContext2D,
  mainText: string,
  subText: string,
  textX: number,
  midY: number,
  mainColor: string,
  alpha: number,
  offsetX: number,
  offsetY: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = COUNTER_GUIDE_TEXT_FONT;
  ctx.fillStyle = mainColor;
  ctx.fillText(mainText, textX + offsetX, midY - COUNTER_BULLETIN_LINE_OFFSET_Y + offsetY);
  ctx.font = COUNTER_GUIDE_SUBTEXT_FONT;
  ctx.fillStyle = COUNTER_BULLETIN_SUB_TEXT;
  ctx.fillText(subText, textX + offsetX, midY + COUNTER_BULLETIN_LINE_OFFSET_Y + offsetY);
  ctx.restore();
}

function drawBulletinShineSweep(
  ctx: CanvasRenderingContext2D,
  plaqueX: number,
  plaqueY: number,
  plaqueW: number,
  plaqueH: number,
  sweepT: number
): void {
  if (sweepT <= 0 || sweepT >= 1) return;
  const span = plaqueW + BULLETIN_EFFECT_STYLE.SHINE_WIDTH * 2;
  const center = plaqueX - BULLETIN_EFFECT_STYLE.SHINE_WIDTH + span * sweepT;
  ctx.save();
  roundedRectPath(ctx, plaqueX + 1.5, plaqueY + 1.5, plaqueW - 3, plaqueH - 3, BULLETIN_EFFECT_STYLE.RADIUS - 1.5);
  ctx.clip();
  const grad = ctx.createLinearGradient(
    center - BULLETIN_EFFECT_STYLE.SHINE_WIDTH * 0.5,
    plaqueY,
    center + BULLETIN_EFFECT_STYLE.SHINE_WIDTH * 0.5,
    plaqueY + plaqueH
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.44)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(plaqueX, plaqueY, plaqueW, plaqueH);
  ctx.restore();
}

function drawBulletinProgressRail(
  ctx: CanvasRenderingContext2D,
  plaqueX: number,
  plaqueY: number,
  plaqueW: number,
  plaqueH: number,
  ratio: number,
  fillColor: string
): void {
  const railW = Math.max(0, plaqueW - BULLETIN_EFFECT_STYLE.PROGRESS_INSET_X * 2);
  const railX = plaqueX + BULLETIN_EFFECT_STYLE.PROGRESS_INSET_X;
  const railY = plaqueY + plaqueH - BULLETIN_EFFECT_STYLE.PROGRESS_BAR_H - 2;
  ctx.save();
  roundedRectPath(ctx, railX, railY, railW, BULLETIN_EFFECT_STYLE.PROGRESS_BAR_H, 1.5);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.08)';
  ctx.fill();
  const fillW = Math.max(3, railW * clamp01(ratio));
  roundedRectPath(ctx, railX, railY, fillW, BULLETIN_EFFECT_STYLE.PROGRESS_BAR_H, 1.5);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.restore();
}

function drawBulletinRightIndicators(
  ctx: CanvasRenderingContext2D,
  plaqueX: number,
  plaqueW: number,
  midY: number,
  totalSlides: number,
  activeIdx: number,
  dotActiveColor: string,
  heartColor: string,
  elapsedSec: number,
  isPriority: boolean
): void {
  const B = BULLETIN_EFFECT_STYLE;
  const rightCenter = plaqueX + plaqueW - COUNTER_BULLETIN_HEART_AREA_W * 0.5 - 2;
  ctx.save();

  // Gentle breathing heart right-aligned on the card
  const heartPulse = 1 + Math.max(0, Math.sin(elapsedSec * 3.4)) * (isPriority ? 0.22 : 0.1);
  ctx.save();
  ctx.translate(rightCenter + 8, midY - (isPriority ? 0 : 4.5));
  ctx.scale(heartPulse, heartPulse);
  ctx.beginPath();
  traceHeart(ctx, 0, 0, isPriority ? 10.5 : 8.5);
  ctx.fillStyle = isPriority ? B.PRIORITY_SPARKLE : heartColor;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();

  if (isPriority) {
    // Twinkling gold sparkles around the plaque corners for VIP unlock announcement
    const glint = 0.55 + 0.45 * Math.sin(elapsedSec * 8.5);
    ctx.globalAlpha *= glint;
    ctx.fillStyle = B.PRIORITY_SPARKLE;
    ctx.beginPath();
    traceSparkle(ctx, rightCenter - 10, midY - 6, 4.2);
    ctx.fill();
    ctx.beginPath();
    traceSparkle(ctx, plaqueX + 10, midY - 12, 3.6);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Slide pager capsule-dots (`● ○ ○`) showing the current slide cleanly
  const totalDotsW =
    (totalSlides - 1) * (B.DOT_RADIUS * 2 + B.DOT_GAP) + B.ACTIVE_PILL_W;
  let cursorX = rightCenter + 6 - totalDotsW * 0.5;
  const dotY = midY + 7.5;
  for (let i = 0; i < totalSlides; i += 1) {
    const isActive = i === activeIdx;
    const w = isActive ? B.ACTIVE_PILL_W : B.DOT_RADIUS * 2;
    const h = B.DOT_RADIUS * 2;
    roundedRectPath(ctx, cursorX, dotY - h * 0.5, w, h, h * 0.5);
    ctx.fillStyle = isActive ? dotActiveColor : 'rgba(59, 40, 32, 0.16)';
    ctx.fill();
    cursorX += w + B.DOT_GAP;
  }

  ctx.restore();
}

/**
 * "📢 BẢNG TIN" plaque on the counter rail: cached plaque shell per theme/language + clipped 2-line bilingual
 * text supporting smooth diagonal slide+shine transitions, slide pager dots, and progress rail.
 */
function drawCounterBulletin(
  ctx: CanvasRenderingContext2D,
  language: Language,
  ordersPaused: boolean,
  elapsedSec: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID),
  activeMenuCategory: DrinkCategoryId = DRINK_CATEGORIES[0].id,
  activeBulletinPair: BulletinPair | null = null
): void {
  const plaqueW = resolveCounterBulletinWidth(ctx, language);
  const plaqueX = Math.round(WIDTH * 0.5 - plaqueW * 0.5);
  const plaqueH = COUNTER_BULLETIN_PLAQUE_H;
  const plaqueY = Math.round(COUNTER_BULLETIN_TRIM_Y + COUNTER_BULLETIN_CENTER_OFFSET_Y - plaqueH * 0.5);

  const isPriority = Boolean(!ordersPaused && activeBulletinPair);
  if (isPriority) {
    // Subtle golden outer aura when a high-priority unlock banner is playing
    ctx.save();
    roundedRectPath(ctx, plaqueX - 3, plaqueY - 3, plaqueW + 6, plaqueH + 6, BULLETIN_EFFECT_STYLE.RADIUS + 2);
    ctx.fillStyle = BULLETIN_EFFECT_STYLE.PRIORITY_GLOW;
    ctx.fill();
    ctx.restore();
  }

  const shellCanvas = resolveCounterBulletinShellCache(language, ordersPaused, theme, plaqueW);
  if (shellCanvas) {
    ctx.drawImage(shellCanvas, 0, COUNTER_BULLETIN_BAND_TOP);
  } else {
    drawCounterBulletinShell(ctx, language, ordersPaused, plaqueW, theme);
  }

  const elapsedMs = elapsedSec * 1000;
  const defaultSlides = getDefaultBulletinSlides(activeMenuCategory);
  let pair: BulletinPair;
  let slideKey: string;
  let activeIdx = 0;
  let cycleRatio = 1;
  if (ordersPaused) {
    pair = COUNTER_BULLETIN_PAUSED_PAIR;
    slideKey = `paused_${language}`;
  } else if (activeBulletinPair) {
    pair = activeBulletinPair;
    slideKey = `priority_${language}_${pair.vi}_${pair.en}`;
  } else {
    activeIdx = Math.floor(elapsedMs / COUNTER_BULLETIN_TIMING.ROTATE_MS) % defaultSlides.length;
    const localCycleMs = elapsedMs % COUNTER_BULLETIN_TIMING.ROTATE_MS;
    cycleRatio = 1 - localCycleMs / COUNTER_BULLETIN_TIMING.ROTATE_MS;
    pair = defaultSlides[activeIdx];
    slideKey = `default_${language}_${activeMenuCategory}_${activeIdx}`;
  }

  const { mainText, subText } = resolveBulletinTextLines(pair, language);
  const midY = plaqueY + plaqueH * 0.5 - 1;
  const textX = plaqueX + COUNTER_BULLETIN_PAD_X + COUNTER_GUIDE_BADGE_W + COUNTER_BULLETIN_TEXT_GAP;
  const availableTextW =
    plaqueW -
    COUNTER_BULLETIN_PAD_X * 2 -
    COUNTER_GUIDE_BADGE_W -
    COUNTER_BULLETIN_TEXT_GAP -
    COUNTER_BULLETIN_HEART_AREA_W;

  if (
    bulletinTransition.currKey !== slideKey ||
    bulletinTransition.currMainRaw !== mainText ||
    bulletinTransition.currSubRaw !== subText ||
    bulletinTransition.lastWidth !== availableTextW
  ) {
    const isInitial = bulletinTransition.currKey === '';
    if (!isInitial) {
      bulletinTransition.prevMainFit = bulletinTransition.currMainFit;
      bulletinTransition.prevSubFit = bulletinTransition.currSubFit;
      bulletinTransition.transitionStartMs = elapsedMs;
    } else {
      bulletinTransition.prevMainFit = '';
      bulletinTransition.prevSubFit = '';
      bulletinTransition.transitionStartMs = -COUNTER_BULLETIN_TIMING.TRANSITION_MS;
    }
    bulletinTransition.currKey = slideKey;
    bulletinTransition.currMainRaw = mainText;
    bulletinTransition.currSubRaw = subText;
    bulletinTransition.lastWidth = availableTextW;
    ctx.save();
    bulletinTransition.currMainFit = fitBulletinLine(
      ctx,
      mainText,
      COUNTER_GUIDE_TEXT_FONT,
      availableTextW
    );
    bulletinTransition.currSubFit = fitBulletinLine(
      ctx,
      subText,
      COUNTER_GUIDE_SUBTEXT_FONT,
      availableTextW
    );
    ctx.restore();
  }

  const rawProgress =
    (elapsedMs - bulletinTransition.transitionStartMs) / COUNTER_BULLETIN_TIMING.TRANSITION_MS;
  const clamped = clamp01(rawProgress);
  const easedOut = 1 - Math.pow(1 - clamped, 3);
  const easedIn = easeOutBackBulletin(clamped);
  const mainColor = ordersPaused ? COUNTER_GUIDE_PAUSED.text : COUNTER_BULLETIN_MAIN_TEXT;

  ctx.save();
  ctx.beginPath();
  ctx.rect(textX - 2, plaqueY + 3, availableTextW + 4, plaqueH - 7);
  ctx.clip();

  if (clamped < 1 && bulletinTransition.prevMainFit) {
    drawBulletinTextLines(
      ctx,
      bulletinTransition.prevMainFit,
      bulletinTransition.prevSubFit,
      textX,
      midY,
      mainColor,
      1 - easedOut,
      -COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_X_PX * easedOut,
      -COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_PX * easedOut
    );
    drawBulletinTextLines(
      ctx,
      bulletinTransition.currMainFit,
      bulletinTransition.currSubFit,
      textX,
      midY,
      mainColor,
      easedOut,
      COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_X_PX * (1 - easedIn),
      COUNTER_BULLETIN_TIMING.SLIDE_OFFSET_PX * (1 - easedIn)
    );
  } else {
    drawBulletinTextLines(
      ctx,
      bulletinTransition.currMainFit,
      bulletinTransition.currSubFit,
      textX,
      midY,
      mainColor,
      1,
      0,
      0
    );
  }
  ctx.restore();

  // Diagonal glossy shine beam across plaque on each slice transition
  if (clamped < 1) {
    drawBulletinShineSweep(ctx, plaqueX, plaqueY, plaqueW, plaqueH, clamped);
  }

  // Live slide dots + beating heart/priority sparkles + bottom progress rail
  const activeBadgeColor = ordersPaused ? COUNTER_GUIDE_PAUSED.badgeBottom : theme.palette.bulletinBadgeBottom;
  const activeHeartColor = ordersPaused ? COUNTER_GUIDE_PAUSED.heart : theme.palette.bulletinHeart;
  if (!ordersPaused) {
    drawBulletinProgressRail(
      ctx,
      plaqueX,
      plaqueY,
      plaqueW,
      plaqueH,
      isPriority ? 1 - clamped : cycleRatio,
      isPriority ? BULLETIN_EFFECT_STYLE.PRIORITY_SPARKLE : activeBadgeColor
    );
    drawBulletinRightIndicators(
      ctx,
      plaqueX,
      plaqueW,
      midY + 1,
      defaultSlides.length,
      activeIdx,
      activeBadgeColor,
      activeHeartColor,
      elapsedSec,
      isPriority
    );
  }
}

function createCounterBulletinBand(): { canvas: HTMLCanvasElement; bandCtx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = COUNTER_BULLETIN_BAND_H;
  const bandCtx = canvas.getContext('2d');
  if (!bandCtx) return null;
  bandCtx.translate(0, -COUNTER_BULLETIN_BAND_TOP);
  return { canvas, bandCtx };
}

function resolveCounterBulletinShellCache(
  language: Language,
  ordersPaused: boolean,
  theme: DrinkBarThemeConfig,
  plaqueW: number
): HTMLCanvasElement | null {
  const cacheKey = `${language}_${theme.id}_${ordersPaused ? 'P' : 'O'}`;
  const cached = counterBulletinShellCache[cacheKey];
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const band = createCounterBulletinBand();
  if (!band) return null;
  drawCounterBulletinShell(band.bandCtx, language, ordersPaused, plaqueW, theme);
  counterBulletinShellCache[cacheKey] = band.canvas;
  return band.canvas;
}

const COUNTER_BULLETIN_PAD_X = 9;
const COUNTER_BULLETIN_TEXT_GAP = 14;
const COUNTER_BULLETIN_HEART_AREA_W = 46;

/** Fixed plaque width per language computed across all default slides so rotating tabs/slides never jump. */
function resolveCounterBulletinWidth(ctx: CanvasRenderingContext2D, language: Language): number {
  const cachedWidth = counterBulletinWidthByLang[language];
  if (cachedWidth !== undefined) return cachedWidth;

  const samplePairs: BulletinPair[] = [COUNTER_BULLETIN_PAUSED_PAIR];
  for (const cat of DRINK_CATEGORIES) {
    for (const slide of getDefaultBulletinSlides(cat.id)) {
      samplePairs.push(slide);
    }
  }

  ctx.save();
  let maxTextW = 0;
  for (const pair of samplePairs) {
    const lines = resolveBulletinTextLines(pair, language);
    ctx.font = COUNTER_GUIDE_TEXT_FONT;
    maxTextW = Math.max(maxTextW, ctx.measureText(lines.mainText).width);
    ctx.font = COUNTER_GUIDE_SUBTEXT_FONT;
    maxTextW = Math.max(maxTextW, ctx.measureText(lines.subText).width);
  }
  ctx.restore();

  const resolvedW = Math.min(
    WIDTH - BULLETIN_EFFECT_STYLE.SIDE_CLEARANCE,
    Math.max(
      BULLETIN_EFFECT_STYLE.MIN_PLAQUE_W,
      Math.ceil(
        COUNTER_BULLETIN_PAD_X * 2 +
          COUNTER_GUIDE_BADGE_W +
          COUNTER_BULLETIN_TEXT_GAP +
          maxTextW +
          COUNTER_BULLETIN_HEART_AREA_W
      )
    )
  );
  counterBulletinWidthByLang[language] = resolvedW;
  return resolvedW;
}

function drawCounterBulletinShell(
  ctx: CanvasRenderingContext2D,
  language: Language,
  ordersPaused: boolean,
  plaqueW: number,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const palette: CounterGuidePalette = ordersPaused
    ? COUNTER_GUIDE_PAUSED
    : {
        ...COUNTER_GUIDE_OPEN,
        dotBorder: theme.palette.bulletinDotBorder,
        badgeTop: theme.palette.bulletinBadgeTop,
        badgeBottom: theme.palette.bulletinBadgeBottom,
        badgeText: theme.palette.bulletinBadgeText,
        bow: theme.palette.bulletinBow,
        heart: theme.palette.bulletinHeart,
      };
  const plaqueH = COUNTER_BULLETIN_PLAQUE_H;
  const plaqueX = Math.round(WIDTH * 0.5 - plaqueW * 0.5);
  const plaqueY = Math.round(COUNTER_BULLETIN_TRIM_Y + COUNTER_BULLETIN_CENTER_OFFSET_Y - plaqueH * 0.5);
  const radius = BULLETIN_EFFECT_STYLE.RADIUS;
  const midY = plaqueY + plaqueH * 0.5;

  ctx.save();
  // Soft layered cartoon drop shadow
  roundedRectPath(ctx, plaqueX, plaqueY + 3, plaqueW, plaqueH, radius);
  ctx.fillStyle = 'rgba(59, 40, 32, 0.22)';
  ctx.fill();

  // Warm gradient plaque body
  const plaqueGrad = ctx.createLinearGradient(0, plaqueY, 0, plaqueY + plaqueH);
  plaqueGrad.addColorStop(0, palette.plaqueFill);
  plaqueGrad.addColorStop(
    1,
    ordersPaused ? BULLETIN_EFFECT_STYLE.PAUSED_PLAQUE_BOTTOM : BULLETIN_EFFECT_STYLE.OPEN_PLAQUE_BOTTOM
  );
  roundedRectPath(ctx, plaqueX, plaqueY, plaqueW, plaqueH, radius);
  ctx.fillStyle = plaqueGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Crisp inner glossy top highlight rim
  roundedRectPath(ctx, plaqueX + 10, plaqueY + 2.5, plaqueW - 20, 4.5, 2.2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fill();

  // Subtle dotted stitch border inside the rim
  ctx.save();
  ctx.setLineDash([1.6, 3.6]);
  ctx.lineCap = 'round';
  roundedRectPath(ctx, plaqueX + 3.5, plaqueY + 3.5, plaqueW - 7, plaqueH - 7, radius - 3.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.dotBorder;
  ctx.stroke();
  ctx.restore();

  // Candy-pink pill badge ("📢 BẢNG TIN" / paused label)
  const badgeX = plaqueX + COUNTER_BULLETIN_PAD_X;
  const badgeY = midY - COUNTER_GUIDE_BADGE_H * 0.5;
  const badgeGrad = ctx.createLinearGradient(0, badgeY, 0, badgeY + COUNTER_GUIDE_BADGE_H);
  badgeGrad.addColorStop(0, palette.badgeTop);
  badgeGrad.addColorStop(1, palette.badgeBottom);
  roundedRectPath(ctx, badgeX, badgeY, COUNTER_GUIDE_BADGE_W, COUNTER_GUIDE_BADGE_H, COUNTER_GUIDE_BADGE_H * 0.5);
  ctx.fillStyle = badgeGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  roundedRectPath(ctx, badgeX + 6, badgeY + 2.5, COUNTER_GUIDE_BADGE_W - 12, 4.5, 2.2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fill();

  ctx.font = COUNTER_GUIDE_BADGE_FONT;
  ctx.fillStyle = palette.badgeText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    ordersPaused ? getMessages(language).counterOrderPausedBadge : COUNTER_BULLETIN_LABEL[language],
    badgeX + COUNTER_GUIDE_BADGE_W * 0.5,
    midY + 0.6
  );

  // Delicate vertical divider between badge and rotating news column
  const dividerX = badgeX + COUNTER_GUIDE_BADGE_W + 6.5;
  ctx.beginPath();
  ctx.moveTo(dividerX, plaqueY + 9);
  ctx.lineTo(dividerX, plaqueY + plaqueH - 10);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.dotBorder;
  ctx.stroke();

  // Ribbon bows tying both ends cleanly to the rail
  drawRibbonBow(ctx, plaqueX - 2, midY, palette.bow);
  drawRibbonBow(ctx, plaqueX + plaqueW + 2, midY, palette.bow);
  ctx.restore();
}

const { LOBBY_MAT_TOP_Y } = STAGE_METRICS;
const LOBBY_MAT_X = 16;
const LOBBY_MAT_BOTTOM_MARGIN = 12;
const LOBBY_MAT_W = WIDTH - LOBBY_MAT_X * 2;
const LOBBY_MAT_H = HEIGHT - LOBBY_MAT_BOTTOM_MARGIN - LOBBY_MAT_TOP_Y;
const LOBBY_MAT_RADIUS = 26;
const LOBBY_GINGHAM_STEP = 22;
const LOBBY_LACE_STEP = 16;
/** Lane centres for the paw-print trails (left / right waiting lanes). */
const CUSTOMER_LANE_CENTERS: readonly number[] = [168, 552];
const PAW_TRAIL_STEPS = 6;
const PAW_TRAIL_STEP_Y = 34;

/** Cat paw print (pad + three toes), pointing up toward the counter. */
function tracePawPrint(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.moveTo(cx + size * 0.62, cy + size * 0.2);
  ctx.ellipse(cx, cy + size * 0.2, size * 0.62, size * 0.48, 0, 0, Math.PI * 2);
  for (const [dx, dy] of [[-0.62, -0.5], [0, -0.78], [0.62, -0.5]] as const) {
    const tx = cx + dx * size;
    const ty = cy + dy * size;
    ctx.moveTo(tx + size * 0.24, ty);
    ctx.arc(tx, ty, size * 0.24, 0, Math.PI * 2);
  }
}

/**
 * Full-height pastel picnic-gingham lobby mat with lace trim, white stitching and tiny hearts / sparkles.
 * Extends down to the bottom edge of the stage while EmptyLobbyCard stays above the TikTok chat zone.
 */
function drawCustomerFloorMat(
  ctx: CanvasRenderingContext2D,
  hasQueuedGuests = true,
  theme: DrinkBarThemeConfig = getDrinkBarTheme(DEFAULT_DRINK_BAR_THEME_ID)
): void {
  const { palette } = theme;
  ctx.save();

  // Soft warm floor shadow cast beneath the bar kickplate
  const floorShadow = ctx.createLinearGradient(0, COUNTER_END_Y, 0, COUNTER_END_Y + 28);
  floorShadow.addColorStop(0, 'rgba(59, 40, 32, 0.16)');
  floorShadow.addColorStop(1, 'rgba(59, 40, 32, 0)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, COUNTER_END_Y + 1, WIDTH, 28);

  const matX = LOBBY_MAT_X;
  const matY = LOBBY_MAT_TOP_Y;
  const matW = LOBBY_MAT_W;
  const matH = LOBBY_MAT_H;

  // Ground drop shadow
  roundedRectPath(ctx, matX + 2, matY + 4, matW, matH, LOBBY_MAT_RADIUS);
  ctx.fillStyle = 'rgba(181, 115, 120, 0.16)';
  ctx.fill();

  // Warm rug base (pastel rose default / warm snow cream Noel)
  const matGrad = ctx.createLinearGradient(0, matY, 0, matY + matH);
  matGrad.addColorStop(0, palette.matTop);
  matGrad.addColorStop(1, palette.matBottom);
  roundedRectPath(ctx, matX, matY, matW, matH, LOBBY_MAT_RADIUS);
  ctx.fillStyle = matGrad;
  ctx.fill();

  // Woven gingham / Christmas tartan stripes (separate vertical & horizontal stripe tints)
  ctx.save();
  roundedRectPath(ctx, matX, matY, matW, matH, LOBBY_MAT_RADIUS);
  ctx.clip();
  ctx.fillStyle = palette.matStripeV;
  for (let x = matX + 6; x < matX + matW; x += LOBBY_GINGHAM_STEP * 2) {
    ctx.fillRect(x, matY, LOBBY_GINGHAM_STEP, matH);
  }
  ctx.fillStyle = palette.matStripeH;
  for (let y = matY + 8; y < matY + matH; y += LOBBY_GINGHAM_STEP * 2) {
    ctx.fillRect(matX, y, matW, LOBBY_GINGHAM_STEP);
  }
  ctx.restore();

  // Rim
  roundedRectPath(ctx, matX, matY, matW, matH, LOBBY_MAT_RADIUS);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = palette.matRim;
  ctx.stroke();

  // White lace scallops hanging just inside the top edge
  ctx.beginPath();
  const laceY = matY + 1.5;
  const laceStart = matX + LOBBY_MAT_RADIUS - 6;
  const laceEnd = matX + matW - LOBBY_MAT_RADIUS + 6;
  for (let x = laceStart; x + LOBBY_LACE_STEP <= laceEnd; x += LOBBY_LACE_STEP) {
    ctx.moveTo(x, laceY);
    ctx.arc(x + LOBBY_LACE_STEP * 0.5, laceY, LOBBY_LACE_STEP * 0.5, Math.PI, 0, true);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = palette.matLaceStroke;
  ctx.stroke();

  // White running stitch
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineCap = 'round';
  roundedRectPath(ctx, matX + 9, matY + 13, matW - 18, matH - 21, LOBBY_MAT_RADIUS - 9);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.stroke();
  ctx.restore();

  // Corner charms: themed hearts bottom, butter-yellow sparkles top
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  traceHeart(ctx, matX + 26, matY + matH - 20, 11);
  traceHeart(ctx, matX + matW - 26, matY + matH - 20, 11);
  ctx.fillStyle = palette.matCharmBottom;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  traceSparkle(ctx, matX + 30, matY + 26, 6.5);
  traceSparkle(ctx, matX + matW - 30, matY + 26, 6.5);
  ctx.fillStyle = '#FCE397';
  ctx.fill();
  ctx.stroke();

  // Paw-print trails walking up each waiting lane toward the counter (only with guests)
  if (hasQueuedGuests) {
    ctx.beginPath();
    for (const laneX of CUSTOMER_LANE_CENTERS) {
      for (let i = 0; i < PAW_TRAIL_STEPS; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        tracePawPrint(ctx, laneX + side * 10, matY + matH - 28 - i * PAW_TRAIL_STEP_Y, 6.5);
      }
    }
    ctx.fillStyle = palette.matPawTint;
    ctx.fill();
  }

  ctx.restore();
}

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

function drawCounterJuicerMachine(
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

function drawBackCornerFridge(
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

function drawCounterBrownSugarBottle(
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
