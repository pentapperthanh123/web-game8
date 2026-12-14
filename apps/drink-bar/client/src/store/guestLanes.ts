import { GAMEPLAY_LIMITS } from '@shared/config';
import { normalizeUserId } from '@shared/queue';
import type { DrinkOrder, Language } from '@shared/types';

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
export const GUEST_HANDOFF_MS = 680;
export const GUEST_CELEBRATE_MS = 520;
export const GUEST_EXIT_MS = 600;

export const GUEST_THANK_TEXT_MAP: Record<Language, string> = {
  EN: 'Thanks! ♡',
  VI: 'Cảm ơn! ♡',
};

interface QueuedUserEntry {
  userKey: string;
  isVip: boolean;
  orderIds: string[];
}

export function reconcileGuestLanes(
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

export function areLanesEqual(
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

export function areCelebratingEqual(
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

export function areDepartingEqual(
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

export function computeRowInLane(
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

export function hasAnyKeys(obj: Record<string, unknown>): boolean {
  for (const _ in obj) return true;
  return false;
}

export function resolveDepartingPhase(guest: DepartingGuest, now: number): DepartingGuest['phase'] {
  if (now < guest.pickupAt) return 'REACHING';
  if (now < guest.celebrateUntil) return 'CELEBRATING';
  return 'EXITING';
}

export function hasExpiredCelebration(
  celebrating: Readonly<Record<string, CelebratingGuestState>>,
  now: number
): boolean {
  for (const key in celebrating) {
    if (celebrating[key].expiresAt <= now) return true;
  }
  return false;
}

export function hasDepartingStateTransition(
  departingGuests: readonly DepartingGuest[],
  now: number
): boolean {
  for (const guest of departingGuests) {
    if (guest.removeAt <= now) return true;
    if (resolveDepartingPhase(guest, now) !== guest.phase) return true;
  }
  return false;
}
