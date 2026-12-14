import { DIALOGUE_RULES, ROOM_JOIN_GREETING_RULES } from '@shared/config';
import { normalizeUserId } from '@shared/queue';
import type { DrinkBarLiveState } from '@shared/types';

export const joinGreetingRuntime = {
  lastKnownViewerCount: null as number | null,
  lastViewerCountAt: 0,
  lastJoinGreetAt: 0,
  lastJoinGreetAtByUser: new Map<string, number>(),
  pendingJoinGreetings: [] as PendingJoinGreeting[],
};

export function rememberGreetedUser(userKey: string, now: number): void {
  if (joinGreetingRuntime.lastJoinGreetAtByUser.size >= ROOM_JOIN_GREETING_RULES.MAX_TRACKED_USERS) {
    const oldestKey = joinGreetingRuntime.lastJoinGreetAtByUser.keys().next().value;
    if (oldestKey !== undefined) {
      joinGreetingRuntime.lastJoinGreetAtByUser.delete(oldestKey);
    }
  }
  joinGreetingRuntime.lastJoinGreetAtByUser.set(userKey, now);
}

export interface PendingJoinGreeting {
  nickname: string;
  userKey: string;
  at: number;
}

/** Newcomers skipped because the bar was busy or had just greeted someone; greeted together later. */
const MAX_PENDING_COMPANIONS = DIALOGUE_RULES.BATCH_GREETING_MAX_NAMES - 1;

export function rememberPendingJoin(pending: PendingJoinGreeting): void {
  joinGreetingRuntime.pendingJoinGreetings = [...joinGreetingRuntime.pendingJoinGreetings.filter((entry) => entry.userKey !== pending.userKey), pending].slice(
    -MAX_PENDING_COMPANIONS
  );
}

/** Up to BATCH_GREETING_MAX_NAMES - 1 viewers who joined within the batch window, oldest first; clears the list. */
export function takePendingJoinCompanions(userKey: string, now: number): PendingJoinGreeting[] {
  const companions = joinGreetingRuntime.pendingJoinGreetings.filter(
    (entry) => entry.userKey !== userKey && now - entry.at <= DIALOGUE_RULES.BATCH_GREETING_WINDOW_MS
  );
  joinGreetingRuntime.pendingJoinGreetings = [];
  return companions;
}

export function isViewerCountQuiet(now: number, maxViewers: number): boolean {
  if (joinGreetingRuntime.lastKnownViewerCount === null) return true;
  if (now - joinGreetingRuntime.lastViewerCountAt > ROOM_JOIN_GREETING_RULES.VIEWER_COUNT_TTL_MS) return true;
  return joinGreetingRuntime.lastKnownViewerCount <= maxViewers;
}

interface JoinGreetingThresholds {
  maxViewers: number;
  maxWaitingOrders: number;
  globalCooldownMs: number;
}

export function resolveJoinGreetingThresholds(isReturningFollower: boolean): JoinGreetingThresholds {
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

export function hasOrderInShop(state: DrinkBarLiveState, userKey: string): boolean {
  if (state.activeDrink && normalizeUserId(state.activeDrink.user) === userKey) {
    return true;
  }
  if (state.vipQueue.some((order) => normalizeUserId(order.user) === userKey)) {
    return true;
  }
  return state.normalQueue.some((order) => normalizeUserId(order.user) === userKey);
}
