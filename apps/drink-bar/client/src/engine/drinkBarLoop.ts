import { getMessages } from '@shared/i18n';
import type { RoyalOwnerSkinTier } from './themeDecorRegistry';
import {
  drawPowerFlickerStageOverlay,
  resolveStageMascotGaze,
} from './bartenderExtraAnimations';
import { startBackgroundTicker, type BackgroundTickerHandle } from '@shared/backgroundTicker';
import {
  FROG_MASCOT,
  GAMEPLAY_LIMITS,
  LANG_LA_DANCE,
  resolveHonoraryOwnerTier,
  STAGE_METRICS,
} from '@shared/config';
import { DEFAULT_DRINK_BAR_THEME_ID, getDrinkBarTheme } from '@shared/themes';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import { sharedSoundEngine } from '@shared/soundEngine';
import { getUserBatchCupsCount, normalizeUserId, resolveEffectiveThemeId } from '@shared/queue';
import { consumePendingBirdChirp, getWindowNatureAudioState } from './drawThemeDecor';
import {
  DRINK_CATEGORIES,
  drinkUsesShaker,
  getBrewStep,
  isHotDrinkOrder,
  isJuiceJuicingSubstep,
  isJuiceShakenRecipe,
  JUICE_SHAKER_LOAD_PROGRESS,
  RECIPE_MAP,
  resolveShakerLoadBeat,
  type BrewPhaseAction,
} from '@shared/recipes';
import type {
  ActiveDrink,
  DanceStyle,
  DrinkBarLiveState,
  HonoraryOwner,
  IdleBaristaPhase,
  RecipePipelineType,
  SfxKind,
  ToppingId,
} from '@shared/types';
import { drinkBarAudio } from '../services/audioManager';
import {
  dispatchIdleVirtualOrder,
  hasLiveExternalStagePeer,
} from '../services/coreReceiver';
import { drinkBarTts } from '../services/ttsEngine';
import { useDrinkBarStore } from '../store/drinkBarStore';
import { isGiftAlertOnScreen } from '../store/giftOverlayStore';
import { IdleAutoOrderDirector, type IdleAutoOrderContext } from './idleAutoOrder';
import { IDLE_DIRECTOR_RULES } from '@shared/config';
import { isFlanFetching, resolveFlanFetchT } from '@shared/toppings';
import { getRecipeCreamSpec } from '@shared/ingredients';
import {
  clamp01,
  computeLiquidFillSnapshot,
  CREAM_FRIDGE_LEAVE_PROGRESS,
  CREAM_FRIDGE_TAKE_PROGRESS,
  CREAM_POUR_END_PROGRESS,
  CUP_BOTTOM_Y,
  CUP_HEIGHT,
  LID_PICKUP_END_PROGRESS,
  LID_SNAP_MOMENT_PROGRESS,
  resolveActiveCupPourPhysics,
  resolveCreamApplyEndProgress,
  resolveCreamBeat,
  resolveMainPourEndProgress,
  isMilkFirstCoffeeGrabSubstep,
  TOP_TOPPING_LAND_PROGRESS,
  STRAW_INSERT_START_PROGRESS,
} from './brewEffects';
import {
  drawBarBackdrop,
  drawBarCounter,
  drawVipLeaderboard,
  resolveCurrentWeatherKind,
  type BarEquipmentState,
  MANEKI_NEKO_ANCHOR,
} from './drawBarScene';
import { resolveCatCupidHitT, triggerCatCupidHit, triggerGuestCupidHit, updateCupidAim } from './cupidTargets';
import {
  BARISTA_CENTER_X,
  BARISTA_DOZE_NOSE_Y,
  BARISTA_HEAD_Y,
  drawBartenderBody,
  drawBartenderForegroundArmsAndSpeech,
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
  isTopToppingScoopSubstep,
  isFlanTripCupTaken,
  isFlanTripDoorOpen,
  resolveBottomScoopState,
  resolveFlanFetchStandX,
  resolveTopScoopBeat,
  isMatchaGrabSubstep,
  isMatchaReturnSubstep,
  isMatchaScoopSubstep,
  isMatchaShelfSubstep,
  isShakerDetachedSubstep,
  isShakerLidOffSubstep,
  isShakerLiftSubstep,
  isShakerMachineRunning,
  isSugarButtonSubstep,
  resetDanceJointTransition,
  resolveShakerMachineFillRatio,
  resolveTargetBaristaX,
  setBaristaOwnerOutfit,
  setBaristaPartyOutfit,
  setBaristaTheme,
  setDanceShoutTexts,
  stepDanceKinematics,
  WAKE_UP_DURATION_MS,
  type DanceMotion,
} from './drawBartender';
import { BaristaExpressionDirector, createBaristaFxFrame } from './baristaExpression';
import { drawBarDrinkCups } from './drawDrinkCup';
import { IdleDirector } from './idleDirector';
import {
  getActiveFrogMascotTest,
  isFrogMascotEnabled,
  resolveFrogCheer,
  resolveFrogCupidHit,
  triggerFrogCupidHit,
  type FrogDanceInput,
} from './frogMascotState';
import { DanceSfxDirector } from './danceSfxDirector';
import {
  DANCE_BEATS_PER_COUNT,
  DANCE_CATALOG_MAP,
  DANCE_CUES,
  getDanceRoutineMs,
  isBeatInRanges,
} from '@shared/danceCatalog';
import { drinkParticles, type CupStationId } from './particlePool';
import {
  drawGiftArrivalFlash,
  drawGiftSpectacleBackdrop,
  drawGiftSpectacleConfetti,
  isPartySpectacleActive,
  resolveGiftShakeOffset,
} from './drawGiftSpectacle';
import { drawGiftIconRain } from './giftIconRain';
import { getPoseTunerState } from './poseTunerRuntime';

/** The 1000-heart like dance gets pastel party lights on the wall. */
const SOFT_LIKE_DANCE_STYLE = 'heart_sway' as const;
/** Cupid routine key = dance start (ms) * stride + routine index: a number, so no per-frame strings. */
const CUPID_ROUTINE_KEY_STRIDE = 64;

function resolveActiveOwnerTier(
  owner: HonoraryOwner | null | undefined,
  nowEpoch: number
): RoyalOwnerSkinTier {
  if (!owner || nowEpoch >= owner.until) return 'NONE';
  return owner.tier ?? resolveHonoraryOwnerTier(owner.coins ?? 0);
}

const PIPELINE_STEP2_PREP_SFX_MAP: Record<RecipePipelineType, SfxKind> = {
  matcha: 'chasen',
  milktea_boba: 'shaker',
  fruit_tea: 'shaker',
  coffee: 'whip_froth',
  cacao: 'whip_froth',
  soda: 'whip_froth',
  juice_smoothie: 'juicer',
};

function resolvePhaseSfx(drink: ActiveDrink, action: BrewPhaseAction): SfxKind | null {
  if (
    isCupPickupSubstep(drink) ||
    isLidPickupSubstep(drink) ||
    isShakerLiftSubstep(drink) ||
    isMatchaGrabSubstep(drink) ||
    isMatchaReturnSubstep(drink) ||
    isCacaoGrabSubstep(drink) ||
    isCacaoReturnSubstep(drink) ||
    isFridgeGrabSubstep(drink)
  ) {
    return 'cup_place';
  }
  if (isSugarButtonSubstep(drink)) {
    return 'sugar_click';
  }
  if (isMatchaScoopSubstep(drink) || isCacaoScoopSubstep(drink)) {
    return 'matcha_scoop';
  }
  if (isBobaScoopSubstep(drink) || isTopToppingScoopSubstep(drink)) {
    return 'topping';
  }
  if (isFlanFetching(drink)) {
    return 'cup_place';
  }
  if (isBrownSugarCoatSubstep(drink)) {
    return 'pour';
  }
  const creamBeat = resolveCreamBeat(drink.recipeId, drink.progress);
  if (creamBeat === 'fetch') return null;
  if (creamBeat === 'apply') {
    const creamStyle = getRecipeCreamSpec(drink.recipeId)?.style;
    if (creamStyle === 'scoop') return 'matcha_scoop';
    return creamStyle === 'swirl' ? 'topping' : 'pour';
  }
  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  switch (action) {
    case 'dispense':
      if (pipeline === 'coffee') return 'cafe_drip';
      if (pipeline === 'juice_smoothie') return 'juicer';
      if (pipeline === 'soda') return 'soda_fizz';
      return 'pour';
    case 'tool_prep': {
      // Shaken juices press the juicer first (20..31%), then pour/ice/lid/start & shake in the shaker
      if (isJuiceJuicingSubstep(drink)) return 'juicer';
      // Loading the shaker: jug pour, ice, then lid and start-button clicks; then the machine
      const shakerBeat = resolveShakerLoadBeat(drink);
      if (shakerBeat === 'pour') return 'pour';
      if (shakerBeat === 'ice') return drink.iceLevel === 'NONE' ? null : 'ice_clink';
      if (shakerBeat) return 'cup_place';
      // Any drink made in the shaker machine (incl. coconut coffee, fruit tea, fresh juice) sounds like the shaker
      if (drinkUsesShaker(drink)) return 'shaker';
      if (pipeline === 'fruit_tea') return 'whip_froth';
      return PIPELINE_STEP2_PREP_SFX_MAP[pipeline];
    }
    case 'add_ice':
      return drink.iceLevel === 'NONE' ? null : 'ice_clink';
    case 'pour_mix':
      if (isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress)) return 'cup_place';
      if ((recipe.hasFruitGarnish || pipeline === 'juice_smoothie') && drink.progress >= 78) {
        return 'topping';
      }
      return pipeline === 'soda' ? 'soda_fizz' : 'pour';
    case 'topping':
      return 'topping';
    case 'seal':
      if (drink.progress >= STRAW_INSERT_START_PROGRESS) {
        return isHotDrinkOrder(drink) ? null : 'straw_insert';
      }
      if (drink.progress >= LID_SNAP_MOMENT_PROGRESS) {
        return 'lid_snap';
      }
      return drink.progress >= LID_PICKUP_END_PROGRESS ? 'cup_place' : null;
  }
}

/** No looping pour sound while fetching cream, scooping it or piping it (only pitcher/bottle pours sound like pouring). */
function isSilentCreamBeat(drink: ActiveDrink): boolean {
  const beat = resolveCreamBeat(drink.recipeId, drink.progress);
  if (beat === 'fetch') return true;
  return beat === 'apply' && getRecipeCreamSpec(drink.recipeId)?.style !== 'pour';
}

function resolveSubstepKey(drink: ActiveDrink, stepNumber: number): string {
  if (isCupPickupSubstep(drink)) return `${drink.orderId}:cup_pickup`;
  if (isMatchaGrabSubstep(drink)) return `${drink.orderId}:matcha_grab`;
  if (isMatchaScoopSubstep(drink)) return `${drink.orderId}:matcha_scoop`;
  if (isMatchaReturnSubstep(drink)) return `${drink.orderId}:matcha_return`;
  if (isCacaoGrabSubstep(drink)) return `${drink.orderId}:cacao_grab`;
  if (isCacaoScoopSubstep(drink)) return `${drink.orderId}:cacao_scoop`;
  if (isCacaoReturnSubstep(drink)) return `${drink.orderId}:cacao_return`;
  if (isFridgeGrabSubstep(drink)) return `${drink.orderId}:fridge_grab`;
  if (isSugarButtonSubstep(drink)) return `${drink.orderId}:sugar_press`;
  if (isBobaScoopSubstep(drink)) return `${drink.orderId}:boba_scoop`;
  if (isBrownSugarCoatSubstep(drink)) return `${drink.orderId}:brown_sugar_coat`;
  if (isShakerLiftSubstep(drink)) return `${drink.orderId}:shaker_lift`;
  if (isJuiceJuicingSubstep(drink)) return `${drink.orderId}:juicer_extract`;
  const shakerBeat = resolveShakerLoadBeat(drink);
  if (shakerBeat) return `${drink.orderId}:shaker_${shakerBeat}`;
  const creamBeat = resolveCreamBeat(drink.recipeId, drink.progress);
  if (creamBeat) return `${drink.orderId}:cream_${creamBeat}`;
  const recipe = RECIPE_MAP[drink.recipeId];
  if (
    getBrewStep(drink.progress, drink.recipeId).action === 'pour_mix' &&
    (recipe.hasFruitGarnish || recipe.recipeType === 'juice_smoothie') &&
    drink.progress >= 78
  ) {
    return `${drink.orderId}:fruit_garnish`;
  }
  if (isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress)) return `${drink.orderId}:coffee_grab`;
  if (isFlanFetching(drink)) return `${drink.orderId}:flan_fetch`;
  if (isTopToppingScoopSubstep(drink)) return `${drink.orderId}:top_topping_scoop`;
  if (isLidPickupSubstep(drink)) return `${drink.orderId}:lid_pickup`;
  if (
    drink.progress >= LID_PICKUP_END_PROGRESS &&
    drink.progress < LID_SNAP_MOMENT_PROGRESS
  ) {
    return `${drink.orderId}:lid_press`;
  }
  if (
    drink.progress >= LID_SNAP_MOMENT_PROGRESS &&
    drink.progress < STRAW_INSERT_START_PROGRESS
  ) {
    return `${drink.orderId}:lid_snap`;
  }
  if (!isHotDrinkOrder(drink) && drink.progress >= STRAW_INSERT_START_PROGRESS) {
    return `${drink.orderId}:straw_insert`;
  }
  return `${drink.orderId}:${stepNumber}`;
}

/** Barista dance handed to the frog mascot each frame (mutated in place, no per-frame allocation). */
const frogDanceInput: FrogDanceInput = { startedAt: 0, until: 0, tier: 'SMALL', beatPulse: 0, beatPhase: 0 };

const DANCE_HEART_COLORS: readonly string[] = ['#F0788C', '#FF5E7E', '#FF8FA3'];
const DANCE_IDOL_CONFETTI_COLORS: readonly string[] = ['#FFD166', '#FF7EB6', '#70D6FF', '#FF99C8', '#A0E7E5'];
const DANCE_WAVE_TRAIL_COLORS: readonly string[] = ['#7FC8D9', '#A8E6CF', '#F4A6BE'];
const DANCE_HYPE_STAR_COLORS: readonly string[] = ['#F7C95B', '#7FC8D9', '#F0788C'];

let pendingForceSleepRequest = false;

export function requestBaristaForceSleep(): void {
  pendingForceSleepRequest = true;
}

export class DrinkBarCanvasLoop {
  private readonly canvas: HTMLCanvasElement;
  private readonly backdropCanvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly backdropCtx: CanvasRenderingContext2D | null;
  private rafId: number | null = null;
  private bgTicker: BackgroundTickerHandle | null = null;
  private visibilityHandler: (() => void) | null = null;
  private lastTickMs = 0;
  private lastSimWallMs = 0;
  private lastStepDtSec = 1 / 30;
  private elapsedSec = 0;
  private prevStationKey1 = '';
  private lastAmbientSfxSec = 0;
  private wasDancing = false;
  private prevDanceStyle: DanceStyle | null = null;
  private prevDanceStartedAt = 0;
  private prevDanceBeatIndex = -1;
  private danceFrameCounter = 0;
  /** Ảo thuật Ninja hand positions of the previous frame (trail speed); NaN = no previous frame yet. */
  private ninjaPrevLeftX = Number.NaN;
  private ninjaPrevLeftY = 0;
  private ninjaPrevRightX = Number.NaN;
  private ninjaPrevRightY = 0;
  /** Beat- and pose-synced dance SFX director (handles all active & parked dances, zero allocations). */
  private readonly danceSfxDirector = new DanceSfxDirector();
  /** Bound SFX dispatcher passed to `danceSfxDirector.step` without allocating a closure per frame. */
  private readonly playDanceCueSfx = (kind: SfxKind, pitchScale = 1): void => {
    drinkBarAudio.play(kind, undefined, undefined, pitchScale);
  };
  /** Last Cupid arrow shot key that already triggered the frog swoon reaction. */
  private lastCupidArrowHitKey = -1;
  /** Stage language the dance shout text was last set for. */
  private danceShoutLanguage: string | null = null;
  // Smooth horizontal barista walk position & velocity (zero per-frame allocations)
  private baristaPosX = BARISTA_CENTER_X;
  private baristaWalkVelocity = 0;
  /** Random idle actions while the shop is empty (reset each time idle starts). */
  private readonly idleDirector = new IdleDirector();
  /** Quiet-bar virtual customer spawner (zero per-frame allocations). */
  private readonly idleAutoOrder = new IdleAutoOrderDirector();
  private readonly idleAutoOrderCtx: IdleAutoOrderContext = {
    enabled: false,
    ordersPaused: false,
    isBarEmpty: true,
    isDancing: false,
    isDeferredToPeer: false,
    language: 'VI',
    inventory: useDrinkBarStore.getState().inventory,
    unlimitedInventory: true,
  };
  private wasIdle = false;
  private wakeUpUntil = 0;
  /** Face / order-storm state for the barista, mutated in place every frame. */
  private readonly baristaFx = createBaristaFxFrame();
  private readonly expressionDirector = new BaristaExpressionDirector();
  private lastExpressionTestAt = 0;
  private wasDozing = false;
  private prevIdlePhase: IdleBaristaPhase | null = null;
  private wasPanicked = false;
  private lastWipeSparkleSec = 0;
  private prevHasOrder = false;
  private prevSpeedBoostUntil = 0;
  private prevWaveUntil = 0;
  private prewarmedReadyKey = '';
  // Reusable mutable equipment state object (zero per-frame object allocations)
  private readonly equipmentState: BarEquipmentState = {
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

  constructor(canvas: HTMLCanvasElement, backdropCanvas: HTMLCanvasElement | null = null) {
    this.canvas = canvas;
    this.backdropCanvas = backdropCanvas;
    // Strict DPR = 1 locked 720x1280 stage canvas
    const targetW = STAGE_METRICS.WIDTH * STAGE_METRICS.DEVICE_PIXEL_RATIO;
    const targetH = STAGE_METRICS.HEIGHT * STAGE_METRICS.DEVICE_PIXEL_RATIO;
    this.canvas.width = targetW;
    this.canvas.height = targetH;
    if (this.backdropCanvas) {
      this.backdropCanvas.width = targetW;
      this.backdropCanvas.height = targetH;
    }
    this.ctx = this.canvas.getContext('2d');
    this.backdropCtx = this.backdropCanvas?.getContext('2d') ?? null;
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTickMs = performance.now();
    this.lastSimWallMs = Date.now();
    this.rafId = requestAnimationFrame(this.frame);
    this.bgTicker = startBackgroundTicker(
      STAGE_METRICS.FRAME_INTERVAL_MS,
      () => this.onBackgroundTick()
    );
    if (typeof document !== 'undefined' && !this.visibilityHandler) {
      this.visibilityHandler = () => {
        if (document.visibilityState === 'visible') {
          this.lastTickMs = performance.now();
          this.lastSimWallMs = Date.now();
          this.renderCurrentFrame();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler, { passive: true });
    }
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.bgTicker) {
      this.bgTicker.stop();
      this.bgTicker = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private onBackgroundTick(): void {
    const nowWall = Date.now();
    const gapMs = nowWall - this.lastSimWallMs;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    const isDeeplyThrottled = gapMs >= 200;

    // Background ticker ONLY steps when tab is actually hidden or rAF is deeply throttled (>200ms)
    // Never compete with active requestAnimationFrame on foreground tabs!
    if (!isHidden && !isDeeplyThrottled) {
      return;
    }
    this.lastSimWallMs = nowWall;
    this.lastTickMs = performance.now();

    let remainingSec = Math.min(3.0, gapMs / 1000);
    while (remainingSec > 0.001) {
      const stepSec = Math.min(0.2, remainingSec);
      this.stepSimulation(stepSec);
      remainingSec -= stepSec;
    }
    this.renderCurrentFrame();
  }

  private frame = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.frame);

    const deltaMs = nowMs - this.lastTickMs;
    // Strict 30 FPS lock (delta >= 1/30s = 33.333ms)
    if (deltaMs < STAGE_METRICS.FRAME_INTERVAL_MS) {
      return;
    }

    const dtSec = Math.min(0.1, deltaMs / 1000);
    this.lastTickMs = nowMs - (deltaMs % STAGE_METRICS.FRAME_INTERVAL_MS);
    this.lastSimWallMs = Date.now();

    this.stepSimulation(dtSec);
    this.renderCurrentFrame();
  };

  private stepSimulation(dtSec: number): void {
    this.lastStepDtSec = dtSec;
    this.elapsedSec += dtSec;

    const store = useDrinkBarStore.getState();
    store.tick(dtSec);

    const state = useDrinkBarStore.getState();
    const nowEpoch = Date.now();
    const isFastBoost = nowEpoch < state.speedBoostUntil || nowEpoch < (state.turboUntil ?? 0);
    const isWaving = nowEpoch < state.waveUntil;
    const isDancing = nowEpoch < state.danceUntil;
    const poseTuner = getPoseTunerState();
    const isTunerActive = Boolean(poseTuner?.enabled);
    const effectiveIsDancing = isTunerActive || isDancing;
    const effectiveDanceStyle = isTunerActive && poseTuner ? poseTuner.danceStyle : state.danceStyle;
    const effectiveDanceStartedAt = isTunerActive ? 0 : state.danceStartedAt;

    const prevWasDancing = this.wasDancing;
    if (isDancing) {
      drinkBarAudio.setExternalDanceActive(true);
      const styleSwitched = this.wasDancing && this.prevDanceStyle !== state.danceStyle;
      const restarted = this.wasDancing && this.prevDanceStartedAt !== state.danceStartedAt;
      if (!this.wasDancing) {
        drinkBarAudio.stopBrewingSfx();
      }
      if (styleSwitched || restarted) {
        drinkParticles.clearDanceParticles();
        resetDanceJointTransition();
        this.danceSfxDirector.reset();
        this.prevDanceBeatIndex = -1;
        this.ninjaPrevLeftX = Number.NaN;
        this.ninjaPrevRightX = Number.NaN;
      }
      this.prevDanceStyle = state.danceStyle;
      this.prevDanceStartedAt = state.danceStartedAt;
    } else if (this.wasDancing) {
      drinkBarAudio.setExternalDanceActive(false);
      drinkBarAudio.stopDanceMusic();
      drinkBarTts.onDanceEnded();
      drinkParticles.clearDanceParticles();
      resetDanceJointTransition();
      this.danceSfxDirector.reset();
      this.prevStationKey1 = '';
      this.prevDanceStyle = null;
      this.prevDanceStartedAt = 0;
      this.prevDanceBeatIndex = -1;
      this.ninjaPrevLeftX = Number.NaN;
      this.ninjaPrevRightX = Number.NaN;
    }
    this.wasDancing = isDancing;

    const danceMotion = stepDanceKinematics(
      effectiveIsDancing,
      effectiveDanceStyle,
      effectiveDanceStartedAt,
      this.elapsedSec,
      dtSec
    );
    // Sync beat- and move-locked chibi SFX for every dance (skipped during manual pose scrubbing)
    if (!isTunerActive) {
      this.danceSfxDirector.step(danceMotion, this.playDanceCueSfx);
    }

    // Bắn Tim (Cupid): one target per routine (donor on the floor, else frog or cat); it reacts when the arrow lands
    if (isDancing && danceMotion.style === 'heart_sway') {
      const routineMs = Math.max(1, getDanceRoutineMs('heart_sway'));
      const cycleIdx = Math.floor(Math.max(0, nowEpoch - state.danceStartedAt) / routineMs);
      const routineKey = state.danceStartedAt * CUPID_ROUTINE_KEY_STRIDE + cycleIdx;
      const aim = updateCupidAim(
        routineKey,
        state.danceSource === 'gift' ? state.danceDonorUserId ?? null : null,
        isFrogMascotEnabled(),
        MANEKI_NEKO_ANCHOR.X,
        MANEKI_NEKO_ANCHOR.BELL_Y
      );
      const isFlying =
        danceMotion.poseCount === DANCE_CUES.CUPID.RELEASE_COUNT &&
        danceMotion.countFrac >= DANCE_CUES.CUPID.RELEASE_AT;
      const flightT = isFlying
        ? (danceMotion.countFrac - DANCE_CUES.CUPID.RELEASE_AT) / (1 - DANCE_CUES.CUPID.RELEASE_AT)
        : 0;
      if (isFlying && flightT >= FROG_MASCOT.CUPID_HIT.ARROW_IMPACT_FLIGHT_T && routineKey !== this.lastCupidArrowHitKey) {
        this.lastCupidArrowHitKey = routineKey;
        if (aim.kind === 'frog') {
          triggerFrogCupidHit(nowEpoch);
          this.playDanceCueSfx('dance_frog_hit', 1);
        } else if (aim.kind === 'cat') {
          triggerCatCupidHit(nowEpoch);
          this.playDanceCueSfx('dance_meow', 1.2);
          this.playDanceCueSfx('dance_heart_pop', 1);
        } else if (aim.userKey) {
          triggerGuestCupidHit(aim.userKey, nowEpoch);
          this.playDanceCueSfx('dance_heart_pop', 0.9);
        }
      }
    }

    if (pendingForceSleepRequest) {
      pendingForceSleepRequest = false;
      this.idleDirector.forceSleep();
      this.wasIdle = true;
      this.wasDozing = true;
      this.wakeUpUntil = 0;
      this.prevHasOrder = false;
      this.prevSpeedBoostUntil = state.speedBoostUntil;
      this.prevWaveUntil = state.waveUntil;
      drinkBarTts.setBaristaDozing(true);
    }

    const primary = state.activeSlots[0];
    const hasOrder = Boolean(primary);

    // Spawn 1 virtual guest order when the bar stays completely empty for 10–15s (opt-in via Admin)
    this.idleAutoOrderCtx.enabled = Boolean(state.config.idleAutoOrderEnabled);
    this.idleAutoOrderCtx.ordersPaused = Boolean(state.config.ordersPaused);
    this.idleAutoOrderCtx.isBarEmpty =
      !hasOrder && state.vipQueue.length === 0 && state.normalQueue.length === 0;
    this.idleAutoOrderCtx.isDancing = isDancing;
    this.idleAutoOrderCtx.isDeferredToPeer =
      state.isMirrorPreview && hasLiveExternalStagePeer(nowEpoch);
    this.idleAutoOrderCtx.language = state.config.language;
    this.idleAutoOrderCtx.inventory = state.inventory;
    this.idleAutoOrderCtx.unlimitedInventory = state.config.unlimitedInventory;
    const virtualOrder = this.idleAutoOrder.step(dtSec, this.idleAutoOrderCtx);
    if (virtualOrder) {
      dispatchIdleVirtualOrder(virtualOrder.user, virtualOrder.text);
    }

    const justGotOrder = !this.prevHasOrder && hasOrder;
    const justGotGift = !prevWasDancing && isDancing;
    const justGotLikes =
      state.speedBoostUntil > this.prevSpeedBoostUntil ||
      state.waveUntil > this.prevWaveUntil;

    if (this.wasDozing && this.wakeUpUntil <= nowEpoch && (justGotOrder || justGotGift || justGotLikes)) {
      this.wakeUpUntil = nowEpoch + WAKE_UP_DURATION_MS;
      drinkParticles.emitBubblePop(this.baristaPosX + 4, BARISTA_DOZE_NOSE_Y);
      drinkBarAudio.play('wake_pop');
      drinkBarAudio.play('startled');
      drinkBarTts.enqueueWakeUp(state.config.language);
    }

    this.prevHasOrder = hasOrder;
    this.prevSpeedBoostUntil = state.speedBoostUntil;
    this.prevWaveUntil = state.waveUntil;

    const expressionTest = useDrinkBarStore.getState().baristaExpressionTest;
    if (expressionTest && expressionTest.requestedAt !== this.lastExpressionTestAt) {
      this.lastExpressionTestAt = expressionTest.requestedAt;
      this.expressionDirector.startExpressionTest(expressionTest.expression, nowEpoch);
    }
    this.expressionDirector.update(this.baristaFx, nowEpoch, {
      waitingOrders: state.vipQueue.length + state.normalQueue.length,
      activeDrink: primary,
      mood: state.bartenderMood,
      rushAction: state.rushAction ?? 'RECRUIT',
      isDancing,
      isWaving,
      isWakingUp: this.wakeUpUntil > nowEpoch,
    });

    // Gasp when the barista starts panicking for real (mishap or a fresh storm), not on every
    // level-1 storm panic slice, which repeats every few seconds
    const isPanicked = this.baristaFx.expression === 'panicked';
    if (
      isPanicked &&
      !this.wasPanicked &&
      (this.baristaFx.mishapKind !== null || this.expressionDirector.isPanicBurstActive(nowEpoch))
    ) {
      drinkBarAudio.play('startled');
    }
    this.wasPanicked = isPanicked;

    let currentIdlePhase: IdleBaristaPhase | null = null;
    if (!isDancing && !isWaving && !primary) {
      if (this.wasIdle) {
        this.idleDirector.advance(dtSec);
      } else {
        this.idleDirector.reset();
        this.wasIdle = true;
      }
      const idleInfo = this.idleDirector.frame;
      currentIdlePhase = idleInfo.phase;

      // WIPE phase: emit clean sparkles periodically
      if (
        idleInfo.phase === 'WIPE' &&
        this.elapsedSec - this.lastWipeSparkleSec > IDLE_DIRECTOR_RULES.WIPE_SPARKLE_INTERVAL_SEC
      ) {
        this.lastWipeSparkleSec = this.elapsedSec;
        const sweep = Math.sin(idleInfo.phaseElapsed * 4.2);
        const clothX = this.baristaPosX + 8 + sweep * 42;
        const clothY = STAGE_METRICS.COUNTER_TOP_Y + 6;
        drinkParticles.emitCounterCleanSparkles(clothX, clothY);
      }
    } else {
      this.wasIdle = false;
    }

    // Yawn sound on the stretch, then the sleepy line once the barista nods off (so the two voices never overlap)
    if (currentIdlePhase === 'STRETCH_YAWN' && this.prevIdlePhase !== 'STRETCH_YAWN') {
      drinkBarAudio.play('yawn');
    }
    if (currentIdlePhase === 'DOZE' && this.prevIdlePhase === 'STRETCH_YAWN') {
      drinkBarTts.enqueueSleepyIdle(state.config.language);
    }
    this.prevIdlePhase = currentIdlePhase;

    const nextIsDozing = currentIdlePhase === 'DOZE';
    if (nextIsDozing !== this.wasDozing) {
      drinkBarTts.setBaristaDozing(nextIsDozing);
    }
    this.wasDozing = nextIsDozing;

    this.syncBrewingPhaseSfx(primary, isDancing);
    this.emitStationAmbientParticles(primary, 1, isFastBoost, isDancing);
    this.emitDanceVfxParticles(danceMotion);
    drinkParticles.update(dtSec);

    // Smoothly lerp barista X position toward active station equipment (gentle stroll when idle)
    // Flan trip to the fridge (time-based hold) drives the arms, the walk target and the fridge door
    const flanFetchT = isDancing ? -1 : resolveFlanFetchT(primary, nowEpoch);
    this.baristaFx.flanFetchT = flanFetchT;
    // Voice sync: mouth follows the voice loudness, the speech bubble follows the spoken words
    this.baristaFx.mouthOpen = sharedTtsPlayer.getMouthOpenness();
    const subtitle = sharedTtsPlayer.getSubtitleFrame();
    this.baristaFx.subtitle = subtitle.active ? subtitle : null;
    const targetBaristaX =
      flanFetchT >= 0
        ? resolveFlanFetchStandX(flanFetchT)
        : resolveTargetBaristaX(primary, isDancing, isWaving, this.idleDirector.frame);
    const prevBaristaX = this.baristaPosX;
    const isIdleStroll = !isDancing && !isWaving && !primary;
    const lerpRate = isIdleStroll ? 2.8 : 7.5;
    const lerpAlpha = 1 - Math.exp(-lerpRate * dtSec);
    this.baristaPosX += (targetBaristaX - this.baristaPosX) * lerpAlpha;
    if (Math.abs(targetBaristaX - this.baristaPosX) < 0.4) {
      this.baristaPosX = targetBaristaX;
    }
    this.baristaWalkVelocity = dtSec > 0 ? (this.baristaPosX - prevBaristaX) / dtSec : 0;

    // Update reusable equipment state snapshot in-place (zero per-frame allocations)
    this.equipmentState.ownerTier = resolveActiveOwnerTier(state.honoraryOwner, nowEpoch);
    this.equipmentState.hasQueuedGuests =
      Boolean(state.activeSlots[0]) ||
      state.vipQueue.length + state.normalQueue.length + state.departingGuests.length > 0;
    this.equipmentState.vipLeaderboard = state.vipLeaderboard;
    this.equipmentState.showVipLeaderboard = state.config.showVipLeaderboard ?? true;
    this.equipmentState.isLikePartyLights =
      isDancing &&
      state.danceSource === 'like' &&
      state.danceStyle !== SOFT_LIKE_DANCE_STYLE;
    this.equipmentState.language = state.config.language;
    if (state.config.language !== this.danceShoutLanguage) {
      this.danceShoutLanguage = state.config.language;
      const shoutMsg = getMessages(state.config.language);
      setDanceShoutTexts(shoutMsg.danceHayShout, shoutMsg.danceAptShout);
    }
    this.equipmentState.danceStyle = isDancing ? state.danceStyle : null;
    this.equipmentState.danceBeatPulse = isDancing ? danceMotion.beatPulse : 0;
    this.equipmentState.danceBeatPhase = isDancing ? danceMotion.beatPhase : 0;
    this.equipmentState.danceAccentColor = danceMotion.accentColors[0] ?? '';
    this.equipmentState.areMascotShadesOn = isDancing && danceMotion.face === 'shades';
    const excitedRemainingMs = Math.max(0, state.manekiExcitedUntil - nowEpoch);
    const isPettingNeko = currentIdlePhase === 'PET_NEKO';
    const baseExcited = isPettingNeko
      ? 0.75 + Math.sin(this.idleDirector.frame.phaseElapsed * 6.0) * 0.25
      : clamp01(excitedRemainingMs / GAMEPLAY_LIMITS.MANEKI_NEKO_EXCITED_MS);
    this.equipmentState.manekiExcitedProgress = isDancing
      ? Math.max(baseExcited, 0.55 + danceMotion.beatPulse * 0.45)
      : baseExcited;
    this.equipmentState.frogTestMode = getActiveFrogMascotTest(nowEpoch);
    frogDanceInput.startedAt = state.danceStartedAt;
    frogDanceInput.until = isDancing ? state.danceUntil : 0;
    frogDanceInput.tier = state.danceTier;
    frogDanceInput.beatPulse = this.equipmentState.danceBeatPulse;
    frogDanceInput.beatPhase = this.equipmentState.danceBeatPhase;
    this.equipmentState.frogCheer = resolveFrogCheer(
      nowEpoch,
      state.giftCheerAt,
      state.giftCheerTier,
      frogDanceInput,
      state.giftCheerDurationMs
    );
    this.equipmentState.frogCupidHit = resolveFrogCupidHit(nowEpoch);
    this.equipmentState.catCupidHitT = resolveCatCupidHitT(nowEpoch);
    this.equipmentState.isMishapActive = this.baristaFx.mishapKind !== null;
    this.equipmentState.isPowerFlicker = this.baristaFx.mishapKind === 'power_flicker';
    this.equipmentState.isFrogHighFiving = currentIdlePhase === 'HIGHFIVE_FROG';
    const stageGaze = resolveStageMascotGaze(
      !isDancing && !isWaving && !primary ? this.idleDirector.frame : null,
      this.elapsedSec,
      this.baristaPosX,
      BARISTA_HEAD_Y
    );
    this.equipmentState.gazeTargetX = stageGaze.isActive ? stageGaze.targetX : null;
    this.equipmentState.gazeTargetY = stageGaze.isActive ? stageGaze.targetY : null;
    const effectiveThemeId = resolveEffectiveThemeId(state, nowEpoch);
    this.equipmentState.themeId = effectiveThemeId;
    this.equipmentState.activeMenuCategory = state.activeMenuCategory ?? DRINK_CATEGORIES[0].id;
    this.equipmentState.activeBulletinPair =
      state.activeBulletinAlert && state.activeBulletinAlert.expiresAt > nowEpoch
        ? state.activeBulletinAlert.pair
        : null;

    if (primary && primary.phase === 'BREWING') {
      if (primary.progress >= GAMEPLAY_LIMITS.TTS_READY_PREWARM_PROGRESS) {
        const userKey = normalizeUserId(primary.user);
        const hasRemainingForUser =
          state.vipQueue.some((o) => normalizeUserId(o.user) === userKey && o.orderId !== primary.orderId) ||
          state.normalQueue.some((o) => normalizeUserId(o.user) === userKey && o.orderId !== primary.orderId);
        const isFinalBatchCup = !hasRemainingForUser;
        const batchCupsCount = getUserBatchCupsCount(primary.user);
        const readyWarmKey = `${primary.orderId}:${isFinalBatchCup ? '1' : '0'}:${batchCupsCount}`;
        if (readyWarmKey !== this.prewarmedReadyKey) {
          this.prewarmedReadyKey = readyWarmKey;
          drinkBarTts.prewarmReady(
            primary.orderId,
            primary.user.nickname,
            primary.recipeId,
            state.config.language,
            isFinalBatchCup,
            batchCupsCount,
            primary.secretComboName,
            primary.toppings,
            isHotDrinkOrder(primary)
          );
        }
      }
      const step = getBrewStep(primary.progress, primary.recipeId);
      const span = Math.max(1, step.maxProgress - step.minProgress);
      const isPausedForDance = isDancing;

      this.equipmentState.activeRecipeId = primary.recipeId;
      this.equipmentState.activeAction = isPausedForDance ? null : step.action;
      this.equipmentState.stepProgress = isPausedForDance
        ? 0
        : clamp01((primary.progress - step.minProgress) / span);
      this.equipmentState.isFastBoost = !isPausedForDance && isFastBoost;
      this.equipmentState.isPickingCup = !isPausedForDance && isCupPickupSubstep(primary);
      this.equipmentState.isPickingLid = !isPausedForDance && isLidPickupSubstep(primary);
      this.equipmentState.isTakingMatchaFromShelf = !isPausedForDance && isMatchaShelfSubstep(primary);
      this.equipmentState.isTakingCacaoFromShelf = !isPausedForDance && isCacaoShelfSubstep(primary);
      this.equipmentState.isHoldingBrownSugarBottle = !isPausedForDance && isBrownSugarCoatSubstep(primary);
      this.equipmentState.isHoldingOatside = !isPausedForDance && isHoldingOatsideSubstep(primary);
      this.equipmentState.isHoldingSodaBottle = !isPausedForDance && isHoldingSodaBottleSubstep(primary);
      this.equipmentState.isShakerDetached = !isPausedForDance && isShakerDetachedSubstep(primary);

      let preservedShakerFill = resolveShakerMachineFillRatio(primary);
      if (isPausedForDance && isShakerDetachedSubstep(primary)) {
        const pourProgress = clamp01((primary.progress - 56) / 22);
        preservedShakerFill = Math.max(0.2, 0.94 * (1 - pourProgress));
      }
      this.equipmentState.shakerFillRatio = preservedShakerFill;
      this.equipmentState.isShakerLidOff = isShakerLidOffSubstep(primary);
      this.equipmentState.isShakerRunning = !isPausedForDance && isShakerMachineRunning(primary);

      const primaryRecipe = RECIPE_MAP[primary.recipeId];
      const primaryPipeline = primaryRecipe.recipeType;
      const isJuiceOrSmoothieActive = primaryPipeline === 'juice_smoothie';
      const isShakenJuice = isJuiceShakenRecipe(primary.recipeId);
      const isJuiceExtracting = isJuiceJuicingSubstep(primary);
      // Multi-purpose countertop extractor stays mounted; barista pours from measuring pitcher
      this.equipmentState.isBlenderDetached = false;
      this.equipmentState.isJuicerRunning =
        !isPausedForDance &&
        isJuiceOrSmoothieActive &&
        (isShakenJuice ? isJuiceExtracting : step.action === 'tool_prep');
      if (isJuiceOrSmoothieActive) {
        if (isShakenJuice) {
          if (isJuiceExtracting) {
            const juiceProg = clamp01(
              (primary.progress - 20) / Math.max(1, JUICE_SHAKER_LOAD_PROGRESS.START - 20)
            );
            const liquidT = clamp01((juiceProg - 0.16) / 0.84);
            this.equipmentState.blenderFillRatio = liquidT * 0.92;
          } else {
            // Once poured into the shaker (31%+), the juicer chamber is empty
            this.equipmentState.blenderFillRatio = 0;
          }
        } else if (step.action === 'dispense') {
          // Keep extraction chamber liquid-free while grabbing & dropping fruit pieces into chute
          this.equipmentState.blenderFillRatio = 0;
        } else if (step.action === 'tool_prep') {
          // First 16% crushes visible fruit pieces inside dome, then extracted juice fills up smoothly
          const liquidT = clamp01((this.equipmentState.stepProgress - 0.16) / 0.84);
          this.equipmentState.blenderFillRatio = liquidT * 0.92;
        } else if (step.action === 'add_ice') {
          this.equipmentState.blenderFillRatio = 0.92;
        } else {
          // Empty during detached pour (56..78%) and after returning jar (78%+)
          this.equipmentState.blenderFillRatio = 0;
        }
      } else {
        this.equipmentState.blenderFillRatio = 0;
      }

      const isCoffeeOrCacao =
        (primaryPipeline === 'coffee' && primary.recipeId !== 'coconut_coffee') ||
        primaryPipeline === 'cacao';
      const coffeeCacaoPourEnd = getRecipeCreamSpec(primary.recipeId) ? CREAM_POUR_END_PROGRESS : 84;
      const isFrotherToolPrep =
        step.action === 'tool_prep' &&
        !drinkUsesShaker(primary) &&
        (isCoffeeOrCacao || primaryPipeline === 'soda' || primaryPipeline === 'fruit_tea');
      this.equipmentState.isPressingSugarButton = !isPausedForDance && isSugarButtonSubstep(primary);
      this.equipmentState.isUsingFrother =
        !isPausedForDance &&
        (isFrotherToolPrep ||
          (step.action === 'pour_mix' &&
            isCoffeeOrCacao &&
            !primaryRecipe.milkFirstWhisk &&
            !drinkUsesShaker(primary) &&
            primary.progress < coffeeCacaoPourEnd));
      this.equipmentState.isScoopingBoba = !isPausedForDance && isBobaScoopSubstep(primary);
      const isCoconutIceSubstep =
        primary.recipeId === 'coconut_coffee' &&
        step.action === 'dispense' &&
        primary.progress >= 11.5 &&
        primary.progress < 15.5;
      this.equipmentState.isScoopingIce =
        !isPausedForDance &&
        primary.iceLevel !== 'NONE' &&
        (isCoconutIceSubstep ||
          resolveShakerLoadBeat(primary) === 'ice' ||
          (step.action === 'add_ice' &&
            primary.recipeId !== 'coconut_coffee' &&
            !isBobaScoopSubstep(primary) &&
            !isBrownSugarCoatSubstep(primary)));
      this.equipmentState.isOpeningFridge =
        !isPausedForDance && (isFridgeGrabSubstep(primary) || (flanFetchT >= 0 && isFlanTripDoorOpen(flanFetchT)));
      this.equipmentState.isFetchingFlan = flanFetchT >= 0 && !isFlanTripCupTaken(flanFetchT);
      this.equipmentState.isFlanTaken =
        primary.phase === 'BREWING' &&
        Boolean(primary.flanFetch) &&
        (flanFetchT >= 0 ? isFlanTripCupTaken(flanFetchT) : primary.progress < TOP_TOPPING_LAND_PROGRESS);
      // Topping-tray compartment in use: active bottom topping during bottom scoop, or flan/cream scoop in step 5
      let trayTopping: ToppingId | null = null;
      if (!isPausedForDance && isBobaScoopSubstep(primary)) {
        trayTopping = resolveBottomScoopState(primary);
      } else if (!isPausedForDance && isTopToppingScoopSubstep(primary)) {
        const beatTopping = resolveTopScoopBeat(primary).topping;
        trayTopping = beatTopping === 'egg_pudding' ? null : beatTopping;
      }
      this.equipmentState.activeTrayTopping = trayTopping;

      // Fridge cream: highlighted while being fetched; its fridge slot stays empty until the cream is on the cup
      const creamSpec = getRecipeCreamSpec(primary.recipeId);
      const creamProgress = primary.progress;
      const isBrewingCream = creamSpec !== null && primary.phase === 'BREWING';
      this.equipmentState.activeCreamIngredient =
        isBrewingCream &&
        creamProgress >= CREAM_POUR_END_PROGRESS &&
        creamProgress < CREAM_FRIDGE_LEAVE_PROGRESS
          ? creamSpec.ingredient
          : null;
      this.equipmentState.isCreamContainerAway =
        isBrewingCream &&
        creamProgress >= CREAM_FRIDGE_TAKE_PROGRESS &&
        creamProgress < resolveCreamApplyEndProgress(primary.recipeId);
    } else {
      this.equipmentState.activeRecipeId = null;
      this.equipmentState.activeAction = null;
      this.equipmentState.stepProgress = 0;
      this.equipmentState.isFastBoost = false;
      this.equipmentState.isPickingCup = false;
      this.equipmentState.isPickingLid = false;
      this.equipmentState.isTakingMatchaFromShelf = false;
      this.equipmentState.isTakingCacaoFromShelf = false;
      this.equipmentState.isHoldingBrownSugarBottle = false;
      this.equipmentState.isHoldingOatside = false;
      this.equipmentState.isHoldingSodaBottle = false;
      this.equipmentState.isShakerDetached = false;
      this.equipmentState.shakerFillRatio = 0;
      this.equipmentState.isShakerLidOff = false;
      this.equipmentState.isShakerRunning = false;
      this.equipmentState.isBlenderDetached = false;
      this.equipmentState.blenderFillRatio = 0;
      this.equipmentState.isJuicerRunning = false;
      this.equipmentState.isPressingSugarButton = false;
      this.equipmentState.isUsingFrother = false;
      this.equipmentState.isScoopingBoba = false;
      this.equipmentState.isScoopingIce = false;
      this.equipmentState.isOpeningFridge = currentIdlePhase === 'FRIDGE_PEEK';
      this.equipmentState.isFetchingFlan = false;
      this.equipmentState.isFlanTaken = false;
      this.equipmentState.activeTrayTopping = null;
      this.equipmentState.activeCreamIngredient = null;
      this.equipmentState.isCreamContainerAway = false;
      if (!primary) {
        this.prewarmedReadyKey = '';
      }
    }
  }

  private renderCurrentFrame(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const state = useDrinkBarStore.getState();
    const nowEpoch = Date.now();
    const isFastBoost = nowEpoch < state.speedBoostUntil || nowEpoch < (state.turboUntil ?? 0);
    const isWaving = nowEpoch < state.waveUntil;
    const isDancing = nowEpoch < state.danceUntil;

    this.render(ctx, state, nowEpoch, isFastBoost, isWaving, isDancing);
  }

  private render(
    ctx: CanvasRenderingContext2D,
    state: DrinkBarLiveState,
    nowEpoch: number,
    isFastBoost: boolean,
    isWaving: boolean,
    isDancing: boolean
  ): void {
    // Guard transform matrix every frame so no sub-renderer can leak a translation across frames
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Layer 1: Airy café wall, 2-tier pastel shelves, pendant lamps (drawn on backdrop canvas behind wall boards when split)
    const backdropCtx = this.backdropCtx;
    if (backdropCtx) {
      backdropCtx.setTransform(1, 0, 0, 1, 0, 0);
      drawBarBackdrop(backdropCtx, this.elapsedSec, this.equipmentState, this.lastStepDtSec, true);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    } else {
      drawBarBackdrop(ctx, this.elapsedSec, this.equipmentState, this.lastStepDtSec, true);
    }
    // Sync Rain ASMR, window wind breeze, and bird chirps with current window weather/nature state
    const natureAudio = getWindowNatureAudioState();
    sharedSoundEngine.setRainAsmrActive(
      resolveCurrentWeatherKind(this.elapsedSec) === 'rain' || natureAudio.isShowerActive
    );
    sharedSoundEngine.setWindowWindActive(natureAudio.isWindActive);
    if (consumePendingBirdChirp()) {
      sharedSoundEngine.playWindowBirdChirp();
    }
    const shake = resolveGiftShakeOffset(state.lastGiftEvent, nowEpoch);
    if (shake.dx !== 0 || shake.dy !== 0) {
      ctx.translate(shake.dx, shake.dy);
    }
    // Layer 1b: big-gift show light & gift arrival micro-flash behind the barista
    drawGiftSpectacleBackdrop(ctx, state.giftSpectacle, nowEpoch, this.elapsedSec);
    drawGiftArrivalFlash(ctx, state.lastGiftEvent, nowEpoch);
    setBaristaOwnerOutfit(this.equipmentState.ownerTier);
    setBaristaPartyOutfit(isPartySpectacleActive(state.giftSpectacle, nowEpoch));
    setBaristaTheme(this.equipmentState.themeId);

    const wakeUpProgress =
      this.wakeUpUntil > nowEpoch ? (this.wakeUpUntil - nowEpoch) / WAKE_UP_DURATION_MS : 0;

    const poseTuner = getPoseTunerState();
    const isTunerActive = Boolean(poseTuner?.enabled);
    const effectiveIsDancing = isTunerActive || isDancing;
    const effectiveDanceStyle = isTunerActive && poseTuner ? poseTuner.danceStyle : state.danceStyle;
    const effectiveDanceStartedAt = isTunerActive ? 0 : state.danceStartedAt;

    // Layer 2: Single central barista walking smoothly between equipment stations (or 3 TikTok dance styles)
    drawBartenderBody(
      ctx,
      state.bartenderMood,
      state.activeSlots[0],
      isFastBoost,
      isWaving,
      effectiveIsDancing,
      state.danceTier,
      effectiveDanceStyle,
      effectiveDanceStartedAt,
      this.elapsedSec,
      this.baristaPosX,
      this.baristaWalkVelocity,
      this.idleDirector.frame,
      wakeUpProgress,
      state.rushAction ?? 'RECRUIT',
      this.baristaFx
    );

    // Draw VIP Leaderboard cleanly above stage spotlights & gift spectacle wash so text/avatars stay crisp
    drawVipLeaderboard(
      ctx,
      this.equipmentState.vipLeaderboard,
      this.equipmentState.showVipLeaderboard,
      this.elapsedSec,
      this.equipmentState.language,
      getDrinkBarTheme(this.equipmentState.themeId)
    );

    // Layer 3: Full-width wooden counter + shaker, sugar jar + button, ice bin, menu stand, cups/lids, espresso & plant
    drawBarCounter(
      ctx,
      this.elapsedSec,
      this.equipmentState,
      state.config.language,
      Boolean(state.config.ordersPaused)
    );

    // Layer 4: Primary centered layered drink cup (~70% compact scale) on counter coaster
    drawBarDrinkCups(
      ctx,
      state.activeSlots,
      state.config.language,
      this.elapsedSec,
      isDancing,
      getDrinkBarTheme(resolveEffectiveThemeId(state, nowEpoch)).slots.cupDecor
    );

    // The top speech banner shares its slot with the gift alert cards: it steps aside while a card shows
    const isBannerHiddenForSpeech =
      (state.config.speechBannerDonateOnly ?? true) &&
      state.bartenderSpeech &&
      !state.bartenderSpeech.isDonate &&
      !state.bartenderSpeech.donorNickname &&
      !state.bartenderSpeech.donorAvatarUrl;
    const speechForBanner = isBannerHiddenForSpeech || isGiftAlertOnScreen() ? null : state.bartenderSpeech;

    // Layer 5: Barista foreground arms (clean De Casteljau sleeves, pick->use->put-away choreography OR 3 dances)
    drawBartenderForegroundArmsAndSpeech(
      ctx,
      state.activeSlots[0],
      speechForBanner,
      isFastBoost,
      isWaving,
      effectiveIsDancing,
      state.danceTier,
      effectiveDanceStyle,
      effectiveDanceStartedAt,
      this.elapsedSec,
      this.baristaPosX,
      this.baristaWalkVelocity,
      this.idleDirector.frame,
      wakeUpProgress,
      state.bartenderMood,
      state.rushAction ?? 'RECRUIT',
      this.baristaFx
    );

    // Layer 5b: Atmospheric brownout spotlight overlay when `power_flicker` mishap runs
    if (this.baristaFx.mishapKind === 'power_flicker') {
      drawPowerFlickerStageOverlay(ctx, this.baristaFx.mishapT, this.elapsedSec);
    }

    // Layer 6: Fixed-pool particles (<= 60)
    drinkParticles.draw(ctx);

    // Layer 7: big-gift party confetti & real gift icon rain in front of everything
    drawGiftSpectacleConfetti(ctx, state.giftSpectacle, nowEpoch, this.elapsedSec);
    drawGiftIconRain(ctx, state.lastGiftEvent, nowEpoch);
  }

  private emitStationAmbientParticles(
    drink: ActiveDrink | null,
    cupId: CupStationId,
    isFastBoost: boolean,
    isDancing: boolean
  ): void {
    if (!drink || drink.phase !== 'BREWING' || isDancing) return;
    if (isShakerLiftSubstep(drink)) return;

    const step = getBrewStep(drink.progress, drink.recipeId);
    const accent = RECIPE_MAP[drink.recipeId].accentColor;

    if (isBrownSugarCoatSubstep(drink) && Math.random() < 0.35) {
      drinkParticles.emitAmbientPour(cupId, 632, '#7A3E1A', false, false);
      return;
    }

    // Ice-cube chill mist droplets when cubes drop into the cup
    if (
      step.action === 'add_ice' &&
      !isBobaScoopSubstep(drink) &&
      !isBrownSugarCoatSubstep(drink) &&
      drink.iceLevel !== 'NONE' &&
      Math.random() < 0.24
    ) {
      drinkParticles.emitAmbientPour(cupId, 636, '#E8F7FA', false, false);
      return;
    }

    if (step.action !== 'pour_mix') return;
    const drinkRecipe = RECIPE_MAP[drink.recipeId];
    // No pour particles once the main liquid is in (cream fetch / garnish beats)
    if (getRecipeCreamSpec(drink.recipeId) && drink.progress >= resolveMainPourEndProgress(drink.recipeId)) {
      return;
    }
    // Cà phê sữa: no stream while fetching the coffee jug
    if (isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress)) return;
    if (
      (drinkRecipe.hasFruitGarnish || drinkRecipe.recipeType === 'juice_smoothie') &&
      drink.progress >= 78
    ) {
      return;
    }

    const isSodaPouring = drinkRecipe.recipeType === 'soda';
    const particleColor = drinkRecipe.hasTigerStripe ? drinkRecipe.layers.bottomColor : accent;
    const surfaceY = computeLiquidFillSnapshot(drink.recipeId, drink.progress).surfaceY;
    drinkParticles.emitAmbientPour(cupId, surfaceY, particleColor, isFastBoost, isSodaPouring);
  }

  private emitDanceVfxParticles(dance: DanceMotion): void {
    if (!dance.isDancing) return;
    this.danceFrameCounter += 1;
    const isNewBeat = dance.beatIndex !== this.prevDanceBeatIndex;
    if (isNewBeat) {
      this.prevDanceBeatIndex = dance.beatIndex;
    }

    const cx = BARISTA_CENTER_X + dance.swayX;
    if (isNewBeat) {
      this.emitUniversalBeatNotesAndFinale(dance, cx);
    }
    if (dance.style === 'heart_sway') {
      // No hearts while the heart breaks: the broken heart effect owns that count
      if (!isNewBeat || dance.poseCount === DANCE_CUES.CUPID.BREAK_COUNT) return;
      for (let i = 0; i < 3; i += 1) {
        let sideSign = 0;
        let hx = cx;
        let hy = 426;
        if (i === 0) {
          sideSign = -1;
          hx = dance.leftHandX;
          hy = dance.leftHandY - 6;
        } else if (i === 1) {
          sideSign = 1;
          hx = dance.rightHandX;
          hy = dance.rightHandY - 6;
        }
        const vx =
          sideSign === 0
            ? (Math.random() - 0.5) * 14
            : sideSign * (16 + Math.random() * 18);
        drinkParticles.spawnDanceParticle(
          'heart',
          hx + (Math.random() - 0.5) * 10,
          hy,
          vx,
          -(42 + Math.random() * 24),
          6.4 + Math.random() * 2.2,
          0.95,
          DANCE_HEART_COLORS[i % DANCE_HEART_COLORS.length]
        );
      }
      drinkParticles.spawnDanceParticle(
        'sparkle',
        cx + (Math.random() - 0.5) * 84,
        448 + Math.random() * 28,
        (Math.random() - 0.5) * 20,
        -(24 + Math.random() * 20),
        4.2,
        0.75,
        '#F7C95B'
      );
      return;
    }

    if (dance.style === 'groove_wave') {
      // Emit delicate pastel light trail strictly at hand positions clear of barista face box
      if (this.danceFrameCounter % 2 !== 0) return;
      if (Math.abs(dance.leftHandX - cx) >= 28) {
        drinkParticles.spawnDanceParticle(
          'wave_trail',
          dance.leftHandX,
          dance.leftHandY,
          -12 + Math.cos(dance.beatPhase) * 8,
          -8,
          4.2,
          0.42,
          DANCE_WAVE_TRAIL_COLORS[this.danceFrameCounter % DANCE_WAVE_TRAIL_COLORS.length]
        );
      }
      if (Math.abs(dance.rightHandX - cx) >= 28) {
        drinkParticles.spawnDanceParticle(
          'wave_trail',
          dance.rightHandX,
          dance.rightHandY,
          12 + Math.cos(dance.beatPhase) * 8,
          -8,
          4.2,
          0.42,
          DANCE_WAVE_TRAIL_COLORS[(this.danceFrameCounter + 1) % DANCE_WAVE_TRAIL_COLORS.length]
        );
      }
      return;
    }

    if (dance.style === 'super_spin') {
      // Delicate shimmering ribbon trails from Idol lightstick tips clear of face
      if (this.danceFrameCounter % 2 === 0) {
        if (Math.abs(dance.leftHandX - cx) >= 24) {
          drinkParticles.spawnDanceParticle(
            'sparkle',
            dance.leftHandX,
            dance.leftHandY - 14,
            -14 + Math.cos(dance.beatPhase) * 10,
            -16,
            4.8,
            0.48,
            '#FF7EB6'
          );
        }
        if (Math.abs(dance.rightHandX - cx) >= 24) {
          drinkParticles.spawnDanceParticle(
            'sparkle',
            dance.rightHandX,
            dance.rightHandY - 14,
            14 - Math.cos(dance.beatPhase) * 10,
            -16,
            4.8,
            0.48,
            '#70D6FF'
          );
        }
      }
      if (!isNewBeat) return;

      // WOW Idol confetti + hearts + stars shower on every beat!
      const idolColors = DANCE_IDOL_CONFETTI_COLORS;
      for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.35;
        const speed = 48 + Math.random() * 44;
        const kind = i % 2 === 0 ? 'star' : 'heart';
        drinkParticles.spawnDanceParticle(
          kind,
          cx + (Math.random() - 0.5) * 44,
          445 + dance.bounceY * 0.5,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 36,
          6.0 + Math.random() * 3.0,
          0.95,
          idolColors[i % idolColors.length]
        );
      }
      return;
    }

    if (dance.style === 'lang_la') {
      // Leaves / chakra rings / poof are drawn in drawBartender; pooled trails and mini smoke come from here
      this.emitNinjaVfx(dance, isNewBeat);
      return;
    }
    if (dance.style === 'hay_hay') {
      // Confetti pops out of the raised fist(s) on every "YEAH!" beat
      if (!isNewBeat) return;
      const routineBeat = dance.poseCount * DANCE_BEATS_PER_COUNT + (dance.beatIndex % DANCE_BEATS_PER_COUNT);
      if (!isBeatInRanges(DANCE_CUES.HAY.SHOUT_BEATS, routineBeat)) return;
      const colors = dance.accentColors;
      const isLeftHigher = dance.leftHandY < dance.rightHandY;
      const fistX = isLeftHigher ? dance.leftHandX : dance.rightHandX;
      const fistY = Math.min(dance.leftHandY, dance.rightHandY);
      for (let i = 0; i < 5; i += 1) {
        const angle = -Math.PI / 2 + (i - 2) * 0.5;
        const speed = 50 + Math.random() * 30;
        drinkParticles.spawnDanceParticle(
          'star',
          fistX,
          fistY - 6,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          4.2 + Math.random() * 1.6,
          0.7,
          colors[i % colors.length]
        );
      }
      return;
    }
    if (dance.style !== 'party_hype') {
      // Newer dances: a small beat burst from both hands in the dance's own colors
      if (!isNewBeat) return;
      const colors = dance.accentColors;
      const kind = dance.style === 'meo_meo' || dance.style === 'tinh_tang' ? 'heart' : dance.style === 'rua_tay' ? 'sparkle' : 'star';
      for (let i = 0; i < 3; i += 1) {
        const fromLeft = i % 2 === 0;
        drinkParticles.spawnDanceParticle(
          kind,
          (fromLeft ? dance.leftHandX : dance.rightHandX) + (Math.random() - 0.5) * 8,
          (fromLeft ? dance.leftHandY : dance.rightHandY) - 6,
          (fromLeft ? -1 : 1) * (14 + Math.random() * 18),
          -(34 + Math.random() * 22),
          4.8 + Math.random() * 1.8,
          0.75,
          colors[i % colors.length]
        );
      }
      return;
    }

    // Style 3 ("Quẩy Nhiệt"): Beat-synced stars & hip-shake energy bursts
    if (!isNewBeat) return;
    for (let i = 0; i < 4; i += 1) {
      const angle = (Math.PI * 2 * i) / 4 + Math.random() * 0.45;
      const speed = 34 + Math.random() * 34;
      const originX = i % 2 === 0 ? dance.leftHandX : dance.rightHandX;
      const originY = i % 2 === 0 ? dance.leftHandY : dance.rightHandY;
      drinkParticles.spawnDanceParticle(
        'star',
        originX,
        originY - 4,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 18,
        4.6 + Math.random() * 2.0,
        0.65,
        DANCE_HYPE_STAR_COLORS[i % DANCE_HYPE_STAR_COLORS.length]
      );
    }
    if (dance.isBackFacing) {
      const hipSideSign = dance.beatIndex % 2 === 0 ? -1 : 1;
      drinkParticles.spawnDanceParticle(
        'sparkle',
        cx + dance.hipShakeX + hipSideSign * 42,
        610 + dance.bounceY,
        hipSideSign * 36,
        -22,
        5.0,
        0.55,
        '#F7C95B'
      );
    }
  }

  /**
   * Ảo thuật Ninja: faint wind / chakra streaks behind a hand that snaps fast (every other frame) and a mini
   * smoke puff from both hands on beats that open with a big pose change (`ninjaSmokeCue`). All pooled.
   */
  private emitNinjaVfx(dance: DanceMotion, isNewBeat: boolean): void {
    const L = LANG_LA_DANCE;
    if (dance.ninjaSnap > 0 && this.danceFrameCounter % 2 === 0) {
      this.emitNinjaTrail(dance.leftHandX, dance.leftHandY, this.ninjaPrevLeftX, this.ninjaPrevLeftY, 0);
      this.emitNinjaTrail(dance.rightHandX, dance.rightHandY, this.ninjaPrevRightX, this.ninjaPrevRightY, 1);
    }
    this.ninjaPrevLeftX = dance.leftHandX;
    this.ninjaPrevLeftY = dance.leftHandY;
    this.ninjaPrevRightX = dance.rightHandX;
    this.ninjaPrevRightY = dance.rightHandY;

    if (!isNewBeat || !dance.ninjaSmokeCue) return;
    for (let i = 0; i < L.SMOKE_PUFFS_PER_HAND * 2; i += 1) {
      const isLeft = i % 2 === 0;
      // Out and mostly up, away from the body
      const lift = 0.35 + (Math.random() - 0.5) * 1.1;
      const speed = L.SMOKE_SPEED_PX * (0.7 + Math.random() * 0.6);
      drinkParticles.spawnDanceParticle(
        'smoke',
        isLeft ? dance.leftHandX : dance.rightHandX,
        isLeft ? dance.leftHandY : dance.rightHandY,
        (isLeft ? -1 : 1) * Math.cos(lift) * speed,
        -Math.sin(lift) * speed,
        L.SMOKE_SIZE_PX * (0.8 + Math.random() * 0.4),
        L.SMOKE_LIFE_SEC,
        '#F4F1EC'
      );
    }
  }

  /** One streak behind a hand, pointing back along its motion, only when it moves fast enough. */
  private emitNinjaTrail(x: number, y: number, prevX: number, prevY: number, colorOffset: number): void {
    const L = LANG_LA_DANCE;
    if (Number.isNaN(prevX)) return;
    const dx = x - prevX;
    const dy = y - prevY;
    if (Math.hypot(dx, dy) < L.TRAIL_MIN_SPEED_PX) return;
    drinkParticles.spawnDanceParticle(
      'wave_trail',
      x - dx * 0.5,
      y - dy * 0.5,
      dx * 0.6,
      dy * 0.6,
      L.TRAIL_SIZE_PX,
      L.TRAIL_LIFE_SEC,
      L.TRAIL_COLORS[((this.danceFrameCounter >> 1) + colorOffset) % L.TRAIL_COLORS.length]
    );
  }

  private emitUniversalBeatNotesAndFinale(dance: DanceMotion, cx: number): void {
    const entry = DANCE_CATALOG_MAP[dance.style];
    const colors = dance.accentColors;

    if (dance.beatIndex % DANCE_BEATS_PER_COUNT === 0) {
      const side = (Math.floor(dance.beatIndex / DANCE_BEATS_PER_COUNT) % 2 === 0 ? -1 : 1);
      const color = colors[dance.beatIndex % colors.length];
      drinkParticles.spawnDanceParticle(
        'note',
        cx + side * (42 + Math.random() * 14),
        436 + (Math.random() - 0.5) * 14,
        side * (10 + Math.random() * 12),
        -(34 + Math.random() * 16),
        7.5 + Math.random() * 2,
        1.05,
        color
      );
    }

    const routineCounts = Math.max(4, Math.round(entry.routineBeats / DANCE_BEATS_PER_COUNT));
    const absCount = Math.floor(dance.beatIndex / DANCE_BEATS_PER_COUNT);
    const isFinaleBeat = dance.beatIndex % DANCE_BEATS_PER_COUNT === 0 && absCount % routineCounts === routineCounts - 1;
    if (!isFinaleBeat) return;

    for (let i = 0; i < 6; i += 1) {
      const spread = (i - 2.5) * 0.34;
      const speed = 72 + Math.random() * 44;
      drinkParticles.spawnDanceParticle(
        'confetti',
        cx + (Math.random() - 0.5) * 44,
        430,
        Math.sin(spread) * speed,
        -Math.cos(spread) * speed - 22,
        5 + Math.random() * 2,
        1.25,
        colors[i % colors.length]
      );
    }
  }

  private syncBrewingPhaseSfx(
    primary: ActiveDrink | null,
    isDancing: boolean
  ): void {
    if (isDancing) {
      return;
    }
    this.prevStationKey1 = this.checkStationPhaseSfx(primary, this.prevStationKey1);
  }

  private checkStationPhaseSfx(drink: ActiveDrink | null, prevKey: string): string {
    if (!drink || drink.phase !== 'BREWING') {
      if (prevKey) drinkBarAudio.stopSample('whip_froth');
      return '';
    }
    const step = getBrewStep(drink.progress, drink.recipeId);
    const nextKey = resolveSubstepKey(drink, step.step);

    if (nextKey !== prevKey) {
      // The frother recording only runs during its own step
      drinkBarAudio.stopSample('whip_froth');
      const sfx = resolvePhaseSfx(drink, step.action);
      if (sfx) {
        drinkBarAudio.play(sfx);
      }
      return nextKey;
    }

    if (
      isSugarButtonSubstep(drink) &&
      this.elapsedSec - this.lastAmbientSfxSec >= 0.42
    ) {
      this.lastAmbientSfxSec = this.elapsedSec;
      drinkBarAudio.play('sugar_click');
      return nextKey;
    }

    const stepRecipe = RECIPE_MAP[drink.recipeId];
    const stepSfx = resolvePhaseSfx(drink, step.action);
    let sfxIntervalSec = 0.62;
    if (stepSfx === 'whip_froth') {
      sfxIntervalSec = 0.28;
    } else if (drinkUsesShaker(drink)) {
      sfxIntervalSec = 0.46;
    }
    // Lid and start-button clicks play once when their beat begins
    const shakerLoadBeat = resolveShakerLoadBeat(drink);
    const isShakerClickBeat = shakerLoadBeat === 'lid' || shakerLoadBeat === 'start';
    if (
      !isCupPickupSubstep(drink) &&
      !isLidPickupSubstep(drink) &&
      !isShakerLiftSubstep(drink) &&
      !isMatchaGrabSubstep(drink) &&
      !isMatchaReturnSubstep(drink) &&
      !isCacaoGrabSubstep(drink) &&
      !isCacaoReturnSubstep(drink) &&
      !isFridgeGrabSubstep(drink) &&
      !isShakerClickBeat &&
      (step.action === 'dispense' || step.action === 'tool_prep') &&
      this.elapsedSec - this.lastAmbientSfxSec >= sfxIntervalSec
    ) {
      this.lastAmbientSfxSec = this.elapsedSec;
      if (stepSfx) {
        drinkBarAudio.play(stepSfx);
      }
    } else if (
      isBobaScoopSubstep(drink) &&
      this.elapsedSec - this.lastAmbientSfxSec >= 0.48
    ) {
      this.lastAmbientSfxSec = this.elapsedSec;
      drinkBarAudio.play('topping');
    } else if (
      isBrownSugarCoatSubstep(drink) &&
      this.elapsedSec - this.lastAmbientSfxSec >= 0.48
    ) {
      this.lastAmbientSfxSec = this.elapsedSec;
      drinkBarAudio.play('pour', undefined, undefined, 0.92);
    } else if (
      step.action === 'add_ice' &&
      !isBobaScoopSubstep(drink) &&
      !isBrownSugarCoatSubstep(drink) &&
      drink.iceLevel !== 'NONE' &&
      this.elapsedSec - this.lastAmbientSfxSec >= 0.48
    ) {
      this.lastAmbientSfxSec = this.elapsedSec;
      drinkBarAudio.play('ice_clink');
    } else if (
      step.action === 'pour_mix' &&
      !isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress) &&
      !isShakerLiftSubstep(drink) &&
      !isSilentCreamBeat(drink) &&
      !((stepRecipe.hasFruitGarnish || stepRecipe.recipeType === 'juice_smoothie') && drink.progress >= 78) &&
      this.elapsedSec - this.lastAmbientSfxSec >= 0.52 &&
      resolveActiveCupPourPhysics(drink.recipeId, drink.progress).isStreamHittingSurface
    ) {
      this.lastAmbientSfxSec = this.elapsedSec;
      const fill = computeLiquidFillSnapshot(drink.recipeId, drink.progress);
      const fillRatio = clamp01((CUP_BOTTOM_Y - fill.surfaceY) / Math.max(1, CUP_HEIGHT - 6));
      const pitchScale = 0.88 + fillRatio * 0.56;
      drinkBarAudio.play('pour', undefined, undefined, pitchScale);
      if (stepRecipe.recipeType === 'soda') {
        drinkBarAudio.play('soda_fizz');
      }
    }

    return nextKey;
  }
}
