import { create } from 'zustand';
import {
  DANCE_TEST_TEMPO,
  DEFAULT_MISHAP_RATE,
  DIALOGUE_RULES,
  DRINK_BAR_STORAGE_KEYS,
  GAMEPLAY_LIMITS,
  GIFT_STINGER_RULES,
  MENU_TAB_MANUAL_HOLD_MS,
  MISHAP_RULES,
  ORDER_STORM,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import {
  buildBulletinUnlockPair,
  enqueueBulletinPriorityItem,
  reconcileBulletinPriorityQueue,
  type ActiveBulletinState,
  type BulletinPriorityEntry,
} from '@shared/bulletin';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  isDrinkBarThemeId,
  resolveInitialDrinkBarTheme,
  saveStoredDrinkBarTheme,
  type DrinkBarThemeId,
} from '@shared/themes';
import { formatChatGreetingBubble, matchChatGreeting } from '@shared/chatGreeting';
import { formatJoinGreetingBubble, formatToppingUnlockBubble, getMessages } from '@shared/i18n';
import {
  activatePendingDanceOnState,
  addToppingToActiveDrink,
  advanceDrinkBarTick,
  applyChatToState,
  applyGiftToState,
  applySocialToState,
  clearHonoraryOwnerOnState,
  type GiftComboInfo,
  applyLikesToState,
  completeActiveDrink,
  createEmptyResetDrinkBarState,
  createInitialDrinkBarState,
  enqueueMishapTestOrder,
  getDanceDurationMs,
  grantLockedToppingsToUser,
  markUsersActiveInState,
  normalizeUserId,
  promoteNextFromQueue,
  resolveEffectiveThemeId,
  restockAllInState,
  restockRecipeInState,
  setBrewProgressOnState,
  setDefaultCapacityInState,
  shouldAcceptExternalSnapshot,
  triggerManualRushFatigue,
  triggerManualTikTokDance,
  triggerManualTurboBoost,
  unlockUserToppingsInState,
  type PendingDancePlan,
  type QueueStepSideEffects,
} from '@shared/queue';
import { reconcileInventorySlots } from '@shared/inventory';
import {
  DRINK_CATEGORIES,
  DRINK_CATEGORY_MAP,
  isHotDrinkOrder,
  RECIPE_MAP,
} from '@shared/recipes';
import { GIFT_STINGERS } from '@shared/giftStingers';
import { sharedSoundEngine } from '@shared/soundEngine';
import type {
  ActiveDrink,
  BaristaExpression,
  BartenderMood,
  MishapKind,
  DanceStyle,
  DrinkBarLiveState,
  DrinkCategoryId,
  DrinkOrder,
  GiftTier,
  Language,
  LiveTickerItem,
  NormalizedLiveEvent,
  PendingDanceItem,
  RecipeId,
  SocialActionKind,
  ToppingId,
  ViewerProfile,
} from '@shared/types';
import { MANEKI_NEKO_ANCHOR } from '../engine/drawBarScene';
import { drinkParticles } from '../engine/particlePool';
import { drinkBarAudio } from '../services/audioManager';
import { drinkBarTts } from '../services/ttsEngine';

function detectIsMirrorPreview(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mirror') === '1';
}

const PENDING_DANCE_FALLBACK_MS = GAMEPLAY_LIMITS.TTS_WATCHDOG_MS + 1500;
const TIER_PRIORITY: Record<GiftTier, number> = { SMALL: 1, MEDIUM: 2, LARGE: 3, SUPER: 4 };
const MAX_ANNOUNCED_READY_IDS = 40;
const EXTERNAL_READY_RECENT_WINDOW_MS = 2500;
const TOPPING_BOARD_FLASH_MS = 1000;

const announcedReadyOrderIds = new Set<string>();

function claimReadyAnnouncement(orderId: string): boolean {
  if (!orderId || announcedReadyOrderIds.has(orderId)) {
    return false;
  }
  if (announcedReadyOrderIds.size >= MAX_ANNOUNCED_READY_IDS) {
    const oldest = announcedReadyOrderIds.values().next().value;
    if (oldest) {
      announcedReadyOrderIds.delete(oldest);
    }
  }
  announcedReadyOrderIds.add(orderId);
  return true;
}

let activePendingDancePlan: PendingDancePlan | null = null;
let pendingDanceSafetyTimer: ReturnType<typeof setTimeout> | null = null;
const activeSpectacleTtsTimers = new Set<ReturnType<typeof setTimeout>>();

function clearPendingDanceSync(): void {
  activePendingDancePlan = null;
  if (pendingDanceSafetyTimer) {
    clearTimeout(pendingDanceSafetyTimer);
    pendingDanceSafetyTimer = null;
  }
  for (const timer of activeSpectacleTtsTimers) {
    clearTimeout(timer);
  }
  activeSpectacleTtsTimers.clear();
}

function schedulePendingDance(
  plan: PendingDancePlan,
  onActivate: () => void
): void {
  if (
    activePendingDancePlan &&
    TIER_PRIORITY[activePendingDancePlan.tier] > TIER_PRIORITY[plan.tier]
  ) {
    activePendingDancePlan = {
      ...activePendingDancePlan,
      // Merged plans stay within one dance's cap unless a big gift's repeated routines already exceed it
      durationMs: Math.min(
        Math.max(GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS, activePendingDancePlan.durationMs),
        activePendingDancePlan.durationMs + plan.durationMs
      ),
      thanksText: plan.thanksText,
    };
  } else {
    activePendingDancePlan = plan;
  }

  if (pendingDanceSafetyTimer) {
    clearTimeout(pendingDanceSafetyTimer);
  }
  pendingDanceSafetyTimer = setTimeout(() => {
    pendingDanceSafetyTimer = null;
    onActivate();
  }, PENDING_DANCE_FALLBACK_MS);
}

function runTtsSideEffect(
  state: DrinkBarLiveState,
  effects: QueueStepSideEffects,
  onDonateSpeechDone?: () => void
): void {
  const hint = effects.ttsHint;
  if (!hint) return;
  const lang = state.config.language;
  if (hint.kind === 'donate') {
    drinkBarTts.enqueueDonate(
      hint.nickname,
      hint.danceStyle ?? state.danceStyle,
      lang,
      Boolean(hint.isManual),
      onDonateSpeechDone
    );
    return;
  }
  if (hint.kind === 'follow_hint') {
    drinkBarTts.enqueueFollowHint(hint.nickname, lang, hint.lockedToppings);
    return;
  }
  if (hint.kind === 'order' && hint.recipeId) {
    drinkBarTts.enqueueOrder(
      hint.nickname,
      hint.recipeId,
      lang,
      hint.cups,
      hint.totalUserCups ?? 1,
      hint.sugarLevel,
      hint.iceLevel,
      hint.isHot,
      hint.isSeparateIce,
      hint.isExtraBold,
      hint.isExtraCreamy,
      hint.hasChatSizeRequest,
      hint.hasChatToppingRequest,
      hint.toppings,
      hint.secretComboName,
      hint.lockedToppings,
      Boolean(hint.isHousePick),
      Boolean(hint.isRegularCustomer),
      Boolean(hint.isSameRecipeAsLast)
    );
    return;
  }
  if (hint.kind === 'start_brew' && hint.recipeId) {
    drinkBarTts.enqueueStartBrew(
      hint.nickname,
      hint.recipeId,
      lang,
      hint.secretComboName,
      hint.toppings,
      Boolean(hint.isHot)
    );
    return;
  }
  if (hint.kind === 'ready' && hint.recipeId) {
    if (hint.orderId && !claimReadyAnnouncement(hint.orderId)) {
      return;
    }
    drinkBarTts.enqueueReady(
      hint.nickname,
      hint.recipeId,
      lang,
      hint.isFinalBatchCup ?? true,
      hint.batchCupsCount ?? 1,
      hint.orderId,
      hint.secretComboName,
      hint.toppings,
      Boolean(hint.isHot)
    );
    return;
  }
  if (hint.kind === 'switch' && hint.recipeId) {
    drinkBarTts.enqueueFlavorSwitch(hint.nickname, hint.recipeId, lang, hint.switchCount ?? 1);
    if (hint.lockedToppings && hint.lockedToppings.length > 0) {
      drinkBarTts.enqueueFollowHint(hint.nickname, lang, hint.lockedToppings);
    }
    return;
  }
  if (hint.kind === 'like') {
    drinkBarTts.enqueueLikeCheer(lang);
    return;
  }
  if (hint.kind === 'fatigue') {
    drinkBarTts.enqueueFatigue(lang, hint.rushAction);
    return;
  }
  if (hint.kind === 'turbo') {
    drinkBarTts.enqueueTurbo(lang);
    return;
  }
  if (hint.kind === 'over_limit') {
    drinkBarTts.enqueueOverLimit(hint.nickname, hint.maxAllowed ?? 1, lang);
    return;
  }
  if (hint.kind === 'brewing_active' && hint.recipeId) {
    drinkBarTts.enqueueBrewingActiveReminder(hint.nickname, hint.recipeId, lang);
    return;
  }
  if (hint.kind === 'mishap' && hint.mishapKind) {
    drinkBarTts.enqueueMishap(hint.nickname, hint.mishapKind, lang);
    return;
  }
  if (hint.kind === 'recruitment') {
    drinkBarTts.enqueueRecruitmentTease(hint.nickname, lang);
    return;
  }
  if (hint.kind === 'gift_thanks' || hint.kind === 'gift_combo') {
    drinkBarTts.enqueueGiftThanks(hint.nickname, lang, hint.giftName, hint.giftCount);
    return;
  }
  // Follow / share thanks stay quiet while a dance plays (the banner already thanked them)
  if (hint.kind === 'social_thanks' && hint.socialKind && hint.socialNames && Date.now() >= state.danceUntil) {
    drinkBarTts.enqueueSocialThanks(hint.socialKind, hint.socialNames, hint.socialTotal ?? hint.socialNames.length, lang);
  }
}

function runSideEffects(
  state: DrinkBarLiveState,
  effects: QueueStepSideEffects,
  onActivatePendingDance?: () => void
): void {
  if (effects.sfxToPlay) {
    const danceDurationMs =
      effects.sfxToPlay === 'dance_jingle' && state.danceStartedAt > 0 && state.danceUntil > state.danceStartedAt
        ? state.danceUntil - state.danceStartedAt
        : undefined;
    drinkBarAudio.play(effects.sfxToPlay, state.danceTier, state.danceStyle, 1, danceDurationMs, state.danceStartedAt);
  }
  if (
    effects.ttsHint?.kind === 'order' ||
    effects.ttsHint?.kind === 'donate' ||
    Boolean(effects.prewarmDonate)
  ) {
    drinkParticles.emitNekoBellSparkles(MANEKI_NEKO_ANCHOR.X, MANEKI_NEKO_ANCHOR.BELL_Y);
  }
  if (effects.prewarmDonate) {
    drinkBarTts.prewarmDonate(
      effects.prewarmDonate.nickname,
      effects.prewarmDonate.danceStyle,
      state.config.language,
      Boolean(effects.prewarmDonate.isManual)
    );
  }
  if (effects.pendingDance && onActivatePendingDance) {
    schedulePendingDance(effects.pendingDance, onActivatePendingDance);
  }
  runTtsSideEffect(
    state,
    effects,
    effects.pendingDance ? onActivatePendingDance : undefined
  );
  if (effects.stinger) {
    drinkBarAudio.playGiftStinger(effects.stinger.id);
  }
  if (effects.spectacle) {
    const { kind, nickname } = effects.spectacle;
    const language = state.config.language;
    // The announcement starts as the sting ends, so the voice never talks over the fanfare
    const sting = effects.stinger ? GIFT_STINGERS[effects.stinger.id] : null;
    const delayMs = sting ? Math.max(0, sting.durationMs - GIFT_STINGER_RULES.TTS_OVERLAP_MS) : 0;
    if (delayMs > 0) {
      const timer = setTimeout(() => {
        activeSpectacleTtsTimers.delete(timer);
        drinkBarTts.enqueueGiftSpectacle(kind, nickname, language);
      }, delayMs);
      activeSpectacleTtsTimers.add(timer);
    } else {
      drinkBarTts.enqueueGiftSpectacle(kind, nickname, language);
    }
  }
  const burstScale = effects.burstScale ?? 1;
  if (effects.burstKind) {
    const isCompletion =
      effects.burstKind === 'complete' || effects.burstKind === 'signature';

    if (isCompletion) {
      const hasShow1 = state.activeDrink?.phase === 'SHOWCASE';
      if (hasShow1 && state.activeDrink) {
        drinkParticles.emitBurst(
          effects.burstKind,
          RECIPE_MAP[state.activeDrink.recipeId].accentColor,
          1,
          burstScale
        );
      } else {
        drinkParticles.emitBurst(effects.burstKind, '#F49E60', 1, burstScale);
      }
      return;
    }

    if (effects.burstKind === 'like') {
      drinkParticles.emitHeartRechargeBurst(360, 520);
      return;
    }

    if (state.activeDrink) {
      drinkParticles.emitBurst(
        effects.burstKind,
        RECIPE_MAP[state.activeDrink.recipeId].accentColor,
        1,
        burstScale
      );
    } else {
      drinkParticles.emitBurst(effects.burstKind, '#F48BA3', 1, burstScale);
    }
  }
}

export type GuestLaneIndex = 0 | 1;

export interface CelebratingGuestState {
  expiresAt: number;
  text: string;
  recipeColor: string;
}

export interface DepartingGuest {
  order: DrinkOrder;
  lane: GuestLaneIndex;
  row: number;
  slotIndex: number;
  totalSlotsAtLeave: number;
  isCenterPickup?: boolean;
  deliveredCupsCount?: number;
  pickupAt: number;
  celebrateUntil: number;
  removeAt: number;
  phase: 'REACHING' | 'CELEBRATING' | 'EXITING';
  bubbleText: string;
  recipeColor: string;
}

const MAX_GUESTS_PER_LANE = 12;
const GUEST_HANDOFF_MS = 680;
const GUEST_CELEBRATE_MS = 520;
const GUEST_EXIT_MS = 600;

const GUEST_THANK_TEXT_MAP: Record<Language, string> = {
  EN: 'Thanks! ♡',
  VI: 'Cảm ơn! ♡',
};

interface QueuedUserEntry {
  userKey: string;
  isVip: boolean;
  orderIds: string[];
}

function reconcileGuestLanes(
  prevUserLanes: Readonly<Record<string, GuestLaneIndex>>,
  vipQueue: readonly DrinkOrder[],
  normalQueue: readonly DrinkOrder[],
  activeCounterUserKey: string | null = null
): {
  userLanes: Record<string, GuestLaneIndex>;
  orderLanes: Record<string, GuestLaneIndex>;
} {
  const byUser = new Map<string, QueuedUserEntry>();
  for (const order of [...vipQueue, ...normalQueue]) {
    const userKey = normalizeUserId(order.user);
    if (activeCounterUserKey && userKey === activeCounterUserKey) {
      continue;
    }
    const existing = byUser.get(userKey);
    if (existing) {
      existing.orderIds.push(order.orderId);
      if (order.isVip) existing.isVip = true;
      continue;
    }
    byUser.set(userKey, {
      userKey,
      isVip: order.isVip,
      orderIds: [order.orderId],
    });
  }

  const visibleUsers = Array.from(byUser.values()).slice(0, GAMEPLAY_LIMITS.MAX_GUEST_SLOTS);
  const vipUsers = visibleUsers.filter((u) => u.isVip);
  const normalUsers = visibleUsers.filter((u) => !u.isVip);

  const userLanes: Record<string, GuestLaneIndex> = {};
  const vipCounts: [number, number] = [0, 0];
  const totalCounts: [number, number] = [0, 0];

  // Place VIPs first: keep existing lane unless it breaks VIP balance between left/right front rows
  for (const user of vipUsers) {
    const prev = prevUserLanes[user.userKey];
    if (prev !== 0 && prev !== 1) continue;
    const other: GuestLaneIndex = prev === 0 ? 1 : 0;
    if (totalCounts[prev] < MAX_GUESTS_PER_LANE && vipCounts[prev] <= vipCounts[other]) {
      userLanes[user.userKey] = prev;
      vipCounts[prev] += 1;
      totalCounts[prev] += 1;
    }
  }
  for (const user of vipUsers) {
    if (userLanes[user.userKey] !== undefined) continue;
    const lane: GuestLaneIndex =
      vipCounts[0] <= vipCounts[1] && totalCounts[0] < MAX_GUESTS_PER_LANE ? 0 : 1;
    userLanes[user.userKey] = lane;
    vipCounts[lane] += 1;
    totalCounts[lane] += 1;
  }

  // Strictly preserve each normal viewer's lane so nobody ever jumps Left <-> Right
  for (const user of normalUsers) {
    const prev = prevUserLanes[user.userKey];
    if ((prev === 0 || prev === 1) && totalCounts[prev] < MAX_GUESTS_PER_LANE) {
      userLanes[user.userKey] = prev;
      totalCounts[prev] += 1;
    }
  }
  for (const user of normalUsers) {
    if (userLanes[user.userKey] !== undefined) continue;
    const lane: GuestLaneIndex = totalCounts[0] <= totalCounts[1] ? 0 : 1;
    userLanes[user.userKey] = lane;
    totalCounts[lane] += 1;
  }

  const orderLanes: Record<string, GuestLaneIndex> = {};
  for (const user of visibleUsers) {
    const lane = userLanes[user.userKey];
    for (const orderId of user.orderIds) {
      orderLanes[orderId] = lane;
    }
  }

  return { userLanes, orderLanes };
}

function areLanesEqual(
  a: Readonly<Record<string, GuestLaneIndex>>,
  b: Readonly<Record<string, GuestLaneIndex>>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function areCelebratingEqual(
  a: Readonly<Record<string, CelebratingGuestState>>,
  b: Readonly<Record<string, CelebratingGuestState>>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    const itemA = a[key];
    const itemB = b[key];
    if (!itemB || itemA.expiresAt !== itemB.expiresAt || itemA.text !== itemB.text) {
      return false;
    }
  }
  return true;
}

function areDepartingEqual(
  a: readonly DepartingGuest[],
  b: readonly DepartingGuest[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].order.orderId !== b[i].order.orderId ||
      a[i].phase !== b[i].phase ||
      a[i].lane !== b[i].lane
    ) {
      return false;
    }
  }
  return true;
}

function computeRowInLane(
  visible: readonly DrinkOrder[],
  lanes: Readonly<Record<string, GuestLaneIndex>>,
  targetOrderId: string,
  targetLane: GuestLaneIndex
): number {
  let row = 0;
  for (const item of visible) {
    if (item.orderId === targetOrderId) return row;
    if (lanes[item.orderId] === targetLane) {
      row += 1;
    }
  }
  return 0;
}

export interface DrinkBarStore extends DrinkBarLiveState {
  isMirrorPreview: boolean;
  manekiExcitedUntil: number;
  guestLaneByUserKey: Record<string, GuestLaneIndex>;
  guestLaneByOrderId: Record<string, GuestLaneIndex>;
  celebratingByOrderId: Record<string, CelebratingGuestState>;
  departingGuests: DepartingGuest[];
  /** Admin "Test Biểu Cảm" request (overlay-only, never relayed in live snapshots). */
  baristaExpressionTest: { expression: BaristaExpression; requestedAt: number } | null;
  activeMenuCategory: DrinkCategoryId;
  menuTabHoldUntil: number;
  toppingBoardFlashUntil: number;
  activeBulletinAlert: ActiveBulletinState | null;
  bulletinPriorityQueue: BulletinPriorityEntry[];
  setActiveMenuCategory: (category: DrinkCategoryId, isManual?: boolean) => void;
  advanceMenuCategory: () => void;
  testBaristaExpression: (expression: BaristaExpression) => void;
  tick: (dtSec: number) => void;
  processChat: (user: ViewerProfile, text: string, isFollower?: boolean) => void;
  processLikes: (count: number) => void;
  processGift: (
    user: ViewerProfile,
    coins: number,
    eventId?: string,
    giftName?: string,
    combo?: GiftComboInfo
  ) => void;
  updateViewerCount: (viewerCount: number) => void;
  processRoomJoin: (
    user: ViewerProfile,
    source?: NormalizedLiveEvent['source'],
    isFollowerFromEvent?: boolean
  ) => void;
  markUsersOnline: (userIds: readonly string[]) => void;
  setLanguage: (language: Language) => void;
  setBrewDuration: (sec: number) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setMusicEnabled: (enabled: boolean) => void;
  setBgmEnabled: (enabled: boolean) => void;
  setTtsEnabled: (enabled: boolean) => void;
  setMasterVolume: (volume: number) => void;
  setMicMode: (enabled: boolean) => void;
  setShowSafeZone: (show: boolean) => void;
  setShowVipLeaderboard: (show: boolean) => void;
  setSpeechBannerDonateOnly: (donateOnly: boolean) => void;
  setGiftOverlaySfxVolume: (volume: number) => void;
  setMishapRate: (ratePercent: number) => void;
  testMishap: (kind: MishapKind | 'random') => void;
  completeNow: () => void;
  addTopping: (toppingId?: ToppingId) => void;
  setBrewProgress: (progress: number) => void;
  nextCustomer: () => void;
  clearShelf: () => void;
  resetToDefaultEmpty: () => void;
  prepareIdleSleep: () => void;
  activatePendingDance: () => void;
  triggerRushFatigue: () => void;
  triggerTurboBoost: () => void;
  clearHonoraryOwner: () => void;
  processSocial: (user: ViewerProfile, kind: SocialActionKind) => void;
  /** `tempoScale` (test preview, e.g. 1.3) plays this one dance and its music faster. */
  triggerTikTokDance: (tier?: GiftTier, danceStyle?: DanceStyle, tempoScale?: number) => void;
  restockRecipe: (recipeId: RecipeId, addMl?: number) => void;
  restockAll: () => void;
  setDefaultCapacity: (capacityMl: number) => void;
  setAutoRestock: (enabled: boolean) => void;
  setUnlimitedInventory: (unlimited: boolean) => void;
  setMaxOrdersPerUser: (maxOrdersPerUser: number) => void;
  setOrdersPaused: (ordersPaused: boolean, updatedAt?: number, silent?: boolean) => void;
  setIdleAutoOrderEnabled: (enabled: boolean, updatedAt?: number) => void;
  setJoinGreetingEnabled: (enabled: boolean, updatedAt?: number) => void;
  setThemeId: (themeId: DrinkBarThemeId, updatedAt?: number) => void;
  speakCustomText: (text: string, showBubble?: boolean) => void;
  setLastLiveTicker: (item: LiveTickerItem) => void;
  unlockUserToppings: (
    userId: string,
    unlocked?: boolean,
    options?: { nickname?: string; silent?: boolean; forceAnnounce?: boolean }
  ) => void;
  applyExternalSnapshot: (snapshot: DrinkBarLiveState) => void;
  getSnapshot: () => DrinkBarLiveState;
}

function loadStoredUnlockedUsers(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.UNLOCKED_TOPPING_USERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((id) => String(id).trim().toLowerCase()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function saveStoredUnlockedUsers(userIds: readonly string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      DRINK_BAR_STORAGE_KEYS.UNLOCKED_TOPPING_USERS,
      JSON.stringify(userIds.slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED))
    );
  } catch {
    // Ignore localStorage errors
  }
}

function clampDanceTestTempo(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(DANCE_TEST_TEMPO.MIN_SCALE, Math.min(DANCE_TEST_TEMPO.MAX_SCALE, scale));
}

function clampMishapRate(ratePercent: number): number {
  const rounded = Math.round(ratePercent / MISHAP_RULES.RATE_STEP_PERCENT) * MISHAP_RULES.RATE_STEP_PERCENT;
  return Math.max(MISHAP_RULES.MIN_RATE_PERCENT, Math.min(MISHAP_RULES.MAX_RATE_PERCENT, rounded));
}

function loadStoredMishapRate(): number {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_MISHAP_RATE;
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.MISHAP_RATE);
    const parsed = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(parsed) ? clampMishapRate(parsed) : DEFAULT_MISHAP_RATE;
  } catch {
    return DEFAULT_MISHAP_RATE;
  }
}

function saveStoredMishapRate(ratePercent: number): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.MISHAP_RATE, String(ratePercent));
  } catch {
    // Ignore localStorage errors (private mode / blocked storage)
  }
}

function loadStoredIdleAutoOrder(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.IDLE_AUTO_ORDER) === 'true';
  } catch {
    return false;
  }
}

function saveStoredIdleAutoOrder(enabled: boolean): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.IDLE_AUTO_ORDER, String(enabled));
  } catch {
    // Ignore localStorage errors (private mode / blocked storage)
  }
}

function loadStoredJoinGreeting(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
  }
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.JOIN_GREETING);
    if (raw === null) return ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
    return raw === 'true';
  } catch {
    return ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
  }
}

function saveStoredJoinGreeting(enabled: boolean): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.JOIN_GREETING, String(enabled));
  } catch {
    // Ignore localStorage errors (private mode / blocked storage)
  }
}

let lastKnownViewerCount: number | null = null;
let lastViewerCountAt = 0;
let lastJoinGreetAt = 0;
const lastJoinGreetAtByUser = new Map<string, number>();

function rememberGreetedUser(userKey: string, now: number): void {
  if (lastJoinGreetAtByUser.size >= ROOM_JOIN_GREETING_RULES.MAX_TRACKED_USERS) {
    const oldestKey = lastJoinGreetAtByUser.keys().next().value;
    if (oldestKey !== undefined) {
      lastJoinGreetAtByUser.delete(oldestKey);
    }
  }
  lastJoinGreetAtByUser.set(userKey, now);
}

interface PendingJoinGreeting {
  nickname: string;
  userKey: string;
  at: number;
}

/** Newcomers skipped because the bar was busy or had just greeted someone; greeted together later. */
let pendingJoinGreetings: PendingJoinGreeting[] = [];
const MAX_PENDING_COMPANIONS = DIALOGUE_RULES.BATCH_GREETING_MAX_NAMES - 1;

function rememberPendingJoin(pending: PendingJoinGreeting): void {
  pendingJoinGreetings = [...pendingJoinGreetings.filter((entry) => entry.userKey !== pending.userKey), pending].slice(
    -MAX_PENDING_COMPANIONS
  );
}

/** Up to BATCH_GREETING_MAX_NAMES - 1 viewers who joined within the batch window, oldest first; clears the list. */
function takePendingJoinCompanions(userKey: string, now: number): PendingJoinGreeting[] {
  const companions = pendingJoinGreetings.filter(
    (entry) => entry.userKey !== userKey && now - entry.at <= DIALOGUE_RULES.BATCH_GREETING_WINDOW_MS
  );
  pendingJoinGreetings = [];
  return companions;
}

function isViewerCountQuiet(now: number, maxViewers: number): boolean {
  if (lastKnownViewerCount === null) return true;
  if (now - lastViewerCountAt > ROOM_JOIN_GREETING_RULES.VIEWER_COUNT_TTL_MS) return true;
  return lastKnownViewerCount <= maxViewers;
}

interface JoinGreetingThresholds {
  maxViewers: number;
  maxWaitingOrders: number;
  globalCooldownMs: number;
}

function resolveJoinGreetingThresholds(isReturningFollower: boolean): JoinGreetingThresholds {
  if (isReturningFollower) {
    return {
      maxViewers: ROOM_JOIN_GREETING_RULES.FOLLOWER_MAX_VIEWERS_TO_GREET,
      maxWaitingOrders: ROOM_JOIN_GREETING_RULES.FOLLOWER_MAX_WAITING_ORDERS,
      globalCooldownMs: ROOM_JOIN_GREETING_RULES.FOLLOWER_GLOBAL_COOLDOWN_MS,
    };
  }
  return {
    maxViewers: ROOM_JOIN_GREETING_RULES.MAX_VIEWERS_TO_GREET,
    maxWaitingOrders: ROOM_JOIN_GREETING_RULES.MAX_WAITING_ORDERS,
    globalCooldownMs: ROOM_JOIN_GREETING_RULES.GLOBAL_COOLDOWN_MS,
  };
}

function hasOrderInShop(state: DrinkBarLiveState, userKey: string): boolean {
  if (state.activeDrink && normalizeUserId(state.activeDrink.user) === userKey) {
    return true;
  }
  if (state.vipQueue.some((order) => normalizeUserId(order.user) === userKey)) {
    return true;
  }
  return state.normalQueue.some((order) => normalizeUserId(order.user) === userKey);
}

const PERSISTED_STATE_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const PERSIST_THROTTLE_MS = 800;

interface PersistedLiveStateEnvelope {
  savedAt: number;
  state: DrinkBarLiveState;
}

function isDemoScenePreviewUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).has('demoScene');
  } catch {
    return false;
  }
}

function toLiveStateSnapshot(s: DrinkBarLiveState): DrinkBarLiveState {
  return {
    config: s.config,
    resetEpoch: s.resetEpoch,
    activeDrink: s.activeDrink,
    secondaryDrink: null,
    activeSlots: [s.activeDrink, null],
    vipQueue: s.vipQueue,
    normalQueue: s.normalQueue,
    finishedShelf: s.finishedShelf,
    inventory: s.inventory,
    todayDoneCount: s.todayDoneCount,
    sessionVipCount: s.sessionVipCount ?? 0,
    bartenderMood: s.bartenderMood,
    bartenderSpeech: s.bartenderSpeech,
    speedBoostUntil: s.speedBoostUntil,
    waveUntil: s.waveUntil,
    tiredUntil: s.tiredUntil ?? 0,
    rushAction: s.rushAction,
    heartGoalProgress: s.heartGoalProgress ?? 0,
    turboUntil: s.turboUntil ?? 0,
    turboPausedRemainingMs: s.turboPausedRemainingMs,
    danceUntil: s.danceUntil,
    danceStartedAt: s.danceStartedAt,
    danceTier: s.danceTier,
    danceStyle: s.danceStyle,
    danceSource: s.danceSource,
    danceDonorUserId: s.danceDonorUserId ?? null,
    pendingDanceSpeechUntil: s.pendingDanceSpeechUntil ?? 0,
    ordersSinceMishap: s.ordersSinceMishap,
    pendingDances: s.pendingDances ?? [],
    vipLeaderboard: s.vipLeaderboard ?? [],
    recentGiftEventIds: s.recentGiftEventIds ?? [],
    giftBursts: s.giftBursts ?? [],
    giftSpectacle: s.giftSpectacle ?? null,
    honoraryOwner: s.honoraryOwner ?? null,
    freeToppingTreat: s.freeToppingTreat ?? null,
    themeTreat: s.themeTreat ?? null,
    lastGiftEvent: s.lastGiftEvent ?? null,
    socialThanks: s.socialThanks ?? null,
    socialThanksLog: s.socialThanksLog ?? [],
    giftCheerAt: s.giftCheerAt,
    giftCheerTier: s.giftCheerTier,
    giftCheerDurationMs: s.giftCheerDurationMs,
    guestBubbles: s.guestBubbles,
    unlockedToppingUserIds: s.unlockedToppingUserIds ?? [],
    vipUsers: s.vipUsers ?? {},
    followedUserIds: s.followedUserIds ?? [],
    customerHistory: s.customerHistory ?? {},
    lastLiveTicker: s.lastLiveTicker ?? null,
    lastEventAt: s.lastEventAt,
  };
}

function savePersistedLiveStateNow(snapshot: DrinkBarLiveState): void {
  if (typeof window === 'undefined' || !window.localStorage || isDemoScenePreviewUrl()) return;
  try {
    const payload: PersistedLiveStateEnvelope = {
      savedAt: Date.now(),
      state: toLiveStateSnapshot(snapshot),
    };
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.LIVE_STATE_SNAPSHOT, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota / private mode errors
  }
}

function isKnownRecipeOrder<T extends { recipeId: RecipeId }>(order: T | null | undefined): order is T {
  return Boolean(order && typeof order === 'object' && order.recipeId in RECIPE_MAP);
}

function resolveRestoredActiveDrink(drink: ActiveDrink | null, now: number): ActiveDrink | null {
  if (!isKnownRecipeOrder(drink)) return null;
  if (drink.phase === 'BREWING') {
    return { ...drink, lastUpdatedAt: now };
  }
  return drink;
}

function resolveRestoredBartenderMood(
  saved: Partial<DrinkBarLiveState>,
  restoredActive: ActiveDrink | null,
  now: number
): BartenderMood {
  const savedMood = saved.bartenderMood ?? 'IDLE';
  if (savedMood === 'TIKTOK_DANCE') return restoredActive ? 'BREWING' : 'IDLE';
  if (savedMood === 'CHEERING' && (saved.waveUntil ?? 0) <= now) {
    return restoredActive ? 'BREWING' : 'IDLE';
  }
  if (savedMood === 'TIRED' && (saved.tiredUntil ?? 0) <= now) {
    return restoredActive ? 'BREWING' : 'IDLE';
  }
  return savedMood;
}

function loadPersistedLiveState(fallback: DrinkBarLiveState): DrinkBarLiveState {
  if (typeof window === 'undefined' || !window.localStorage || isDemoScenePreviewUrl()) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.LIVE_STATE_SNAPSHOT);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedLiveStateEnvelope> | null;
    const saved = parsed?.state;
    const savedAt = parsed?.savedAt ?? 0;
    const now = Date.now();
    if (!saved || typeof saved !== 'object' || now - savedAt > PERSISTED_STATE_MAX_AGE_MS) {
      return fallback;
    }

    const restoredActive = resolveRestoredActiveDrink(saved.activeDrink ?? null, now);
    const mergedUnlocked = Array.from(
      new Set([
        ...(Array.isArray(saved.unlockedToppingUserIds) ? saved.unlockedToppingUserIds : []),
        ...(fallback.unlockedToppingUserIds ?? []),
      ])
    ).slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    // A dance cut off by the reload is not resumed (its music, style and start time are not restored); the wave and
    // thank-you speech that run until the dance's end go with it
    const savedDanceUntil = typeof saved.danceUntil === 'number' ? saved.danceUntil : 0;
    const wasDancing = savedDanceUntil > now;
    const hasActiveSpeech =
      Boolean(saved.bartenderSpeech) &&
      (saved.bartenderSpeech?.expiresAt ?? 0) > now &&
      !(wasDancing && saved.bartenderSpeech?.expiresAt === savedDanceUntil);
    const existingPendingDances = Array.isArray(saved.pendingDances) ? saved.pendingDances : [];
    const interruptedDanceStyle =
      typeof saved.pendingDanceSpeechUntil === 'number' &&
      saved.pendingDanceSpeechUntil > now
        ? saved.danceStyle
        : undefined;
    const recoveredPendingList: PendingDanceItem[] = interruptedDanceStyle
      ? [
          {
            id: `dance_rec_${now}`,
            nickname: saved.bartenderSpeech?.donorNickname ?? '',
            tier: saved.danceTier ?? 'SMALL',
            style: interruptedDanceStyle,
            durationMs: getDanceDurationMs(interruptedDanceStyle),
            thanksText: saved.bartenderSpeech?.text ?? '',
            donorUserId: saved.danceDonorUserId ?? undefined,
            donorAvatarUrl: saved.bartenderSpeech?.donorAvatarUrl,
            createdAt: now,
          },
          ...existingPendingDances,
        ]
      : existingPendingDances;

    const mergedConfig = {
      ...fallback.config,
      ...(saved.config ?? {}),
      showSafeZone: false,
    };

    return {
      ...fallback,
      ...saved,
      config: mergedConfig,
      activeDrink: restoredActive,
      secondaryDrink: null,
      activeSlots: [restoredActive, null],
      vipQueue: Array.isArray(saved.vipQueue) ? saved.vipQueue.filter(isKnownRecipeOrder) : [],
      normalQueue: Array.isArray(saved.normalQueue) ? saved.normalQueue.filter(isKnownRecipeOrder) : [],
      finishedShelf: Array.isArray(saved.finishedShelf) ? saved.finishedShelf.filter(isKnownRecipeOrder) : [],
      inventory: reconcileInventorySlots(saved.inventory, mergedConfig.defaultCapacityMl),
      todayDoneCount: typeof saved.todayDoneCount === 'number' ? saved.todayDoneCount : 0,
      sessionVipCount: typeof saved.sessionVipCount === 'number' ? saved.sessionVipCount : 0,
      bartenderMood: resolveRestoredBartenderMood(saved, restoredActive, now),
      bartenderSpeech: hasActiveSpeech ? saved.bartenderSpeech : null,
      danceUntil: 0,
      waveUntil: wasDancing && saved.waveUntil === savedDanceUntil ? 0 : (saved.waveUntil ?? fallback.waveUntil),
      pendingDanceSpeechUntil: 0,
      pendingDances: recoveredPendingList,
      vipLeaderboard: Array.isArray(saved.vipLeaderboard) ? saved.vipLeaderboard : [],
      recentGiftEventIds: Array.isArray(saved.recentGiftEventIds) ? saved.recentGiftEventIds : [],
      giftBursts: Array.isArray(saved.giftBursts) ? saved.giftBursts : [],
      socialThanksLog: Array.isArray(saved.socialThanksLog) ? saved.socialThanksLog : [],
      guestBubbles: Array.isArray(saved.guestBubbles) ? saved.guestBubbles : [],
      unlockedToppingUserIds: mergedUnlocked,
      vipUsers: saved.vipUsers ?? {},
      followedUserIds: Array.isArray(saved.followedUserIds) ? saved.followedUserIds : [],
      customerHistory: saved.customerHistory ?? {},
    };
  } catch {
    return fallback;
  }
}

const initialCreated = createInitialDrinkBarState();
const initialUnpersistedBase: DrinkBarLiveState = {
  ...initialCreated,
  config: {
    ...initialCreated.config,
    mishapRatePercent: loadStoredMishapRate(),
    idleAutoOrderEnabled: loadStoredIdleAutoOrder(),
    idleAutoOrderUpdatedAt: 0,
    joinGreetingEnabled: loadStoredJoinGreeting(),
    joinGreetingUpdatedAt: 0,
    themeId: resolveInitialDrinkBarTheme(),
    themeUpdatedAt: 0,
  },
  unlockedToppingUserIds: loadStoredUnlockedUsers(),
};
const initialBase: DrinkBarLiveState = loadPersistedLiveState(initialUnpersistedBase);
sharedSoundEngine.setTheme(resolveEffectiveThemeId(initialBase, Date.now()));
const initialIsMirror = detectIsMirrorPreview();
const initialLanes = reconcileGuestLanes(
  {},
  initialBase.vipQueue,
  initialBase.normalQueue,
  initialBase.activeDrink ? normalizeUserId(initialBase.activeDrink.user) : null
);

function hasAnyKeys(obj: Record<string, unknown>): boolean {
  for (const _ in obj) return true;
  return false;
}

function resolveDepartingPhase(guest: DepartingGuest, now: number): DepartingGuest['phase'] {
  if (now < guest.pickupAt) return 'REACHING';
  if (now < guest.celebrateUntil) return 'CELEBRATING';
  return 'EXITING';
}

function hasExpiredCelebration(
  celebrating: Readonly<Record<string, CelebratingGuestState>>,
  now: number
): boolean {
  for (const key in celebrating) {
    if (celebrating[key].expiresAt <= now) return true;
  }
  return false;
}

function hasDepartingStateTransition(
  departingGuests: readonly DepartingGuest[],
  now: number
): boolean {
  for (const guest of departingGuests) {
    if (guest.removeAt <= now) return true;
    if (resolveDepartingPhase(guest, now) !== guest.phase) return true;
  }
  return false;
}

export const useDrinkBarStore = create<DrinkBarStore>((set, get) => {
  let activeBatchPeakByUserKey: Record<string, number> = {};

  const commitLiveState = (
    nextState: DrinkBarLiveState,
    effects?: QueueStepSideEffects
  ): void => {
    const totalOrdersCount =
      nextState.vipQueue.length + nextState.normalQueue.length + (nextState.activeDrink ? 1 : 0);
    drinkBarTts.setOrderStormActive(totalOrdersCount >= ORDER_STORM.LEVEL_1_ORDERS);

    const prevStore = get();
    // Fast-path: skip allocations and Zustand re-renders on pure idle frames when nothing changed
    if (
      !effects?.ttsHint &&
      !effects?.prewarmDonate &&
      !prevStore.activeBulletinAlert &&
      prevStore.bulletinPriorityQueue.length === 0 &&
      prevStore.activeDrink === null &&
      nextState.activeDrink === null &&
      prevStore.vipQueue.length === 0 &&
      nextState.vipQueue.length === 0 &&
      prevStore.normalQueue.length === 0 &&
      nextState.normalQueue.length === 0 &&
      (prevStore.pendingDances?.length ?? 0) === 0 &&
      (nextState.pendingDances?.length ?? 0) === 0 &&
      prevStore.bartenderSpeech === nextState.bartenderSpeech &&
      prevStore.guestBubbles === nextState.guestBubbles &&
      prevStore.inventory === nextState.inventory &&
      prevStore.departingGuests.length === 0 &&
      !hasAnyKeys(prevStore.celebratingByOrderId as Record<string, unknown>) &&
      !hasAnyKeys(prevStore.guestLaneByOrderId as Record<string, unknown>) &&
      prevStore.bartenderMood === nextState.bartenderMood &&
      prevStore.todayDoneCount === nextState.todayDoneCount &&
      prevStore.speedBoostUntil === nextState.speedBoostUntil &&
      prevStore.waveUntil === nextState.waveUntil &&
      prevStore.danceUntil === nextState.danceUntil &&
      prevStore.turboUntil === nextState.turboUntil &&
      prevStore.turboPausedRemainingMs === nextState.turboPausedRemainingMs &&
      prevStore.giftSpectacle === nextState.giftSpectacle &&
      prevStore.honoraryOwner === nextState.honoraryOwner &&
      prevStore.freeToppingTreat === nextState.freeToppingTreat &&
      prevStore.themeTreat === nextState.themeTreat &&
      prevStore.giftBursts === nextState.giftBursts &&
      prevStore.lastGiftEvent === nextState.lastGiftEvent &&
      prevStore.socialThanks === nextState.socialThanks &&
      prevStore.unlockedToppingUserIds === nextState.unlockedToppingUserIds &&
      prevStore.followedUserIds === nextState.followedUserIds &&
      prevStore.vipUsers === nextState.vipUsers &&
      prevStore.config === nextState.config
    ) {
      return;
    }

    const now = Date.now();
    // BẢNG TIN only rotates its own slides and topping-unlock news: orders, brewing and finished cups
    // never write to it (they have the speech bubble, the queue strip and the TTS)
    const bulletinStep = reconcileBulletinPriorityQueue(
      prevStore.activeBulletinAlert,
      prevStore.bulletinPriorityQueue,
      now
    );
    const nextBulletinActive = bulletinStep.active;
    const nextBulletinQueue = bulletinStep.queue;
    const bulletinChanged = bulletinStep.changed;

    drinkBarTts.setTurboActive(now < (nextState.turboUntil ?? 0) || (nextState.turboPausedRemainingMs ?? 0) > 0);
    const shouldExciteManeki =
      effects?.ttsHint?.kind === 'order' ||
      effects?.ttsHint?.kind === 'donate' ||
      Boolean(effects?.prewarmDonate);

    // Fast-path for pure brewing/showcase progress frames: when queues & active order identity/phase
    // are unchanged and no celebrating/departing transition is due right now, skip lane/Set/Map allocations!
    if (
      !shouldExciteManeki &&
      !bulletinChanged &&
      prevStore.vipQueue === nextState.vipQueue &&
      prevStore.normalQueue === nextState.normalQueue &&
      (prevStore.activeDrink?.orderId ?? null) === (nextState.activeDrink?.orderId ?? null) &&
      (prevStore.activeDrink?.phase ?? null) === (nextState.activeDrink?.phase ?? null) &&
      !hasExpiredCelebration(prevStore.celebratingByOrderId, now) &&
      !hasDepartingStateTransition(prevStore.departingGuests, now)
    ) {
      set(nextState);
      return;
    }

    if (nextState.activeDrink) {
      const activeUserKey = normalizeUserId(nextState.activeDrink.user);
      const queuedForActive =
        nextState.vipQueue.filter((o) => normalizeUserId(o.user) === activeUserKey).length +
        nextState.normalQueue.filter((o) => normalizeUserId(o.user) === activeUserKey).length;
      const observedBatchCount = 1 + queuedForActive;
      const hintedBatchCount =
        effects?.ttsHint?.kind === 'ready' ? (effects.ttsHint.batchCupsCount ?? 1) : 1;
      activeBatchPeakByUserKey[activeUserKey] = Math.max(
        activeBatchPeakByUserKey[activeUserKey] ?? 0,
        observedBatchCount,
        hintedBatchCount
      );
    }
    const nextManekiUntil = shouldExciteManeki
      ? now + GAMEPLAY_LIMITS.MANEKI_NEKO_EXCITED_MS
      : undefined;
    const prevLanes = prevStore.guestLaneByOrderId;
    const prevUserLanes = prevStore.guestLaneByUserKey;
    const { userLanes: nextUserLanes, orderLanes: nextLanes } = reconcileGuestLanes(
      prevUserLanes,
      nextState.vipQueue,
      nextState.normalQueue,
      nextState.activeDrink ? normalizeUserId(nextState.activeDrink.user) : null
    );

    const prevVisible = [...prevStore.vipQueue, ...prevStore.normalQueue].slice(
      0,
      GAMEPLAY_LIMITS.MAX_GUEST_SLOTS
    );
    const nextVisible = [...nextState.vipQueue, ...nextState.normalQueue].slice(
      0,
      GAMEPLAY_LIMITS.MAX_GUEST_SLOTS
    );
    const nextVisibleIds = new Set(nextVisible.map((o) => o.orderId));

    // 1. Reconcile in-queue celebration states for just-completed drinks matching queued customers
    const nextCelebrating: Record<string, CelebratingGuestState> = {};
    for (const [orderId, celeb] of Object.entries(prevStore.celebratingByOrderId)) {
      if (celeb.expiresAt > now && nextVisibleIds.has(orderId)) {
        nextCelebrating[orderId] = celeb;
      }
    }

    const newlyCompleted: { drink: ActiveDrink; targetLane: GuestLaneIndex }[] = [];
    if (
      prevStore.activeDrink?.phase === 'BREWING' &&
      nextState.activeDrink?.phase === 'SHOWCASE'
    ) {
      newlyCompleted.push({ drink: nextState.activeDrink, targetLane: 0 });
    }

    const thankText = GUEST_THANK_TEXT_MAP[nextState.config.language];
    for (const { drink: completed } of newlyCompleted) {
      const exactMatch = nextVisible.find((order) => order.orderId === completed.orderId);
      if (exactMatch) {
        nextCelebrating[exactMatch.orderId] = {
          expiresAt: now + GUEST_HANDOFF_MS + GUEST_CELEBRATE_MS,
          text: thankText,
          recipeColor: RECIPE_MAP[completed.recipeId].baseColor,
        };
      }
    }

    // 2. Advance & prune departing guests; spawn departing animation when queued guest leaves
    const nextDeparting: DepartingGuest[] = prevStore.departingGuests
      .filter((guest) => guest.removeAt > now)
      .map((guest) => {
        const nextPhase = resolveDepartingPhase(guest, now);
        return nextPhase === guest.phase ? guest : { ...guest, phase: nextPhase };
      });

    const existingDepartingIds = new Set(nextDeparting.map((g) => g.order.orderId));
    const existingDepartingUserKeys = new Set(
      nextDeparting.map((g) => normalizeUserId(g.order.user))
    );

    // 2a. Spawn dedicated center-counter pickup & departure animation synchronized 1:1 with SHOWCASE slide -> handoff -> takeaway
    for (const { drink: completed, targetLane } of newlyCompleted) {
      if (existingDepartingIds.has(completed.orderId)) {
        continue;
      }
      const userKey = normalizeUserId(completed.user);
      const remainingOrdersForUser =
        nextState.vipQueue.filter((o) => normalizeUserId(o.user) === userKey).length +
        nextState.normalQueue.filter((o) => normalizeUserId(o.user) === userKey).length;
      // When ordering multiple drinks at once, only step up to pickup when the entire batch is completed
      if (remainingOrdersForUser > 0) {
        continue;
      }
      if (existingDepartingUserKeys.has(userKey)) {
        continue;
      }

      const trackedPeak = activeBatchPeakByUserKey[userKey] ?? 1;
      const hintedCups =
        effects?.ttsHint?.kind === 'ready' ? (effects.ttsHint.batchCupsCount ?? 1) : 1;
      const batchCups = Math.max(1, hintedCups, trackedPeak);
      delete activeBatchPeakByUserKey[userKey];
      const pickupAt = now + GUEST_HANDOFF_MS;
      const celebrateUntil = pickupAt + GUEST_CELEBRATE_MS;
      nextDeparting.push({
        order: completed,
        lane: targetLane,
        row: 0,
        slotIndex: 0,
        totalSlotsAtLeave: Math.max(1, prevVisible.length),
        isCenterPickup: true,
        deliveredCupsCount: batchCups > 1 ? batchCups : undefined,
        pickupAt,
        celebrateUntil,
        removeAt: celebrateUntil + GUEST_EXIT_MS,
        phase: 'REACHING',
        bubbleText: thankText,
        recipeColor: RECIPE_MAP[completed.recipeId].baseColor,
      });
      existingDepartingIds.add(completed.orderId);
      existingDepartingUserKeys.add(userKey);
    }

    const stillQueuedOrderIds = new Set<string>([
      ...nextState.vipQueue.map((o) => o.orderId),
      ...nextState.normalQueue.map((o) => o.orderId),
    ]);
    if (nextState.activeDrink) {
      stillQueuedOrderIds.add(nextState.activeDrink.orderId);
    }

    const stillQueuedUserKeys = new Set<string>([
      ...nextState.vipQueue.map((o) => normalizeUserId(o.user)),
      ...nextState.normalQueue.map((o) => normalizeUserId(o.user)),
    ]);
    if (nextState.activeDrink) {
      stillQueuedUserKeys.add(normalizeUserId(nextState.activeDrink.user));
    }
    for (const trackedUserKey of Object.keys(activeBatchPeakByUserKey)) {
      if (!stillQueuedUserKeys.has(trackedUserKey)) {
        delete activeBatchPeakByUserKey[trackedUserKey];
      }
    }

    for (let prevIdx = 0; prevIdx < prevVisible.length; prevIdx += 1) {
      const prevOrder = prevVisible[prevIdx];
      const prevUserKey = normalizeUserId(prevOrder.user);
      if (
        nextVisibleIds.has(prevOrder.orderId) ||
        stillQueuedOrderIds.has(prevOrder.orderId) ||
        existingDepartingIds.has(prevOrder.orderId) ||
        stillQueuedUserKeys.has(prevUserKey) ||
        existingDepartingUserKeys.has(prevUserKey)
      ) {
        continue;
      }
      const lane = prevLanes[prevOrder.orderId] ?? 0;
      const row = computeRowInLane(prevVisible, prevLanes, prevOrder.orderId, lane);
      const remainingCount = nextVisible.length;
      const prevCeleb = prevStore.celebratingByOrderId[prevOrder.orderId];
      // Skip stationary pause when several customers behind are shifting forward
      const celebrateDuration = remainingCount >= 4 ? 0 : GUEST_CELEBRATE_MS;
      const celebrateUntil =
        prevCeleb && prevCeleb.expiresAt > now
          ? Math.min(prevCeleb.expiresAt, now + celebrateDuration)
          : now + celebrateDuration;
      const initialPhase: DepartingGuest['phase'] =
        now >= celebrateUntil ? 'EXITING' : 'CELEBRATING';

      nextDeparting.push({
        order: prevOrder,
        lane,
        row,
        slotIndex: prevIdx,
        totalSlotsAtLeave: prevVisible.length,
        pickupAt: now,
        celebrateUntil,
        removeAt: celebrateUntil + GUEST_EXIT_MS,
        phase: initialPhase,
        bubbleText: thankText,
        recipeColor: RECIPE_MAP[prevOrder.recipeId].baseColor,
      });
    }

    const lanesChanged =
      !areLanesEqual(prevLanes, nextLanes) || !areLanesEqual(prevUserLanes, nextUserLanes);
    const celebChanged = !areCelebratingEqual(prevStore.celebratingByOrderId, nextCelebrating);
    const departChanged = !areDepartingEqual(prevStore.departingGuests, nextDeparting);

    if (!lanesChanged && !celebChanged && !departChanged && nextManekiUntil === undefined) {
      set(
        bulletinChanged
          ? {
              ...nextState,
              activeBulletinAlert: nextBulletinActive,
              bulletinPriorityQueue: nextBulletinQueue,
            }
          : nextState
      );
      return;
    }

    set({
      ...nextState,
      ...(lanesChanged
        ? { guestLaneByUserKey: nextUserLanes, guestLaneByOrderId: nextLanes }
        : {}),
      ...(celebChanged ? { celebratingByOrderId: nextCelebrating } : {}),
      ...(departChanged ? { departingGuests: nextDeparting } : {}),
      ...(nextManekiUntil !== undefined ? { manekiExcitedUntil: nextManekiUntil } : {}),
      ...(bulletinChanged
        ? {
            activeBulletinAlert: nextBulletinActive,
            bulletinPriorityQueue: nextBulletinQueue,
          }
        : {}),
    });
  };

  return {
    ...initialBase,
    manekiExcitedUntil: 0,
    config: {
      ...initialBase.config,
      // Keep bottom area naturally clean by default; Host can toggle Safe-Zone grid from Admin
      showSafeZone: false,
    },
    isMirrorPreview: initialIsMirror,
    guestLaneByUserKey: initialLanes.userLanes,
    guestLaneByOrderId: initialLanes.orderLanes,
    celebratingByOrderId: {},
    departingGuests: [],
    seatedGuests: [],
    baristaExpressionTest: null,
    activeMenuCategory: DRINK_CATEGORIES[0].id,
    menuTabHoldUntil: 0,
    toppingBoardFlashUntil: 0,
    activeBulletinAlert: null,
    bulletinPriorityQueue: [],

    setActiveMenuCategory: (category, isManual = false) => {
      if (!(category in DRINK_CATEGORY_MAP)) return;
      set({
        activeMenuCategory: category,
        menuTabHoldUntil: isManual ? Date.now() + MENU_TAB_MANUAL_HOLD_MS : 0,
      });
    },

    advanceMenuCategory: () => {
      const currentCategory = get().activeMenuCategory;
      const currentIdx = DRINK_CATEGORIES.findIndex((cat) => cat.id === currentCategory);
      const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % DRINK_CATEGORIES.length : 0;
      set({
        activeMenuCategory: DRINK_CATEGORIES[nextIdx].id,
        menuTabHoldUntil: 0,
      });
    },

    testBaristaExpression: (expression) => {
      set({ baristaExpressionTest: { expression, requestedAt: Date.now() } });
    },

    tick: (dtSec: number) => {
      const now = Date.now();
      const { state, effects } = advanceDrinkBarTick(
        get().getSnapshot(),
        dtSec,
        now,
        drinkBarTts.isDonateSpeaking()
      );
      commitLiveState(state, effects);
      runSideEffects(state, effects, () => get().activatePendingDance());
      const isShopIdle =
        !state.config.ordersPaused &&
        state.activeDrink === null &&
        state.vipQueue.length === 0 &&
        state.normalQueue.length === 0 &&
        (state.pendingDances?.length ?? 0) === 0 &&
        now >= state.danceUntil;
      drinkBarTts.updateShopIdleState(isShopIdle, state.config.language);
    },

    processChat: (user, text, isFollower = false) => {
      const now = Date.now();
      const { state, effects } = applyChatToState(
        get().getSnapshot(),
        user,
        text,
        now,
        Boolean(isFollower)
      );
      commitLiveState(state, effects);
      runSideEffects(state, effects);
      if (effects.ttsHint || effects.soundToPlay || effects.sfxToPlay) {
        return;
      }
      const greetingMatch = matchChatGreeting(text);
      if (!greetingMatch) {
        return;
      }
      const curr = get();
      const isEnabled = curr.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
      if (!isEnabled || curr.config.ordersPaused) {
        return;
      }
      if (now < curr.danceUntil || (curr.pendingDances?.length ?? 0) > 0) {
        return;
      }
      const userKey = normalizeUserId(user);
      const isReturningFollower =
        Boolean(isFollower) || (curr.unlockedToppingUserIds ?? []).includes(userKey);
      const thresholds = resolveJoinGreetingThresholds(isReturningFollower);
      const waitingOrdersCount = curr.vipQueue.length + curr.normalQueue.length;
      if (waitingOrdersCount > thresholds.maxWaitingOrders) {
        return;
      }
      const cleanNickname = user.nickname.trim();
      if (ROOM_JOIN_GREETING_RULES.IGNORED_NICKNAMES.includes(cleanNickname.toLowerCase())) {
        return;
      }
      const prevUserGreetAt = lastJoinGreetAtByUser.get(userKey) ?? 0;
      if (now - prevUserGreetAt < ROOM_JOIN_GREETING_RULES.PER_USER_COOLDOWN_MS) {
        return;
      }
      if (now - lastJoinGreetAt < thresholds.globalCooldownMs) {
        return;
      }
      if (
        !drinkBarTts.enqueueChatGreeting(
          cleanNickname,
          curr.config.language,
          greetingMatch.isSisterGreeting,
          isReturningFollower
        )
      ) {
        return;
      }
      lastJoinGreetAt = now;
      rememberGreetedUser(userKey, now);
      const bubbleText = formatChatGreetingBubble(
        cleanNickname,
        curr.config.language,
        greetingMatch.isSisterGreeting,
        GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
      );
      const nextMood = curr.bartenderMood === 'IDLE' ? 'HAPPY' : curr.bartenderMood;
      set((prev) => ({
        bartenderSpeech: {
          text: bubbleText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: Math.max(prev.waveUntil, now + GAMEPLAY_LIMITS.WAVE_DURATION_MS),
        bartenderMood: nextMood,
      }));
    },

    processLikes: (count) => {
      const now = Date.now();
      const { state, effects } = applyLikesToState(get().getSnapshot(), count, now);
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    testMishap: (kind) => {
      const { state, effects } = enqueueMishapTestOrder(get().getSnapshot(), kind, Date.now());
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    processGift: (user, coins, eventId, giftName, combo) => {
      const now = Date.now();
      const currSnapshot = get().getSnapshot();
      const { state, effects } = applyGiftToState(currSnapshot, user, coins, now, eventId, giftName, combo);
      if (state === currSnapshot) return;
      commitLiveState(state, effects);
      runSideEffects(state, effects, () => get().activatePendingDance());
    },

    updateViewerCount: (viewerCount) => {
      if (!Number.isFinite(viewerCount) || viewerCount <= 0) return;
      lastKnownViewerCount = Math.round(viewerCount);
      lastViewerCountAt = Date.now();
    },

    processRoomJoin: (user, source, isFollowerFromEvent = false) => {
      const now = Date.now();
      const userKey = normalizeUserId(user);
      get().markUsersOnline([userKey]);
      if (isFollowerFromEvent) {
        get().unlockUserToppings(userKey, true, { nickname: user.nickname, silent: true });
      }

      const curr = get();
      const isEnabled =
        curr.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
      if (!isEnabled || curr.config.ordersPaused) {
        return;
      }
      if (now < curr.danceUntil || (curr.pendingDances?.length ?? 0) > 0) {
        return;
      }

      const unlockedUsers = curr.unlockedToppingUserIds ?? [];
      const isReturningFollower =
        Boolean(isFollowerFromEvent) || unlockedUsers.includes(userKey);
      const thresholds = resolveJoinGreetingThresholds(isReturningFollower);

      const waitingOrdersCount = curr.vipQueue.length + curr.normalQueue.length;
      if (waitingOrdersCount > thresholds.maxWaitingOrders) {
        return;
      }

      const cleanNickname = user.nickname.trim();
      if (ROOM_JOIN_GREETING_RULES.IGNORED_NICKNAMES.includes(cleanNickname.toLowerCase())) {
        return;
      }

      const isManualTest = source === 'SIMULATOR';
      if (!isManualTest) {
        if (!isViewerCountQuiet(now, thresholds.maxViewers)) return;
        if (hasOrderInShop(curr, userKey)) return;
        const prevUserGreetAt = lastJoinGreetAtByUser.get(userKey) ?? 0;
        if (now - prevUserGreetAt < ROOM_JOIN_GREETING_RULES.PER_USER_COOLDOWN_MS) return;
        if (now - lastJoinGreetAt < thresholds.globalCooldownMs) {
          // Too soon after the last greeting: keep them for a batched "chào A, B với C" a moment later
          if (!isReturningFollower) rememberPendingJoin({ nickname: cleanNickname, userKey, at: now });
          return;
        }
      }

      const companions = isReturningFollower || isManualTest ? [] : takePendingJoinCompanions(userKey, now);
      if (
        !drinkBarTts.enqueueRoomJoinGreeting(
          cleanNickname,
          curr.config.language,
          isReturningFollower,
          companions.map((companion) => companion.nickname)
        )
      ) {
        companions.forEach(rememberPendingJoin);
        if (!isReturningFollower && !isManualTest) rememberPendingJoin({ nickname: cleanNickname, userKey, at: now });
        return;
      }

      if (!isManualTest) {
        lastJoinGreetAt = now;
        rememberGreetedUser(userKey, now);
        companions.forEach((companion) => rememberGreetedUser(companion.userKey, now));
      }

      const bubbleText = formatJoinGreetingBubble(
        cleanNickname,
        curr.config.language,
        GAMEPLAY_LIMITS.SPEECH_MAX_CHARS,
        isReturningFollower
      );
      const nextMood = curr.bartenderMood === 'IDLE' ? 'HAPPY' : curr.bartenderMood;
      set((prev) => ({
        bartenderSpeech: {
          text: bubbleText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: Math.max(prev.waveUntil, now + GAMEPLAY_LIMITS.WAVE_DURATION_MS),
        bartenderMood: nextMood,
      }));
    },

    markUsersOnline: (userIds) => {
      if (userIds.length === 0) return;
      const currSnapshot = get().getSnapshot();
      const next = markUsersActiveInState(currSnapshot, userIds, Date.now());
      if (next !== currSnapshot) {
        set({ normalQueue: next.normalQueue });
      }
    },

  setLanguage: (language) => {
    drinkBarTts.setLanguage(language);
    set((prev) => ({
      config: { ...prev.config, language },
    }));
  },

  setBrewDuration: (sec) => {
    const clamped = Math.max(
      GAMEPLAY_LIMITS.MIN_BREW_DURATION_SEC,
      Math.min(GAMEPLAY_LIMITS.MAX_BREW_DURATION_SEC, Math.round(sec))
    );
    set((prev) => ({
      config: { ...prev.config, brewDurationSec: clamped },
    }));
  },

  setSfxEnabled: (sfxEnabled) => {
    drinkBarAudio.setEnabled(sfxEnabled);
    set((prev) => ({
      config: { ...prev.config, sfxEnabled },
    }));
  },

  setMusicEnabled: (sfxMusicEnabled) => {
    drinkBarAudio.setMusicEnabled(sfxMusicEnabled);
    set((prev) => ({
      config: { ...prev.config, sfxMusicEnabled },
    }));
  },

  setBgmEnabled: (bgmEnabled) => {
    drinkBarAudio.setBgmEnabled(bgmEnabled);
    set((prev) => ({
      config: { ...prev.config, bgmEnabled },
    }));
  },

  setTtsEnabled: (ttsEnabled) => {
    drinkBarTts.setEnabled(ttsEnabled);
    set((prev) => ({
      config: { ...prev.config, ttsEnabled },
    }));
    if (!ttsEnabled && activePendingDancePlan) {
      get().activatePendingDance();
    }
  },

  setMasterVolume: (masterVolume) => {
    const clamped = Math.max(0, Math.min(1, masterVolume));
    drinkBarAudio.setMasterVolume(clamped);
    drinkBarTts.setMasterVolume(clamped);
    set((prev) => ({
      config: { ...prev.config, masterVolume: clamped },
    }));
  },

  setMicMode: (micMode) => {
    drinkBarAudio.setMicMode(micMode);
    set((prev) => ({
      config: { ...prev.config, micMode },
    }));
  },

  setShowSafeZone: (showSafeZone) => {
    set((prev) => ({
      config: { ...prev.config, showSafeZone },
    }));
  },

  setShowVipLeaderboard: (showVipLeaderboard) => {
    set((prev) => ({
      config: { ...prev.config, showVipLeaderboard },
    }));
  },

  setSpeechBannerDonateOnly: (speechBannerDonateOnly) => {
    set((prev) => ({
      config: { ...prev.config, speechBannerDonateOnly },
    }));
  },

  setGiftOverlaySfxVolume: (volume) => {
    const giftOverlaySfxVolume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0;
    set((prev) => ({
      config: { ...prev.config, giftOverlaySfxVolume },
    }));
  },

  setMishapRate: (ratePercent) => {
    const mishapRatePercent = clampMishapRate(ratePercent);
    saveStoredMishapRate(mishapRatePercent);
    set((prev) => ({
      config: { ...prev.config, mishapRatePercent },
    }));
  },

    completeNow: () => {
      const now = Date.now();
      const { state, effects } = completeActiveDrink(get().getSnapshot(), now);
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    addTopping: (toppingId) => {
      const now = Date.now();
      const { state, effects } = addToppingToActiveDrink(
        get().getSnapshot(),
        toppingId,
        now
      );
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    setBrewProgress: (progress: number) => {
      const now = Date.now();
      const { state, effects } = setBrewProgressOnState(
        get().getSnapshot(),
        progress,
        now
      );
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    nextCustomer: () => {
      const now = Date.now();
      const snapshot = get().getSnapshot();
      if (snapshot.activeDrink && snapshot.activeDrink.phase === 'BREWING') {
        const finished = completeActiveDrink(snapshot, now);
        const promoted = promoteNextFromQueue(
          { ...finished.state, activeDrink: null },
          now
        );
        commitLiveState(promoted, finished.effects);
        runSideEffects(promoted, finished.effects);
        return;
      }

      const cleared: DrinkBarLiveState = {
        ...snapshot,
        activeDrink: null,
      };
      const promoted = promoteNextFromQueue(cleared, now);
      commitLiveState(promoted);
      if (promoted.activeDrink) {
        drinkBarAudio.play('pour');
        drinkBarTts.enqueueStartBrew(
          promoted.activeDrink.user.nickname,
          promoted.activeDrink.recipeId,
          promoted.config.language
        );
      }
    },

    clearShelf: () => {
      set({ finishedShelf: [] });
    },

    resetToDefaultEmpty: () => {
      const resetEpoch = Math.max(Date.now(), (get().resetEpoch ?? 0) + 1);
      clearPendingDanceSync();
      announcedReadyOrderIds.clear();
      activeBatchPeakByUserKey = {};
      const emptyState = createEmptyResetDrinkBarState(get().config, resetEpoch);
      drinkBarAudio.stopBrewingSfx();
      drinkBarAudio.stopDanceMusic();
      drinkParticles.clearDanceParticles();
      drinkBarTts.setOrderStormActive(false);
      drinkBarTts.setTurboActive(false);
      drinkBarTts.stopAll();
      set({
        ...emptyState,
        manekiExcitedUntil: 0,
        guestLaneByUserKey: {},
        guestLaneByOrderId: {},
        celebratingByOrderId: {},
        departingGuests: [],
        activeBulletinAlert: null,
        bulletinPriorityQueue: [],
      });
      drinkBarTts.updateShopIdleState(true, emptyState.config.language);
      drinkBarTts.triggerIdlePromptSoon(900);
      drinkBarAudio.play('chime');
    },

    prepareIdleSleep: () => {
      const resetEpoch = Math.max(Date.now(), (get().resetEpoch ?? 0) + 1);
      clearPendingDanceSync();
      activeBatchPeakByUserKey = {};
      const emptyState = createEmptyResetDrinkBarState(get().config, resetEpoch);
      drinkBarAudio.stopBrewingSfx();
      drinkBarAudio.stopDanceMusic();
      drinkParticles.clearDanceParticles();
      drinkBarTts.setOrderStormActive(false);
      drinkBarTts.setTurboActive(false);
      drinkBarTts.stopAll();
      set({
        ...emptyState,
        manekiExcitedUntil: 0,
        guestLaneByUserKey: {},
        guestLaneByOrderId: {},
        celebratingByOrderId: {},
        departingGuests: [],
        activeBulletinAlert: null,
        bulletinPriorityQueue: [],
      });
      drinkBarTts.setBaristaDozing(true);
      drinkBarTts.updateShopIdleState(true, emptyState.config.language);
    },

    activatePendingDance: () => {
      const plan = activePendingDancePlan;
      if (!plan) return;
      clearPendingDanceSync();
      const now = Date.now();
      const { state, effects } = activatePendingDanceOnState(
        get().getSnapshot(),
        plan,
        now
      );
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    triggerRushFatigue: () => {
      clearPendingDanceSync();
      const now = Date.now();
      const { state, effects } = triggerManualRushFatigue(get().getSnapshot(), now);
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    processSocial: (user, kind) => {
      const now = Date.now();
      const currSnapshot = get().getSnapshot();
      const { state, effects } = applySocialToState(currSnapshot, user, kind, now);
      if (state === currSnapshot) return;
      saveStoredUnlockedUsers(state.unlockedToppingUserIds);
      commitLiveState(state, effects);
      const cleanUserId = normalizeUserId(user);
      const afterCommit = get();
      const queued = enqueueBulletinPriorityItem(
        afterCommit.activeBulletinAlert,
        afterCommit.bulletinPriorityQueue,
        {
          id: `unlock_${cleanUserId}_${now}`,
          dedupeKey: `unlock_${cleanUserId}`,
          kind: 'UNLOCK',
          pair: buildBulletinUnlockPair(user.nickname),
        },
        now
      );
      set({
        toppingBoardFlashUntil: now + TOPPING_BOARD_FLASH_MS,
        activeBulletinAlert: queued.active,
        bulletinPriorityQueue: queued.queue,
      });
      runSideEffects(state, effects);
    },

    clearHonoraryOwner: () => {
      commitLiveState(clearHonoraryOwnerOnState(get().getSnapshot(), Date.now()));
    },

    triggerTurboBoost: () => {
      const now = Date.now();
      const { state, effects } = triggerManualTurboBoost(get().getSnapshot(), now);
      commitLiveState(state, effects);
      runSideEffects(state, effects);
    },

    triggerTikTokDance: (tier = 'MEDIUM', danceStyle, tempoScale = 1) => {
      const now = Date.now();
      const safeTempoScale = clampDanceTestTempo(tempoScale);
      if (danceStyle) drinkBarAudio.setNextDanceTestTempo(danceStyle, safeTempoScale);
      const { state, effects } = triggerManualTikTokDance(
        get().getSnapshot(),
        tier,
        now,
        danceStyle,
        danceStyle ? safeTempoScale : 1
      );
      commitLiveState(state, effects);
      runSideEffects(state, effects, () => get().activatePendingDance());
    },

    restockRecipe: (recipeId, addMl) => {
      const next = restockRecipeInState(get().getSnapshot(), recipeId, addMl, Date.now());
      commitLiveState(next);
      drinkBarAudio.play('chime');
    },

    restockAll: () => {
      const next = restockAllInState(get().getSnapshot(), Date.now());
      commitLiveState(next);
      drinkBarAudio.play('chime');
    },

    setDefaultCapacity: (capacityMl) => {
      const next = setDefaultCapacityInState(get().getSnapshot(), capacityMl, Date.now());
      commitLiveState(next);
    },

    setAutoRestock: (autoRestockEnabled) => {
      set((prev) => ({
        config: { ...prev.config, autoRestockEnabled },
      }));
    },

    setUnlimitedInventory: (unlimitedInventory) => {
      set((prev) => ({
        config: { ...prev.config, unlimitedInventory },
      }));
    },

    setMaxOrdersPerUser: (maxOrdersPerUser) => {
      const normalized = maxOrdersPerUser <= 0 ? 0 : Math.max(1, Math.min(20, Math.round(maxOrdersPerUser)));
      set((prev) => ({
        config: { ...prev.config, maxOrdersPerUser: normalized },
      }));
    },

    setOrdersPaused: (ordersPaused, updatedAt, silent = false) => {
      const curr = get();
      const currTs = curr.config.ordersPausedUpdatedAt ?? 0;
      const nextTs = updatedAt ?? Date.now();
      if (updatedAt !== undefined && updatedAt < currTs) {
        return;
      }

      const prevPaused = Boolean(curr.config.ordersPaused);
      if (prevPaused === ordersPaused) {
        if (nextTs > currTs) {
          set((prev) => ({
            config: { ...prev.config, ordersPausedUpdatedAt: nextTs },
          }));
        }
        return;
      }

      const now = Date.now();
      const lang = curr.config.language;
      if (silent) {
        set((prev) => ({
          config: { ...prev.config, ordersPaused, ordersPausedUpdatedAt: nextTs },
        }));
        return;
      }

      const msg = getMessages(lang);
      const speechText = ordersPaused ? msg.ordersPausedSpeech : msg.ordersResumedSpeech;
      set((prev) => ({
        config: { ...prev.config, ordersPaused, ordersPausedUpdatedAt: nextTs },
        bartenderSpeech: {
          text: speechText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: Math.max(prev.waveUntil, now + GAMEPLAY_LIMITS.WAVE_DURATION_MS),
        lastEventAt: now,
      }));
      drinkBarAudio.play('chime');
      drinkBarTts.enqueueOrdersPaused(ordersPaused, lang);
    },

    setIdleAutoOrderEnabled: (idleAutoOrderEnabled, updatedAt) => {
      const curr = get();
      const currTs = curr.config.idleAutoOrderUpdatedAt ?? 0;
      const nextTs = updatedAt ?? Date.now();
      if (updatedAt !== undefined && updatedAt < currTs) {
        return;
      }
      saveStoredIdleAutoOrder(idleAutoOrderEnabled);
      set((prev) => ({
        config: {
          ...prev.config,
          idleAutoOrderEnabled,
          idleAutoOrderUpdatedAt: Math.max(currTs, nextTs),
        },
      }));
    },

    setJoinGreetingEnabled: (joinGreetingEnabled, updatedAt) => {
      const curr = get();
      const currTs = curr.config.joinGreetingUpdatedAt ?? 0;
      const nextTs = updatedAt ?? Date.now();
      if (updatedAt !== undefined && updatedAt < currTs) {
        return;
      }
      saveStoredJoinGreeting(joinGreetingEnabled);
      set((prev) => ({
        config: {
          ...prev.config,
          joinGreetingEnabled,
          joinGreetingUpdatedAt: Math.max(currTs, nextTs),
        },
      }));
    },

    setThemeId: (themeId, updatedAt) => {
      if (!isDrinkBarThemeId(themeId)) {
        return;
      }
      const curr = get();
      const currTs = curr.config.themeUpdatedAt ?? 0;
      const nextTs = updatedAt ?? Date.now();
      if (updatedAt !== undefined && updatedAt < currTs) {
        return;
      }
      saveStoredDrinkBarTheme(themeId);
      sharedSoundEngine.setTheme(themeId);
      set((prev) => ({
        config: {
          ...prev.config,
          themeId,
          themeUpdatedAt: Math.max(currTs, nextTs),
        },
      }));
    },

    speakCustomText: (text, showBubble = true) => {
      const clean = text.trim().slice(0, GAMEPLAY_LIMITS.MANUAL_TTS_MAX_CHARS).trim();
      if (!clean) return;
      const curr = get();
      drinkBarTts.enqueueCustomSpeech(clean, curr.config.language);

      if (!showBubble) {
        return;
      }

      const now = Date.now();
      const maxChars = GAMEPLAY_LIMITS.SPEECH_MAX_CHARS;
      const bubbleText =
        clean.length > maxChars ? `${clean.slice(0, maxChars - 1).trim()}…` : clean;
      const nextMood = curr.bartenderMood === 'IDLE' ? 'HAPPY' : curr.bartenderMood;

      set({
        bartenderSpeech: {
          text: bubbleText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: now + GAMEPLAY_LIMITS.WAVE_DURATION_MS,
        bartenderMood: nextMood,
      });
    },

    unlockUserToppings: (userId, unlocked = true, options) => {
      const clean = userId.trim().toLowerCase();
      if (!clean) return;
      const explicitName = options?.nickname?.trim();
      const rawId = userId.trim();
      const fallbackReadable = rawId.toLowerCase().startsWith('viewer_')
        ? rawId.slice('viewer_'.length).replace(/_/g, ' ').trim() || rawId
        : rawId;
      const displayName = explicitName || fallbackReadable;

      const now = Date.now();
      const curr = get();
      const prevList = curr.unlockedToppingUserIds ?? [];
      const wasUnlocked = prevList.includes(clean);
      let nextState = unlockUserToppingsInState(curr.getSnapshot(), clean, unlocked);
      if (unlocked) {
        nextState = grantLockedToppingsToUser(nextState, clean);
      }
      saveStoredUnlockedUsers(nextState.unlockedToppingUserIds);
      commitLiveState(nextState);

      const shouldAnnounce = unlocked && !options?.silent && (!wasUnlocked || Boolean(options?.forceAnnounce));
      if (shouldAnnounce) {
        const afterCommit = get();
        const dedupeKey = options?.forceAnnounce ? `unlock_${clean}_${now}` : `unlock_${clean}`;
        const queued = enqueueBulletinPriorityItem(
          afterCommit.activeBulletinAlert,
          afterCommit.bulletinPriorityQueue,
          {
            id: `unlock_${clean}_${now}`,
            dedupeKey,
            kind: 'UNLOCK',
            pair: buildBulletinUnlockPair(displayName),
          },
          now
        );
        const bubbleText = formatToppingUnlockBubble(
          displayName,
          curr.config.language,
          GAMEPLAY_LIMITS.SPEECH_MAX_CHARS,
          wasUnlocked
        );
        set({
          toppingBoardFlashUntil: now + TOPPING_BOARD_FLASH_MS,
          activeBulletinAlert: queued.active,
          bulletinPriorityQueue: queued.queue,
          bartenderSpeech: {
            text: bubbleText,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        });
        drinkBarAudio.play('chime');
        drinkBarTts.enqueueFollowWelcome(displayName, curr.config.language, wasUnlocked);
      }
    },

    applyExternalSnapshot: (snapshot) => {
      const currSnapshot = get().getSnapshot();
      if (!shouldAcceptExternalSnapshot(currSnapshot, snapshot)) {
        return;
      }

      const curr = get();
      const currEpoch = curr.resetEpoch ?? 0;
      const snapEpoch = snapshot.resetEpoch ?? 0;
      const currPausedTs = curr.config.ordersPausedUpdatedAt ?? 0;
      const snapPausedTs = snapshot.config.ordersPausedUpdatedAt ?? 0;
      const shouldKeepLocalPauseState =
        currPausedTs > snapPausedTs ||
        (currPausedTs === snapPausedTs &&
          Boolean(curr.config.ordersPaused) !== Boolean(snapshot.config.ordersPaused) &&
          currPausedTs > 0);
      const resolvedOrdersPaused = shouldKeepLocalPauseState
        ? Boolean(curr.config.ordersPaused)
        : Boolean(snapshot.config.ordersPaused);
      const resolvedPausedUpdatedAt = shouldKeepLocalPauseState ? currPausedTs : snapPausedTs;

      const currIdleAutoTs = curr.config.idleAutoOrderUpdatedAt ?? 0;
      const snapIdleAutoTs = snapshot.config.idleAutoOrderUpdatedAt ?? 0;
      const shouldKeepLocalIdleAuto =
        currIdleAutoTs > snapIdleAutoTs ||
        (currIdleAutoTs === snapIdleAutoTs &&
          Boolean(curr.config.idleAutoOrderEnabled) !==
            Boolean(snapshot.config.idleAutoOrderEnabled) &&
          currIdleAutoTs > 0);
      const resolvedIdleAutoEnabled = shouldKeepLocalIdleAuto
        ? Boolean(curr.config.idleAutoOrderEnabled)
        : Boolean(snapshot.config.idleAutoOrderEnabled);
      const resolvedIdleAutoUpdatedAt = shouldKeepLocalIdleAuto ? currIdleAutoTs : snapIdleAutoTs;

      const currJoinGreetTs = curr.config.joinGreetingUpdatedAt ?? 0;
      const snapJoinGreetTs = snapshot.config.joinGreetingUpdatedAt ?? 0;
      const currJoinGreetEnabled =
        curr.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
      const snapJoinGreetEnabled =
        snapshot.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
      const shouldKeepLocalJoinGreet =
        currJoinGreetTs > snapJoinGreetTs ||
        (currJoinGreetTs === snapJoinGreetTs &&
          currJoinGreetEnabled !== snapJoinGreetEnabled &&
          currJoinGreetTs > 0);
      const resolvedJoinGreetEnabled = shouldKeepLocalJoinGreet
        ? currJoinGreetEnabled
        : snapJoinGreetEnabled;
      const resolvedJoinGreetUpdatedAt = shouldKeepLocalJoinGreet
        ? currJoinGreetTs
        : snapJoinGreetTs;

      const currThemeTs = curr.config.themeUpdatedAt ?? 0;
      const snapThemeTs = snapshot.config.themeUpdatedAt ?? 0;
      const currThemeId = curr.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID;
      const snapThemeId = snapshot.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID;
      const shouldKeepLocalTheme =
        currThemeTs > snapThemeTs ||
        (currThemeTs === snapThemeTs && currThemeId !== snapThemeId && currThemeTs > 0);
      const resolvedThemeId = shouldKeepLocalTheme ? currThemeId : snapThemeId;
      const resolvedThemeUpdatedAt = shouldKeepLocalTheme ? currThemeTs : snapThemeTs;

      const currActiveId = curr.activeDrink?.orderId ?? null;
      const snapActiveId = snapshot.activeDrink?.orderId ?? null;
      const currProgress = Math.floor(curr.activeDrink?.progress ?? -1);
      const snapProgress = Math.floor(snapshot.activeDrink?.progress ?? -1);
      const currUnlocked = curr.unlockedToppingUserIds ?? [];
      const snapUnlocked = snapshot.unlockedToppingUserIds ?? [];
      const hasUnlockedDiff =
        currUnlocked.length !== snapUnlocked.length ||
        snapUnlocked.some((id) => !currUnlocked.includes(id));

      const isOutOfSync =
        snapEpoch > currEpoch ||
        currActiveId !== snapActiveId ||
        curr.activeDrink?.phase !== snapshot.activeDrink?.phase ||
        Math.abs(currProgress - snapProgress) >= 6 ||
        curr.vipQueue.length !== snapshot.vipQueue.length ||
        curr.normalQueue.length !== snapshot.normalQueue.length ||
        (curr.pendingDances?.length ?? 0) !== (snapshot.pendingDances?.length ?? 0) ||
        (curr.vipLeaderboard?.length ?? 0) !== (snapshot.vipLeaderboard?.length ?? 0) ||
        (curr.vipLeaderboard?.[0]?.userId ?? '') !== (snapshot.vipLeaderboard?.[0]?.userId ?? '') ||
        (curr.vipLeaderboard?.[0]?.totalCoins ?? 0) !== (snapshot.vipLeaderboard?.[0]?.totalCoins ?? 0) ||
        curr.todayDoneCount !== snapshot.todayDoneCount ||
        (curr.sessionVipCount ?? 0) !== (snapshot.sessionVipCount ?? 0) ||
        (curr.heartGoalProgress ?? 0) !== (snapshot.heartGoalProgress ?? 0) ||
        (curr.turboUntil ?? 0) !== (snapshot.turboUntil ?? 0) ||
        curr.turboPausedRemainingMs !== snapshot.turboPausedRemainingMs ||
        (curr.giftSpectacle?.until ?? 0) !== (snapshot.giftSpectacle?.until ?? 0) ||
        curr.giftSpectacle?.pausedRemainingMs !== snapshot.giftSpectacle?.pausedRemainingMs ||
        (curr.honoraryOwner?.until ?? 0) !== (snapshot.honoraryOwner?.until ?? 0) ||
        (curr.honoraryOwner?.userId ?? '') !== (snapshot.honoraryOwner?.userId ?? '') ||
        (curr.freeToppingTreat?.until ?? 0) !== (snapshot.freeToppingTreat?.until ?? 0) ||
        (curr.themeTreat?.until ?? 0) !== (snapshot.themeTreat?.until ?? 0) ||
        (curr.themeTreat?.themeId ?? '') !== (snapshot.themeTreat?.themeId ?? '') ||
        curr.bartenderMood !== snapshot.bartenderMood ||
        curr.config.language !== snapshot.config.language ||
        curr.config.brewDurationSec !== snapshot.config.brewDurationSec ||
        curr.config.maxOrdersPerUser !== snapshot.config.maxOrdersPerUser ||
        curr.config.defaultCapacityMl !== snapshot.config.defaultCapacityMl ||
        curr.config.autoRestockEnabled !== snapshot.config.autoRestockEnabled ||
        curr.config.unlimitedInventory !== snapshot.config.unlimitedInventory ||
        // Lets a reloaded OBS page pick up the host's VIP board choice from the hub's last snapshot
        (curr.config.showVipLeaderboard ?? true) !== (snapshot.config.showVipLeaderboard ?? true) ||
        Boolean(curr.config.ordersPaused) !== resolvedOrdersPaused ||
        resolvedPausedUpdatedAt > currPausedTs ||
        Boolean(curr.config.idleAutoOrderEnabled) !== resolvedIdleAutoEnabled ||
        resolvedIdleAutoUpdatedAt > currIdleAutoTs ||
        currJoinGreetEnabled !== resolvedJoinGreetEnabled ||
        resolvedJoinGreetUpdatedAt > currJoinGreetTs ||
        currThemeId !== resolvedThemeId ||
        resolvedThemeUpdatedAt > currThemeTs ||
        hasUnlockedDiff;

      if (!isOutOfSync) {
        return;
      }

      const mergedUnlocked = Array.from(new Set([...currUnlocked, ...snapUnlocked])).slice(
        -GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED
      );
      saveStoredUnlockedUsers(mergedUnlocked);
      if (Boolean(curr.config.idleAutoOrderEnabled) !== resolvedIdleAutoEnabled) {
        saveStoredIdleAutoOrder(resolvedIdleAutoEnabled);
      }
      if (currJoinGreetEnabled !== resolvedJoinGreetEnabled) {
        saveStoredJoinGreeting(resolvedJoinGreetEnabled);
      }
      if (currThemeId !== resolvedThemeId) {
        saveStoredDrinkBarTheme(resolvedThemeId);
      }

      commitLiveState({
        ...snapshot,
        config: {
          ...snapshot.config,
          ordersPaused: resolvedOrdersPaused,
          ordersPausedUpdatedAt: resolvedPausedUpdatedAt,
          idleAutoOrderEnabled: resolvedIdleAutoEnabled,
          idleAutoOrderUpdatedAt: resolvedIdleAutoUpdatedAt,
          joinGreetingEnabled: resolvedJoinGreetEnabled,
          joinGreetingUpdatedAt: resolvedJoinGreetUpdatedAt,
          themeId: resolvedThemeId,
          themeUpdatedAt: resolvedThemeUpdatedAt,
        },
        resetEpoch: Math.max(currEpoch, snapEpoch),
        secondaryDrink: null,
        activeSlots: [snapshot.activeDrink, null],
        inventory: reconcileInventorySlots(snapshot.inventory, snapshot.config.defaultCapacityMl),
        unlockedToppingUserIds: mergedUnlocked,
      });

      // Guarantee every finished cup rings the ready bell & speaks even if external snapshot beat local tick at 99%
      const now = Date.now();
      const snapShowcase = snapshot.activeDrink?.phase === 'SHOWCASE' ? snapshot.activeDrink : null;
      const didTransitionToShowcase = Boolean(
        snapShowcase &&
          ((curr.activeDrink?.orderId === snapShowcase.orderId && curr.activeDrink.phase === 'BREWING') ||
            now - snapShowcase.lastUpdatedAt <= EXTERNAL_READY_RECENT_WINDOW_MS)
      );
      if (snapShowcase && didTransitionToShowcase && claimReadyAnnouncement(snapShowcase.orderId)) {
        drinkBarAudio.play(snapShowcase.isSignature ? 'signature' : 'chime', snapshot.danceTier, snapshot.danceStyle);
        drinkBarTts.enqueueReady(
          snapShowcase.user.nickname,
          snapShowcase.recipeId,
          snapshot.config.language,
          true,
          1,
          snapShowcase.orderId,
          snapShowcase.secretComboName,
          snapShowcase.toppings,
          isHotDrinkOrder(snapShowcase)
        );
      } else {
        const latestFinished = snapshot.finishedShelf[0];
        if (
          latestFinished &&
          now - latestFinished.completedAt <= EXTERNAL_READY_RECENT_WINDOW_MS &&
          claimReadyAnnouncement(latestFinished.orderId)
        ) {
          drinkBarAudio.play(latestFinished.isSignature ? 'signature' : 'chime', snapshot.danceTier, snapshot.danceStyle);
          drinkBarTts.enqueueReady(
            latestFinished.user.nickname,
            latestFinished.recipeId,
            snapshot.config.language,
            true,
            1,
            latestFinished.orderId,
            latestFinished.secretComboName,
            latestFinished.toppings
          );
        }
      }
    },

    setLastLiveTicker: (item) => {
      set({ lastLiveTicker: item });
    },

    getSnapshot: (): DrinkBarLiveState => toLiveStateSnapshot(get()),
  };
});

let lastPersistedAt = 0;
let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;
const PERSIST_TRAILING_DELAY_MS = 320;

function flushPersistedLiveStateNow(snapshot: DrinkBarLiveState): void {
  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }
  lastPersistedAt = Date.now();
  savePersistedLiveStateNow(snapshot);
}

function hasStructuralChangeForPersist(prev: DrinkBarStore, next: DrinkBarStore): boolean {
  return (
    prev.resetEpoch !== next.resetEpoch ||
    prev.activeDrink?.orderId !== next.activeDrink?.orderId ||
    prev.activeDrink?.phase !== next.activeDrink?.phase ||
    prev.vipQueue !== next.vipQueue ||
    prev.normalQueue !== next.normalQueue ||
    prev.finishedShelf !== next.finishedShelf ||
    prev.todayDoneCount !== next.todayDoneCount ||
    prev.vipLeaderboard !== next.vipLeaderboard ||
    prev.unlockedToppingUserIds !== next.unlockedToppingUserIds ||
    prev.followedUserIds !== next.followedUserIds ||
    prev.vipUsers !== next.vipUsers ||
    prev.honoraryOwner !== next.honoraryOwner ||
    prev.freeToppingTreat !== next.freeToppingTreat ||
    prev.themeTreat !== next.themeTreat ||
    prev.giftSpectacle !== next.giftSpectacle ||
    prev.pendingDances !== next.pendingDances ||
    prev.danceUntil !== next.danceUntil ||
    prev.config !== next.config ||
    prev.inventory !== next.inventory
  );
}

export function selectActiveThemeId(
  state: Pick<DrinkBarLiveState, 'config' | 'themeTreat'>
): DrinkBarThemeId {
  return resolveEffectiveThemeId(state, Date.now());
}

useDrinkBarStore.subscribe((next, prev) => {
  const now = Date.now();
  const prevThemeId = resolveEffectiveThemeId(prev, now);
  const nextThemeId = resolveEffectiveThemeId(next, now);
  if (prevThemeId !== nextThemeId) {
    sharedSoundEngine.setTheme(nextThemeId);
  }
  const structural = hasStructuralChangeForPersist(prev, next);
  const progressChanged = next.activeDrink?.progress !== prev.activeDrink?.progress;
  if (!structural && !progressChanged) {
    return;
  }
  if (prev.resetEpoch !== next.resetEpoch) {
    flushPersistedLiveStateNow(next.getSnapshot());
    return;
  }
  if (now - lastPersistedAt >= PERSIST_THROTTLE_MS) {
    flushPersistedLiveStateNow(next.getSnapshot());
    return;
  }
  if (structural && !pendingPersistTimer) {
    pendingPersistTimer = setTimeout(() => {
      pendingPersistTimer = null;
      flushPersistedLiveStateNow(useDrinkBarStore.getState().getSnapshot());
    }, PERSIST_TRAILING_DELAY_MS);
  }
});

if (typeof window !== 'undefined') {
  const flushSnapshotBeforeUnload = (): void => {
    flushPersistedLiveStateNow(useDrinkBarStore.getState().getSnapshot());
  };
  window.addEventListener('pagehide', flushSnapshotBeforeUnload);
  window.addEventListener('beforeunload', flushSnapshotBeforeUnload);
}

// Dev-only: Fast Refresh would otherwise hand components a fresh store while the game loop and
// socket receiver keep the old one, so new orders land in a store the UI no longer reads.
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    savePersistedLiveStateNow(useDrinkBarStore.getState().getSnapshot());
    window.location.reload();
  });
}
