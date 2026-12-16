import { SHAKER_MACHINE_MOTION, STAGE_METRICS } from '@shared/config';
import type { CreamIngredientId, SyrupSlot } from '@shared/ingredients';
import { DEFAULT_DRINK_BAR_THEME_ID, type DrinkBarThemeId } from '@shared/themes';
import { DRINK_CATEGORIES, type BrewPhaseAction } from '@shared/recipes';
import type { DanceStyle, DrinkCategoryId, Language, RecipeId, ToppingId, VipLeaderEntry } from '@shared/types';
import type { BulletinPair } from '@shared/bulletin';
import type { FrogMascotTestMode } from '@shared/frogMascot';
import type { FrogCheerFrame, FrogCupidHitFrame } from '../frogMascotState';
import type { RoyalOwnerSkinTier } from '../themeDecorRegistry';

export const WIDTH = STAGE_METRICS.WIDTH;
export const HEIGHT = STAGE_METRICS.HEIGHT;
export const COUNTER_TOP_Y = STAGE_METRICS.COUNTER_TOP_Y;
export const COUNTER_END_Y = STAGE_METRICS.COUNTER_END_Y;
export const COUNTER_SURFACE_HEIGHT = 48;
export const COUNTER_GUIDE_RAIL_OFFSET_Y = 21;
export const OUTLINE_THICK = 3.0;
export const OUTLINE_MEDIUM = 2.5;

export const TEA_URN_LAYOUT = {
  START_X: 162,
  Y: 326,
  WIDTH: 39,
  HEIGHT: 72,
  GAP: 3,
} as const;

export function teaUrnX(index: number): number {
  return TEA_URN_LAYOUT.START_X + index * (TEA_URN_LAYOUT.WIDTH + TEA_URN_LAYOUT.GAP);
}

export function teaUrnSpigotX(index: number): number {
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

export const FRIDGE_WIDTH = 106;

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
export const SHAKER_MACHINE_X = 12;
export const SHAKER_MACHINE_BASE_Y = COUNTER_TOP_Y + 14;
export const SHAKER_MACHINE_LEFT_COL_X = SHAKER_MACHINE_X + 24;
export const SHAKER_MACHINE_LEFT_LIQUID = '#D89E68';
/** Top clamp bracket height (shaker-local) while the shaker is open for filling. */
export const SHAKER_OPEN_CLAMP_Y = -44;

export const ESPRESSO_MACHINE_X = 554;
export const ESPRESSO_MACHINE_W = 82;
export const ESPRESSO_MACHINE_H = 98;
export const ESPRESSO_MACHINE_TOP_Y = COUNTER_TOP_Y + 16 - ESPRESSO_MACHINE_H;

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

export const IDLE_EQUIPMENT_STATE: BarEquipmentState = {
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

export function resolveNormalizedLookDelta(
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

export const sceneCacheRuntime = {
  restingBackdropCanvas: null as HTMLCanvasElement | null,
  staticWallCanvas: null as HTMLCanvasElement | null,
  backdropThemeId: null as DrinkBarThemeId | null,
  backdropWindowKey: '',
  counterStructureByLang: {} as Partial<Record<Language, HTMLCanvasElement>>,
  counterThemeId: null as DrinkBarThemeId | null,
  restingCounterPropsCanvas: null as HTMLCanvasElement | null,
  counterPropsThemeId: null as DrinkBarThemeId | null,
  floorMatCanvas: null as HTMLCanvasElement | null,
  floorMatThemeId: null as DrinkBarThemeId | null,
  floorMatHasGuests: null as boolean | null,
  floorMatExtended: null as boolean | null,
};

export function createOffscreenLayer(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = WIDTH;
  c.height = HEIGHT;
  return c;
}

