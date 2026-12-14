import { STAGE_METRICS } from '@shared/config';
import { MENU_RECIPE_LIST } from '@shared/recipes';
import type { FinishedDrink, RecipeId } from '@shared/types';
import type { GuestLaneIndex } from '../../store/drinkBarStore';

export interface DisplayGuestSlot {
  id: string;
  userKey: string;
  nickname: string;
  avatarUrl?: string;
  shirtColor: string;
  bottomColor: string;
  isVip: boolean;
  hasVipBadge?: boolean;
  hasFollowerBadge?: boolean;
  isSignature: boolean;
  isHousePick: boolean;
  cupCount: number;
  bubbleText?: string;
  bubbleKey?: string;
  styleIdx: number;
  lane: GuestLaneIndex;
  row: number;
  vipRank?: 1 | 2 | 3;
  isHeadOfQueue: boolean;
}

export type GuestVisualTier = 'NORMAL' | 'VIP' | 'TOP_3' | 'TOP_2' | 'TOP_1';
export type VipRank = 1 | 2 | 3;

export interface GuestTierVisualSpec {
  tier: GuestVisualTier;
  rugRx: number;
  rugRy: number;
  rugFill: string | null;
  rugStroke: string | null;
  outerHaloStroke: string | null;
  avatarRingColor: string;
  avatarRingWidthPx: number;
  avatarGlowShadow?: string;
  cornerPillClass: string;
  cornerIconClass: string;
  tierPillLabel: string | null;
  tierPillClass: string;
  nameplateClass: string;
}

export const GUEST_TIER_STYLES: Readonly<Record<GuestVisualTier, GuestTierVisualSpec>> = {
  NORMAL: {
    tier: 'NORMAL',
    rugRx: 0,
    rugRy: 0,
    rugFill: null,
    rugStroke: null,
    outerHaloStroke: null,
    avatarRingColor: '#3B2820',
    avatarRingWidthPx: 2.6,
    cornerPillClass: '',
    cornerIconClass: '',
    tierPillLabel: null,
    tierPillClass: '',
    nameplateClass: 'bg-[#FFFDF9] border-[#3B2820] shadow-[0_2px_0_#3B2820]',
  },
  VIP: {
    tier: 'VIP',
    rugRx: 32,
    rugRy: 7,
    rugFill: 'rgba(247, 201, 91, 0.36)',
    rugStroke: '#E5A93B',
    outerHaloStroke: null,
    avatarRingColor: '#E5A93B',
    avatarRingWidthPx: 2.8,
    cornerPillClass: 'bg-[#F7C95B] border-[#3B2820]',
    cornerIconClass: 'text-[#3B2820]',
    tierPillLabel: '♛ VIP',
    tierPillClass: 'border-[#3B2820] bg-[#FFF1C2] text-[#8A5A00] shadow-[0_1.5px_0_#3B2820]',
    nameplateClass: 'bg-[#FFF8DE] border-[#8A5A00] shadow-[0_2px_0_#3B2820]',
  },
  TOP_3: {
    tier: 'TOP_3',
    rugRx: 34,
    rugRy: 7.5,
    rugFill: 'rgba(217, 138, 78, 0.42)',
    rugStroke: '#B86A35',
    outerHaloStroke: null,
    avatarRingColor: '#C4723B',
    avatarRingWidthPx: 3,
    cornerPillClass: 'bg-[#F4C79F] border-[#7A3B10]',
    cornerIconClass: 'text-[#6E350E]',
    tierPillLabel: '🥉 TOP 3',
    tierPillClass: 'border-[#7A3B10] bg-[#FCE0C8] text-[#7A3B10] shadow-[0_1.5px_0_#3B2820]',
    nameplateClass:
      'bg-gradient-to-b from-[#FFF3E8] to-[#F7D7BA] border-[#7A3B10] shadow-[0_2px_0_#3B2820]',
  },
  TOP_2: {
    tier: 'TOP_2',
    rugRx: 35,
    rugRy: 8,
    rugFill: 'rgba(176, 206, 232, 0.46)',
    rugStroke: '#6E98C2',
    outerHaloStroke: null,
    avatarRingColor: '#6E98C2',
    avatarRingWidthPx: 3,
    avatarGlowShadow: '0 0 6px rgba(126, 166, 204, 0.45)',
    cornerPillClass: 'bg-[#DCEBFA] border-[#3B5F85]',
    cornerIconClass: 'text-[#244363]',
    tierPillLabel: '🥈 TOP 2',
    tierPillClass: 'border-[#3B5F85] bg-[#E3F0FC] text-[#224568] shadow-[0_1.5px_0_#3B2820]',
    nameplateClass:
      'bg-gradient-to-b from-[#F7FBFF] to-[#D8E9FA] border-[#3B5F85] shadow-[0_2px_0_#3B2820]',
  },
  TOP_1: {
    tier: 'TOP_1',
    rugRx: 37,
    rugRy: 8.5,
    rugFill: 'rgba(255, 214, 74, 0.54)',
    rugStroke: '#D99526',
    outerHaloStroke: 'rgba(255, 224, 102, 0.72)',
    avatarRingColor: '#E8A419',
    avatarRingWidthPx: 3.2,
    avatarGlowShadow: '0 0 9px rgba(255, 210, 74, 0.7)',
    cornerPillClass: 'bg-[#FFE066] border-[#7A4B00] shadow-[0_0_8px_rgba(255,210,74,0.75)]',
    cornerIconClass: 'text-[#5C3400]',
    tierPillLabel: '🥇 TOP 1',
    tierPillClass:
      'border-[#7A4B00] bg-gradient-to-b from-[#FFE680] to-[#F7C232] text-[#5C3400] shadow-[0_1.5px_0_#3B2820]',
    nameplateClass:
      'bg-gradient-to-b from-[#FFF7CC] to-[#FFE07D] border-[#7A4B00] shadow-[0_2px_0_#3B2820,0_0_10px_rgba(255,210,74,0.5)]',
  },
};

export const VIP_RANK_TO_TIER: Readonly<Record<VipRank, GuestVisualTier>> = {
  1: 'TOP_1',
  2: 'TOP_2',
  3: 'TOP_3',
};

export function resolveGuestVisualTier(
  vipRank: VipRank | undefined,
  isVip: boolean,
  hasVipBadge: boolean,
  isSignature: boolean
): GuestVisualTier {
  if (vipRank) return VIP_RANK_TO_TIER[vipRank];
  if (isVip || hasVipBadge || isSignature) return 'VIP';
  return 'NORMAL';
}

export function resolveTierPillLabel(
  tier: GuestVisualTier,
  tierSpec: GuestTierVisualSpec,
  vipGuestLabel?: string
): string | null {
  if (tier !== 'VIP') return tierSpec.tierPillLabel;
  return vipGuestLabel ? `♛ ${vipGuestLabel}` : null;
}

export interface FloorSlotCoord {
  left: number;
  top: number;
  scale: number;
  zIndex: number;
}

export const OUTLINE_COLOR = '#3B2820';
export const SKIN_COLOR = '#FDE0C2';
export const BLUSH_COLOR = '#F48BA3';
export const CHIBI_STROKE_WIDTH = 2.5;
export const MAX_PER_LANE = 12;

// Two waiting lanes (left = lane 0, right = lane 1), 4 rows x 3 guests, walking an S-path toward the counter.
// Rows alternate their x by half a slot so back-row heads sit between front-row name tags, and the last
// row (top 884, scale 0.48 -> ~60px tall) still ends above STAGE_METRICS.GUESTS_BOTTOM_Y, out of the chat zone.
export const LANE_ROWS: readonly { top: number; scale: number; xs: readonly number[] }[] = [
  { top: 752, scale: 0.76, xs: [240, 144, 48] },
  { top: 800, scale: 0.64, xs: [96, 192, 288] },
  { top: 846, scale: 0.55, xs: [240, 144, 48] },
  { top: 884, scale: 0.48, xs: [96, 192, 288] },
];

function buildLaneSlots(mirror: boolean): Omit<FloorSlotCoord, 'zIndex'>[] {
  return LANE_ROWS.flatMap((row) =>
    row.xs.map((x) => ({ left: mirror ? STAGE_METRICS.WIDTH - x : x, top: row.top, scale: row.scale }))
  );
}

export const LEFT_LANE_SLOTS = buildLaneSlots(false);
export const RIGHT_LANE_SLOTS = buildLaneSlots(true);

function buildSampleDrink(recipeId: RecipeId): FinishedDrink {
  return {
    orderId: `lobby_sample_${recipeId}`,
    user: { id: 'lobby', nickname: 'Lobby' },
    recipeId,
    toppings: [],
    isVip: false,
    isSignature: false,
    completedAt: 0,
  };
}

export const LOBBY_SAMPLE_DRINKS: Readonly<Record<RecipeId, FinishedDrink>> = Object.fromEntries(
  MENU_RECIPE_LIST.map((recipe) => [recipe.id, buildSampleDrink(recipe.id)])
) as Record<RecipeId, FinishedDrink>;
/** Overflow chip shows this many stacked avatars before the "+N" count. */
export const OVERFLOW_CHIP_AVATARS = 3;
/** Mid-mat, below the counter-pickup guest and between both lanes' back rows. */
export const OVERFLOW_CHIP_TOP_Y = 912;

export const GUEST_SHIRT_COLORS: readonly string[] = [
  '#F7C6D7',
  '#A7D397',
  '#7FC8D9',
  '#FCE397',
  '#F4A6BE',
  '#CBEAD2',
];

export const GUEST_BOTTOM_COLORS: readonly string[] = [
  '#7A5E6C',
  '#5E7287',
  '#8C6674',
  '#6E7864',
  '#7D6172',
  '#5D7679',
];

export function computeLaneFloorCoord(lane: GuestLaneIndex, row: number): FloorSlotCoord {
  const slots = lane === 0 ? LEFT_LANE_SLOTS : RIGHT_LANE_SLOTS;
  const clampedRow = Math.max(0, Math.min(slots.length - 1, row));
  const slot = slots[clampedRow];

  return {
    left: slot.left,
    top: slot.top,
    scale: slot.scale,
    zIndex: 20 + Math.floor(clampedRow / LANE_ROWS[0].xs.length) * 2,
  };
}

export const CENTER_PICKUP_COORD: FloorSlotCoord = {
  left: 360,
  top: 762,
  scale: 0.85,
  zIndex: 29,
};

export function hashOrderStyle(orderId: string): number {
  let hash = 0;
  for (let i = 0; i < orderId.length; i += 1) {
    hash = (hash * 31 + orderId.charCodeAt(i)) >>> 0;
  }
  return hash % 6;
}

export function resolveBubblePositionClass(centerX: number): string {
  if (centerX < 180) {
    return 'top-[12px] -right-[42px]';
  }
  if (centerX > 540) {
    return 'top-[12px] -left-[42px]';
  }
  return centerX < 360 ? 'top-[18px] -left-[48px]' : 'top-[18px] -right-[48px]';
}
