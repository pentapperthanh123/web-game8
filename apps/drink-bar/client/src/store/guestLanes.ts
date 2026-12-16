import { normalizeUserId } from '@shared/queue';
import type { DrinkOrder, Language } from '@shared/types';
import {
  getStageLogicalHeight,
  LOBBY_SLOTS_PER_ROW,
  resolveVisibleLobbyCapacity,
} from '../core/stageViewport';

const FRONT_SIDE_SLOTS_BEFORE_CENTER = LOBBY_SLOTS_PER_ROW * 2;
const SIDE_BAND_SIZE = LOBBY_SLOTS_PER_ROW * 2;

export type GuestLaneIndex = 0 | 1 | 2;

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

/**
 * Chooses the next lane for a newly entering normal guest:
 * fills front counter rows (0..1) on left/right first, then fills the center aisle proportionally.
 */
export function pickBalancedGuestLane(
  counts: readonly [number, number, number],
  laneCaps: readonly [number, number, number]
): GuestLaneIndex {
  const canUseLeft = counts[0] < laneCaps[0];
  const canUseRight = counts[1] < laneCaps[1];
  const minSide = Math.min(counts[0], counts[1]);

  if (minSide < FRONT_SIDE_SLOTS_BEFORE_CENTER && (canUseLeft || canUseRight)) {
    if (!canUseLeft) return 1;
    if (!canUseRight) return 0;
    return counts[0] <= counts[1] ? 0 : 1;
  }

  const centerBandTarget = Math.floor((minSide - FRONT_SIDE_SLOTS_BEFORE_CENTER) / SIDE_BAND_SIZE);
  if (counts[2] < laneCaps[2] && (counts[2] <= centerBandTarget || (!canUseLeft && !canUseRight))) {
    return 2;
  }

  if (canUseLeft && canUseRight) {
    return counts[0] <= counts[1] ? 0 : 1;
  }
  if (canUseLeft) return 0;
  if (canUseRight) return 1;
  return counts[2] < laneCaps[2] ? 2 : 0;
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

  const { maxPerLane, centerSlots, totalSlots } = resolveVisibleLobbyCapacity(getStageLogicalHeight());
  const laneCaps: readonly [number, number, number] = [maxPerLane, maxPerLane, centerSlots];
  const visibleUsers = Array.from(byUser.values()).slice(0, totalSlots);
  const vipUsers = visibleUsers.filter((u) => u.isVip);
  const normalUsers = visibleUsers.filter((u) => !u.isVip);

  const userLanes: Record<string, GuestLaneIndex> = {};
  const vipCounts: [number, number] = [0, 0];
  const totalCounts: [number, number, number] = [0, 0, 0];

  // Place VIPs first: keep existing side lane unless it breaks VIP balance between left/right front rows
  for (const user of vipUsers) {
    const prev = prevUserLanes[user.userKey];
    if (prev !== 0 && prev !== 1) continue;
    const other: 0 | 1 = prev === 0 ? 1 : 0;
    if (totalCounts[prev] < laneCaps[prev] && vipCounts[prev] <= vipCounts[other]) {
      userLanes[user.userKey] = prev;
      vipCounts[prev] += 1;
      totalCounts[prev] += 1;
    }
  }
  for (const user of vipUsers) {
    if (userLanes[user.userKey] !== undefined) continue;
    let lane: GuestLaneIndex;
    if (vipCounts[0] <= vipCounts[1] && totalCounts[0] < laneCaps[0]) {
      lane = 0;
    } else if (totalCounts[1] < laneCaps[1]) {
      lane = 1;
    } else if (totalCounts[0] < laneCaps[0]) {
      lane = 0;
    } else {
      lane = 2;
    }
    userLanes[user.userKey] = lane;
    if (lane === 0 || lane === 1) {
      vipCounts[lane] += 1;
    }
    totalCounts[lane] += 1;
  }

  // Strictly preserve each normal viewer's assigned lane (0=Left, 1=Right, 2=Center) so nobody jumps lanes
  for (const user of normalUsers) {
    const prev = prevUserLanes[user.userKey];
    if ((prev === 0 || prev === 1 || prev === 2) && totalCounts[prev] < laneCaps[prev]) {
      userLanes[user.userKey] = prev;
      totalCounts[prev] += 1;
    }
  }
  for (const user of normalUsers) {
    if (userLanes[user.userKey] !== undefined) continue;
    const lane = pickBalancedGuestLane(totalCounts, laneCaps);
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
