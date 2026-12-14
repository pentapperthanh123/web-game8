import { DEFAULT_DRINK_BAR_CONFIG, DEFAULT_MISHAP_RATE, GAMEPLAY_LIMITS } from '../config';
import { formatFlavorMixName } from '../flavors';
import { createInitialInventory } from '../inventory';
import { rollMishapForOrder } from '../mishaps';
import { mergeUniqueToppings, resolveSecretComboName } from '../toppings';
import type {
  ActiveDrink,
  DrinkBarConfig,
  DrinkBarLiveState,
  DrinkMishap,
  DrinkOrder,
  FinishedDrink,
  FlavorShotId,
  GiftTier,
  GuestBubble,
  Language,
  RecipeId,
  ToppingId,
  ViewerProfile,
  VipLeaderEntry,
} from '../types';
import { clearOrderSpamTracker } from './spamTracker';
import { normalizeUserId } from './types';

import { isGiftDancePreActivating } from './likeAndDance';
import { TIER_RANK, createOrderId } from './types';
export function toActiveDrink(order: DrinkOrder, now: number, mishap: DrinkMishap | null = null): ActiveDrink {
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
export function resolveOrderSpecialName(
  recipeId: RecipeId,
  toppings: readonly ToppingId[],
  flavorShot: FlavorShotId | undefined,
  language: Language
): string | undefined {
  if (flavorShot) return formatFlavorMixName(recipeId, flavorShot, language);
  return resolveSecretComboName(recipeId, toppings, language) ?? undefined;
}

export function toFinishedDrink(drink: ActiveDrink, now: number): FinishedDrink {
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

export function upsertGuestBubble(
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

export function popNextOrderFromQueues(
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

export function hasPendingOrBrewingOrders(state: DrinkBarLiveState): boolean {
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

export function appendCappedRecord<V>(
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

export function recordVipUserInMap(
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
export function grantLockedToppingsOnOrder<T extends DrinkOrder>(order: T, userId: string, language: Language): T {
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
