import { create } from 'zustand';
import {
  CHATBOT_RULES,
  GAMEPLAY_LIMITS,
  MENU_TAB_MANUAL_HOLD_MS,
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
import { reconcileInventorySlots } from '@shared/inventory';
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
  type QueueStepSideEffects,
} from '@shared/queue';
import { DRINK_CATEGORIES, DRINK_CATEGORY_MAP, isHotDrinkOrder, RECIPE_MAP } from '@shared/recipes';
import { sharedSoundEngine } from '@shared/soundEngine';
import type {
  ActiveDrink,
  BaristaExpression,
  ChatbotConfig,
  ChatbotReplyLogEntry,
  MishapKind,
  DanceStyle,
  DrinkBarLiveState,
  DrinkCategoryId,
  GiftTier,
  Language,
  LiveTickerItem,
  NormalizedLiveEvent,
  RecipeId,
  SocialActionKind,
  ToppingId,
  ViewerProfile,
} from '@shared/types';
import { drinkParticles } from '../engine/particlePool';
import { getStageLogicalHeight, resolveVisibleLobbyCapacity } from '../core/stageViewport';
import { drinkBarAudio } from '../services/audioManager';
import { drinkBarTts } from '../services/ttsEngine';
import { requestChatbotReply, resolveChatbotConfig } from '../services/commentChatbot';
import { getRecipeLabel } from '@shared/recipes';
import {
  areCelebratingEqual,
  areDepartingEqual,
  areLanesEqual,
  GUEST_CELEBRATE_MS,
  GUEST_EXIT_MS,
  GUEST_HANDOFF_MS,
  GUEST_THANK_TEXT_MAP,
  hasAnyKeys,
  hasDepartingStateTransition,
  hasExpiredCelebration,
  reconcileGuestLanes,
  resolveDepartingPhase,
  type CelebratingGuestState,
  type DepartingGuest,
  type GuestLaneIndex,
} from './guestLanes';
import {
  hasOrderInShop,
  isViewerCountQuiet,
  joinGreetingRuntime,
  rememberGreetedUser,
  rememberPendingJoin,
  resolveJoinGreetingThresholds,
  takePendingJoinCompanions,
} from './joinGreetingHelpers';
import {
  announcedReadyOrderIds,
  clearPendingDanceSync,
  EXTERNAL_READY_RECENT_WINDOW_MS,
  pendingDanceRuntime,
  runSideEffects,
  TOPPING_BOARD_FLASH_MS,
} from './storeSideEffects';
import {
  clampDanceTestTempo,
  clampMishapRate,
  detectIsMirrorPreview,
  flushPersistedLiveStateNow,
  hasStructuralChangeForPersist,
  loadPersistedLiveState,
  loadStoredIdleAutoOrder,
  loadStoredJoinGreeting,
  loadStoredMishapRate,
  loadStoredUnlockedUsers,
  savePersistedLiveStateNow,
  saveStoredIdleAutoOrder,
  saveStoredJoinGreeting,
  saveStoredMishapRate,
  saveStoredUnlockedUsers,
  schedulePersistedLiveStateSave,
  selectActiveThemeId,
  toLiveStateSnapshot,
} from './storeStorage';

import { computeRowInLane } from './guestLanes';
import { claimReadyAnnouncement } from './storeSideEffects';
export { selectActiveThemeId, type CelebratingGuestState, type DepartingGuest, type GuestLaneIndex };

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
  setChatbotConfig: (chatbotConfig: ChatbotConfig) => void;
  testChatbotReply: (nickname: string, text: string) => void;
  setLastLiveTicker: (item: LiveTickerItem) => void;
  unlockUserToppings: (
    userId: string,
    unlocked?: boolean,
    options?: { nickname?: string; silent?: boolean; forceAnnounce?: boolean }
  ) => void;
  applyExternalSnapshot: (snapshot: DrinkBarLiveState) => void;
  getSnapshot: () => DrinkBarLiveState;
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

export const useDrinkBarStore = create<DrinkBarStore>((set, get) => {
  let activeBatchPeakByUserKey: Record<string, number> = {};

  const dispatchChatbotReply = async (
    userKey: string,
    nickname: string,
    comment: string,
    isTest: boolean
  ): Promise<void> => {
    const curr = get();
    if (curr.isMirrorPreview) return;

    const chatbotCfg = resolveChatbotConfig(curr.config.chatbot);
    const activeDrinkLabel = curr.activeDrink
      ? getRecipeLabel(curr.activeDrink.recipeId, curr.config.language)
      : null;

    const result = await requestChatbotReply({
      userKey,
      nickname,
      comment,
      language: curr.config.language,
      chatbotConfig: chatbotCfg,
      barContext: {
        activeDrinkLabel,
        waitingOrdersCount: curr.vipQueue.length + curr.normalQueue.length,
        todayDoneCount: curr.todayDoneCount,
      },
      isTest,
    });

    if (!result.ok || !result.reply) {
      console.warn('[DrinkBar Chatbot] Reply skipped/failed:', result.error);
      return;
    }

    const latest = get();
    if (!isTest && (latest.config.ordersPaused || Date.now() < latest.danceUntil)) {
      return;
    }

    latest.speakCustomText(result.reply, true);

    const logEntry: ChatbotReplyLogEntry = {
      id: `cb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      username: nickname,
      comment: comment.trim().slice(0, CHATBOT_RULES.MAX_COMMENT_CHARS),
      reply: result.reply,
      provider: result.provider,
      model: result.model,
      isTest,
    };

    set((prev) => ({
      recentChatbotReplies: [logEntry, ...(prev.recentChatbotReplies ?? [])].slice(
        0,
        CHATBOT_RULES.MAX_RECENT_LOGS
      ),
      lastEventAt: Date.now(),
    }));
  };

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

    const maxVisibleSlots = resolveVisibleLobbyCapacity(getStageLogicalHeight()).totalSlots;
    const prevVisible = [...prevStore.vipQueue, ...prevStore.normalQueue].slice(0, maxVisibleSlots);
    const nextVisible = [...nextState.vipQueue, ...nextState.normalQueue].slice(0, maxVisibleSlots);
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
      const curr = get();
      const isPureIdleTick =
        curr.activeDrink === null &&
        curr.vipQueue.length === 0 &&
        curr.normalQueue.length === 0 &&
        (curr.pendingDances?.length ?? 0) === 0 &&
        curr.bartenderSpeech === null &&
        curr.guestBubbles.length === 0 &&
        curr.freeToppingTreat === null &&
        curr.themeTreat === null &&
        (curr.giftBursts?.length ?? 0) === 0 &&
        curr.socialThanks === null &&
        curr.departingGuests.length === 0 &&
        !curr.activeBulletinAlert &&
        curr.bulletinPriorityQueue.length === 0 &&
        now >= curr.danceUntil &&
        now >= curr.speedBoostUntil &&
        now >= (curr.turboUntil ?? 0) &&
        curr.bartenderMood === 'IDLE' &&
        !curr.config.autoRestockEnabled;
      if (isPureIdleTick) {
        drinkBarTts.updateShopIdleState(!curr.config.ordersPaused, curr.config.language);
        return;
      }
      const { state, effects } = advanceDrinkBarTick(
        curr.getSnapshot(),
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
      if (effects.ttsHint || effects.sfxToPlay) {
        return;
      }
      const curr = get();
      const chatbotCfg = resolveChatbotConfig(curr.config.chatbot);
      const greetingMatch = matchChatGreeting(text);
      const waitingOrdersCount = curr.vipQueue.length + curr.normalQueue.length;
      const isBarBusyDancing = now < curr.danceUntil || (curr.pendingDances?.length ?? 0) > 0;
      const cleanNickname = user.nickname.trim();
      const userKey = normalizeUserId(user);

      // Simple greetings always use the fast built-in greeting reply (no LLM call needed)
      if (!greetingMatch) {
        const shouldUseAiChatbot =
          !curr.isMirrorPreview &&
          chatbotCfg.enabled &&
          !curr.config.ordersPaused &&
          !isBarBusyDancing &&
          waitingOrdersCount <= CHATBOT_RULES.MAX_WAITING_ORDERS_FOR_CHAT;
        if (shouldUseAiChatbot) {
          void dispatchChatbotReply(userKey, cleanNickname || 'Khách', text, false);
        }
        return;
      }

      const isEnabled = curr.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
      if (!isEnabled || curr.config.ordersPaused || isBarBusyDancing) {
        return;
      }
      const isReturningFollower =
        Boolean(isFollower) || (curr.unlockedToppingUserIds ?? []).includes(userKey);
      const thresholds = resolveJoinGreetingThresholds(isReturningFollower);
      if (waitingOrdersCount > thresholds.maxWaitingOrders) {
        return;
      }
      if (ROOM_JOIN_GREETING_RULES.IGNORED_NICKNAMES.includes(cleanNickname.toLowerCase())) {
        return;
      }
      const prevUserGreetAt = joinGreetingRuntime.lastJoinGreetAtByUser.get(userKey) ?? 0;
      if (now - prevUserGreetAt < ROOM_JOIN_GREETING_RULES.PER_USER_COOLDOWN_MS) {
        return;
      }
      if (now - joinGreetingRuntime.lastJoinGreetAt < thresholds.globalCooldownMs) {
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
      joinGreetingRuntime.lastJoinGreetAt = now;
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
      joinGreetingRuntime.lastKnownViewerCount = Math.round(viewerCount);
      joinGreetingRuntime.lastViewerCountAt = Date.now();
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
        const prevUserGreetAt = joinGreetingRuntime.lastJoinGreetAtByUser.get(userKey) ?? 0;
        if (now - prevUserGreetAt < ROOM_JOIN_GREETING_RULES.PER_USER_COOLDOWN_MS) return;
        if (now - joinGreetingRuntime.lastJoinGreetAt < thresholds.globalCooldownMs) {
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
        joinGreetingRuntime.lastJoinGreetAt = now;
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
    if (!ttsEnabled && pendingDanceRuntime.activePlan) {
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
      const plan = pendingDanceRuntime.activePlan;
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

    setChatbotConfig: (chatbotConfig) => {
      const normalized = resolveChatbotConfig(chatbotConfig);
      set((prev) => {
        const prevTs = prev.config.chatbot?.updatedAt ?? 0;
        const nextTs = normalized.updatedAt ?? 0;
        if (nextTs > 0 && prevTs > nextTs) {
          return prev;
        }
        return {
          config: {
            ...prev.config,
            chatbot: normalized,
          },
          lastEventAt: Date.now(),
        };
      });
      schedulePersistedLiveStateSave(true, () => get().getSnapshot(), Date.now());
    },

    testChatbotReply: (nickname, text) => {
      if (get().isMirrorPreview) return;
      const cleanUser = nickname.trim() || 'Khách test';
      const cleanText = text.trim();
      if (!cleanText) return;
      void dispatchChatbotReply(`test_${cleanUser.toLowerCase()}`, cleanUser, cleanText, true);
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
  schedulePersistedLiveStateSave(
    structural,
    () => useDrinkBarStore.getState().getSnapshot(),
    now
  );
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
