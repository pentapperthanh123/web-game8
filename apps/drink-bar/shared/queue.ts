import { DANCE_CATALOG_MAP, getDanceRoutineMs, resolveDanceStyleForGift } from './danceCatalog';
import {
  formatHousePickLine,
  HOUSE_PICK_BUBBLE,
  isQuickRandomOrderMessage,
  QUICK_RANDOM_ORDER_RULES,
} from './quickOrder';
import { canRecipeTakeFlavorShot, formatFlavorMixName } from './flavors';
import { resolveGiftCheerDurationMs, resolveGiftRewardRung } from './giftStingers';
import {
  CHAT_DANCE_TRIGGER,
  DEFAULT_DRINK_BAR_CONFIG,
  DIALOGUE_RULES,
  GAMEPLAY_LIMITS,
  GIFT_COMBO_RULES,
  GIFT_DANCE_REPEAT_MAX_MS,
  GIFT_SPECTACLE_LADDER,
  GIFT_COMBO_REWARD_MIN_UNIT_COINS,
  GIFT_SPECTACLE_RULES,
  HONORARY_OWNER_RULES,
  resolveHonoraryOwnerTier,
  SHOP_TREAT_RULES,
  SOCIAL_THANKS_RULES,
  DEFAULT_MISHAP_RATE,
  FLAN_FETCH,
  IDLE_AUTO_ORDER_RULES,
  LIKE_CYCLE_MAX,
  LIKE_DANCE_RANDOM_POOLS,
  LIKE_MILESTONES,
  MISHAP_KINDS,
  MISHAP_SFX,
  MISHAP_TEST_ORDERS,
  type LikeDanceWeightSpec,
  type LikeMilestoneSpec,
} from './config';
import { DEFAULT_DRINK_BAR_THEME_ID, type DrinkBarThemeId } from './themes';
import { pickBonusTopping, rollMishapForOrder } from './mishaps';
import {
  formatDrinkOrderLabel,
  formatChatKeywordDanceSpeech,
  formatLikeMilestoneDanceSpeech,
  formatToppingFollowAddHint,
  formatBrewingActiveReminderSpeech,
  formatFatigueSpeechBubble,
  formatHeartRechargeSpeechBubble,
  formatOrderModifierUpdatedSpeech,
  formatOrderSpeechBubble,
  formatRegularCustomerOrderLine,
  formatOrderWaitingReminderSpeech,
  formatOverLimitSpeechBubble,
  formatRecruitmentSpeechBubble,
  formatShortThanks,
  formatSocialThanksSpeech,
  formatTurboActivatedSpeechBubble,
  getMessages,
} from './i18n';
import {
  createInitialInventory,
  deductDrinkStock,
  isRecipeAvailable,
  pickAvailableRecipeId,
  refundDrinkStock,
  restockAllRecipes,
  restockSingleRecipe,
  resupplyLowestOnGift,
  tickInventoryAutoRestock,
  updateInventoryMaxCapacity,
} from './inventory';
import {
  getRecipeLabel,
  isColdOnlyRecipe,
  isHotDrinkOrder,
  normalizeChatText,
  parseDrinkChat,
  pickRandomRecipeId,
  RECIPE_MAP,
} from './recipes';
import {
  TOPPING_LIST,
  resolveFreePearlChoice,
  GLOW_LAYER_TOPPINGS,
  mergeUniqueToppings,
  pickNextMissingTopping,
  resolveGiftTier,
  resolveSecretComboName,
  SIGNATURE_TOPPINGS,
} from './toppings';
import type {
  ActiveDrink,
  BartenderMood,
  CustomerHistoryEntry,
  DanceStyle,
  DrinkBarConfig,
  DrinkBarLiveState,
  DrinkOrder,
  GiftBurst,
  GiftSpectacle,
  GiftSpectacleKind,
  GiftStingerId,
  SocialActionKind,
  SocialThanksBatch,
  FinishedDrink,
  GiftTier,
  DrinkMishap,
  FlavorShotId,
  GuestBubble,
  IceLevel,
  Language,
  MishapKind,
  PendingDanceItem,
  RecipeId,
  RushBanterKind,
  SfxKind,
  SugarLevel,
  ToppingId,
  ViewerProfile,
  VipLeaderEntry,
} from './types';

const TIER_RANK: Record<GiftTier, number> = {
  SMALL: 1,
  MEDIUM: 2,
  LARGE: 3,
  SUPER: 4,
};

const TIER_TO_DANCE_STYLE: Record<GiftTier, DanceStyle> = {
  SMALL: 'heart_sway',
  MEDIUM: 'hay_hay',
  LARGE: 'lang_la',
  SUPER: 'super_spin',
};

/** Default dance per tier (Admin tier tests); gifts pick their dance by gift name (danceCatalog.ts). */

export function resolveDanceStyleForTier(tier: GiftTier): DanceStyle {
  return TIER_TO_DANCE_STYLE[tier];
}

export function resolveTierForDanceStyle(style: DanceStyle): GiftTier {
  return DANCE_CATALOG_MAP[style].manualTier;
}

export interface QueueTtsHint {
  kind:
    | 'donate'
    | 'order'
    | 'start_brew'
    | 'ready'
    | 'like'
    | 'switch'
    | 'fatigue'
    | 'turbo'
    | 'over_limit'
    | 'recruitment'
    | 'follow_hint'
    | 'brewing_active'
    | 'mishap'
    | 'gift_thanks'
    | 'gift_combo'
    | 'social_thanks';
  orderId?: string;
  /** social_thanks: which action, the first few names and how many viewers in total. */
  socialKind?: SocialActionKind;
  socialNames?: string[];
  socialTotal?: number;
  /** gift_combo: the gift and how many were sent in the combo. */
  giftName?: string;
  giftCount?: number;
  mishapKind?: MishapKind;
  nickname: string;
  recipeId?: RecipeId;
  /** order: every cup of the comment, so cup 2+ is spoken with its own mix name / toppings too. */
  cups?: OrderCupSummary[];
  danceStyle?: DanceStyle;
  tier?: GiftTier;
  isManual?: boolean;
  switchCount?: number;
  totalUserCups?: number;
  isFinalBatchCup?: boolean;
  batchCupsCount?: number;
  maxAllowed?: number;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  rushAction?: RushBanterKind;
  secretComboName?: string;
  toppings?: ToppingId[];
  /** Quick random order: the bar picked the drink (special TTS line). */
  isHousePick?: boolean;
  isRegularCustomer?: boolean;
  isSameRecipeAsLast?: boolean;
  /** Toppings a locked (no Follow/Share) viewer asked for and did not get; the barista names them. */
  lockedToppings?: ToppingId[];
}

export interface OrderCupSummary {
  recipeId: RecipeId;
  toppings: ToppingId[];
  secretComboName?: string;
  isHot: boolean;
}

export interface PendingDancePlan {
  tier: GiftTier;
  style: DanceStyle;
  durationMs: number;
  thanksText: string;
  /** Gift dances: the donor (normalized user id), see DrinkBarLiveState.danceDonorUserId. */
  donorUserId?: string;
  donorNickname?: string;
  donorAvatarUrl?: string;
}

export interface QueueStepSideEffects {
  sfxToPlay?: SfxKind;
  burstKind?: 'topping' | 'complete' | 'signature' | 'like';
  pendingDance?: PendingDancePlan;
  /** A big-gift show just started (announced on top of the gift's own thank-you). */
  spectacle?: { kind: GiftSpectacleKind; nickname: string };
  /** A gift combo reached a new reward rung: play its sting (the show announcement waits for it). */
  stinger?: { id: GiftStingerId };
  /** Gift burst size multiplier of the reward rung (1 = normal burst). */
  burstScale?: number;
  prewarmDonate?: {
    nickname: string;
    danceStyle: DanceStyle;
    isManual?: boolean;
  };
  ttsHint?: QueueTtsHint;
}

export interface QueueTransitionResult {
  state: DrinkBarLiveState;
  effects: QueueStepSideEffects;
}

let orderSequence = 100;

function createOrderId(prefix: string): string {
  orderSequence += 1;
  return `${prefix}_${Date.now()}_${orderSequence}`;
}

export function normalizeUserId(user: ViewerProfile): string {
  const cleanId = user.id.trim().toLowerCase();
  if (cleanId) return cleanId;
  return `guest_${user.nickname.trim().toLowerCase().replace(/\s+/g, '_')}`;
}

// Queue already orders guests cleanly; keep steady configured pacing so animations and TTS stay 1:1 synchronized
export function computeCrowdSpeedMultiplier(_waitingCount: number): number {
  return 1;
}

export function computeCrowdShowcaseMs(_waitingCount: number, isTurboActive = false): number {
  return isTurboActive
    ? GAMEPLAY_LIMITS.TURBO_SHOWCASE_DURATION_MS
    : GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS;
}

/** A dance lasts one full routine of its style, so the barista always finishes the moves before stopping. */
export function getDanceDurationMs(style: DanceStyle): number {
  return getDanceRoutineMs(style);
}

function toActiveDrink(order: DrinkOrder, now: number, mishap: DrinkMishap | null = null): ActiveDrink {
  return {
    ...order,
    progress: 0,
    phase: 'BREWING',
    showcaseRemainingMs: 0,
    lastUpdatedAt: now,
    ...(mishap ? { mishap } : {}),
  };
}

/**
 * Name shown / spoken for a cup: a flavour mix names the drink ("Matcha Dâu"), since it changes the drink itself;
 * otherwise a secret topping combo ("Trà Sữa Full Topping").
 */
function resolveOrderSpecialName(
  recipeId: RecipeId,
  toppings: readonly ToppingId[],
  flavorShot: FlavorShotId | undefined,
  language: Language
): string | undefined {
  if (flavorShot) return formatFlavorMixName(recipeId, flavorShot, language);
  return resolveSecretComboName(recipeId, toppings, language) ?? undefined;
}

function toFinishedDrink(drink: ActiveDrink, now: number): FinishedDrink {
  return {
    ...(drink.mishap?.startedAt !== undefined ? { mishapKind: drink.mishap.kind } : {}),
    isGlowUpgraded: drink.isGlowUpgraded,
    orderId: drink.orderId,
    ...(drink.isHousePick ? { isHousePick: true } : {}),
    user: drink.user,
    recipeId: drink.recipeId,
    toppings: [...drink.toppings],
    secretComboName: drink.secretComboName,
    ...(drink.flavorShot ? { flavorShot: drink.flavorShot } : {}),
    ...(drink.noBuiltInPearls ? { noBuiltInPearls: true } : {}),
    isVip: drink.isVip,
    isSignature: drink.isSignature,
    completedAt: now,
  };
}

export function isUserAlreadyInQueue(state: DrinkBarLiveState, userId: string): boolean {
  const inVip = state.vipQueue.some((item) => normalizeUserId(item.user) === userId);
  if (inVip) return true;
  return state.normalQueue.some((item) => normalizeUserId(item.user) === userId);
}

export function isUserActiveNow(state: DrinkBarLiveState, userId: string): boolean {
  return Boolean(
    state.activeDrink && normalizeUserId(state.activeDrink.user) === userId
  );
}

export function countUserActiveAndQueuedOrders(state: DrinkBarLiveState, userId: string): number {
  let count = isUserActiveNow(state, userId) ? 1 : 0;
  for (const item of state.vipQueue) {
    if (normalizeUserId(item.user) === userId) count += 1;
  }
  for (const item of state.normalQueue) {
    if (normalizeUserId(item.user) === userId) count += 1;
  }
  return count;
}

/**
 * Counts how many orders currently waiting in queue (vip + normal) belong to other viewers.
 */
export function countOtherUsersQueuedOrders(state: DrinkBarLiveState, userId: string): number {
  let count = 0;
  for (const item of state.vipQueue) {
    if (normalizeUserId(item.user) !== userId) count += 1;
  }
  for (const item of state.normalQueue) {
    if (normalizeUserId(item.user) !== userId) count += 1;
  }
  return count;
}

function upsertGuestBubble(
  existing: readonly GuestBubble[],
  user: ViewerProfile,
  rawText: string,
  now: number
): GuestBubble[] {
  const clean = rawText.trim();
  if (!clean) return [...existing];

  const clipped =
    clean.length > GAMEPLAY_LIMITS.GUEST_BUBBLE_MAX_CHARS
      ? `${clean.slice(0, GAMEPLAY_LIMITS.GUEST_BUBBLE_MAX_CHARS - 1).trim()}…`
      : clean;

  const userId = normalizeUserId(user);
  const alive = existing.filter((b) => b.expiresAt > now && b.userId !== userId);
  const usedSlots = new Set(alive.map((b) => b.slotIndex));

  let slotIndex = 0;
  for (let i = 0; i < GAMEPLAY_LIMITS.MAX_GUEST_SLOTS; i += 1) {
    if (!usedSlots.has(i)) {
      slotIndex = i;
      break;
    }
  }

  const nextBubble: GuestBubble = {
    id: createOrderId('bubble'),
    userId,
    nickname: user.nickname,
    text: clipped,
    slotIndex,
    expiresAt: now + GAMEPLAY_LIMITS.GUEST_BUBBLE_TTL_MS,
  };

  return [...alive.slice(-(GAMEPLAY_LIMITS.MAX_GUEST_SLOTS - 1)), nextBubble];
}

function popNextOrderFromQueues(
  vipQueue: readonly DrinkOrder[],
  normalQueue: readonly DrinkOrder[]
): {
  order: DrinkOrder | null;
  vipQueue: DrinkOrder[];
  normalQueue: DrinkOrder[];
} {
  if (vipQueue.length > 0) {
    const [nextVip, ...restVip] = vipQueue;
    return {
      order: nextVip,
      vipQueue: restVip,
      normalQueue: [...normalQueue],
    };
  }
  if (normalQueue.length > 0) {
    const [nextNormal, ...restNormal] = normalQueue;
    return {
      order: nextNormal,
      vipQueue: [...vipQueue],
      normalQueue: restNormal,
    };
  }
  return {
    order: null,
    vipQueue: [...vipQueue],
    normalQueue: [...normalQueue],
  };
}

export function promoteNextFromQueue(
  state: DrinkBarLiveState,
  now: number
): DrinkBarLiveState {
  let nextActive = state.activeDrink;
  let nextVip = state.vipQueue;
  let nextNormal = state.normalQueue;
  let nextOrdersSinceMishap = state.ordersSinceMishap;

  // Single primary barista station (NV1): promote only into activeDrink; keep secondaryDrink null
  if (nextActive === null && (nextVip.length > 0 || nextNormal.length > 0)) {
    const popped = popNextOrderFromQueues(nextVip, nextNormal);
    if (popped.order) {
      // Funny mishap roll: rate (doubled in an order storm), cooldown, then only variants this order allows
      const sinceMishap = state.ordersSinceMishap ?? Number.MAX_SAFE_INTEGER;
      const mishap = rollMishapForOrder(
        popped.order,
        state.config.mishapRatePercent ?? DEFAULT_MISHAP_RATE,
        popped.vipQueue.length + popped.normalQueue.length,
        sinceMishap
      );
      nextOrdersSinceMishap = mishap ? 0 : Math.min(sinceMishap + 1, Number.MAX_SAFE_INTEGER);
      nextActive = toActiveDrink(popped.order, now, mishap);
      nextVip = popped.vipQueue;
      nextNormal = popped.normalQueue;
    }
  }

  const isDancing = now < state.danceUntil;
  const isPreActivatingDance = isGiftDancePreActivating(state, now);
  const isTired = now < (state.tiredUntil ?? 0);
  const hasAnyActive = nextActive !== null;
  let nextMood = state.bartenderMood;
  if (isDancing) {
    nextMood = 'TIKTOK_DANCE';
  } else if (isPreActivatingDance) {
    nextMood = 'CHEERING';
  } else if (isTired) {
    nextMood = 'TIRED';
  } else if (hasAnyActive) {
    nextMood = 'BREWING';
  } else {
    nextMood = 'IDLE';
  }

  if (
    nextActive === state.activeDrink &&
    nextVip === state.vipQueue &&
    nextNormal === state.normalQueue &&
    nextMood === state.bartenderMood &&
    state.secondaryDrink === null &&
    state.activeSlots[0] === nextActive &&
    state.activeSlots[1] === null
  ) {
    return state;
  }

  return {
    ...state,
    activeDrink: nextActive,
    secondaryDrink: null,
    activeSlots: [nextActive, null],
    vipQueue: nextVip,
    normalQueue: nextNormal,
    bartenderMood: nextMood,
    ordersSinceMishap: nextOrdersSinceMishap,
  };
}

export function createInitialDrinkBarState(now = Date.now()): DrinkBarLiveState {
  return {
    ...createEmptyResetDrinkBarState(DEFAULT_DRINK_BAR_CONFIG, now),
    resetEpoch: 0,
  };
}

function hasPendingOrBrewingOrders(state: DrinkBarLiveState): boolean {
  return Boolean(
    (state.activeDrink && state.activeDrink.phase === 'BREWING') ||
      state.vipQueue.length > 0 ||
      state.normalQueue.length > 0
  );
}

export function shouldAcceptExternalSnapshot(
  curr: DrinkBarLiveState | null,
  incoming: DrinkBarLiveState
): boolean {
  if (!curr) {
    return true;
  }
  const currEpoch = curr.resetEpoch ?? 0;
  const snapEpoch = incoming.resetEpoch ?? 0;
  if (snapEpoch < currEpoch) {
    return false;
  }
  if (snapEpoch > currEpoch) {
    return true;
  }
  if (incoming.todayDoneCount < curr.todayDoneCount) {
    return false;
  }
  if (
    incoming.todayDoneCount === curr.todayDoneCount &&
    hasPendingOrBrewingOrders(curr) &&
    !hasPendingOrBrewingOrders(incoming)
  ) {
    return false;
  }
  if (
    incoming.todayDoneCount === curr.todayDoneCount &&
    curr.activeDrink &&
    incoming.activeDrink &&
    curr.activeDrink.orderId === incoming.activeDrink.orderId &&
    curr.activeDrink.phase === incoming.activeDrink.phase &&
    incoming.activeDrink.progress < curr.activeDrink.progress
  ) {
    return false;
  }
  return true;
}

export function updateVipLeaderboard(
  currentLeaderboard: readonly VipLeaderEntry[] | undefined,
  userId: string,
  nickname: string,
  avatarUrl: string | undefined,
  addCoins: number,
  now = Date.now()
): VipLeaderEntry[] {
  const existing = currentLeaderboard ?? [];
  const foundIndex = existing.findIndex((e) => e.userId === userId);
  let updatedList: VipLeaderEntry[];

  if (foundIndex >= 0) {
    const prev = existing[foundIndex];
    const updated: VipLeaderEntry = {
      ...prev,
      nickname: nickname || prev.nickname,
      avatarUrl: avatarUrl || prev.avatarUrl,
      totalCoins: prev.totalCoins + addCoins,
      lastGiftAt: now,
    };
    updatedList = [...existing.slice(0, foundIndex), updated, ...existing.slice(foundIndex + 1)];
  } else {
    updatedList = [
      ...existing,
      {
        userId,
        nickname,
        avatarUrl,
        totalCoins: addCoins,
        lastGiftAt: now,
      },
    ];
  }

  // Sort descending by totalCoins; on ties, the more recent gifter takes the higher rank
  updatedList.sort((a, b) => {
    if (b.totalCoins !== a.totalCoins) return b.totalCoins - a.totalCoins;
    return (b.lastGiftAt ?? 0) - (a.lastGiftAt ?? 0);
  });
  return updatedList.slice(0, 10);
}

export function createEmptyResetDrinkBarState(
  currentConfig: DrinkBarConfig,
  now = Date.now()
): DrinkBarLiveState {
  clearOrderSpamTracker();
  return {
    config: { ...currentConfig },
    resetEpoch: now,
    activeDrink: null,
    secondaryDrink: null,
    activeSlots: [null, null],
    vipQueue: [],
    normalQueue: [],
    finishedShelf: [],
    inventory: createInitialInventory(currentConfig.defaultCapacityMl),
    todayDoneCount: 0,
    sessionVipCount: 0,
    bartenderMood: 'IDLE',
    bartenderSpeech: null,
    speedBoostUntil: 0,
    waveUntil: 0,
    tiredUntil: 0,
    heartGoalProgress: 0,
    turboUntil: 0,
    turboPausedRemainingMs: undefined,
    danceUntil: 0,
    danceStartedAt: 0,
    danceTier: 'SMALL',
    danceStyle: 'heart_sway',
    danceSource: undefined,
    danceDonorUserId: null,
    pendingDanceSpeechUntil: 0,
    pendingDances: [],
    // Gift rewards end with the reset (the store merges this state, so every reward field must be listed)
    giftSpectacle: null,
    honoraryOwner: null,
    freeToppingTreat: null,
    themeTreat: null,
    lastGiftEvent: null,
    giftCheerAt: 0,
    giftCheerDurationMs: 0,
    socialThanks: null,
    lastLiveTicker: null,
    ordersSinceMishap: 0,
    vipLeaderboard: [],
    giftBursts: [],
    guestBubbles: [],
    unlockedToppingUserIds: [],
    vipUsers: {},
    followedUserIds: [],
    customerHistory: {},
    lastEventAt: now,
  };
}

function appendCappedRecord<V>(
  prev: Readonly<Record<string, V>> | undefined,
  key: string,
  value: V,
  maxEntries: number
): Record<string, V> {
  const next: Record<string, V> = prev ? { ...prev } : {};
  if (key in next) {
    delete next[key];
  }
  next[key] = value;
  const keys = Object.keys(next);
  if (keys.length > maxEntries) {
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i += 1) {
      delete next[keys[i]];
    }
  }
  return next;
}

function recordVipUserInMap(
  vipUsers: Record<string, GiftTier> | undefined,
  userId: string,
  tier: GiftTier
): Record<string, GiftTier> {
  const prev = vipUsers ?? {};
  const existingTier = prev[userId];
  if (existingTier && TIER_RANK[existingTier] >= TIER_RANK[tier]) {
    return prev;
  }
  return appendCappedRecord(prev, userId, tier, GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
}

export function unlockUserToppingsInState(
  state: DrinkBarLiveState,
  userId: string,
  unlocked = true
): DrinkBarLiveState {
  const cleanUserId = userId.trim().toLowerCase();
  if (!cleanUserId) return state;

  const current = state.unlockedToppingUserIds ?? [];
  const isAlreadyUnlocked = current.includes(cleanUserId);

  if (unlocked) {
    if (isAlreadyUnlocked) return state;
    let nextList = [...current, cleanUserId];
    if (nextList.length > GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED) {
      nextList = nextList.slice(nextList.length - GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    }
    return {
      ...state,
      unlockedToppingUserIds: nextList,
    };
  }

  if (!isAlreadyUnlocked) return state;
  return {
    ...state,
    unlockedToppingUserIds: current.filter((id) => id !== cleanUserId),
  };
}

/** The viewer's cup with toppings held back for a Follow/Share, now given them. Other cups are returned as-is. */
function grantLockedToppingsOnOrder<T extends DrinkOrder>(order: T, userId: string, language: Language): T {
  if (!order.lockedToppings?.length || normalizeUserId(order.user) !== userId) return order;
  const { lockedToppings, ...rest } = order;
  const toppings = mergeUniqueToppings(order.toppings, lockedToppings);
  const secretComboName =
    resolveOrderSpecialName(order.recipeId, toppings, order.flavorShot, language) ?? order.secretComboName;
  return { ...rest, toppings, ...(secretComboName ? { secretComboName } : {}) } as T;
}

/**
 * A viewer who ordered toppings before following ("matcha + trân châu trắng", then Follow) gets them on the cups
 * still waiting, and on the cup being brewed: the follow often lands a few seconds after the order.
 */
export function grantLockedToppingsToUser(state: DrinkBarLiveState, userId: string): DrinkBarLiveState {
  const language = state.config.language;
  const grant = <T extends DrinkOrder>(order: T): T => grantLockedToppingsOnOrder(order, userId, language);
  const grantIfBrewing = (drink: ActiveDrink | null): ActiveDrink | null =>
    drink && drink.phase === 'BREWING' ? grant(drink) : drink;
  const activeDrink = grantIfBrewing(state.activeDrink);
  return {
    ...state,
    vipQueue: state.vipQueue.map(grant),
    normalQueue: state.normalQueue.map(grant),
    activeDrink,
    activeSlots: state.activeSlots.map((slot) =>
      slot && activeDrink && slot.orderId === activeDrink.orderId ? activeDrink : grantIfBrewing(slot)
    ) as DrinkBarLiveState['activeSlots'],
  };
}

interface UserChatSpamRecord {
  lastOrderAt: number;
  lastRejectAt: number;
  lastSwitchAt: number;
  lastModifierAt: number;
  lastReminderAt: number;
  lastFollowHintAt: number;
  lastBanterAt: number;
  /** Last free dance this viewer started with a chat keyword (CHAT_DANCE_TRIGGER). */
  lastChatDanceAt: number;
  lastTexts: string[];
  lastTextAt: number;
  switchCount: number;
  totalOrdersPlaced: number;
  violationsInWindow: number;
  lastViolationAt: number;
  mutedUntil: number;
}

const USER_SPAM_TRACKER_LIMIT = 1500;
const userChatSpamMap = new Map<string, UserChatSpamRecord>();
let lastInactivePruneAt = 0;
let rushStartedAt = 0;
let lastFatigueAt = 0;
let lastRecruitmentBanterAt = 0;
let lastOrdersPausedNoticeAt = 0;
let recruitmentOpenUntil = 0;
let recruitmentRepliesInWindow = 0;
let lastShopFollowHintAt = 0;

function clearOrderSpamTracker(): void {
  userChatSpamMap.clear();
  lastInactivePruneAt = 0;
  rushStartedAt = 0;
  lastFatigueAt = 0;
  lastRecruitmentBanterAt = 0;
  lastOrdersPausedNoticeAt = 0;
  recruitmentOpenUntil = 0;
  recruitmentRepliesInWindow = 0;
  lastShopFollowHintAt = 0;
}

/**
 * Whether the topping-unlock nudge may be shown/spoken now; claims the slot when it may.
 * Locked toppings stay locked either way: only the reminder is rationed.
 */
function claimFollowHintSlot(spamRecord: UserChatSpamRecord, now: number): boolean {
  if (spamRecord.lastFollowHintAt > 0 && now - spamRecord.lastFollowHintAt < GAMEPLAY_LIMITS.FOLLOW_HINT_USER_COOLDOWN_MS) {
    return false;
  }
  if (lastShopFollowHintAt > 0 && now - lastShopFollowHintAt < GAMEPLAY_LIMITS.FOLLOW_HINT_GLOBAL_COOLDOWN_MS) {
    return false;
  }
  spamRecord.lastFollowHintAt = now;
  lastShopFollowHintAt = now;
  return true;
}

const RUSH_BANTER_KINDS: readonly RushBanterKind[] = ['RECRUIT', 'RAISE_PAY', 'SELF_CHEER'];
let lastRushBanterIdx = -1;

function pickNextRushBanterKind(): RushBanterKind {
  let idx = Math.floor(Math.random() * RUSH_BANTER_KINDS.length);
  if (idx === lastRushBanterIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (RUSH_BANTER_KINDS.length - 1))) % RUSH_BANTER_KINDS.length;
  }
  lastRushBanterIdx = idx;
  return RUSH_BANTER_KINDS[idx];
}

function openRecruitmentWindow(now: number): void {
  lastFatigueAt = now;
  recruitmentOpenUntil = now + GAMEPLAY_LIMITS.RECRUITMENT_WINDOW_MS;
  recruitmentRepliesInWindow = 0;
}

export function markUsersActiveInState(
  state: DrinkBarLiveState,
  userIds: readonly string[],
  now: number
): DrinkBarLiveState {
  if (userIds.length === 0 || state.normalQueue.length === 0) {
    return state;
  }
  const activeSet = new Set(
    userIds.map((id) => id.trim().toLowerCase()).filter(Boolean)
  );
  if (activeSet.size === 0) {
    return state;
  }

  let didChange = false;
  const nextNormalQueue = state.normalQueue.map((order) => {
    if (!activeSet.has(normalizeUserId(order.user))) {
      return order;
    }
    didChange = true;
    return {
      ...order,
      lastActiveAt: now,
    };
  });

  if (!didChange) {
    return state;
  }
  return {
    ...state,
    normalQueue: nextNormalQueue,
  };
}

function pruneInactiveQueueOrders(
  state: DrinkBarLiveState,
  now: number
): DrinkBarLiveState {
  const totalWaiting = state.vipQueue.length + state.normalQueue.length;
  if (
    totalWaiting < GAMEPLAY_LIMITS.INACTIVE_PRUNE_MIN_QUEUE ||
    state.normalQueue.length === 0
  ) {
    return state;
  }
  if (now - lastInactivePruneAt < GAMEPLAY_LIMITS.INACTIVE_PRUNE_INTERVAL_MS) {
    return state;
  }
  lastInactivePruneAt = now;

  let workingInventory = state.inventory;
  const keptOrders: DrinkOrder[] = [];
  let removedCount = 0;
  const isUnlimited = state.config.unlimitedInventory;

  for (const order of state.normalQueue) {
    const lastSeen = order.lastActiveAt ?? order.createdAt;
    if (now - lastSeen >= GAMEPLAY_LIMITS.INACTIVE_ORDER_TTL_MS) {
      removedCount += 1;
      if (!isUnlimited) {
        workingInventory = refundDrinkStock(workingInventory, order.recipeId);
      }
      continue;
    }
    keptOrders.push(order);
  }

  if (removedCount === 0) {
    return state;
  }

  return {
    ...state,
    normalQueue: keptOrders,
    inventory: workingInventory,
  };
}

function getOrCreateSpamRecord(userId: string): UserChatSpamRecord {
  const existing = userChatSpamMap.get(userId);
  if (existing) {
    // Refresh LRU order in Map
    userChatSpamMap.delete(userId);
    userChatSpamMap.set(userId, existing);
    return existing;
  }
  if (userChatSpamMap.size >= USER_SPAM_TRACKER_LIMIT) {
    const oldestKey = userChatSpamMap.keys().next().value;
    if (oldestKey !== undefined) {
      userChatSpamMap.delete(oldestKey);
    }
  }
  const created: UserChatSpamRecord = {
    lastOrderAt: 0,
    lastRejectAt: 0,
    lastSwitchAt: 0,
    lastModifierAt: 0,
    lastReminderAt: 0,
    lastFollowHintAt: 0,
    lastBanterAt: 0,
    lastChatDanceAt: 0,
    lastTexts: [],
    lastTextAt: 0,
    switchCount: 0,
    totalOrdersPlaced: 0,
    violationsInWindow: 0,
    lastViolationAt: 0,
    mutedUntil: 0,
  };
  userChatSpamMap.set(userId, created);
  return created;
}

function registerSpamViolation(record: UserChatSpamRecord, now: number): boolean {
  if (now - record.lastViolationAt > 15000) {
    record.violationsInWindow = 0;
  }
  record.lastViolationAt = now;
  record.violationsInWindow = (record.violationsInWindow ?? 0) + 1;
  if (record.violationsInWindow >= GAMEPLAY_LIMITS.USER_SPAM_VIOLATION_THRESHOLD) {
    record.mutedUntil = now + GAMEPLAY_LIMITS.USER_SPAM_SOFT_MUTE_MS;
    record.violationsInWindow = 0;
    return true;
  }
  return false;
}

export function getUserBatchCupsCount(user: ViewerProfile): number {
  const userKey = normalizeUserId(user);
  return Math.max(1, userChatSpamMap.get(userKey)?.totalOrdersPlaced ?? 1);
}

function resolveUpdatedOrderPreferences(
  targetOrder: DrinkOrder,
  parsed: ReturnType<typeof parseDrinkChat>,
  isUserUnlocked: boolean
): {
  recipeId: RecipeId;
  sugarLevel: SugarLevel;
  iceLevel: IceLevel;
  isHot: boolean;
  isSeparateIce: boolean;
  isExtraBold: boolean;
  isExtraCreamy: boolean;
  toppings: ToppingId[];
  flavorShot: FlavorShotId | undefined;
  noBuiltInPearls: boolean;
  requestedLockedTopping: boolean;
  lockedToppings: ToppingId[];
  addedToppings: ToppingId[];
  isRecipeChanged: boolean;
  hasAnyChange: boolean;
} {
  const recipeId = parsed.recipeId ?? targetOrder.recipeId;
  const isRecipeChanged = recipeId !== targetOrder.recipeId;
  const hasExplicitRecipe = Boolean(parsed.recipeId);

  const sugarLevel = parsed.sugarLevel ?? targetOrder.sugarLevel;
  let iceLevel: IceLevel = targetOrder.iceLevel;
  let isHot = Boolean(targetOrder.isHot);
  let isSeparateIce = Boolean(targetOrder.isSeparateIce);

  if (parsed.isHot) {
    if (isColdOnlyRecipe(recipeId)) {
      isHot = false;
      isSeparateIce = false;
      iceLevel = 'NORMAL';
    } else {
      isHot = true;
      isSeparateIce = false;
      iceLevel = 'NONE';
    }
  } else if (parsed.isSeparateIce) {
    isHot = false;
    isSeparateIce = true;
    iceLevel = 'NONE';
  } else if (parsed.iceLevel) {
    isHot = false;
    isSeparateIce = false;
    iceLevel = parsed.iceLevel;
  } else if (hasExplicitRecipe) {
    const wasTempBasedNoIce = Boolean(targetOrder.isHot || targetOrder.isSeparateIce);
    isHot = false;
    isSeparateIce = false;
    if (wasTempBasedNoIce) {
      iceLevel = 'NORMAL';
    }
  }

  const isExtraBold = isRecipeChanged
    ? Boolean(parsed.isExtraBold)
    : Boolean(parsed.isExtraBold || targetOrder.isExtraBold);
  const isExtraCreamy = isRecipeChanged
    ? Boolean(parsed.isExtraCreamy)
    : Boolean(parsed.isExtraCreamy || targetOrder.isExtraCreamy);

  const requestedToppings = parsed.toppings ?? [];
  // Locked viewers still get their pearl choice on a drink that comes with pearls (a swap, not an extra topping)
  const grantedToppings = isUserUnlocked
    ? requestedToppings
    : resolveFreePearlChoice(Boolean(RECIPE_MAP[recipeId]?.hasBoba), requestedToppings);
  const lockedToppings = requestedToppings.filter((id) => !grantedToppings.includes(id));
  const requestedLockedTopping = lockedToppings.length > 0;
  let toppings: ToppingId[] = [...targetOrder.toppings];
  if (grantedToppings.length > 0) {
    toppings = isRecipeChanged
      ? grantedToppings.slice(0, GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP)
      : mergeUniqueToppings(targetOrder.toppings, grantedToppings).slice(
          0,
          GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP
        );
  }

  const toppingsChanged =
    toppings.length !== targetOrder.toppings.length ||
    toppings.some((topping, idx) => topping !== targetOrder.toppings[idx]);

  // A new drink drops the old flavour unless this chat names one; flavours only fit milky bases
  const requestedFlavor = parsed.flavorShot ?? (isRecipeChanged ? undefined : targetOrder.flavorShot);
  const flavorShot = requestedFlavor && canRecipeTakeFlavorShot(recipeId) ? requestedFlavor : undefined;
  const noBuiltInPearls = Boolean(parsed.noBuiltInPearls || (!isRecipeChanged && targetOrder.noBuiltInPearls));

  const hasAnyChange =
    isRecipeChanged ||
    toppingsChanged ||
    sugarLevel !== targetOrder.sugarLevel ||
    iceLevel !== targetOrder.iceLevel ||
    isHot !== Boolean(targetOrder.isHot) ||
    isSeparateIce !== Boolean(targetOrder.isSeparateIce) ||
    isExtraBold !== Boolean(targetOrder.isExtraBold) ||
    isExtraCreamy !== Boolean(targetOrder.isExtraCreamy) ||
    flavorShot !== targetOrder.flavorShot ||
    noBuiltInPearls !== Boolean(targetOrder.noBuiltInPearls);

  return {
    recipeId,
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    toppings,
    flavorShot,
    noBuiltInPearls,
    requestedLockedTopping,
    lockedToppings,
    addedToppings: toppings.filter((id) => !targetOrder.toppings.includes(id)),
    isRecipeChanged,
    hasAnyChange,
  };
}

function pickRandomEntry<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** The bar's treat on its own pick: one random topping, QUICK_RANDOM_ORDER_RULES.TOPPING_TREAT_CHANCE of the time. */
function pickHousePickTreat(): ToppingId[] {
  if (Math.random() >= QUICK_RANDOM_ORDER_RULES.TOPPING_TREAT_CHANCE) return [];
  return [pickRandomEntry(TOPPING_LIST).id];
}

export function applyChatToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  text: string,
  now: number,
  isFollowerFromEvent = false
): QueueTransitionResult {
  const cleanText = text.trim();
  if (!cleanText) {
    return { state, effects: {} };
  }

  const userId = normalizeUserId(user);
  const normalizedChatText = normalizeChatText(cleanText);
  const spamRecord = getOrCreateSpamRecord(userId);
  // "me" / "em" / "tui" / "random" alone: the bar picks a random drink (same anti-spam and quota path as any order)
  const isQuickRandomOrder = isQuickRandomOrderMessage(cleanText);
  const rawParsed = parseDrinkChat(cleanText);
  const parsed = isQuickRandomOrder ? { ...rawParsed, items: [], toppings: [], isOrderIntent: true } : rawParsed;

  // Soft-mute check: If user spam-flooded too many times, silently drop interactions for USER_SPAM_SOFT_MUTE_MS
  if (spamRecord.mutedUntil > now) {
    return { state: markUsersActiveInState(state, [userId], now), effects: {} };
  }

  // Check if there are other viewers currently waiting in queue (ít người / không có hàng chờ)
  const otherQueuedCount = countOtherUsersQueuedOrders(state, userId);
  const userOrderCount = countUserActiveAndQueuedOrders(state, userId);
  const isQueueFreeForUser = otherQueuedCount === 0;
  const hasNoPendingOrder = userOrderCount === 0;

  // Multi-window Duplicate Chat check (tracks last 3 normalized chat tokens):
  // When no other viewers are waiting OR this viewer's previous drink is already done,
  // allow ordering the same drink again after 1.2s; otherwise enforce DUPLICATE_CHAT_COOLDOWN_MS (10s).
  const duplicateCooldownMs =
    (isQueueFreeForUser || hasNoPendingOrder) && parsed.isOrderIntent
      ? 1200
      : GAMEPLAY_LIMITS.DUPLICATE_CHAT_COOLDOWN_MS;

  const isDuplicateSpam =
    spamRecord.lastTexts.includes(normalizedChatText) &&
    now - spamRecord.lastTextAt < duplicateCooldownMs;

  if (isDuplicateSpam) {
    registerSpamViolation(spamRecord, now);
    return { state: markUsersActiveInState(state, [userId], now), effects: {} };
  }
  spamRecord.lastTexts = [normalizedChatText, ...spamRecord.lastTexts.filter((t) => t !== normalizedChatText)].slice(0, 3);
  spamRecord.lastTextAt = now;

  let nextState: DrinkBarLiveState = markUsersActiveInState(
    {
      ...state,
      guestBubbles: upsertGuestBubble(state.guestBubbles, user, cleanText, now),
      lastEventAt: now,
    },
    [userId],
    now
  );

  if (parsed.isRecruitmentChat) {
    const isWindowOpen =
      now <= recruitmentOpenUntil &&
      recruitmentRepliesInWindow < GAMEPLAY_LIMITS.RECRUITMENT_MAX_REPLIES_PER_WINDOW;
    if (!isWindowOpen) {
      return { state: nextState, effects: {} };
    }
    const canReplyUser =
      spamRecord.lastBanterAt === 0 ||
      now - spamRecord.lastBanterAt >= GAMEPLAY_LIMITS.RECRUITMENT_BANTER_USER_COOLDOWN_MS;
    const canReplyGlobal =
      lastRecruitmentBanterAt === 0 ||
      now - lastRecruitmentBanterAt >= GAMEPLAY_LIMITS.RECRUITMENT_BANTER_GLOBAL_COOLDOWN_MS;
    if (!canReplyUser || !canReplyGlobal) {
      return { state: nextState, effects: {} };
    }
    spamRecord.lastBanterAt = now;
    lastRecruitmentBanterAt = now;
    recruitmentRepliesInWindow += 1;
    return {
      state: {
        ...nextState,
        bartenderSpeech: {
          text: formatRecruitmentSpeechBubble(nextState.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: Math.max(nextState.waveUntil, now + GAMEPLAY_LIMITS.WAVE_DURATION_MS),
      },
      effects: {
        sfxToPlay: 'chime',
        ttsHint: {
          kind: 'recruitment',
          nickname: user.nickname,
        },
      },
    };
  }

  if (!parsed.isOrderIntent && !isQuickRandomOrder) {
    const danceState = tryStartChatKeywordDance(nextState, user, normalizedChatText, spamRecord, now);
    if (danceState) {
      return { state: danceState, effects: { burstKind: 'like', sfxToPlay: 'dance_jingle' } };
    }
  }

  const isAlreadyQueued = isUserAlreadyInQueue(nextState, userId);
  const maxPerUser = nextState.config.maxOrdersPerUser ?? 1;

  // The host's per-viewer cap applies even when nobody else is waiting yet: a viewer spamming the
  // drink name into an empty shop would otherwise stack up cups that everyone arriving later must wait out.
  // They can order again as soon as their current cup(s) are done. 0 = unlimited (host's choice).
  const effectiveLimit: number = maxPerUser > 0 ? maxPerUser : GAMEPLAY_LIMITS.MAX_QUEUE_TOTAL;
  const remainingUserQuota = Math.max(0, effectiveLimit - userOrderCount);
  const totalQueued = nextState.vipQueue.length + nextState.normalQueue.length;
  const remainingStageSpace = Math.max(0, GAMEPLAY_LIMITS.MAX_QUEUE_TOTAL - totalQueued);
  const maxAllowedThisTurn = Math.min(
    GAMEPLAY_LIMITS.MAX_CUPS_PER_COMMENT,
    remainingUserQuota,
    remainingStageSpace
  );

  const isVirtualIdleGuest = userId.startsWith(IDLE_AUTO_ORDER_RULES.USER_ID_PREFIX);
  if (isFollowerFromEvent) {
    const prevFollowers = nextState.followedUserIds ?? [];
    const prevUnlocked = nextState.unlockedToppingUserIds ?? [];
    const nextFollowers = prevFollowers.includes(userId)
      ? prevFollowers
      : [...prevFollowers, userId].slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    const nextUnlocked = prevUnlocked.includes(userId)
      ? prevUnlocked
      : [...prevUnlocked, userId].slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    if (nextFollowers !== prevFollowers || nextUnlocked !== prevUnlocked) {
      nextState = grantLockedToppingsToUser(
        {
          ...nextState,
          followedUserIds: nextFollowers,
          unlockedToppingUserIds: nextUnlocked,
        },
        userId
      );
    }
  }
  const isUserFollower =
    isFollowerFromEvent ||
    Boolean(nextState.followedUserIds?.includes(userId)) ||
    Boolean(nextState.unlockedToppingUserIds?.includes(userId));
  const isUserVip = Boolean(nextState.vipUsers?.[userId]);
  const isUserUnlocked = isVirtualIdleGuest || isUserFollower || isUserVip;

  const isPureModifierUpdate =
    isAlreadyQueued &&
    !parsed.recipeId &&
    Boolean(
      parsed.sugarLevel ||
        parsed.iceLevel ||
        parsed.isHot ||
        parsed.isSeparateIce ||
        parsed.isExtraBold ||
        parsed.isExtraCreamy ||
        parsed.toppings.length > 0 ||
        parsed.flavorShot ||
        parsed.noBuiltInPearls
    );

  // Order cooldown: 1.2s when queue is free or viewer's previous drink is done, else ORDER_SPAM_COOLDOWN_MS
  const orderCooldownMs =
    isQueueFreeForUser || hasNoPendingOrder
      ? 1200
      : GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;

  const isOrderOnCooldown =
    spamRecord.lastOrderAt > 0 &&
    now - spamRecord.lastOrderAt < orderCooldownMs;

  const isUnlimited = nextState.config.unlimitedInventory;

  if (nextState.config.ordersPaused && !isPureModifierUpdate && parsed.isOrderIntent) {
    const canShowClosedNotice =
      lastOrdersPausedNoticeAt === 0 ||
      now - lastOrdersPausedNoticeAt >= GAMEPLAY_LIMITS.ORDERS_PAUSED_NOTICE_COOLDOWN_MS;
    if (!canShowClosedNotice) {
      return { state: nextState, effects: {} };
    }
    lastOrdersPausedNoticeAt = now;
    const msg = getMessages(nextState.config.language);
    return {
      state: {
        ...nextState,
        bartenderSpeech: {
          text: msg.ordersPausedSpeech,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
      },
      effects: {
        sfxToPlay: 'chime',
      },
    };
  }

  if (!isPureModifierUpdate && parsed.isOrderIntent) {
    const requestedSpecs =
      parsed.items.length > 0
        ? parsed.items.flatMap((item) =>
            Array.from({ length: item.quantity }, () => ({
              recipeId: item.recipeId,
              sugarLevel: item.sugarLevel ?? 'NORMAL',
              iceLevel: item.iceLevel ?? 'NORMAL',
              isHot: Boolean(item.isHot),
              isSeparateIce: Boolean(item.isSeparateIce),
              isExtraBold: Boolean(item.isExtraBold),
              isExtraCreamy: Boolean(item.isExtraCreamy),
              hasChatSizeRequest: Boolean(item.hasChatSizeRequest),
              hasChatToppingRequest: Boolean(item.hasChatToppingRequest),
              toppings: [...item.toppings],
              flavorShot: item.flavorShot,
              noBuiltInPearls: Boolean(item.noBuiltInPearls),
              isHousePick: false,
            }))
          )
        : [
            {
              recipeId: isUnlimited
                ? pickRandomRecipeId()
                : pickAvailableRecipeId(nextState.inventory),
              sugarLevel: parsed.sugarLevel ?? 'NORMAL',
              iceLevel: isQuickRandomOrder ? pickRandomEntry(QUICK_RANDOM_ORDER_RULES.ICE_LEVELS) : parsed.iceLevel ?? 'NORMAL',
              isHot: parsed.isHot ?? false,
              isSeparateIce: parsed.isSeparateIce ?? false,
              isExtraBold: parsed.isExtraBold ?? false,
              isExtraCreamy: parsed.isExtraCreamy ?? false,
              hasChatSizeRequest: parsed.hasChatSizeRequest ?? false,
              hasChatToppingRequest: parsed.hasChatToppingRequest ?? false,
              toppings: isQuickRandomOrder ? pickHousePickTreat() : [...(parsed.toppings ?? [])],
              flavorShot: undefined as FlavorShotId | undefined,
              noBuiltInPearls: false,
              // No drink named ("me", "order", "tùy quán"): the bar chose it, so say so
              isHousePick: true,
            },
          ];

    const requestedAnyTopping = requestedSpecs.some((s) => s.toppings.length > 0);
    let hadFollowHint = false;
    let lockedOrderToppings: ToppingId[] = [];
    // Per requested cup: toppings held back until the viewer follows / shares
    const lockedToppingsBySpec: ToppingId[][] = requestedSpecs.map(() => []);

    const isFreeToppingTreat = isRoomFreeToppingActive(nextState, now);
    if (requestedAnyTopping && !isUserUnlocked && !isFreeToppingTreat) {
      for (const [specIndex, spec] of requestedSpecs.entries()) {
        // A topping the bar adds to its own quick pick is a treat, not the viewer's request
        if (spec.isHousePick && isQuickRandomOrder) continue;
        // Pearl choice on a drink with built-in pearls stays free; every other topping needs Follow/Share
        const freeToppings = resolveFreePearlChoice(Boolean(RECIPE_MAP[spec.recipeId]?.hasBoba), spec.toppings);
        const stripped = spec.toppings.filter((id) => !freeToppings.includes(id));
        if (stripped.length > 0) {
          hadFollowHint = true;
          lockedOrderToppings = mergeUniqueToppings(lockedOrderToppings, stripped);
          lockedToppingsBySpec[specIndex] = stripped;
        }
        spec.toppings = freeToppings;
      }
    }
    // The unlock nudge is rationed; the toppings above stay locked even when it is skipped
    const showFollowHint = hadFollowHint && claimFollowHintSlot(spamRecord, now);

    const isSingleFlavorSwitchAttempt =
      isAlreadyQueued && parsed.hasFlavorModifier && requestedSpecs.length === 1;
    const isOverLimitOrder =
      requestedSpecs.length > maxAllowedThisTurn && !isSingleFlavorSwitchAttempt;

    const isUserCurrentlyActiveAtBar = isUserActiveNow(nextState, userId);

    if (isOverLimitOrder) {
      // If the user's cup is currently active & brewing on the bar station and they comment again
      if (isUserCurrentlyActiveAtBar && nextState.activeDrink) {
        const canNotifyActiveReminder =
          spamRecord.lastRejectAt === 0 || now - spamRecord.lastRejectAt >= GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
        if (!canNotifyActiveReminder) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastRejectAt = now;
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: formatBrewingActiveReminderSpeech(
                user.nickname,
                nextState.activeDrink.recipeId,
                nextState.config.language
              ),
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chime',
            ttsHint: {
              kind: 'brewing_active',
              nickname: user.nickname,
              recipeId: nextState.activeDrink.recipeId,
            },
          },
        };
      }

      // A viewer already at their cup cap who keeps spamming hears the "đủ ly rồi" line rarely,
      // so their repeats don't crowd other viewers' announcements out of the TTS queue
      const rejectCooldownMs =
        maxAllowedThisTurn <= 0
          ? GAMEPLAY_LIMITS.ORDER_QUOTA_FULL_NOTICE_COOLDOWN_MS
          : GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
      const canNotifyReject =
        spamRecord.lastRejectAt === 0 || now - spamRecord.lastRejectAt >= rejectCooldownMs;
      if (!canNotifyReject) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastRejectAt = now;
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: formatOverLimitSpeechBubble(nextState.config.language, maxAllowedThisTurn),
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chime',
          ttsHint: {
            kind: 'over_limit',
            nickname: user.nickname,
            maxAllowed: maxAllowedThisTurn,
          },
        },
      };
    }

    if (isOrderOnCooldown && !isSingleFlavorSwitchAttempt && remainingUserQuota > 0 && maxAllowedThisTurn > 0) {
      const canNotifyCooldown =
        spamRecord.lastRejectAt === 0 ||
        now - spamRecord.lastRejectAt >= GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
      if (!canNotifyCooldown) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastRejectAt = now;
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text:
              nextState.config.language === 'EN'
                ? 'Give me a sec before your next cup! 🙏'
                : 'Đợi 1 xíu rồi gọi tiếp nha! 🙏',
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: { sfxToPlay: 'chime' },
      };
    }

    if (!isOrderOnCooldown && remainingUserQuota > 0 && maxAllowedThisTurn > 0) {
      const maxToEnqueue = Math.min(requestedSpecs.length, maxAllowedThisTurn);

    let workingInventory = nextState.inventory;
    const createdOrders: DrinkOrder[] = [];
    let sawSoldOut = false;

    for (let i = 0; i < maxToEnqueue; i += 1) {
      const spec = requestedSpecs[i];
      if (!isUnlimited && !isRecipeAvailable(workingInventory, spec.recipeId)) {
        sawSoldOut = true;
        continue;
      }
      if (!isUnlimited) {
        workingInventory = deductDrinkStock(
          workingInventory,
          spec.recipeId,
          nextState.config.autoRestockEnabled,
          now
        );
      }
      const flavorShot =
        spec.flavorShot && canRecipeTakeFlavorShot(spec.recipeId) ? spec.flavorShot : undefined;
      const secretComboName = resolveOrderSpecialName(
        spec.recipeId,
        spec.toppings,
        flavorShot,
        nextState.config.language
      );
      const isColdOnlyHotRequest = Boolean(spec.isHot && isColdOnlyRecipe(spec.recipeId));
      const orderIceLevel: IceLevel = isColdOnlyHotRequest ? 'NORMAL' : spec.iceLevel;
      const orderIsHot = isColdOnlyHotRequest ? false : spec.isHot;

      const hasVipBadge = Boolean(nextState.vipUsers?.[userId]);
      const hasFollowerBadge = Boolean(
        nextState.followedUserIds?.includes(userId) ||
          nextState.unlockedToppingUserIds?.includes(userId)
      );
      const ownerPerksEnabled = isHonoraryOwnerActive(nextState, now);
      const finalToppings = ownerPerksEnabled
        ? addFreeOwnerTopping(spec.toppings, spec.recipeId, orderIsHot)
        : spec.toppings;
      const finalSpecialName =
        finalToppings.length !== spec.toppings.length
          ? resolveOrderSpecialName(spec.recipeId, finalToppings, flavorShot, nextState.config.language)
          : secretComboName;

      createdOrders.push({
        orderId: createOrderId('order'),
        user: { ...user, id: userId },
        recipeId: spec.recipeId,
        toppings: finalToppings,
        secretComboName: finalSpecialName,
        ...(flavorShot ? { flavorShot } : {}),
        ...(spec.noBuiltInPearls ? { noBuiltInPearls: true } : {}),
        ...(lockedToppingsBySpec[i].length > 0 ? { lockedToppings: lockedToppingsBySpec[i] } : {}),
        ...(spec.isHousePick ? { isHousePick: true } : {}),
        sugarLevel: spec.sugarLevel,
        iceLevel: orderIceLevel,
        isHot: orderIsHot,
        isSeparateIce: spec.isSeparateIce,
        isExtraBold: spec.isExtraBold,
        isExtraCreamy: spec.isExtraCreamy,
        hasChatSizeRequest: spec.hasChatSizeRequest,
        hasChatToppingRequest: spec.hasChatToppingRequest,
        isVip: false,
        ...(hasVipBadge ? { hasVipBadge: true } : {}),
        ...(hasFollowerBadge ? { hasFollowerBadge: true } : {}),
        isSignature: false,
        isGlowUpgraded: false,
        createdAt: now,
        lastActiveAt: now,
      });
    }

    if (createdOrders.length === 0 && sawSoldOut) {
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.soldOutSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {},
      };
    }

    if (createdOrders.length > 0) {
      const { orders: finalOrders, isOwnerOrder } = applyHonoraryOwnerOrderPerks(
        createdOrders,
        nextState,
        userId,
        now
      );
      spamRecord.lastOrderAt = now;
      spamRecord.switchCount = 0;
      spamRecord.totalOrdersPlaced = (spamRecord.totalOrdersPlaced ?? 0) + finalOrders.length;
      const totalUserCups = spamRecord.totalOrdersPlaced;
      const firstOrder = finalOrders[0];
      const firstRequestedHot = Boolean(requestedSpecs[0]?.isHot || firstOrder.isHot);
      const prevHistory = nextState.customerHistory?.[userId];
      const isRegularCustomer = (prevHistory?.orderCount ?? 0) >= 1 && !isVirtualIdleGuest;
      const isSameRecipeAsLast = Boolean(
        isRegularCustomer && prevHistory?.lastRecipeId === firstOrder.recipeId
      );
      const nextHistoryEntry: CustomerHistoryEntry = {
        orderCount: (prevHistory?.orderCount ?? 0) + finalOrders.length,
        lastRecipeId: finalOrders[finalOrders.length - 1].recipeId,
      };
      const nextCustomerHistory = isVirtualIdleGuest
        ? nextState.customerHistory
        : appendCappedRecord(
            nextState.customerHistory,
            userId,
            nextHistoryEntry,
            GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED
          );

      const drinkDisplayLabel = formatDrinkOrderLabel(
        firstOrder.recipeId,
        firstOrder.toppings,
        nextState.config.language,
        firstOrder.secretComboName
      );
      const speechText = isRegularCustomer && !firstOrder.isHousePick && !showFollowHint
        ? formatRegularCustomerOrderLine(
            user.nickname,
            drinkDisplayLabel,
            nextState.config.language,
            isSameRecipeAsLast
          )
        : formatOrderSpeechBubble(
            user.nickname,
            firstOrder.recipeId,
            nextState.config.language,
            totalUserCups,
            finalOrders.length,
            firstOrder.sugarLevel,
            firstOrder.iceLevel,
            firstRequestedHot,
            firstOrder.isSeparateIce,
            firstOrder.isExtraBold,
            firstOrder.isExtraCreamy,
            firstOrder.hasChatSizeRequest,
            firstOrder.hasChatToppingRequest,
            firstOrder.toppings,
            firstOrder.secretComboName
          );
      const housePickSpeech = firstOrder.isHousePick
        ? formatHousePickLine(
            HOUSE_PICK_BUBBLE[nextState.config.language],
            user.nickname,
            formatDrinkOrderLabel(firstOrder.recipeId, firstOrder.toppings, nextState.config.language)
          )
        : null;
      const orderSpeech = {
        // Locked viewer: confirm the main cup they get AND show the bilingual unlock nudge
        text:
          housePickSpeech ??
          (showFollowHint
            ? `${speechText} ${formatToppingFollowAddHint(lockedOrderToppings, nextState.config.language, user.nickname)}`
            : speechText),
        expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
      };

      const isCurrentlyDancing = now < nextState.danceUntil;
      let nextSpeech = orderSpeech;
      if (!showFollowHint && isCurrentlyDancing && nextState.bartenderSpeech) {
        nextSpeech = nextState.bartenderSpeech;
      }
      nextState = {
        ...nextState,
        inventory: workingInventory,
        vipQueue: isOwnerOrder ? insertVipOrdersByTier(nextState.vipQueue, finalOrders, 'SUPER') : nextState.vipQueue,
        normalQueue: isOwnerOrder ? nextState.normalQueue : [...nextState.normalQueue, ...finalOrders],
        customerHistory: nextCustomerHistory,
        bartenderSpeech: nextSpeech,
      };
      const wasIdleBeforeOrder = nextState.activeDrink === null;
      nextState = promoteNextFromQueue(nextState, now);
      if (wasIdleBeforeOrder && nextState.activeDrink) {
        // Kickstart progress > 0 immediately on the exact arrival frame so barista & HUD react in 0ms
        nextState = {
          ...nextState,
          activeDrink: {
            ...nextState.activeDrink,
            progress: 1.5,
          },
          activeSlots: [
            {
              ...nextState.activeDrink,
              progress: 1.5,
            },
            null,
          ],
        };
      }
      return {
        state: nextState,
        effects: {
          sfxToPlay: 'chat_pop',
          ttsHint: {
                kind: 'order',
                nickname: firstOrder.user.nickname,
                recipeId: firstOrder.recipeId,
                cups: finalOrders.map((o) => ({
                  recipeId: o.recipeId,
                  toppings: [...o.toppings],
                  ...(o.secretComboName ? { secretComboName: o.secretComboName } : {}),
                  isHot: Boolean(o.isHot),
                })),
                totalUserCups,
                batchCupsCount: finalOrders.length,
                sugarLevel: firstOrder.sugarLevel,
                iceLevel: firstOrder.iceLevel,
                isHot: firstRequestedHot,
                isSeparateIce: firstOrder.isSeparateIce,
                isExtraBold: firstOrder.isExtraBold,
                isExtraCreamy: firstOrder.isExtraCreamy,
                hasChatSizeRequest: firstOrder.hasChatSizeRequest,
                hasChatToppingRequest: firstOrder.hasChatToppingRequest,
                secretComboName: firstOrder.secretComboName,
                toppings: firstOrder.toppings,
                ...(firstOrder.isHousePick ? { isHousePick: true } : {}),
                ...(isRegularCustomer ? { isRegularCustomer: true, isSameRecipeAsLast } : {}),
                ...(showFollowHint ? { lockedToppings: lockedOrderToppings } : {}),
              },
        },
      };
      }
    }
  }

  // If user is queued (not brewing yet) and interacts with flavor/recipe keywords
  if (isAlreadyQueued && parsed.hasFlavorModifier) {
    let targetOrderId: string | null = null;
    let targetOrder: DrinkOrder | null = null;
    for (let i = nextState.vipQueue.length - 1; i >= 0; i -= 1) {
      if (normalizeUserId(nextState.vipQueue[i].user) === userId) {
        targetOrderId = nextState.vipQueue[i].orderId;
        targetOrder = nextState.vipQueue[i];
        break;
      }
    }
    if (!targetOrderId || !targetOrder) {
      for (let i = nextState.normalQueue.length - 1; i >= 0; i -= 1) {
        if (normalizeUserId(nextState.normalQueue[i].user) === userId) {
          targetOrderId = nextState.normalQueue[i].orderId;
          targetOrder = nextState.normalQueue[i];
          break;
        }
      }
    }

    if (!targetOrderId || !targetOrder) {
      return { state: nextState, effects: {} };
    }

    const resolved = resolveUpdatedOrderPreferences(targetOrder, parsed, isUserUnlocked);
    const nextRecipeId = resolved.recipeId;
    const { isRecipeChanged, hasAnyChange } = resolved;

    const resolveNextLockedToppings = (
      existing: readonly ToppingId[] | undefined,
      resetExisting: boolean
    ): ToppingId[] | undefined => {
      if (isUserUnlocked && !resolved.requestedLockedTopping) {
        return undefined;
      }
      const base = resetExisting ? [] : (existing ?? []);
      const merged = resolved.requestedLockedTopping
        ? mergeUniqueToppings(base, resolved.lockedToppings)
        : [...base];
      return merged.length > 0 ? merged : undefined;
    };

    // CASE 1: The user repeatedly typed the exact same order (e.g. typing "matcha" multiple times).
    // Do NOT treat this as a flavor switch. Reassure them their drink is in queue without spamming.
    if (!hasAnyChange) {
      if (resolved.requestedLockedTopping) {
        const nextLocked = resolveNextLockedToppings(targetOrder.lockedToppings, false);
        const attachLocked = (order: DrinkOrder): DrinkOrder =>
          order.orderId === targetOrderId ? { ...order, lockedToppings: nextLocked } : order;
        nextState = {
          ...nextState,
          vipQueue: nextState.vipQueue.map(attachLocked),
          normalQueue: nextState.normalQueue.map(attachLocked),
        };
        if (!claimFollowHintSlot(spamRecord, now)) {
          return { state: nextState, effects: {} };
        }
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language, user.nickname),
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chat_pop',
            ttsHint: {
              kind: 'follow_hint',
              nickname: user.nickname,
              recipeId: targetOrder.recipeId,
              lockedToppings: resolved.lockedToppings,
            },
          },
        };
      }

      const canShowReminder =
        spamRecord.lastReminderAt === 0 ||
        now - spamRecord.lastReminderAt >= GAMEPLAY_LIMITS.WAITING_REMINDER_COOLDOWN_MS;

      if (!canShowReminder) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastReminderAt = now;
      const reminderSpeech = formatOrderWaitingReminderSpeech(
        user.nickname,
        targetOrder.recipeId,
        nextState.config.language
      );
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: reminderSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chat_pop',
        },
      };
    }

    // CASE 2: The drink recipe is the same, but the user adjusted preference (sugar, ice, hot, bold, creamy, toppings).
    if (!isRecipeChanged) {
      const currentModifierEdits = targetOrder.modifierUpdateCount ?? 0;
      if (currentModifierEdits >= GAMEPLAY_LIMITS.MAX_MODIFIER_UPDATES_PER_ORDER) {
        const canShowLockNotice =
          spamRecord.lastModifierAt === 0 ||
          now - spamRecord.lastModifierAt >= GAMEPLAY_LIMITS.MODIFIER_UPDATE_COOLDOWN_MS;
        if (!canShowLockNotice) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastModifierAt = now;
        const msg = getMessages(nextState.config.language);
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: msg.maxModifiersReachedSpeech,
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chime',
          },
        };
      }

      const isModifierOnCooldown =
        spamRecord.lastModifierAt > 0 &&
        now - spamRecord.lastModifierAt < GAMEPLAY_LIMITS.MODIFIER_UPDATE_COOLDOWN_MS;
      if (isModifierOnCooldown) {
        registerSpamViolation(spamRecord, now);
        return { state: nextState, effects: {} };
      }
      spamRecord.lastModifierAt = now;

      const nextSecretComboName = resolveOrderSpecialName(
        targetOrder.recipeId,
        resolved.toppings,
        resolved.flavorShot,
        nextState.config.language
      );

      const nextLockedToppings = resolveNextLockedToppings(targetOrder.lockedToppings, false);
      const baseToppings =
        isHonoraryOwnerActive(nextState, now)
          ? addFreeOwnerTopping(resolved.toppings, targetOrder.recipeId, resolved.isHot)
          : resolved.toppings;
      const effectiveSecretComboName =
        resolveOrderSpecialName(targetOrder.recipeId, baseToppings, resolved.flavorShot, nextState.config.language) ??
        nextSecretComboName;

      const updateOrder = (order: DrinkOrder): DrinkOrder => {
        if (order.orderId !== targetOrderId) return order;
        return {
          ...order,
          toppings: baseToppings,
          secretComboName: effectiveSecretComboName,
          flavorShot: resolved.flavorShot,
          noBuiltInPearls: resolved.noBuiltInPearls || undefined,
          lockedToppings: nextLockedToppings,
          sugarLevel: resolved.sugarLevel,
          iceLevel: resolved.iceLevel,
          isHot: resolved.isHot,
          isSeparateIce: resolved.isSeparateIce,
          isExtraBold: resolved.isExtraBold,
          isExtraCreamy: resolved.isExtraCreamy,
          modifierUpdateCount: currentModifierEdits + 1,
        };
      };
      const modifierSpeech = formatOrderModifierUpdatedSpeech(
        user.nickname,
        targetOrder.recipeId,
        nextState.config.language,
        resolved.isHot,
        resolved.addedToppings,
        resolved.toppings,
        nextSecretComboName
      );
      const showModifierFollowHint = resolved.requestedLockedTopping && claimFollowHintSlot(spamRecord, now);
      const modifierBubbleText = showModifierFollowHint
        ? `${modifierSpeech} ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language, user.nickname)}`
        : modifierSpeech;
      nextState = {
        ...nextState,
        vipQueue: nextState.vipQueue.map(updateOrder),
        normalQueue: nextState.normalQueue.map(updateOrder),
        bartenderSpeech: {
          text: modifierBubbleText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
      };
      return {
        state: nextState,
        effects: {
          sfxToPlay: 'shaker',
          ...(showModifierFollowHint
            ? {
                ttsHint: {
                  kind: 'follow_hint' as const,
                  nickname: user.nickname,
                  recipeId: targetOrder.recipeId,
                  lockedToppings: resolved.lockedToppings,
                },
              }
            : {}),
        },
      };
    }

    // CASE 3: Legitimate flavor switch to a different recipe (e.g. matcha -> tradao).
    const currentOrderSwitches = targetOrder.flavorSwitchCount ?? 0;
    if (currentOrderSwitches >= GAMEPLAY_LIMITS.MAX_FLAVOR_SWITCHES_PER_ORDER) {
      const canShowLockNotice =
        spamRecord.lastSwitchAt === 0 ||
        now - spamRecord.lastSwitchAt >= GAMEPLAY_LIMITS.FLAVOR_SWITCH_COOLDOWN_MS;
      if (!canShowLockNotice) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastSwitchAt = now;
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.maxSwitchesReachedSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chime',
        },
      };
    }

    const isSwitchOnCooldown =
      spamRecord.lastSwitchAt > 0 &&
      now - spamRecord.lastSwitchAt < GAMEPLAY_LIMITS.FLAVOR_SWITCH_COOLDOWN_MS;
    if (isSwitchOnCooldown) {
      registerSpamViolation(spamRecord, now);
      return { state: nextState, effects: {} };
    }

    let workingInventory = nextState.inventory;
    if (!isUnlimited && !isRecipeAvailable(workingInventory, nextRecipeId)) {
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.soldOutSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {},
      };
    }

    spamRecord.lastSwitchAt = now;
    spamRecord.switchCount = (spamRecord.switchCount ?? 0) + 1;
    const currentSwitchCount = spamRecord.switchCount;

    if (!isUnlimited) {
      workingInventory = refundDrinkStock(workingInventory, targetOrder.recipeId);
      workingInventory = deductDrinkStock(
        workingInventory,
        nextRecipeId,
        nextState.config.autoRestockEnabled,
        now
      );
    }

    const nextToppings = isHonoraryOwnerActive(nextState, now)
      ? addFreeOwnerTopping(resolved.toppings, nextRecipeId, resolved.isHot)
      : resolved.toppings;
    const nextSecretComboName = resolveOrderSpecialName(
      nextRecipeId,
      nextToppings,
      resolved.flavorShot,
      nextState.config.language
    );
    const nextLockedToppings = resolveNextLockedToppings(targetOrder.lockedToppings, true);

    const updateOrder = (order: DrinkOrder): DrinkOrder => {
      if (order.orderId !== targetOrderId) return order;
      return {
        ...order,
        recipeId: nextRecipeId,
        toppings: nextToppings,
        secretComboName: nextSecretComboName,
        flavorShot: resolved.flavorShot,
        noBuiltInPearls: resolved.noBuiltInPearls || undefined,
        lockedToppings: nextLockedToppings,
        sugarLevel: resolved.sugarLevel,
        iceLevel: resolved.iceLevel,
        isHot: resolved.isHot,
        isSeparateIce: resolved.isSeparateIce,
        isExtraBold: resolved.isExtraBold,
        isExtraCreamy: resolved.isExtraCreamy,
        flavorSwitchCount: currentOrderSwitches + 1,
      };
    };

    const msg = getMessages(nextState.config.language);
    const recipeName = formatDrinkOrderLabel(nextRecipeId, resolved.toppings, nextState.config.language);

    let switchBubbleText = `${msg.flavorUpdatedPrefix} ${recipeName}`;
    if (currentSwitchCount >= 3) {
      switchBubbleText =
        nextState.config.language === 'EN'
          ? `${user.nickname} changed again! 😂`
          : `${user.nickname} đổi nhiều lần quá nha! 😂`;
    } else if (currentSwitchCount === 2) {
      switchBubbleText =
        nextState.config.language === 'EN'
          ? `Switched 2nd time, ${user.nickname}! 🍹`
          : `Đổi món lần 2 nè ${user.nickname}! 🍹`;
    }
    const showSwitchFollowHint = resolved.requestedLockedTopping && claimFollowHintSlot(spamRecord, now);
    if (showSwitchFollowHint) {
      // Close the plain "Đổi món: X" line before the bilingual unlock nudge
      const closedText = /[\p{L}\p{N}]$/u.test(switchBubbleText) ? `${switchBubbleText}!` : switchBubbleText;
      switchBubbleText = `${closedText} ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language, user.nickname)}`;
    }

    nextState = {
      ...nextState,
      vipQueue: nextState.vipQueue.map(updateOrder),
      normalQueue: nextState.normalQueue.map(updateOrder),
      inventory: workingInventory,
      bartenderSpeech: {
        text: switchBubbleText,
        expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
      },
    };
    return {
      state: nextState,
      effects: {
        sfxToPlay: 'shaker',
        ttsHint: {
          kind: 'switch',
          nickname: user.nickname,
          recipeId: nextRecipeId,
          switchCount: currentSwitchCount,
          ...(showSwitchFollowHint ? { lockedToppings: resolved.lockedToppings } : {}),
        },
      },
    };
  }

  return { state: nextState, effects: {} };
}

/** A gift dance (playing, pre-activating on TTS speech, or queued) always wins over a like-milestone dance. */
function isGiftDancePreActivating(state: DrinkBarLiveState, now: number): boolean {
  return typeof state.pendingDanceSpeechUntil === 'number' && now < state.pendingDanceSpeechUntil;
}

function isGiftDanceRunning(state: DrinkBarLiveState, now: number): boolean {
  return (
    (now < state.danceUntil && state.danceStartedAt > 0 && state.danceSource !== 'like') ||
    isGiftDancePreActivating(state, now)
  );
}

function isGiftDanceBusy(state: DrinkBarLiveState, now: number): boolean {
  return isGiftDanceRunning(state, now) || (state.pendingDances?.length ?? 0) > 0;
}

/** True when the chat names a CHAT_DANCE_TRIGGER keyword as whole word(s) (text already lowercase, no accents). */
function matchesChatDanceKeyword(normalizedText: string): boolean {
  const padded = ` ${normalizedText.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return CHAT_DANCE_TRIGGER.KEYWORDS.some((keyword) => padded.includes(` ${keyword} `));
}

/**
 * Free chat keyword (CHAT_DANCE_TRIGGER) -> a short room dance started like a like milestone: no gift, no
 * donor spotlight, and a gift dance still takes over. Ignored while any dance plays or waits, within the global
 * cooldown after the last dance ended, and within the viewer's own cooldown. Returns null when nothing starts.
 */
function tryStartChatKeywordDance(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  normalizedText: string,
  spamRecord: UserChatSpamRecord,
  now: number
): DrinkBarLiveState | null {
  const rules = CHAT_DANCE_TRIGGER;
  if (!matchesChatDanceKeyword(normalizedText)) return null;
  if (now < state.danceUntil + rules.GLOBAL_COOLDOWN_MS || isGiftDanceBusy(state, now)) return null;
  if (spamRecord.lastChatDanceAt > 0 && now - spamRecord.lastChatDanceAt < rules.USER_COOLDOWN_MS) return null;
  spamRecord.lastChatDanceAt = now;
  const style = rules.STYLE;
  const danceUntil = now + getDanceDurationMs(style);
  return {
    ...state,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: {
      text: formatChatKeywordDanceSpeech(user.nickname, style, state.config.language, GAMEPLAY_LIMITS.SPEECH_MAX_CHARS),
      expiresAt: danceUntil,
    },
    waveUntil: danceUntil,
    danceUntil,
    danceStartedAt: now,
    danceTier: resolveTierForDanceStyle(style),
    danceStyle: style,
    danceSource: 'like',
    danceDonorUserId: null,
    lastEventAt: now,
  };
}

/** Turbo Brew Mode: the 100-heart milestone (and the admin turbo test button). */
function activateTurboOnState(state: DrinkBarLiveState, now: number): DrinkBarLiveState {
  const isDancing = now < state.danceUntil;
  let nextMood: BartenderMood = state.activeDrink ? 'BREWING' : 'CHEERING';
  if (isDancing) {
    nextMood = 'TIKTOK_DANCE';
  }
  return syncDancePauseTimers(
    {
      ...state,
      turboUntil: now + GAMEPLAY_LIMITS.TURBO_BREW_DURATION_MS,
      speedBoostUntil: now + GAMEPLAY_LIMITS.TURBO_BREW_DURATION_MS,
      tiredUntil: 0,
      bartenderMood: nextMood,
      // A running dance keeps its own banner text
      bartenderSpeech: isDancing
        ? state.bartenderSpeech
        : {
            text: formatTurboActivatedSpeechBubble(state.config.language),
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
      lastEventAt: now,
    },
    now
  );
}

/**
 * Picks a random dance style from a weighted probability pool.
 */
function pickWeightedLikeDanceStyle(
  pool: readonly LikeDanceWeightSpec[],
  fallbackStyle: DanceStyle
): DanceStyle {
  let totalWeight = 0;
  for (const item of pool) {
    totalWeight += Math.max(0, item.weight);
  }
  if (totalWeight <= 0) return fallbackStyle;

  let cursor = Math.random() * totalWeight;
  for (const item of pool) {
    const w = Math.max(0, item.weight);
    if (cursor < w) return item.style;
    cursor -= w;
  }
  return pool[pool.length - 1]?.style ?? fallbackStyle;
}

/**
 * Picks the dance style & bilingual speech for a 500 / 1,000 like milestone across all active dances.
 */
function resolveLikeMilestoneDance(
  state: DrinkBarLiveState,
  milestone: LikeMilestoneSpec
): { style: DanceStyle; speechText: string } {
  const poolKey = milestone.kind === 'LIKE_DANCE_2' ? 'LIKE_DANCE_2' : 'LIKE_DANCE_1';
  const fallbackStyle = milestone.danceStyle ?? 'heart_sway';
  const style = pickWeightedLikeDanceStyle(LIKE_DANCE_RANDOM_POOLS[poolKey], fallbackStyle);
  const speechText = formatLikeMilestoneDanceSpeech(
    milestone.threshold,
    style,
    state.config.language
  );
  return { style, speechText };
}

/** Short thank-you dance for a like milestone: no donor name, no spotlight, brewing resumes when it ends. */
function startLikeDanceOnState(
  state: DrinkBarLiveState,
  milestone: LikeMilestoneSpec,
  now: number
): DrinkBarLiveState {
  const { style, speechText } = resolveLikeMilestoneDance(state, milestone);
  const danceUntil = now + getDanceDurationMs(style);
  return {
    ...state,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: { text: speechText, expiresAt: danceUntil },
    waveUntil: danceUntil,
    danceUntil,
    danceStartedAt: now,
    danceTier: resolveTierForDanceStyle(style),
    danceStyle: style,
    danceSource: 'like',
    danceDonorUserId: null,
    lastEventAt: now,
  };
}

/**
 * Like cycle 0 → LIKE_CYCLE_MAX: each milestone in LIKE_MILESTONES fires once when the counter crosses it
 * (100 = Turbo Brew, 500 = Nhảy 1 mini, 1000 = Nhảy 2 party). Reaching the cycle max wraps the counter
 * and keeps the remainder (1020 → 20).
 */
export function applyLikesToState(
  state: DrinkBarLiveState,
  likeCount: number,
  now: number
): QueueTransitionResult {
  if (likeCount <= 0) {
    return { state, effects: {} };
  }

  const prevProgress = state.heartGoalProgress ?? 0;
  const rawProgress = prevProgress + likeCount;
  const nextProgress = rawProgress >= LIKE_CYCLE_MAX ? rawProgress % LIKE_CYCLE_MAX : rawProgress;

  let reachedTurbo = false;
  let reachedDance: LikeMilestoneSpec | null = null;
  for (const milestone of LIKE_MILESTONES) {
    if (prevProgress < milestone.threshold && rawProgress >= milestone.threshold) {
      if (milestone.kind === 'SPEED_BOOST') {
        reachedTurbo = true;
      } else {
        // Several milestones in one batch: the biggest dance wins
        reachedDance = milestone;
      }
    }
  }

  if (reachedTurbo || reachedDance) {
    let nextState: DrinkBarLiveState = { ...state, heartGoalProgress: nextProgress };
    if (reachedTurbo) {
      nextState = activateTurboOnState(nextState, now);
    }
    // Gift dances keep absolute priority: a like dance is skipped while one plays or waits in line
    const startsDance = reachedDance !== null && !isGiftDanceBusy(nextState, now);
    if (startsDance && reachedDance) {
      nextState = startLikeDanceOnState(nextState, reachedDance, now);
    }
    return {
      state: nextState,
      effects: {
        burstKind: 'like',
        sfxToPlay: startsDance ? 'dance_jingle' : 'signature',
        ...(reachedTurbo ? { ttsHint: { kind: 'turbo' as const, nickname: '' } } : {}),
      },
    };
  }

  const isTired = now < (state.tiredUntil ?? 0);
  if (isTired) {
    const isDancing = now < state.danceUntil;
    let nextMood: BartenderMood = state.activeDrink ? 'BREWING' : 'HAPPY';
    if (isDancing) {
      nextMood = 'TIKTOK_DANCE';
    }
    return {
      state: {
        ...state,
        heartGoalProgress: nextProgress,
        tiredUntil: 0,
        bartenderMood: nextMood,
        bartenderSpeech: {
          text: formatHeartRechargeSpeechBubble(state.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        lastEventAt: now,
      },
      effects: {
        burstKind: 'like',
        sfxToPlay: 'chime',
        ttsHint: {
          kind: 'like',
          nickname: '',
        },
      },
    };
  }

  return {
    state: {
      ...state,
      heartGoalProgress: nextProgress,
      lastEventAt: now,
    },
    effects: {},
  };
}

function upgradeActiveDrinkOnGift(
  drink: ActiveDrink | null,
  donorUserId: string,
  tier: GiftTier,
  now: number
): ActiveDrink | null {
  if (!drink) {
    return null;
  }
  const isDonorActive = normalizeUserId(drink.user) === donorUserId;
  if (drink.phase !== 'BREWING' && !isDonorActive) {
    return drink;
  }
  if (drink.phase !== 'BREWING') {
    return {
      ...drink,
      isVip: true,
      isGlowUpgraded: tier === 'MEDIUM' || tier === 'LARGE' || tier === 'SUPER' ? true : drink.isGlowUpgraded,
      isSignature: tier === 'LARGE' || tier === 'SUPER' ? true : drink.isSignature,
      lastUpdatedAt: now,
    };
  }
  const addedTopping = pickNextMissingTopping(drink.toppings, undefined, drink.recipeId);
  const nextToppings = mergeUniqueToppings(drink.toppings, [addedTopping]);
  const upgradedToppings = resolveActiveDrinkToppings(nextToppings, isDonorActive, tier, drink.recipeId);

  return {
    ...drink,
    toppings: upgradedToppings,
    isVip: isDonorActive ? true : drink.isVip,
    isGlowUpgraded:
      isDonorActive && (tier === 'MEDIUM' || tier === 'LARGE' || tier === 'SUPER')
        ? true
        : drink.isGlowUpgraded,
    isSignature: isDonorActive && (tier === 'LARGE' || tier === 'SUPER') ? true : drink.isSignature,
    lastUpdatedAt: now,
  };
}

function resolveOrderTierRank(order: DrinkOrder): number {
  if (order.isSignature) return TIER_RANK.LARGE;
  if (order.isGlowUpgraded) return TIER_RANK.MEDIUM;
  return TIER_RANK.SMALL;
}

function insertVipOrdersByTier(
  vipQueue: readonly DrinkOrder[],
  incoming: readonly DrinkOrder[],
  tier: GiftTier
): DrinkOrder[] {
  const next = [...vipQueue];
  const existingMaxRank = incoming.reduce(
    (max, item) => Math.max(max, resolveOrderTierRank(item)),
    0
  );
  const incomingRank = Math.max(TIER_RANK[tier], existingMaxRank);
  const insertIdx = next.findIndex((item) => resolveOrderTierRank(item) < incomingRank);
  if (insertIdx === -1) {
    next.push(...incoming);
  } else {
    next.splice(insertIdx, 0, ...incoming);
  }
  return next;
}

/** TikTok combo data of one gift tick ("Rose x12"). */
export interface GiftComboInfo {
  /** Streak count of this tick. */
  repeatCount?: number;
  /** TikTok marked this tick as the last one of the combo. */
  isStreakEnd?: boolean;
}

/** The open combo a gift tick belongs to: same viewer, same gift, previous tick within the combo window. */
function findOpenGiftBurst(
  bursts: readonly GiftBurst[] | undefined,
  userId: string,
  giftName: string,
  now: number
): GiftBurst | undefined {
  return bursts?.find(
    (b) =>
      !b.isFinal &&
      b.userId === userId &&
      b.giftName === giftName &&
      now - b.lastTickAt <= GIFT_COMBO_RULES.BURST_WINDOW_MS
  );
}

/** Adds a combo, keeping at most MAX_TRACKED_BURSTS entries (finished ones are dropped first). */
function addGiftBurst(bursts: readonly GiftBurst[] | undefined, burst: GiftBurst): GiftBurst[] {
  const next = [...(bursts ?? []), burst];
  while (next.length > GIFT_COMBO_RULES.MAX_TRACKED_BURSTS) {
    const finishedIndex = next.findIndex((b) => b.isFinal);
    next.splice(finishedIndex >= 0 ? finishedIndex : 0, 1);
  }
  return next;
}

/** Upgrades the cup being made and every waiting order of the donor to `tier` (upgrades never downgrade). */
function upgradeDonorOrders(
  state: DrinkBarLiveState,
  userId: string,
  user: ViewerProfile,
  tier: GiftTier,
  now: number
): Pick<DrinkBarLiveState, 'activeDrink' | 'vipQueue' | 'normalQueue'> {
  const activeDrink = upgradeActiveDrinkOnGift(state.activeDrink, userId, tier, now);
  const isDonor = (o: DrinkOrder): boolean => normalizeUserId(o.user) === userId;
  const donorOrders = [...state.vipQueue.filter(isDonor), ...state.normalQueue.filter(isDonor)];
  if (donorOrders.length === 0) {
    return { activeDrink, vipQueue: state.vipQueue, normalQueue: state.normalQueue };
  }
  const upgradedOrders: DrinkOrder[] = donorOrders.map((baseOrder) => ({
    ...baseOrder,
    user,
    isVip: true,
    isGlowUpgraded: baseOrder.isGlowUpgraded || tier === 'MEDIUM' || tier === 'LARGE' || tier === 'SUPER',
    isSignature: baseOrder.isSignature || tier === 'LARGE' || tier === 'SUPER',
    toppings: resolveOrderToppingsForTier(baseOrder.toppings, tier, baseOrder.recipeId),
  }));
  return {
    activeDrink,
    vipQueue: insertVipOrdersByTier(state.vipQueue.filter((o) => !isDonor(o)), upgradedOrders, tier),
    normalQueue: state.normalQueue.filter((o) => !isDonor(o)),
  };
}

/** Leaderboard after a gift, and whether the donor just took the #1 spot from someone else. */
function applyGiftToLeaderboard(
  state: DrinkBarLiveState,
  userId: string,
  user: ViewerProfile,
  coins: number,
  now = Date.now()
): VipLeaderEntry[] {
  return updateVipLeaderboard(
    state.vipLeaderboard,
    userId,
    user.nickname,
    user.avatarUrl,
    coins,
    now
  );
}

/**
 * A later tick of an open combo: counts it, upgrades the donor's cups if the combo total reached a higher tier
 * and updates the leaderboard. No new dance (the combo's first tick already started or queued one); the last
 * tick of a big combo gets a spoken "thanks for N gifts".
 */
function applyGiftComboTick(
  state: DrinkBarLiveState,
  burst: GiftBurst,
  user: ViewerProfile,
  coins: number,
  now: number,
  combo: GiftComboInfo | undefined
): QueueTransitionResult {
  const count = Math.max(burst.count + 1, combo?.repeatCount ?? 0);
  const updatedBurst: GiftBurst = {
    ...burst,
    nickname: user.nickname,
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
    count,
    coins: burst.coins + coins,
    lastTickAt: now,
    isFinal: Boolean(combo?.isStreakEnd),
  };
  const prevTier = resolveGiftTier(burst.coins);
  const tier = resolveGiftTier(updatedBurst.coins);
  // The frog cheer follows the reward coins: a cheap-gift combo stays at one gift's price
  const effectCoins = resolveGiftRewardCoins(updatedBurst);
  const effectTier = resolveGiftTier(effectCoins);
  let nextState: DrinkBarLiveState = {
    ...state,
    giftBursts: (state.giftBursts ?? []).map((b) => (b === burst ? updatedBurst : b)),
    giftCheerTier: effectTier,
    giftCheerDurationMs: resolveGiftCheerDurationMs(effectCoins, resolveActiveDanceStyle(state, now)),
    lastEventAt: now,
  };
  if (TIER_RANK[tier] > TIER_RANK[prevTier]) {
    nextState = { ...nextState, ...upgradeDonorOrders(nextState, burst.userId, user, tier, now) };
  }
  const vipLeaderboard = applyGiftToLeaderboard(nextState, burst.userId, user, coins, now);
  nextState = {
    ...nextState,
    vipLeaderboard,
    vipUsers: recordVipUserInMap(nextState.vipUsers, burst.userId, tier),
  };

  // Combo ticks add no burst on the cup (the first gift of the combo already burst once)
  const effects: QueueStepSideEffects = {};
  if (updatedBurst.isFinal) {
    const summary = resolveGiftComboSummaryHint(updatedBurst);
    if (summary) effects.ttsHint = summary;
  }
  return { state: nextState, effects };
}

/** Spoken summary for a finished combo, or null when the combo is too small to mention. */
function resolveGiftComboSummaryHint(burst: GiftBurst): QueueTtsHint | null {
  if (burst.count < GIFT_COMBO_RULES.SUMMARY_MIN_COUNT) return null;
  return { kind: 'gift_combo', nickname: burst.nickname, giftName: burst.giftName, giftCount: burst.count };
}

/** Big-gift show rank (1-based) reached by `coins`; 0 when below the first rung. */
function isHonoraryOwnerActive(state: DrinkBarLiveState, now: number): boolean {
  return Boolean(state.honoraryOwner && now < state.honoraryOwner.until);
}

export function isRoomFreeToppingActive(
  state: Pick<DrinkBarLiveState, 'freeToppingTreat'>,
  now: number
): boolean {
  return Boolean(state.freeToppingTreat && now < state.freeToppingTreat.until);
}

export function resolveEffectiveThemeId(
  state: Pick<DrinkBarLiveState, 'config' | 'themeTreat'>,
  now: number
): DrinkBarThemeId {
  if (state.themeTreat && now < state.themeTreat.until) {
    return state.themeTreat.themeId;
  }
  return state.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID;
}

function isUserActiveHonoraryOwner(state: DrinkBarLiveState, userId: string, now: number): boolean {
  return Boolean(isHonoraryOwnerActive(state, now) && state.honoraryOwner?.userId === userId);
}

function addFreeOwnerTopping(
  toppings: readonly ToppingId[],
  recipeId: RecipeId,
  isHot?: boolean
): ToppingId[] {
  if (isHot || toppings.length >= GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP) {
    return [...toppings];
  }
  const candidate = pickNextMissingTopping(toppings, undefined, recipeId);
  if (candidate === 'boba_pearls' && isBobaExcludedRecipe(recipeId)) {
    return [...toppings];
  }
  return mergeUniqueToppings(toppings, [candidate]).slice(0, GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP);
}

function applyHonoraryOwnerOrderPerks(
  orders: readonly DrinkOrder[],
  state: DrinkBarLiveState,
  userId: string,
  now: number
): { orders: DrinkOrder[]; isOwnerOrder: boolean } {
  const isOwnerActive = isHonoraryOwnerActive(state, now);
  const isOwnerOrder = isUserActiveHonoraryOwner(state, userId, now);
  if (!isOwnerActive) {
    return { orders: [...orders], isOwnerOrder: false };
  }
  const treated = orders.map((order) => {
    const nextToppings = addFreeOwnerTopping(order.toppings, order.recipeId, order.isHot);
    if (!isOwnerOrder) {
      return nextToppings.length === order.toppings.length ? order : { ...order, toppings: nextToppings };
    }
    return {
      ...order,
      toppings: nextToppings,
      isVip: true,
      hasVipBadge: true,
      isGlowUpgraded: true,
      isSignature: true,
    };
  });
  return { orders: treated, isOwnerOrder };
}

function resolveSpectacleRank(coins: number): number {
  let rank = 0;
  for (let i = 0; i < GIFT_SPECTACLE_LADDER.length; i += 1) {
    if (coins >= GIFT_SPECTACLE_LADDER[i].minCoins) rank = i + 1;
  }
  return rank;
}

function resolveSpectacleKindRank(kind: GiftSpectacleKind): number {
  return GIFT_SPECTACLE_LADDER.findIndex((spec) => spec.kind === kind) + 1;
}

/** Newest combo of this viewer and gift. */
function findLatestGiftBurst(
  bursts: readonly GiftBurst[] | undefined,
  userId: string,
  giftName: string
): GiftBurst | undefined {
  if (!bursts) return undefined;
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    if (bursts[i].userId === userId && bursts[i].giftName === giftName) return bursts[i];
  }
  return undefined;
}

function isDanceBlockingCountdown(state: DrinkBarLiveState, now: number): boolean {
  if (now < state.danceUntil) return true;
  if (isGiftDancePreActivating(state, now)) return true;
  return (state.pendingDances?.length ?? 0) > 0;
}

function resolveSpectacleRemainingMs(spectacle: GiftSpectacle, now: number): number {
  if (spectacle.pausedRemainingMs !== undefined) {
    return Math.max(0, spectacle.pausedRemainingMs);
  }
  return Math.max(0, spectacle.until - now);
}

function buildUnpausedSpectacle(spectacle: GiftSpectacle, until: number): GiftSpectacle {
  const { pausedRemainingMs: _paused, ...rest } = spectacle;
  return { ...rest, until };
}

/**
 * Freezes gift spectacle and turbo countdowns while the barista is dancing (or speaking her
 * pre-dance thank-you), and resumes their `until` timestamps cleanly once brewing resumes.
 */
function syncDancePauseTimers(state: DrinkBarLiveState, now: number): DrinkBarLiveState {
  const isBlocked = isDanceBlockingCountdown(state, now);
  const spectacle = state.giftSpectacle ?? null;

  if (isBlocked) {
    let nextSpectacle = spectacle;
    if (spectacle && spectacle.pausedRemainingMs === undefined && spectacle.until > now) {
      nextSpectacle = { ...spectacle, pausedRemainingMs: spectacle.until - now };
    }
    const hasUnpausedTurbo =
      (state.turboUntil ?? 0) > now && state.turboPausedRemainingMs === undefined;
    if (nextSpectacle === spectacle && !hasUnpausedTurbo) return state;
    return {
      ...state,
      ...(nextSpectacle !== spectacle ? { giftSpectacle: nextSpectacle } : {}),
      ...(hasUnpausedTurbo
        ? { turboPausedRemainingMs: (state.turboUntil ?? 0) - now }
        : {}),
    };
  }

  const hasPausedSpectacle = Boolean(spectacle && spectacle.pausedRemainingMs !== undefined);
  const hasPausedTurbo = state.turboPausedRemainingMs !== undefined;
  if (!hasPausedSpectacle && !hasPausedTurbo) return state;

  let nextSpectacle = spectacle;
  let minResumedTurboUntil = 0;
  if (spectacle && spectacle.pausedRemainingMs !== undefined) {
    const remainingMs = Math.max(0, spectacle.pausedRemainingMs);
    const resumedUntil = now + remainingMs;
    nextSpectacle = buildUnpausedSpectacle(spectacle, resumedUntil);
    minResumedTurboUntil = resumedUntil;
  }
  if (state.turboPausedRemainingMs !== undefined) {
    minResumedTurboUntil = Math.max(
      minResumedTurboUntil,
      now + Math.max(0, state.turboPausedRemainingMs)
    );
  }
  return {
    ...state,
    ...(hasPausedSpectacle ? { giftSpectacle: nextSpectacle } : {}),
    turboUntil: Math.max(state.turboUntil ?? 0, minResumedTurboUntil),
    turboPausedRemainingMs: undefined,
  };
}

/** Resolves the best known avatar URL for a viewer from the incoming payload or existing live state. */
function resolveKnownUserAvatar(
  state: DrinkBarLiveState,
  userId: string,
  ...directCandidates: (string | undefined)[]
): string | undefined {
  for (const candidate of directCandidates) {
    const trimmed = candidate?.trim();
    if (trimmed) return trimmed;
  }
  if (state.honoraryOwner?.userId === userId && state.honoraryOwner.avatarUrl) {
    return state.honoraryOwner.avatarUrl;
  }
  if (state.lastGiftEvent?.userId === userId && state.lastGiftEvent.avatarUrl) {
    return state.lastGiftEvent.avatarUrl;
  }
  const leaderMatch = state.vipLeaderboard?.find((entry) => entry.userId === userId && entry.avatarUrl);
  if (leaderMatch?.avatarUrl) return leaderMatch.avatarUrl;
  const orderPool = [
    ...(state.activeDrink ? [state.activeDrink] : []),
    ...state.vipQueue,
    ...state.normalQueue,
  ];
  const orderMatch = orderPool.find((o) => normalizeUserId(o.user) === userId && o.user.avatarUrl);
  return orderMatch?.user.avatarUrl;
}

/**
 * Starts the big-gift show a combo's total just reached (once per combo and rank). A higher show replaces a
 * lower running one, the same rank extends it (capped), a lower one leaves the running show alone.
 */
function applyFreeToppingToOrder<T extends DrinkOrder>(o: T, language: DrinkBarLiveState['config']['language']): T {
  const nextToppings = addFreeOwnerTopping(o.toppings, o.recipeId, o.isHot);
  const nextSecret =
    nextToppings.length !== o.toppings.length
      ? resolveOrderSpecialName(o.recipeId, nextToppings, o.flavorShot, language) ?? o.secretComboName
      : o.secretComboName;
  return {
    ...o,
    isGlowUpgraded: true,
    ...(nextToppings.length !== o.toppings.length ? { toppings: nextToppings, secretComboName: nextSecret } : {}),
  };
}

function applyGiftSpectacle(
  state: DrinkBarLiveState,
  burst: GiftBurst,
  user: ViewerProfile,
  now: number
): { state: DrinkBarLiveState; announce?: { kind: GiftSpectacleKind; nickname: string } } {
  const rank = resolveSpectacleRank(resolveGiftRewardCoins(burst));
  if (rank <= (burst.spectacleRank ?? 0)) return { state };

  const markedBurst: GiftBurst = { ...burst, spectacleRank: rank };
  let nextState: DrinkBarLiveState = {
    ...state,
    giftBursts: (state.giftBursts ?? []).map((b) => (b === burst ? markedBurst : b)),
  };
  const spec = GIFT_SPECTACLE_LADDER[rank - 1];
  const running =
    state.giftSpectacle && resolveSpectacleRemainingMs(state.giftSpectacle, now) > 0
      ? state.giftSpectacle
      : null;
  const runningRank = running ? resolveSpectacleKindRank(running.kind) : 0;
  if (running && runningRank > rank) return { state: nextState };

  const isExtendingSame = Boolean(running && runningRank === rank);
  const runningRemainingMs = running ? resolveSpectacleRemainingMs(running, now) : 0;
  const nextRemainingMs = isExtendingSame
    ? Math.min(GIFT_SPECTACLE_RULES.MAX_DURATION_MS, runningRemainingMs + spec.durationMs)
    : spec.durationMs;
  const shouldPause = isDanceBlockingCountdown(nextState, now);
  const nextUntil = now + nextRemainingMs;
  const resolvedAvatarUrl = resolveKnownUserAvatar(nextState, user.id, user.avatarUrl, burst.avatarUrl);
  const spectacle: GiftSpectacle = {
    kind: spec.kind,
    userId: user.id,
    nickname: burst.nickname,
    ...(resolvedAvatarUrl ? { avatarUrl: resolvedAvatarUrl } : {}),
    coins: burst.coins,
    startedAt: isExtendingSame && running ? running.startedAt : now,
    until: nextUntil,
    ...(shouldPause ? { pausedRemainingMs: nextRemainingMs } : {}),
  };

  nextState = {
    ...nextState,
    giftSpectacle: spectacle,
    turboUntil: Math.max(nextState.turboUntil ?? 0, spectacle.until),
    ...(shouldPause
      ? { turboPausedRemainingMs: Math.max(nextState.turboPausedRemainingMs ?? 0, nextRemainingMs) }
      : { turboPausedRemainingMs: undefined }),
  };
  if (rank >= GIFT_SPECTACLE_RULES.PARTY_MIN_RANK) {
    const treatOrder = <T extends DrinkOrder>(o: T): T =>
      applyFreeToppingToOrder(o, nextState.config.language);
    const boostedActive =
      nextState.activeDrink && nextState.activeDrink.phase === 'BREWING'
        ? {
            ...treatOrder(nextState.activeDrink),
            progress: Math.min(
              HONORARY_OWNER_RULES.PARTY_ACTIVE_CUP_MAX_PROGRESS,
              nextState.activeDrink.progress + HONORARY_OWNER_RULES.PARTY_ACTIVE_CUP_PROGRESS_BOOST
            ),
          }
        : nextState.activeDrink;
    nextState = {
      ...nextState,
      activeDrink: boostedActive,
      activeSlots: [boostedActive, null],
      vipQueue: nextState.vipQueue.map(treatOrder),
      normalQueue: nextState.normalQueue.map(treatOrder),
    };
  }
  if (spec.honoraryOwnerMs) {
    const rewardCoins = resolveGiftRewardCoins(burst);
    const currentOwner =
      state.honoraryOwner && now < state.honoraryOwner.until ? state.honoraryOwner : null;
    const isSameOwner = Boolean(currentOwner && currentOwner.userId === user.id);
    const currentCoins = currentOwner?.coins ?? 0;
    const canClaimThrone = !currentOwner || isSameOwner || rewardCoins >= currentCoins;
    if (canClaimThrone) {
      const effectiveCoins = isSameOwner ? Math.max(currentCoins, rewardCoins) : rewardCoins;
      nextState = {
        ...nextState,
        honoraryOwner: {
          userId: user.id,
          nickname: burst.nickname,
          ...(resolvedAvatarUrl ? { avatarUrl: resolvedAvatarUrl } : {}),
          coins: effectiveCoins,
          tier: resolveHonoraryOwnerTier(effectiveCoins),
          startedAt: isSameOwner && currentOwner?.startedAt ? currentOwner.startedAt : now,
          until: isSameOwner && currentOwner
            ? Math.max(currentOwner.until, now + spec.honoraryOwnerMs)
            : now + spec.honoraryOwnerMs,
        },
      };
    }
  }
  return { state: nextState, announce: { kind: spec.kind, nickname: burst.nickname } };
}

export function clearHonoraryOwnerOnState(state: DrinkBarLiveState, now: number): DrinkBarLiveState {
  return { ...state, honoraryOwner: null, lastEventAt: now };
}

function pickNextThemeId(currentThemeId: DrinkBarThemeId): DrinkBarThemeId {
  const order = SHOP_TREAT_RULES.THEME_ROTATION_ORDER;
  const idx = order.indexOf(currentThemeId);
  if (idx < 0) return order[1] ?? order[0];
  return order[(idx + 1) % order.length];
}

function applyShopTreatFromGift(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  burst: GiftBurst,
  now: number
): DrinkBarLiveState {
  const normalizedGift = normalizeChatText(burst.giftName);
  if (!normalizedGift) return state;

  const isFreeToppingGift = SHOP_TREAT_RULES.FREE_TOPPING_GIFT_NAMES.includes(normalizedGift);
  const isThemeSwitchGift = SHOP_TREAT_RULES.THEME_SWITCH_GIFT_NAMES.includes(normalizedGift);
  if (!isFreeToppingGift && !isThemeSwitchGift) return state;

  const resolvedAvatarUrl = resolveKnownUserAvatar(state, user.id, user.avatarUrl, burst.avatarUrl);
  let nextState = state;

  if (isFreeToppingGift) {
    const currTreat = state.freeToppingTreat && now < state.freeToppingTreat.until ? state.freeToppingTreat : null;
    const isSameDonor = Boolean(currTreat && currTreat.userId === user.id);
    const nextUntil = currTreat
      ? Math.max(currTreat.until, now + SHOP_TREAT_RULES.FREE_TOPPING_DURATION_MS)
      : now + SHOP_TREAT_RULES.FREE_TOPPING_DURATION_MS;
    const treatOrder = <T extends DrinkOrder>(o: T): T =>
      applyFreeToppingToOrder(o, nextState.config.language);
    const upgradedActive =
      nextState.activeDrink && nextState.activeDrink.phase === 'BREWING'
        ? treatOrder(nextState.activeDrink)
        : nextState.activeDrink;
    nextState = {
      ...nextState,
      freeToppingTreat: {
        userId: user.id,
        nickname: burst.nickname,
        ...(resolvedAvatarUrl ? { avatarUrl: resolvedAvatarUrl } : {}),
        startedAt: isSameDonor && currTreat ? currTreat.startedAt : now,
        until: nextUntil,
      },
      activeDrink: upgradedActive,
      activeSlots: [upgradedActive, null],
      vipQueue: nextState.vipQueue.map(treatOrder),
      normalQueue: nextState.normalQueue.map(treatOrder),
    };
  }

  if (isThemeSwitchGift) {
    const activeTheme = resolveEffectiveThemeId(nextState, now);
    const nextThemeId = pickNextThemeId(activeTheme);
    nextState = {
      ...nextState,
      themeTreat: {
        themeId: nextThemeId,
        userId: user.id,
        nickname: burst.nickname,
        ...(resolvedAvatarUrl ? { avatarUrl: resolvedAvatarUrl } : {}),
        startedAt: now,
        until: now + SHOP_TREAT_RULES.THEME_SWITCH_DURATION_MS,
      },
    };
  }

  return nextState;
}

export function applyGiftToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  coins: number,
  now: number,
  eventId?: string,
  giftName?: string,
  combo?: GiftComboInfo
): QueueTransitionResult {
  const result = applyGiftToStateCore(state, user, coins, now, eventId, giftName, combo);
  if (result.state === state) return result;
  const normalizedId = normalizeUserId(user);
  const burst = findLatestGiftBurst(result.state.giftBursts, normalizedId, giftName ?? '');
  if (!burst) return result;
  const reward = applyGiftRewardRank(result.state, burst);
  const rewardEffects: QueueStepSideEffects = { ...result.effects, ...reward.effects };
  if (!rewardEffects.sfxToPlay && !rewardEffects.stinger) {
    rewardEffects.sfxToPlay = 'gift_chime';
  }
  const rankedBurst = findLatestGiftBurst(reward.state.giftBursts, burst.userId, burst.giftName) ?? burst;
  if (!rewardEffects.burstKind && (reward.effects.stinger || reward.effects.burstScale)) {
    const tier = resolveGiftTier(rankedBurst.coins);
    rewardEffects.burstKind = tier === 'LARGE' || tier === 'SUPER' ? 'signature' : 'topping';
  }
  const show = applyGiftSpectacle(reward.state, rankedBurst, { ...user, id: normalizedId }, now);
  const stateWithTreat = applyShopTreatFromGift(show.state, { ...user, id: normalizedId }, rankedBurst, now);
  const burstId = `${normalizedId}_${rankedBurst.startedAt}`;
  const prevFlash = state.lastGiftEvent?.id === burstId ? state.lastGiftEvent : null;
  const nextRank = rankedBurst.rewardRank ?? 1;
  const isNewFxTrigger = !prevFlash || nextRank > prevFlash.rewardRank || Boolean(show.announce);
  const spectacleKind = show.announce?.kind ?? prevFlash?.spectacleKind;
  const flashAvatarUrl = resolveKnownUserAvatar(stateWithTreat, normalizedId, user.avatarUrl, rankedBurst.avatarUrl);
  const giftFlash: DrinkBarLiveState['lastGiftEvent'] = {
    id: burstId,
    userId: normalizedId,
    nickname: user.nickname,
    ...(flashAvatarUrl ? { avatarUrl: flashAvatarUrl } : {}),
    giftName: giftName ?? '',
    coins: rankedBurst.coins,
    rewardRank: nextRank,
    ...(spectacleKind ? { spectacleKind } : {}),
    fxAt: isNewFxTrigger ? now : prevFlash.fxAt,
    at: now,
  };
  return {
    state: syncDancePauseTimers({ ...stateWithTreat, lastGiftEvent: giftFlash }, now),
    effects: show.announce ? { ...rewardEffects, spectacle: show.announce } : rewardEffects,
  };
}

/**
 * Coins a combo counts for the reward ladder, the shows and the gift effects: the whole combo, except a combo of
 * cheap gifts (under GIFT_COMBO_REWARD_MIN_UNIT_COINS each, e.g. roses), which stays at one gift's price.
 */
function resolveGiftRewardCoins(burst: GiftBurst): number {
  const unitCoins = burst.count > 0 ? burst.coins / burst.count : burst.coins;
  return unitCoins < GIFT_COMBO_REWARD_MIN_UNIT_COINS ? unitCoins : burst.coins;
}

/** Dance music playing now (gift, like or Admin dance), used to time the frog cheer in beats. */
function resolveActiveDanceStyle(state: DrinkBarLiveState, now: number): DanceStyle | null {
  return now < state.danceUntil && state.danceStartedAt > 0 ? state.danceStyle : null;
}

/** One routine, or whole repeated routines for a gift whose first tick reaches a `danceRoutines` rung. */
function resolveGiftDanceDurationMs(style: DanceStyle, coins: number): number {
  const routineMs = getDanceDurationMs(style);
  const routines = resolveGiftRewardRung(coins).danceRoutines ?? 1;
  return routines > 1 && routineMs * routines <= GIFT_DANCE_REPEAT_MAX_MS ? routineMs * routines : routineMs;
}

/**
 * Marks the reward rung a combo just reached (once per combo and rank): its sting plays and the gift burst
 * grows with the rung. Ticks that stay on the same rung change nothing.
 */
function applyGiftRewardRank(
  state: DrinkBarLiveState,
  burst: GiftBurst
): { state: DrinkBarLiveState; effects: QueueStepSideEffects } {
  const rung = resolveGiftRewardRung(resolveGiftRewardCoins(burst));
  if (rung.rank <= (burst.rewardRank ?? 0)) return { state, effects: {} };
  const markedBurst: GiftBurst = { ...burst, rewardRank: rung.rank };
  const effects: QueueStepSideEffects = {};
  if (rung.stingerId) effects.stinger = { id: rung.stingerId };
  if (rung.particleScale > 1) effects.burstScale = rung.particleScale;
  return {
    state: { ...state, giftBursts: (state.giftBursts ?? []).map((b) => (b === burst ? markedBurst : b)) },
    effects,
  };
}

function applyGiftToStateCore(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  coins: number,
  now: number,
  eventId: string | undefined,
  giftName: string | undefined,
  combo: GiftComboInfo | undefined
): QueueTransitionResult {
  // Every stage instance (OBS + admin preview) receives the same gift and they sync snapshots;
  // skip a gift whose id is already in this state so a peer's snapshot plus our own copy count it once
  if (eventId && state.recentGiftEventIds?.includes(eventId)) {
    return { state, effects: {} };
  }

  const tier = resolveGiftTier(coins);
  const userId = normalizeUserId(user);
  const normalizedUser: ViewerProfile = { ...user, id: userId };

  // Step 0: Unlock toppings (including any pending cups' lockedToppings) for donor; remember the gift id; the frog mascot cheers for it
  state = grantLockedToppingsToUser(unlockUserToppingsInState(state, userId, true), userId);
  state = {
    ...state,
    giftCheerAt: now,
    giftCheerTier: tier,
    giftCheerDurationMs: resolveGiftCheerDurationMs(coins, resolveActiveDanceStyle(state, now)),
  };
  if (eventId) {
    state = {
      ...state,
      recentGiftEventIds: [...(state.recentGiftEventIds ?? []), eventId].slice(
        -GAMEPLAY_LIMITS.RECENT_GIFT_EVENT_IDS_MAX
      ),
    };
  }

  // A later tick of an ongoing combo ("Rose x2, x3...") joins that combo instead of being a new gift
  const burstGiftName = giftName ?? '';
  const openBurst = findOpenGiftBurst(state.giftBursts, userId, burstGiftName, now);
  if (openBurst) {
    return applyGiftComboTick(state, openBurst, normalizedUser, coins, now, combo);
  }
  const newBurst: GiftBurst = {
    userId,
    nickname: normalizedUser.nickname,
    ...(normalizedUser.avatarUrl ? { avatarUrl: normalizedUser.avatarUrl } : {}),
    giftName: burstGiftName,
    count: Math.max(1, combo?.repeatCount ?? 1),
    coins,
    startedAt: now,
    lastTickAt: now,
    isFinal: Boolean(combo?.isStreakEnd),
  };
  state = { ...state, giftBursts: addGiftBurst(state.giftBursts, newBurst) };

  // Steps 1–3: upgrade the cup being made (progress kept) and the donor's waiting orders into the VIP queue;
  // refill the lowest ingredient; a donor without any order gets a Signature VIP cup
  const upgraded = upgradeDonorOrders(state, userId, normalizedUser, tier, now);
  const nextActive = upgraded.activeDrink;
  const nextNormalQueue = upgraded.normalQueue;
  let nextVipQueue = upgraded.vipQueue;
  const nextInventory = resupplyLowestOnGift(state.inventory, GAMEPLAY_LIMITS.GIFT_RESUPPLY_ML);

  const hasDonorOrder = [...state.vipQueue, ...state.normalQueue].some((o) => normalizeUserId(o.user) === userId);
  const isDonorActiveAtCounter = state.activeDrink && normalizeUserId(state.activeDrink.user) === userId;

  if (!hasDonorOrder && !isDonorActiveAtCounter) {
    // Auto-create a Signature VIP order if donor hasn't ordered yet
    const autoRecipeId = pickAvailableRecipeId(nextInventory) ?? pickRandomRecipeId();
    const autoOrder: DrinkOrder = {
      orderId: createOrderId('vip_gift'),
      user: normalizedUser,
      recipeId: autoRecipeId,
      toppings: resolveOrderToppingsForTier([], tier, autoRecipeId),
      sugarLevel: 'NORMAL',
      iceLevel: 'NORMAL',
      isVip: true,
      isSignature: true,
      isGlowUpgraded: true,
      createdAt: now,
      lastActiveAt: now,
    };
    nextVipQueue = insertVipOrdersByTier(nextVipQueue, [autoOrder], tier);
  }

  // Step 3.5: Update VIP Leaderboard (no spoken rank-change announcement: it pushes viewers to out-gift each other)
  const nextLeaderboard = applyGiftToLeaderboard(
    state,
    userId,
    normalizedUser,
    coins,
    now
  );
  const nextVipUsers = recordVipUserInMap(state.vipUsers, userId, tier);

  // Step 4: Queue or trigger TikTok Dance — if already dancing, queue as pending so current song & thank-you finish completely first
  // Gifts >= HONORARY_OWNER_RULES.MIN_COINS automatically play Star Spotlight (super_spin); others follow the dance catalog
  const nextStyle =
    coins >= HONORARY_OWNER_RULES.MIN_COINS
      ? 'super_spin'
      : resolveDanceStyleForGift(giftName, coins, eventId ?? `${userId}_${now}`);
  const danceDurationMs = resolveGiftDanceDurationMs(nextStyle, coins);
  const thanksText = formatShortThanks(
    normalizedUser.nickname,
    state.config.language,
    GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
  );
  const burstKind = tier === 'LARGE' || tier === 'SUPER' ? 'signature' : 'topping';
  const wasAlreadyDancing = isGiftDanceRunning(state, now);

  // Gift storm: the waiting dances are capped; later gifts get a frog cheer and a spoken thank-you instead
  if (wasAlreadyDancing && (state.pendingDances?.length ?? 0) >= GIFT_COMBO_RULES.MAX_PENDING_DANCES) {
    const nextState = promoteNextFromQueue(
      {
        ...state,
        activeDrink: nextActive,
        secondaryDrink: null,
        activeSlots: [nextActive, null],
        vipQueue: nextVipQueue,
        normalQueue: nextNormalQueue,
        inventory: nextInventory,
        sessionVipCount: (state.sessionVipCount ?? 0) + 1,
        vipLeaderboard: nextLeaderboard,
        vipUsers: nextVipUsers,
        lastEventAt: now,
      },
      now
    );
    return {
      state: nextState,
      effects: {
        burstKind,
        ttsHint: { kind: 'gift_thanks', nickname: normalizedUser.nickname },
      },
    };
  }

  if (wasAlreadyDancing) {
    const pendingItem: PendingDanceItem = {
      id: createOrderId('dance'),
      nickname: normalizedUser.nickname,
      tier,
      style: nextStyle,
      durationMs: danceDurationMs,
      thanksText,
      isManual: false,
      donorUserId: userId,
      donorAvatarUrl: normalizedUser.avatarUrl,
      createdAt: now,
    };
    const nextPendingDances = [...(state.pendingDances ?? []), pendingItem];

    let nextState: DrinkBarLiveState = {
      ...state,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      vipQueue: nextVipQueue,
      normalQueue: nextNormalQueue,
      inventory: nextInventory,
      sessionVipCount: (state.sessionVipCount ?? 0) + 1,
      pendingDances: nextPendingDances,
      vipLeaderboard: nextLeaderboard,
      vipUsers: nextVipUsers,
      lastEventAt: now,
    };

    nextState = promoteNextFromQueue(nextState, now);

    return {
      state: nextState,
      effects: {
        burstKind,
        prewarmDonate: {
          nickname: normalizedUser.nickname,
          danceStyle: nextStyle,
          isManual: false,
        },
      },
    };
  }

  const nextDanceUntil = now + danceDurationMs;

  let nextState: DrinkBarLiveState = {
    ...state,
    activeDrink: nextActive,
    secondaryDrink: null,
    activeSlots: [nextActive, null],
    vipQueue: nextVipQueue,
    normalQueue: nextNormalQueue,
    inventory: nextInventory,
    sessionVipCount: (state.sessionVipCount ?? 0) + 1,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: {
      text: thanksText,
      expiresAt: nextDanceUntil,
      donorNickname: normalizedUser.nickname,
      donorAvatarUrl: normalizedUser.avatarUrl,
      isDonate: true,
    },
    waveUntil: nextDanceUntil,
    danceUntil: nextDanceUntil,
    danceStartedAt: now,
    danceTier: tier,
    danceStyle: nextStyle,
    danceSource: 'gift',
    vipLeaderboard: nextLeaderboard,
    vipUsers: nextVipUsers,
    lastEventAt: now,
  };

  nextState = promoteNextFromQueue(nextState, now);

  const giftTtsHint: NonNullable<QueueStepSideEffects['ttsHint']> = {
    kind: 'donate',
    nickname: normalizedUser.nickname,
    danceStyle: nextStyle,
    tier,
    isManual: false,
  };

  return buildPendingDancePreActivation(
    nextState,
    nextStyle,
    tier,
    danceDurationMs,
    thanksText,
    burstKind,
    giftTtsHint,
    now,
    userId,
    normalizedUser.nickname,
    normalizedUser.avatarUrl
  );
}

export function triggerManualTurboBoost(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  return {
    state: activateTurboOnState(state, now),
    effects: {
      burstKind: 'like',
      sfxToPlay: 'signature',
      ttsHint: { kind: 'turbo', nickname: '' },
    },
  };
}

export function triggerManualRushFatigue(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  const tiredUntil = now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS;
  const rushAction = pickNextRushBanterKind();
  openRecruitmentWindow(now);
  return {
    state: {
      ...state,
      tiredUntil,
      rushAction,
      waveUntil: 0,
      danceUntil: 0,
      pendingDanceSpeechUntil: 0,
      pendingDances: [],
      bartenderMood: 'TIRED',
      bartenderSpeech: {
        text: formatFatigueSpeechBubble(state.config.language, rushAction),
        expiresAt: tiredUntil,
      },
      lastEventAt: now,
    },
    effects: {
      ttsHint: {
        kind: 'fatigue',
        nickname: '',
        rushAction,
      },
    },
  };
}

/**
 * Admin / test-mode dance. `tempoScale` > 1 (test preview) shortens the dance by the same factor the
 * sound engine speeds its music up (see `setNextDanceTestTempo`), so the routine still ends on its last bar.
 */
export function triggerManualTikTokDance(
  state: DrinkBarLiveState,
  tier: GiftTier = 'MEDIUM',
  now: number,
  requestedStyle?: DanceStyle,
  tempoScale = 1
): QueueTransitionResult {
  const effectiveTier = requestedStyle ? resolveTierForDanceStyle(requestedStyle) : tier;
  const effectiveStyle = requestedStyle ?? resolveDanceStyleForTier(effectiveTier);
  const danceDurationMs = Math.round(getDanceDurationMs(effectiveStyle) / tempoScale);
  const thanksText = formatShortThanks(
    'TikTok Dance',
    state.config.language,
    GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
  );
  const burstKind = effectiveTier === 'LARGE' || effectiveTier === 'SUPER' ? 'signature' : 'topping';
  const wasAlreadyDancing = isGiftDanceRunning(state, now);

  if (wasAlreadyDancing) {
    const pendingItem: PendingDanceItem = {
      id: createOrderId('dance'),
      nickname: '',
      tier: effectiveTier,
      style: effectiveStyle,
      durationMs: danceDurationMs,
      thanksText,
      isManual: true,
      createdAt: now,
    };
    return {
      state: {
        ...state,
        pendingDances: [...(state.pendingDances ?? []), pendingItem],
        lastEventAt: now,
      },
      effects: {
        burstKind,
        prewarmDonate: {
          nickname: '',
          danceStyle: effectiveStyle,
          isManual: true,
        },
      },
    };
  }

  const result = buildPendingDancePreActivation(
    state,
    effectiveStyle,
    effectiveTier,
    danceDurationMs,
    thanksText,
    burstKind,
    {
      kind: 'donate',
      nickname: '',
      danceStyle: effectiveStyle,
      tier: effectiveTier,
      isManual: true,
    },
    now
  );
  return { state: syncDancePauseTimers(result.state, now), effects: result.effects };
}

/**
 * Holds the barista in a waving thank-you speech state while TTS speaks; once speech ends,
 * `activatePendingDanceOnState` switches into `TIKTOK_DANCE` and starts the dance music track.
 */
function buildPendingDancePreActivation(
  state: DrinkBarLiveState,
  style: DanceStyle,
  tier: GiftTier,
  durationMs: number,
  thanksText: string,
  burstKind: NonNullable<QueueStepSideEffects['burstKind']>,
  ttsHint: NonNullable<QueueStepSideEffects['ttsHint']>,
  now: number,
  donorUserId?: string,
  donorNickname?: string,
  donorAvatarUrl?: string
): QueueTransitionResult {
  const speechHoldUntil = now + GAMEPLAY_LIMITS.TTS_WATCHDOG_MS;
  return {
    state: {
      ...state,
      bartenderMood: 'CHEERING',
      bartenderSpeech: {
        text: thanksText,
        expiresAt: speechHoldUntil,
        isDonate: true,
        ...(donorNickname ? { donorNickname } : {}),
        ...(donorAvatarUrl ? { donorAvatarUrl } : {}),
      },
      waveUntil: speechHoldUntil,
      danceUntil: 0,
      pendingDanceSpeechUntil: speechHoldUntil,
      danceTier: tier,
      danceStyle: style,
      danceDonorUserId: donorUserId ?? null,
      lastEventAt: now,
    },
    effects: {
      burstKind,
      pendingDance: {
        style,
        tier,
        durationMs,
        thanksText,
        donorUserId,
        ...(donorNickname ? { donorNickname } : {}),
        ...(donorAvatarUrl ? { donorAvatarUrl } : {}),
      },
      ttsHint,
    },
  };
}

export function activatePendingDanceOnState(
  state: DrinkBarLiveState,
  plan: PendingDancePlan,
  now: number
): QueueTransitionResult {
  // A big gift's dance may be two routines (resolveGiftDanceDurationMs); one routine is already capped
  const cappedDurationMs = Math.min(GIFT_DANCE_REPEAT_MAX_MS, plan.durationMs);
  const danceUntil = now + cappedDurationMs;
  return {
    state: {
      ...state,
      bartenderMood: 'TIKTOK_DANCE',
      bartenderSpeech: {
        text: plan.thanksText,
        expiresAt: danceUntil,
        isDonate: true,
        ...(plan.donorNickname ? { donorNickname: plan.donorNickname } : {}),
        ...(plan.donorAvatarUrl ? { donorAvatarUrl: plan.donorAvatarUrl } : {}),
      },
      waveUntil: danceUntil,
      danceUntil,
      pendingDanceSpeechUntil: 0,
      danceStartedAt: now,
      danceTier: plan.tier,
      danceStyle: plan.style,
      danceSource: 'gift',
      danceDonorUserId: plan.donorUserId ?? null,
      lastEventAt: now,
    },
    effects: {
      sfxToPlay: 'dance_jingle',
      burstKind: plan.tier === 'LARGE' || plan.tier === 'SUPER' ? 'signature' : 'topping',
    },
  };
}

function isBobaExcludedRecipe(recipeId?: RecipeId): boolean {
  if (!recipeId) return true;
  return !RECIPE_MAP[recipeId]?.hasBoba;
}

function resolveActiveDrinkToppings(
  current: readonly ToppingId[],
  isDonorActive: boolean,
  tier: GiftTier,
  recipeId?: RecipeId
): ToppingId[] {
  let resolved: ToppingId[];
  if (!isDonorActive) {
    resolved = [...current];
  } else if (tier === 'SUPER' || tier === 'LARGE') {
    resolved = mergeUniqueToppings(current, SIGNATURE_TOPPINGS);
  } else if (tier === 'MEDIUM') {
    resolved = mergeUniqueToppings(current, GLOW_LAYER_TOPPINGS);
  } else {
    resolved = [...current];
  }
  return isBobaExcludedRecipe(recipeId) ? resolved.filter((t) => t !== 'boba_pearls') : resolved;
}

function resolveOrderToppingsForTier(
  existing: readonly ToppingId[],
  tier: GiftTier,
  recipeId?: RecipeId
): ToppingId[] {
  let resolved: ToppingId[];
  if (tier === 'SUPER' || tier === 'LARGE') {
    resolved = mergeUniqueToppings(existing, SIGNATURE_TOPPINGS);
  } else if (tier === 'MEDIUM') {
    resolved = mergeUniqueToppings(existing, GLOW_LAYER_TOPPINGS);
  } else {
    const extra = pickNextMissingTopping(existing, undefined, recipeId);
    resolved = mergeUniqueToppings(existing, [extra]);
  }
  return isBobaExcludedRecipe(recipeId) ? resolved.filter((t) => t !== 'boba_pearls') : resolved;
}

function completeDrinkInSlot(
  state: DrinkBarLiveState,
  _slotIndex: 1 | 2,
  now: number
): QueueTransitionResult {
  const target = state.activeDrink;
  if (!target || target.phase === 'SHOWCASE') {
    return { state, effects: {} };
  }

  const waitingCount = state.vipQueue.length + state.normalQueue.length;
  const isTurboActive = now < (state.turboUntil ?? 0);
  const completed: ActiveDrink = {
    ...target,
    progress: 100,
    phase: 'SHOWCASE',
    showcaseRemainingMs: computeCrowdShowcaseMs(waitingCount, isTurboActive),
    lastUpdatedAt: now,
  };

  const finishedItem = toFinishedDrink(completed, now);
  const nextShelf = [
    finishedItem,
    ...state.finishedShelf.filter((item) => item.orderId !== finishedItem.orderId),
  ].slice(0, GAMEPLAY_LIMITS.MAX_SHELF_ITEMS);

  const isDancing = now < state.danceUntil;
  const finishMood = completed.isSignature ? 'CHEERING' : 'HAPPY';

  const userKey = normalizeUserId(completed.user);
  const remainingForUser =
    state.vipQueue.filter((o) => normalizeUserId(o.user) === userKey && o.orderId !== completed.orderId).length +
    state.normalQueue.filter((o) => normalizeUserId(o.user) === userKey && o.orderId !== completed.orderId).length;
  const isFinalBatchCup = remainingForUser === 0;
  const userSpam = userChatSpamMap.get(userKey);
  const batchCupsCount = Math.max(1, userSpam?.totalOrdersPlaced ?? 1);
  if (isFinalBatchCup && userSpam) {
    userSpam.totalOrdersPlaced = 0;
  }

  const nextState: DrinkBarLiveState = {
    ...state,
    activeDrink: completed,
    secondaryDrink: null,
    activeSlots: [completed, null],
    finishedShelf: nextShelf,
    todayDoneCount: state.todayDoneCount + 1,
    bartenderMood: isDancing ? 'TIKTOK_DANCE' : finishMood,
    waveUntil: Math.max(state.waveUntil, now + GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS),
    lastEventAt: now,
  };

  return {
    state: nextState,
    effects: {
      sfxToPlay: completed.isSignature ? 'signature' : 'chime',
      burstKind: completed.isSignature ? 'signature' : 'complete',
      ttsHint: {
        kind: 'ready',
        orderId: completed.orderId,
        nickname: completed.user.nickname,
        recipeId: completed.recipeId,
        isFinalBatchCup,
        batchCupsCount,
        isHot: isHotDrinkOrder(completed),
        secretComboName: completed.secretComboName,
        toppings: completed.toppings,
      },
    },
  };
}

export function completeActiveDrink(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  if (state.activeDrink && state.activeDrink.phase === 'BREWING') {
    return completeDrinkInSlot(state, 1, now);
  }
  return { state, effects: {} };
}

export function addToppingToActiveDrink(
  state: DrinkBarLiveState,
  preferredTopping: ToppingId | undefined,
  now: number
): QueueTransitionResult {
  let nextActive = state.activeDrink;
  let didAdd = false;

  if (nextActive && nextActive.phase === 'BREWING') {
    const nextTopping =
      preferredTopping ?? pickNextMissingTopping(nextActive.toppings, undefined, nextActive.recipeId);
    if (isBobaExcludedRecipe(nextActive.recipeId) && nextTopping === 'boba_pearls') {
      return { state, effects: {} };
    }
    const mergedToppings = mergeUniqueToppings(nextActive.toppings, [nextTopping]);
    const nextSecretComboName =
      resolveOrderSpecialName(nextActive.recipeId, mergedToppings, nextActive.flavorShot, state.config.language) ??
      nextActive.secretComboName;
    nextActive = {
      ...nextActive,
      toppings: mergedToppings,
      secretComboName: nextSecretComboName,
      lastUpdatedAt: now,
    };
    didAdd = true;
  }

  if (!didAdd) {
    return { state, effects: {} };
  }

  const isDancing = now < state.danceUntil;
  return {
    state: {
      ...state,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      bartenderMood: isDancing ? 'TIKTOK_DANCE' : 'HAPPY',
      lastEventAt: now,
    },
    effects: { sfxToPlay: 'topping', burstKind: 'topping' },
  };
}

/** Admin "Test Pha Lỗi": queue a sample order (served next) that always gets the chosen mishap. */
export function enqueueMishapTestOrder(
  state: DrinkBarLiveState,
  requested: MishapKind | 'random',
  now: number
): QueueTransitionResult {
  const kind = requested === 'random' ? MISHAP_KINDS[Math.floor(Math.random() * MISHAP_KINDS.length)] : requested;
  const sample = MISHAP_TEST_ORDERS[kind];
  const order: DrinkOrder = {
    orderId: createOrderId('order_mishap_test'),
    user: { id: 'guest_mishap_test', nickname: getMessages(state.config.language).mishapTestGuestName },
    recipeId: sample.recipeId,
    toppings: [...sample.toppings],
    sugarLevel: sample.sugarLevel,
    iceLevel: sample.iceLevel,
    isVip: true,
    isSignature: false,
    isGlowUpgraded: false,
    createdAt: now,
    forcedMishap: kind,
  };
  const nextState = promoteNextFromQueue({ ...state, vipQueue: [order, ...state.vipQueue], lastEventAt: now }, now);
  return { state: nextState, effects: { sfxToPlay: 'chat_pop' } };
}

export function setBrewProgressOnState(
  state: DrinkBarLiveState,
  progress: number,
  now: number
): QueueTransitionResult {
  let workingState = promoteNextFromQueue(state, now);

  if (!workingState.activeDrink) {
    const demoOrder: DrinkOrder = {
      orderId: createOrderId('order_test'),
      user: { id: 'guest_test', nickname: 'Khách Test' },
      recipeId: pickAvailableRecipeId(workingState.inventory),
      toppings: [],
      sugarLevel: 'NORMAL',
      iceLevel: 'NORMAL',
      isVip: false,
      isSignature: false,
      isGlowUpgraded: false,
      createdAt: now,
    };
    workingState = {
      ...workingState,
      activeDrink: toActiveDrink(demoOrder, now),
    };
  }

  const clamped = Math.max(0, Math.min(100, progress));
  if (clamped >= 100) {
    return completeActiveDrink(workingState, now);
  }

  const nextActive: ActiveDrink | null = workingState.activeDrink
    ? {
        ...workingState.activeDrink,
        progress: clamped,
        phase: 'BREWING',
        lastUpdatedAt: now,
      }
    : null;

  return {
    state: {
      ...workingState,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      lastEventAt: now,
    },
    effects: { sfxToPlay: clamped >= 90 ? 'lid_snap' : clamped >= 75 ? 'topping' : clamped >= 45 ? 'pour' : 'ice_clink' },
  };
}

export function restockRecipeInState(
  state: DrinkBarLiveState,
  recipeId: RecipeId,
  addMl?: number,
  now: number = Date.now()
): DrinkBarLiveState {
  return {
    ...state,
    inventory: restockSingleRecipe(state.inventory, recipeId, addMl),
    lastEventAt: now,
  };
}

export function restockAllInState(
  state: DrinkBarLiveState,
  now: number = Date.now()
): DrinkBarLiveState {
  return {
    ...state,
    inventory: restockAllRecipes(state.inventory),
    lastEventAt: now,
  };
}

export function setDefaultCapacityInState(
  state: DrinkBarLiveState,
  capacityMl: number,
  now: number = Date.now()
): DrinkBarLiveState {
  const nextInventory = updateInventoryMaxCapacity(state.inventory, capacityMl);
  return {
    ...state,
    config: {
      ...state.config,
      defaultCapacityMl: nextInventory.matcha.maxMl,
    },
    inventory: nextInventory,
    lastEventAt: now,
  };
}

function tickSingleStation(
  drink: ActiveDrink | null,
  dtSec: number,
  speedMultiplier: number,
  durationSec: number,
  now: number
): {
  drink: ActiveDrink | null;
  justHit100: boolean;
  finishedShowcase: boolean;
  mishapStarted?: boolean;
} {
  if (!drink) {
    return { drink: null, justHit100: false, finishedShowcase: false };
  }

  if (drink.phase === 'SHOWCASE') {
    const remainingMs = drink.showcaseRemainingMs - dtSec * 1000;
    if (remainingMs > 0) {
      return {
        drink: { ...drink, showcaseRemainingMs: remainingMs },
        justHit100: false,
        finishedShowcase: false,
      };
    }
    return { drink: null, justHit100: false, finishedShowcase: true };
  }

  const progressDelta = (dtSec / durationSec) * 100 * speedMultiplier;
  const nextProgress = Math.min(100, drink.progress + progressDelta);

  const mishap = drink.mishap;
  if (mishap) {
    if (mishap.startedAt !== undefined && now < mishap.startedAt + mishap.durationMs) {
      // Mishap playing out: progress holds so the fix-up fits in its 1.2–1.8 s
      return { drink: { ...drink, lastUpdatedAt: now }, justHit100: false, finishedShowcase: false };
    }
    if (mishap.startedAt === undefined && nextProgress >= mishap.atProgress) {
      const bonusTopping = mishap.kind === 'bonus_topping' ? pickBonusTopping(drink) : null;
      return {
        drink: {
          ...drink,
          progress: mishap.atProgress,
          mishap: { ...mishap, startedAt: now },
          toppings: bonusTopping ? [...drink.toppings, bonusTopping] : drink.toppings,
          lastUpdatedAt: now,
        },
        justHit100: false,
        finishedShowcase: false,
        mishapStarted: true,
      };
    }
  }

  // Flan lives in the fridge: hold the brew while the barista fetches a flan cup
  const flanFetch = drink.flanFetch;
  if (flanFetch && now < flanFetch.startedAt + flanFetch.durationMs) {
    return { drink: { ...drink, lastUpdatedAt: now }, justHit100: false, finishedShowcase: false };
  }
  if (
    !flanFetch &&
    drink.toppings.includes('egg_pudding') &&
    drink.progress <= FLAN_FETCH.AT_PROGRESS &&
    nextProgress >= FLAN_FETCH.AT_PROGRESS
  ) {
    return {
      drink: {
        ...drink,
        progress: FLAN_FETCH.AT_PROGRESS,
        flanFetch: { startedAt: now, durationMs: FLAN_FETCH.DURATION_MS },
        lastUpdatedAt: now,
      },
      justHit100: false,
      finishedShowcase: false,
    };
  }

  return {
    drink: {
      ...drink,
      progress: nextProgress,
      lastUpdatedAt: now,
    },
    justHit100: nextProgress >= 100,
    finishedShowcase: false,
  };
}

/** Was this viewer's follow / share already thanked (follow once per live, share once per SHARE_REPEAT_MS)? */
function wasSocialActionThanked(state: DrinkBarLiveState, userId: string, kind: SocialActionKind, now: number): boolean {
  return (state.socialThanksLog ?? []).some(
    (e) =>
      e.userId === userId &&
      e.kind === kind &&
      (kind === 'FOLLOW' || now - e.at < SOCIAL_THANKS_RULES.SHARE_REPEAT_MS)
  );
}

/** Spoken thanks for a finished follow / share batch. */
function resolveSocialThanksHint(batch: SocialThanksBatch): QueueTtsHint {
  return {
    kind: 'social_thanks',
    nickname: batch.names[0] ?? '',
    socialKind: batch.kind,
    socialNames: batch.names,
    socialTotal: batch.total,
  };
}

/**
 * A follow or share: thanked right away on the speech banner (unless a dance owns it) with a frog cheer; close
 * follows / shares join one batch that is spoken once it goes quiet (see advanceDrinkBarTick).
 */
export function applySocialToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  kind: SocialActionKind,
  now: number
): QueueTransitionResult {
  const userId = normalizeUserId(user);
  if (wasSocialActionThanked(state, userId, kind, now)) return { state, effects: {} };

  const log = [...(state.socialThanksLog ?? []), { userId, kind, at: now }].slice(-SOCIAL_THANKS_RULES.LOG_MAX);
  const open = state.socialThanks;
  const isSameBatch = Boolean(open && open.kind === kind && now - open.openedAt < SOCIAL_THANKS_RULES.BATCH_MAX_MS);
  const nickname = user.nickname.trim() || 'Guest';
  const batch: SocialThanksBatch =
    open && isSameBatch
      ? {
          ...open,
          names: open.names.length < SOCIAL_THANKS_RULES.MAX_NAMES ? [...open.names, nickname] : open.names,
          total: open.total + 1,
          lastAt: now,
        }
      : { kind, names: [nickname], total: 1, openedAt: now, lastAt: now };

  const isDancing = now < state.danceUntil;
  const prevFollowers = state.followedUserIds ?? [];
  const nextFollowedUserIds =
    kind === 'FOLLOW' && !prevFollowers.includes(userId)
      ? [...prevFollowers, userId].slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED)
      : prevFollowers;
  // Both Follow & Share unlock full toppings for the active session, including cups already ordered
  const unlockedState = grantLockedToppingsToUser(unlockUserToppingsInState(state, userId, true), userId);
  const nextState: DrinkBarLiveState = {
    ...unlockedState,
    followedUserIds: nextFollowedUserIds,
    socialThanks: batch,
    socialThanksLog: log,
    giftCheerAt: now,
    giftCheerTier: 'SMALL',
    // Follow / share cheers keep the short fixed length (not the last gift's beat length)
    giftCheerDurationMs: undefined,
    bartenderSpeech: isDancing
      ? state.bartenderSpeech
      : {
          text: formatSocialThanksSpeech(kind, batch.names, batch.total, state.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
    lastEventAt: now,
  };
  // Hearts only when a batch opens (a burst of follows would bury the barista's face);
  // a batch of the other kind still waiting is spoken now instead of being lost
  const effects: QueueStepSideEffects = isSameBatch ? {} : { burstKind: 'like' };
  if (open && !isSameBatch) effects.ttsHint = resolveSocialThanksHint(open);
  return { state: nextState, effects };
}

/** Speaks a follow / share batch once it went quiet (or got too old); waits a step when this one already speaks. */
function flushSocialThanks(result: QueueTransitionResult, now: number): QueueTransitionResult {
  const batch = result.state.socialThanks;
  if (!batch || result.effects.ttsHint) return result;
  const isDue =
    now - batch.lastAt >= SOCIAL_THANKS_RULES.BATCH_QUIET_MS || now - batch.openedAt >= SOCIAL_THANKS_RULES.BATCH_MAX_MS;
  if (!isDue) return result;
  return {
    state: { ...result.state, socialThanks: null },
    effects: { ...result.effects, ttsHint: resolveSocialThanksHint(batch) },
  };
}

/** First open combo whose last tick is older than the combo window (TikTok never sent its final tick). */
function findStaleGiftBurst(bursts: readonly GiftBurst[] | undefined, now: number): GiftBurst | undefined {
  return bursts?.find((b) => !b.isFinal && now - b.lastTickAt > GIFT_COMBO_RULES.BURST_WINDOW_MS);
}

/**
 * One simulation step. Also closes a combo that stopped ticking and thanks for it; when this step already
 * speaks, the close waits for the next step so the summary is never dropped.
 */
export function advanceDrinkBarTick(
  state: DrinkBarLiveState,
  dtSec: number,
  now: number,
  isDonateTtsSpeaking = false
): QueueTransitionResult {
  const result = flushSocialThanks(advanceDrinkBarTickCore(state, dtSec, now, isDonateTtsSpeaking), now);
  const staleBurst = findStaleGiftBurst(result.state.giftBursts, now);
  if (!staleBurst || result.effects.ttsHint) return result;
  const closedBurst: GiftBurst = { ...staleBurst, isFinal: true };
  const summary = resolveGiftComboSummaryHint(closedBurst);
  return {
    state: {
      ...result.state,
      giftBursts: (result.state.giftBursts ?? []).map((b) => (b === staleBurst ? closedBurst : b)),
    },
    effects: summary ? { ...result.effects, ttsHint: summary } : result.effects,
  };
}

function advanceDrinkBarTickCore(
  state: DrinkBarLiveState,
  dtSec: number,
  now: number,
  isDonateTtsSpeaking: boolean
): QueueTransitionResult {
  let nextSpeech = state.bartenderSpeech;
  if (nextSpeech && now >= nextSpeech.expiresAt) {
    nextSpeech = null;
  }

  const hasExpiredBubble =
    state.guestBubbles.length > 0 && state.guestBubbles.some((b) => b.expiresAt <= now);
  const nextBubbles = hasExpiredBubble
    ? state.guestBubbles.filter((b) => b.expiresAt > now)
    : state.guestBubbles;

  const nextInventory = tickInventoryAutoRestock(
    state.inventory,
    state.config.autoRestockEnabled,
    now
  );

  const nextFreeToppingTreat =
    state.freeToppingTreat && now >= state.freeToppingTreat.until ? null : state.freeToppingTreat;
  const nextThemeTreat =
    state.themeTreat && now >= state.themeTreat.until ? null : state.themeTreat;

  let workingState: DrinkBarLiveState =
    nextSpeech === state.bartenderSpeech &&
    nextBubbles === state.guestBubbles &&
    nextInventory === state.inventory &&
    nextFreeToppingTreat === state.freeToppingTreat &&
    nextThemeTreat === state.themeTreat
      ? state
      : {
          ...state,
          bartenderSpeech: nextSpeech,
          guestBubbles: nextBubbles,
          inventory: nextInventory,
          freeToppingTreat: nextFreeToppingTreat,
          themeTreat: nextThemeTreat,
        };

  workingState = pruneInactiveQueueOrders(workingState, now);
  workingState = promoteNextFromQueue(workingState, now);
  workingState = syncDancePauseTimers(workingState, now);

  // PAUSE brewing progress cleanly while barista is performing TikTok Dance
  if (now < workingState.danceUntil) {
    return {
      state:
        workingState.bartenderMood === 'TIKTOK_DANCE'
          ? workingState
          : {
              ...workingState,
              bartenderMood: 'TIKTOK_DANCE',
            },
      effects: {},
    };
  }

  // Hold cleanly while waiting for a pre-activating gift/manual thank-you TTS to start dancing
  if (isGiftDancePreActivating(workingState, now)) {
    return { state: workingState, effects: {} };
  }

  // Current dance song finished: if pending donate dances are queued, wait for any active
  // donate thank-you speech to finish completely, then transition into the next pending dance!
  const pendingList = workingState.pendingDances ?? [];
  if (pendingList.length > 0) {
    if (isDonateTtsSpeaking) {
      const holdUntil = now + 120;
      return {
        state: {
          ...workingState,
          bartenderMood: 'TIKTOK_DANCE',
          danceUntil: holdUntil,
          waveUntil: Math.max(workingState.waveUntil, holdUntil),
          bartenderSpeech: state.bartenderSpeech
            ? {
                ...state.bartenderSpeech,
                expiresAt: Math.max(state.bartenderSpeech.expiresAt, holdUntil),
              }
            : null,
        },
        effects: {},
      };
    }

    const [nextDance, ...remainingDances] = pendingList;
    const queuedBurst =
      nextDance.tier === 'LARGE' || nextDance.tier === 'SUPER' ? 'signature' : 'topping';
    return buildPendingDancePreActivation(
      {
        ...workingState,
        pendingDances: remainingDances,
      },
      nextDance.style,
      nextDance.tier,
      nextDance.durationMs,
      nextDance.thanksText,
      queuedBurst,
      {
        kind: 'donate',
        nickname: nextDance.nickname,
        danceStyle: nextDance.style,
        tier: nextDance.tier,
        isManual: Boolean(nextDance.isManual),
      },
      now,
      nextDance.donorUserId,
      nextDance.nickname || undefined,
      nextDance.donorAvatarUrl
    );
  }

  if (!workingState.activeDrink) {
    const settledMood = resolveSettledBartenderMood(workingState, false, now);
    if (settledMood === workingState.bartenderMood) {
      return { state: workingState, effects: {} };
    }
    return { state: { ...workingState, bartenderMood: settledMood }, effects: {} };
  }

  const waitingCount = workingState.vipQueue.length + workingState.normalQueue.length;
  const isRushActive = waitingCount >= GAMEPLAY_LIMITS.RUSH_QUEUE_THRESHOLD;
  if (!isRushActive) {
    rushStartedAt = 0;
  } else if (rushStartedAt === 0) {
    rushStartedAt = now;
  }

  const isTurboActive = now < (workingState.turboUntil ?? 0);
  const isOwnerActive = isHonoraryOwnerActive(workingState, now);
  const crowdSpeedMultiplier = computeCrowdSpeedMultiplier(waitingCount);
  const turboMult = isTurboActive ? GAMEPLAY_LIMITS.TURBO_BREW_MULTIPLIER : 1;
  const ownerMult = isOwnerActive ? HONORARY_OWNER_RULES.BREW_SPEED_MULTIPLIER : 1;
  const effectiveSpeedMultiplier = crowdSpeedMultiplier * turboMult * ownerMult;
  const durationSec = Math.max(
    GAMEPLAY_LIMITS.MIN_BREW_DURATION_SEC,
    workingState.config.brewDurationSec
  );

  const s1 = tickSingleStation(
    workingState.activeDrink,
    dtSec,
    effectiveSpeedMultiplier,
    durationSec,
    now
  );

  workingState = {
    ...workingState,
    activeDrink: s1.drink,
    secondaryDrink: null,
    activeSlots: [s1.drink, null],
  };

  let effects: QueueStepSideEffects = {};

  if (s1.mishapStarted && s1.drink?.mishap) {
    effects = {
      sfxToPlay: MISHAP_SFX[s1.drink.mishap.kind],
      ttsHint: {
        kind: 'mishap',
        nickname: s1.drink.user.nickname,
        mishapKind: s1.drink.mishap.kind,
      },
    };
  }

  if (s1.justHit100) {
    const res1 = completeDrinkInSlot(workingState, 1, now);
    workingState = res1.state;
    effects = res1.effects;
  }

  if (s1.finishedShowcase) {
    const before1 = workingState.activeDrink;
    workingState = promoteNextFromQueue(workingState, now);
    if (!before1 && workingState.activeDrink) {
      effects = {
        ...effects,
        sfxToPlay: effects.sfxToPlay ?? 'pour',
        ttsHint: effects.ttsHint ?? {
          kind: 'start_brew',
          nickname: workingState.activeDrink.user.nickname,
          recipeId: workingState.activeDrink.recipeId,
          isHot: isHotDrinkOrder(workingState.activeDrink),
          secretComboName: workingState.activeDrink.secretComboName,
          toppings: workingState.activeDrink.toppings,
        },
      };
    }
  }

  const isDancing = now < workingState.danceUntil;
  const isWaving = now < workingState.waveUntil;
  const isCurrentlyTired = now < (workingState.tiredUntil ?? 0);

  // Trigger occasional rush fatigue when queue stays busy for too long
  if (
    isRushActive &&
    !workingState.config.ordersPaused &&
    !isDancing &&
    !isWaving &&
    !isCurrentlyTired &&
    !effects.ttsHint &&
    rushStartedAt > 0 &&
    now - rushStartedAt >= GAMEPLAY_LIMITS.RUSH_FATIGUE_TRIGGER_MS &&
    now - lastFatigueAt >= GAMEPLAY_LIMITS.RUSH_FATIGUE_COOLDOWN_MS
  ) {
    const rushAction = pickNextRushBanterKind();
    openRecruitmentWindow(now);
    workingState = {
      ...workingState,
      tiredUntil: now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS,
      rushAction,
      bartenderSpeech: {
        text: formatFatigueSpeechBubble(workingState.config.language, rushAction),
        expiresAt: now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS,
      },
    };
    effects = {
      ...effects,
      ttsHint: {
        kind: 'fatigue',
        nickname: '',
        rushAction,
      },
    };
  }

  const nextMood = resolveSettledBartenderMood(workingState, true, now);

  return {
    state: {
      ...workingState,
      bartenderMood: nextMood,
    },
    effects,
  };
}

function resolveSettledBartenderMood(
  state: DrinkBarLiveState,
  hasAnyActive: boolean,
  now: number
): BartenderMood {
  if (now < state.danceUntil) return 'TIKTOK_DANCE';
  const isWaving = now < state.waveUntil;
  const isTired = now < (state.tiredUntil ?? 0);
  if (isTired && !isWaving) return 'TIRED';
  if (!isWaving) return hasAnyActive ? 'BREWING' : 'IDLE';
  return state.bartenderMood;
}
