import { GAMEPLAY_LIMITS } from '../config';
import { refundDrinkStock } from '../inventory';
import type { DrinkBarLiveState, DrinkOrder, RushBanterKind, ViewerProfile } from '../types';
import { normalizeUserId } from './types';

export interface UserChatSpamRecord {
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
export const userChatSpamMap = new Map<string, UserChatSpamRecord>();
export const spamRuntime = {
  lastInactivePruneAt: 0,
  rushStartedAt: 0,
  lastFatigueAt: 0,
  lastRecruitmentBanterAt: 0,
  lastOrdersPausedNoticeAt: 0,
  recruitmentOpenUntil: 0,
  recruitmentRepliesInWindow: 0,
  lastShopFollowHintAt: 0,
};

export function clearOrderSpamTracker(): void {
  userChatSpamMap.clear();
  spamRuntime.lastInactivePruneAt = 0;
  spamRuntime.rushStartedAt = 0;
  spamRuntime.lastFatigueAt = 0;
  spamRuntime.lastRecruitmentBanterAt = 0;
  spamRuntime.lastOrdersPausedNoticeAt = 0;
  spamRuntime.recruitmentOpenUntil = 0;
  spamRuntime.recruitmentRepliesInWindow = 0;
  spamRuntime.lastShopFollowHintAt = 0;
}

/**
 * Whether the topping-unlock nudge may be shown/spoken now; claims the slot when it may.
 * Locked toppings stay locked either way: only the reminder is rationed.
 */
export function claimFollowHintSlot(spamRecord: UserChatSpamRecord, now: number): boolean {
  if (spamRecord.lastFollowHintAt > 0 && now - spamRecord.lastFollowHintAt < GAMEPLAY_LIMITS.FOLLOW_HINT_USER_COOLDOWN_MS) {
    return false;
  }
  if (spamRuntime.lastShopFollowHintAt > 0 && now - spamRuntime.lastShopFollowHintAt < GAMEPLAY_LIMITS.FOLLOW_HINT_GLOBAL_COOLDOWN_MS) {
    return false;
  }
  spamRecord.lastFollowHintAt = now;
  spamRuntime.lastShopFollowHintAt = now;
  return true;
}

const RUSH_BANTER_KINDS: readonly RushBanterKind[] = ['RECRUIT', 'RAISE_PAY', 'SELF_CHEER'];
let lastRushBanterIdx = -1;

export function pickNextRushBanterKind(): RushBanterKind {
  let idx = Math.floor(Math.random() * RUSH_BANTER_KINDS.length);
  if (idx === lastRushBanterIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (RUSH_BANTER_KINDS.length - 1))) % RUSH_BANTER_KINDS.length;
  }
  lastRushBanterIdx = idx;
  return RUSH_BANTER_KINDS[idx];
}

export function openRecruitmentWindow(now: number): void {
  spamRuntime.lastFatigueAt = now;
  spamRuntime.recruitmentOpenUntil = now + GAMEPLAY_LIMITS.RECRUITMENT_WINDOW_MS;
  spamRuntime.recruitmentRepliesInWindow = 0;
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

export function pruneInactiveQueueOrders(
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
  if (now - spamRuntime.lastInactivePruneAt < GAMEPLAY_LIMITS.INACTIVE_PRUNE_INTERVAL_MS) {
    return state;
  }
  spamRuntime.lastInactivePruneAt = now;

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

export function getOrCreateSpamRecord(userId: string): UserChatSpamRecord {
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

export function registerSpamViolation(record: UserChatSpamRecord, now: number): boolean {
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
