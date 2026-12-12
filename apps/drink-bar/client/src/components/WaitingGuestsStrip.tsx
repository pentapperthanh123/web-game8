import React, { useEffect, useLayoutEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import { Crown, Heart, Sparkles } from 'lucide-react';
import { GAMEPLAY_LIMITS, GIFT_SHOW_EFFECT_RULES, STAGE_METRICS } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { normalizeUserId } from '@shared/queue';
import {
  DRINK_CATEGORY_MAP,
  getRecipeLabel,
  getSuggestedRecipeIdsForCategory,
  MENU_RECIPE_LIST,
} from '@shared/recipes';
import { getDrinkBarTheme } from '@shared/themes';
import type { DrinkOrder, FinishedDrink, Language, RecipeId } from '@shared/types';
import { MiniDrinkSvg } from './MiniDrinkSvg';
import type { CelebratingGuestState, GuestLaneIndex } from '../store/drinkBarStore';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';
import { useAvatarSrc } from './useAvatarSrc';
import {
  CUPID_TARGET_RULES,
  getGuestCupidHit,
  setGuestStageAnchors,
  subscribeGuestCupidHit,
} from '../engine/cupidTargets';

interface DisplayGuestSlot {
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

type GuestVisualTier = 'NORMAL' | 'VIP' | 'TOP_3' | 'TOP_2' | 'TOP_1';
type VipRank = 1 | 2 | 3;

interface GuestTierVisualSpec {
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

const GUEST_TIER_STYLES: Readonly<Record<GuestVisualTier, GuestTierVisualSpec>> = {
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

const VIP_RANK_TO_TIER: Readonly<Record<VipRank, GuestVisualTier>> = {
  1: 'TOP_1',
  2: 'TOP_2',
  3: 'TOP_3',
};

function resolveGuestVisualTier(
  vipRank: VipRank | undefined,
  isVip: boolean,
  hasVipBadge: boolean,
  isSignature: boolean
): GuestVisualTier {
  if (vipRank) return VIP_RANK_TO_TIER[vipRank];
  if (isVip || hasVipBadge || isSignature) return 'VIP';
  return 'NORMAL';
}

function resolveTierPillLabel(
  tier: GuestVisualTier,
  tierSpec: GuestTierVisualSpec,
  vipGuestLabel?: string
): string | null {
  if (tier !== 'VIP') return tierSpec.tierPillLabel;
  return vipGuestLabel ? `♛ ${vipGuestLabel}` : null;
}

interface FloorSlotCoord {
  left: number;
  top: number;
  scale: number;
  zIndex: number;
}

const OUTLINE_COLOR = '#3B2820';
const SKIN_COLOR = '#FDE0C2';
const BLUSH_COLOR = '#F48BA3';
const CHIBI_STROKE_WIDTH = 2.5;
const MAX_PER_LANE = 12;

// Two waiting lanes (left = lane 0, right = lane 1), 4 rows x 3 guests, walking an S-path toward the counter.
// Rows alternate their x by half a slot so back-row heads sit between front-row name tags, and the last
// row (top 884, scale 0.48 -> ~60px tall) still ends above STAGE_METRICS.GUESTS_BOTTOM_Y, out of the chat zone.
const LANE_ROWS: readonly { top: number; scale: number; xs: readonly number[] }[] = [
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

const LEFT_LANE_SLOTS = buildLaneSlots(false);
const RIGHT_LANE_SLOTS = buildLaneSlots(true);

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

const LOBBY_SAMPLE_DRINKS: Readonly<Record<RecipeId, FinishedDrink>> = Object.fromEntries(
  MENU_RECIPE_LIST.map((recipe) => [recipe.id, buildSampleDrink(recipe.id)])
) as Record<RecipeId, FinishedDrink>;
/** Overflow chip shows this many stacked avatars before the "+N" count. */
const OVERFLOW_CHIP_AVATARS = 3;
/** Mid-mat, below the counter-pickup guest and between both lanes' back rows. */
const OVERFLOW_CHIP_TOP_Y = 912;

const GUEST_SHIRT_COLORS: readonly string[] = [
  '#F7C6D7',
  '#A7D397',
  '#7FC8D9',
  '#FCE397',
  '#F4A6BE',
  '#CBEAD2',
];

const GUEST_BOTTOM_COLORS: readonly string[] = [
  '#7A5E6C',
  '#5E7287',
  '#8C6674',
  '#6E7864',
  '#7D6172',
  '#5D7679',
];

function computeLaneFloorCoord(lane: GuestLaneIndex, row: number): FloorSlotCoord {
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

const CENTER_PICKUP_COORD: FloorSlotCoord = {
  left: 360,
  top: 762,
  scale: 0.85,
  zIndex: 29,
};

function hashOrderStyle(orderId: string): number {
  let hash = 0;
  for (let i = 0; i < orderId.length; i += 1) {
    hash = (hash * 31 + orderId.charCodeAt(i)) >>> 0;
  }
  return hash % 6;
}

function resolveBubblePositionClass(centerX: number): string {
  if (centerX < 180) {
    return 'top-[12px] -right-[42px]';
  }
  if (centerX > 540) {
    return 'top-[12px] -left-[42px]';
  }
  return centerX < 360 ? 'top-[18px] -left-[48px]' : 'top-[18px] -right-[48px]';
}

const ChibiBackViewHair: React.FC<{ styleIdx: number }> = ({ styleIdx }) => {
  switch (styleIdx) {
    case 0:
      // Style 0: Soft rounded bob embracing nape + pastel pink hairclip bow
      return (
        <g>
          <path
            d="M16 34 C14 8, 82 8, 80 34 C82 52, 73 60, 62 60 L34 60 C23 60, 14 52, 16 34 Z"
            fill="#4B3227"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M28 20 Q48 14 68 20"
            fill="none"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <g transform="translate(48, 48)">
            <circle cx="0" cy="0" r="3" fill="#FCE7EE" stroke={OUTLINE_COLOR} strokeWidth="1.8" />
            <path
              d="M0 0 L-8 -5 C-10 -1, -8 4, 0 0 Z"
              fill="#F4A6BE"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.8"
            />
            <path
              d="M0 0 L8 -5 C10 -1, 8 4, 0 0 Z"
              fill="#F4A6BE"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.8"
            />
          </g>
        </g>
      );

    case 1:
      // Style 1: Neat short pixie/undercut with clean tapered nape & textured tips
      return (
        <g>
          <path
            d="M18 32 C16 9, 80 9, 78 32 C79 45, 71 50, 61 50 L35 50 C25 50, 17 45, 18 32 Z"
            fill="#3B2820"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M36 50 L40 55 L44 50 L48 56 L52 50 L56 55 L60 50"
            fill="#3B2820"
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M28 20 Q48 15 68 20"
            fill="none"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );

    case 2:
      // Style 2: Cute twin buns with pastel yellow scrunchies & vertical part
      return (
        <g>
          <circle
            cx="18"
            cy="13"
            r="11.5"
            fill="#5C3D2E"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <circle
            cx="78"
            cy="13"
            r="11.5"
            fill="#5C3D2E"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <ellipse
            cx="20"
            cy="20"
            rx="7.5"
            ry="4"
            fill="#F7C95B"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
          />
          <ellipse
            cx="76"
            cy="20"
            rx="7.5"
            ry="4"
            fill="#F7C95B"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
          />
          <path
            d="M17 32 C17 9, 79 9, 79 32 C79 49, 70 54, 48 54 C26 54, 17 49, 17 32 Z"
            fill="#5C3D2E"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <line
            x1="48"
            y1="20"
            x2="48"
            y2="50"
            stroke="rgba(59, 40, 32, 0.4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M24 24 Q32 18 42 22"
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M54 22 Q64 18 72 24"
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );

    case 3:
      // Style 3: Strawberry-cream beret + wavy hair fringe peeking beneath
      return (
        <g>
          <path
            d="M18 28 C15 40, 18 54, 28 54 C38 54, 40 48, 48 48 C56 48, 58 54, 68 54 C78 54, 81 40, 78 28"
            fill="#4A3528"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <ellipse
            cx="48"
            cy="16"
            rx="30"
            ry="13"
            fill="#FCE7EE"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <rect x="47" y="2" width="3" height="4.5" rx="1.5" fill="#3B2820" />
          <rect
            x="25"
            y="21"
            width="46"
            height="6.5"
            rx="3.25"
            fill="#F4A6BE"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
          />
        </g>
      );

    case 4:
      // Style 4: High flowing ponytail + pastel scrunchie
      return (
        <g>
          <ellipse
            cx="48"
            cy="30"
            rx="32"
            ry="27"
            fill="#3D261C"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <path
            d="M60 16 C82 10, 94 34, 79 51 C71 43, 69 31, 60 24 Z"
            fill="#3D261C"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M69 20 C79 24, 82 34, 78 43"
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle
            cx="60"
            cy="18"
            r="6"
            fill="#F7C6D7"
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
          <path
            d="M54 16 L50 12 C48 14, 50 18, 54 18 Z"
            fill="#F4A6BE"
            stroke={OUTLINE_COLOR}
            strokeWidth="1.8"
          />
        </g>
      );

    case 5:
    default:
      // Style 5: Soft wavy shoulder-length hair flowing over back + mint headband
      return (
        <g>
          <path
            d="M16 28 C13 8, 83 8, 80 28 C84 46, 82 66, 73 66 C65 66, 62 58, 48 58 C34 58, 31 66, 23 66 C14 66, 12 46, 16 28 Z"
            fill="#52372A"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M30 36 Q34 50 28 62"
            fill="none"
            stroke="rgba(59, 40, 32, 0.4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M66 36 Q62 50 68 62"
            fill="none"
            stroke="rgba(59, 40, 32, 0.4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M21 17 C31 7, 65 7, 75 17"
            fill="none"
            stroke="#7FC8D9"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M21 17 C31 7, 65 7, 75 17"
            fill="none"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      );
  }
};

const RaisedCheeringArm: React.FC<{
  shirtColor: string;
  shoulderX: number;
  handX: number;
}> = ({ shirtColor, shoulderX, handX }) => (
  <g>
    <line
      x1={shoulderX}
      y1="62"
      x2={handX}
      y2="41"
      stroke={OUTLINE_COLOR}
      strokeWidth={10 + CHIBI_STROKE_WIDTH * 2}
      strokeLinecap="round"
    />
    <line
      x1={shoulderX}
      y1="62"
      x2={handX}
      y2="41"
      stroke={shirtColor}
      strokeWidth="10"
      strokeLinecap="round"
    />
    <circle cx={handX} cy="41" r="4.3" fill={SKIN_COLOR} stroke={OUTLINE_COLOR} strokeWidth="2.1" />
  </g>
);

const GuestRankCape: React.FC<{ tier: GuestVisualTier }> = ({ tier }) => {
  if (tier === 'TOP_1') {
    return (
      <g>
        <path
          d="M27 59 Q48 64 69 59 L73 79 Q48 85 23 79 Z"
          fill="#D93B58"
          stroke={OUTLINE_COLOR}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M25 75 Q48 81 71 75"
          fill="none"
          stroke="#FFD24A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M35 59 Q48 64 61 59"
          fill="none"
          stroke="#FFD24A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (tier === 'TOP_2') {
    return (
      <g>
        <path
          d="M28 59 Q48 63 68 59 L71 77 Q48 82 25 77 Z"
          fill="#5B8EC9"
          stroke={OUTLINE_COLOR}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M27 73 Q48 78 69 73"
          fill="none"
          stroke="#DCEBFA"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (tier === 'TOP_3') {
    return (
      <path
        d="M33 58 Q48 64 63 58 L61 68 Q48 72 35 68 Z"
        fill="#D97E3E"
        stroke={OUTLINE_COLOR}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    );
  }
  return null;
};

const GuestRankHeadpiece: React.FC<{ tier: GuestVisualTier }> = ({ tier }) => {
  if (tier === 'TOP_1') {
    return (
      <g>
        <path
          d="M36 9 L39 0 L44 5 L48 -2 L52 5 L57 0 L60 9 Z"
          fill="#FFD24A"
          stroke={OUTLINE_COLOR}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="5.5" r="2.1" fill="#E84A6F" stroke={OUTLINE_COLOR} strokeWidth="1.2" />
      </g>
    );
  }
  if (tier === 'TOP_2') {
    return (
      <g>
        <path
          d="M38 9 L41 2 L45 6 L48 0 L51 6 L55 2 L58 9 Z"
          fill="#D4E6F8"
          stroke={OUTLINE_COLOR}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="6" r="1.8" fill="#5B8EC9" stroke={OUTLINE_COLOR} strokeWidth="1.1" />
      </g>
    );
  }
  if (tier === 'TOP_3') {
    return (
      <path
        d="M48 -1 L50.2 3.2 L54.8 3.8 L51.4 6.8 L52.2 11.2 L48 9 L43.8 11.2 L44.6 6.8 L41.2 3.8 L45.8 3.2 Z"
        fill="#E5985E"
        stroke={OUTLINE_COLOR}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    );
  }
  if (tier === 'VIP') {
    return (
      <path
        d="M27 11 L28.5 7.5 L30 11 L33.5 12.5 L30 14 L28.5 17.5 L27 14 L23.5 12.5 Z"
        fill="#FFD24A"
        stroke={OUTLINE_COLOR}
        strokeWidth="1.5"
      />
    );
  }
  return null;
};

const StandingChibiSvg: React.FC<{
  shirtColor: string;
  bottomColor: string;
  styleIdx: number;
  tier: GuestVisualTier;
  isSignature: boolean;
  isHappy?: boolean;
  isPartyCheering?: boolean;
  isReaching?: boolean;
  holdingCupColor?: string;
  hasMultiCupTray?: boolean;
}> = ({
  shirtColor,
  bottomColor,
  styleIdx,
  tier,
  isSignature,
  isHappy = false,
  isPartyCheering = false,
  isReaching = false,
  holdingCupColor,
  hasMultiCupTray = false,
}) => {
  const tierSpec = GUEST_TIER_STYLES[tier];
  return (
    <svg
      viewBox="0 0 96 104"
      className="w-[122px] h-[132px] overflow-visible shrink-0"
      aria-hidden="true"
    >
      {/* Floor shadow beneath feet */}
      <ellipse cx="48" cy="98" rx="27" ry="5.5" fill="rgba(59, 40, 32, 0.22)" />

      {/* Tier floor rug: plain shadow for normal guests; gold/bronze/silver/royal for VIP & Top 1-2-3 */}
      {tierSpec.outerHaloStroke && (
        <ellipse
          cx="48"
          cy="98"
          rx={tierSpec.rugRx + 4}
          ry={tierSpec.rugRy + 1.8}
          fill="none"
          stroke={tierSpec.outerHaloStroke}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      )}
      {tierSpec.rugFill && tierSpec.rugStroke && (
        <ellipse
          cx="48"
          cy="98"
          rx={tierSpec.rugRx}
          ry={tierSpec.rugRy}
          fill={tierSpec.rugFill}
          stroke={tierSpec.rugStroke}
          strokeWidth="1.8"
        />
      )}

      {/* Sneaker heels from behind (soft rounded counter + heel pull tabs) */}
      <rect
        x="35"
        y="82"
        width="10"
        height="12"
        rx="4"
        fill={SKIN_COLOR}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <rect
        x="51"
        y="82"
        width="10"
        height="12"
        rx="4"
        fill={SKIN_COLOR}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <ellipse
        cx="40"
        cy="94"
        rx="8"
        ry="4.5"
        fill="#FFF9FA"
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <rect x="38.5" y="89" width="3" height="4" rx="1.5" fill={OUTLINE_COLOR} />
      <ellipse
        cx="56"
        cy="94"
        rx="8"
        ry="4.5"
        fill="#FFF9FA"
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <rect x="54.5" y="89" width="3" height="4" rx="1.5" fill={OUTLINE_COLOR} />

      {/* Skirt / shorts viewed from behind */}
      <path
        d="M26 76 L70 76 L72 87 L24 87 Z"
        fill={bottomColor}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
        strokeLinejoin="round"
      />
      <path
        d="M32 79 Q36 83 40 79"
        fill="none"
        stroke="rgba(59, 40, 32, 0.3)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M56 79 Q60 83 64 79"
        fill="none"
        stroke="rgba(59, 40, 32, 0.3)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Pastel shirt torso viewed from back (width ~50px, rounded shoulders) */}
      <rect
        x="23"
        y="58"
        width="50"
        height="20"
        rx="9"
        fill={shirtColor}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />

      {/* Back neckline collar seam & subtle spine crease */}
      <path
        d="M36 58 Q48 62 60 58"
        fill="none"
        stroke={OUTLINE_COLOR}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="48"
        y1="62"
        x2="48"
        y2="76"
        stroke="rgba(59, 40, 32, 0.18)"
        strokeWidth="1.5"
      />

      {/* Royal cape / collar trim for Top 1-2-3 */}
      <GuestRankCape tier={tier} />

      {/* Snug short nape / neck connecting head and shirt */}
      <rect
        x="41"
        y="51"
        width="14"
        height="9"
        rx="3"
        fill={SKIN_COLOR}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />

      {/* Left arm: raised cheerfully during party/dance, else angled forward towards bar counter */}
      {isPartyCheering && !holdingCupColor && !isReaching ? (
        <RaisedCheeringArm shirtColor={shirtColor} shoulderX={25} handX={12} />
      ) : (
        <>
          <rect
            x="15"
            y="60"
            width="10"
            height="19"
            rx="5"
            transform="rotate(12 20 62)"
            fill={shirtColor}
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <circle
            cx="18"
            cy="78"
            r="4.2"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
        </>
      )}

      {/* Right arm: reaching eagerly before handoff, OR holding finished iced drink cup directly from shoulder to wrist */}
      {holdingCupColor ? (
        <g>
          {/* Sleeve connected seamlessly from right shoulder (65, 62) to wrist (79, 46) */}
          <line
            x1="65"
            y1="62"
            x2="79"
            y2="46"
            stroke={OUTLINE_COLOR}
            strokeWidth={10 + CHIBI_STROKE_WIDTH * 2}
            strokeLinecap="round"
          />
          <line
            x1="65"
            y1="62"
            x2="79"
            y2="46"
            stroke={shirtColor}
            strokeWidth="10"
            strokeLinecap="round"
          />
          {/* Finished Iced Drink Cup (or twin-cup tray for multi-cup batch handoff) centered cleanly inside customer's hand grip */}
          <g transform="translate(71, 24)">
            {hasMultiCupTray && (
              <g transform="translate(8, -2) scale(0.86)">
                <line
                  x1="11"
                  y1="11"
                  x2="9"
                  y2="1.5"
                  stroke={OUTLINE_COLOR}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M4 13 L18 13 L16 32 L6 32 Z"
                  fill="#F7C95B"
                  stroke={OUTLINE_COLOR}
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
                <path
                  d="M4.5 12.5 A 6.5 6.5 0 0 1 17.5 12.5 Z"
                  fill="#FFFDF9"
                  fillOpacity="0.9"
                  stroke={OUTLINE_COLOR}
                  strokeWidth="1.8"
                />
              </g>
            )}
            {/* Angled straw */}
            <line
              x1="11"
              y1="11"
              x2="9"
              y2="1.5"
              stroke={OUTLINE_COLOR}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <line
              x1="11"
              y1="11"
              x2="9"
              y2="1.5"
              stroke={holdingCupColor}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Tapered clear drink cup body filled with recipe color */}
            <path
              d="M4 13 L18 13 L16 32 L6 32 Z"
              fill={holdingCupColor}
              stroke={OUTLINE_COLOR}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Creamy foam cap layer at top */}
            <path
              d="M4.6 13.5 L17.4 13.5 L17.1 16.8 L4.9 16.8 Z"
              fill="#FFF9F2"
            />
            {/* Subtle glass shine */}
            <line
              x1="7"
              y1="16"
              x2="8"
              y2="29"
              stroke="rgba(255, 255, 255, 0.55)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Dome lid & rim */}
            <path
              d="M4.5 12.5 A 6.5 6.5 0 0 1 17.5 12.5 Z"
              fill="#FFFDF9"
              fillOpacity="0.88"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.8"
            />
            <rect
              x="3.5"
              y="11.5"
              width="15"
              height="2.4"
              rx="1.2"
              fill="#FFFDF9"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.6"
            />
          </g>
          {/* Customer hand gripping side of cup at exact arm endpoint (79, 46) */}
          <circle
            cx="79"
            cy="46"
            r="4.4"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.1"
          />
        </g>
      ) : isReaching ? (
        <g>
          {/* Right arm reaching up toward counter rim while barista pushes drink forward */}
          <line
            x1="65"
            y1="62"
            x2="75"
            y2="49"
            stroke={OUTLINE_COLOR}
            strokeWidth={10 + CHIBI_STROKE_WIDTH * 2}
            strokeLinecap="round"
          />
          <line
            x1="65"
            y1="62"
            x2="75"
            y2="49"
            stroke={shirtColor}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <circle
            cx="75"
            cy="49"
            r="4.3"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
        </g>
      ) : isPartyCheering ? (
        <RaisedCheeringArm shirtColor={shirtColor} shoulderX={71} handX={84} />
      ) : (
        <g>
          <rect
            x="71"
            y="60"
            width="10"
            height="19"
            rx="5"
            transform="rotate(-12 76 62)"
            fill={shirtColor}
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <circle
            cx="78"
            cy="78"
            r="4.2"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
        </g>
      )}

      {/* Head & Back-View Hairstyle (Facing towards bar counter) */}
      <ChibiBackViewHair styleIdx={styleIdx} />
      <GuestRankHeadpiece tier={tier} />

      {/* Celebration floating sparkles & hearts when happy / pickup */}
      {isHappy && (
        <g className="animate-pulse">
          {/* Heart on left */}
          <path
            d="M20 22 C17 18, 12 21, 15 25 L20 29 L25 25 C28 21, 23 18, 20 22 Z"
            fill="#F48BA3"
            stroke={OUTLINE_COLOR}
            strokeWidth="1.6"
          />
          {/* Star sparkle on right */}
          <path
            d="M78 17 L80 13 L82 17 L86 19 L82 21 L80 25 L78 21 L74 19 Z"
            fill="#F7C95B"
            stroke={OUTLINE_COLOR}
            strokeWidth="1.6"
          />
          {/* Happy sipping music note & extra gold sparkle on Signature cups */}
          {holdingCupColor && (
            <text
              x="12"
              y="13"
              fontSize="11"
              fontWeight="900"
              fill="#E84A6F"
              stroke="#FFFDF9"
              strokeWidth="0.6"
            >
              ♪
            </text>
          )}
          {isSignature && (
            <path
              d="M48 6 L50 2 L52 6 L56 8 L52 10 L50 14 L48 10 L44 8 Z"
              fill="#FFD24A"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.5"
            />
          )}
        </g>
      )}
    </svg>
  );
};

const ChibiFallbackPortrait: React.FC<{ bgColor: string }> = ({ bgColor }) => (
  <svg
    viewBox="0 0 52 52"
    className="w-full h-full block"
    aria-hidden="true"
    style={{ width: '100%', height: '100%', aspectRatio: '1 / 1' }}
  >
    <rect width="52" height="52" fill={bgColor} />
    <circle cx="26" cy="27" r="14.5" fill={SKIN_COLOR} stroke={OUTLINE_COLOR} strokeWidth="2.2" />
    <path
      d="M11.5 23 C12 10, 40 10, 40.5 23 C36 17, 29 19, 26 16 C22 19, 16 17, 11.5 23 Z"
      fill="#4B3227"
      stroke={OUTLINE_COLOR}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <circle cx="20.5" cy="27.5" r="2.2" fill={OUTLINE_COLOR} />
    <circle cx="31.5" cy="27.5" r="2.2" fill={OUTLINE_COLOR} />
    <circle cx="20" cy="26.8" r="0.8" fill="#FFFFFF" />
    <circle cx="31" cy="26.8" r="0.8" fill="#FFFFFF" />
    <ellipse cx="16.8" cy="30.5" rx="2.6" ry="1.5" fill={BLUSH_COLOR} opacity="0.7" />
    <ellipse cx="35.2" cy="30.5" rx="2.6" ry="1.5" fill={BLUSH_COLOR} opacity="0.7" />
    <path
      d="M22.5 32.5 Q26 35.5 29.5 32.5"
      fill="none"
      stroke={OUTLINE_COLOR}
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const AvatarPortraitImg: React.FC<{
  nickname: string;
  avatarUrl?: string;
  bgColor: string;
}> = ({ nickname, avatarUrl, bgColor }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src = useAvatarSrc(avatarUrl);
  const showPhoto = Boolean(src && failedUrl !== avatarUrl);

  if (showPhoto) {
    return (
      <img
        src={src}
        alt={nickname}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailedUrl(avatarUrl ?? null)}
        className="w-full h-full object-cover object-center rounded-full block"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: '9999px',
          aspectRatio: '1 / 1',
        }}
      />
    );
  }
  return <ChibiFallbackPortrait bgColor={bgColor} />;
};

const GuestHeadAvatarBadge: React.FC<{
  nickname: string;
  avatarUrl?: string;
  bgColor: string;
  tier: GuestVisualTier;
}> = ({ nickname, avatarUrl, bgColor, tier }) => {
  const tierSpec = GUEST_TIER_STYLES[tier];

  return (
    <div
      className="absolute top-[14px] left-1/2 -translate-x-1/2 w-[52px] h-[52px] aspect-square shrink-0 rounded-full overflow-hidden z-20 flex items-center justify-center"
      style={{
        width: '52px',
        height: '52px',
        minWidth: '52px',
        minHeight: '52px',
        maxWidth: '52px',
        maxHeight: '52px',
        border: `${tierSpec.avatarRingWidthPx}px solid ${tierSpec.avatarRingColor}`,
        backgroundColor: avatarUrl ? '#FFFDF9' : bgColor,
        borderRadius: '9999px',
        aspectRatio: '1 / 1',
        boxShadow: tierSpec.avatarGlowShadow
          ? `0 2px 0 rgba(59, 40, 32, 0.32), ${tierSpec.avatarGlowShadow}`
          : '0 2px 0 rgba(59, 40, 32, 0.32)',
      }}
    >
      <AvatarPortraitImg nickname={nickname} avatarUrl={avatarUrl} bgColor={bgColor} />
    </div>
  );
};

interface GuestCharacterViewProps {
  nickname: string;
  avatarUrl?: string;
  shirtColor: string;
  bottomColor: string;
  styleIdx: number;
  isVip: boolean;
  hasVipBadge?: boolean;
  hasFollowerBadge?: boolean;
  isSignature: boolean;
  vipRank?: VipRank;
  /** VIP (gift donor) badge label shown above the name. */
  vipGuestLabel?: string;
  isHeadOfQueue?: boolean;
  cupCount?: number;
  isHappy?: boolean;
  isPartyCheering?: boolean;
  isReaching?: boolean;
  holdingCupColor?: string;
  bobClass?: string;
  bobDelaySec?: number;
  bubbleText?: string;
  bubbleKey?: string;
  bubblePositionClass?: string;
  keepBubbleVisible?: boolean;
  /** Hit by the Bắn Tim arrow: start time of the swoon (restarts the hearts), undefined otherwise. */
  cupidHitAt?: number;
}

/** Hearts floating up around a guest hit by the Cupid arrow: x offset (px) and start delay (s). */
const CUPID_HIT_HEARTS: readonly { x: number; delaySec: number; size: number }[] = [
  { x: -30, delaySec: 0, size: 16 },
  { x: 26, delaySec: 0.18, size: 13 },
  { x: -10, delaySec: 0.42, size: 12 },
  { x: 14, delaySec: 0.7, size: 15 },
  { x: -24, delaySec: 1.0, size: 11 },
  { x: 30, delaySec: 1.3, size: 12 },
];

const GuestCupidHearts: React.FC = () => (
  <div className="absolute top-[18px] left-1/2 w-0 h-0 z-40" aria-hidden="true">
    {CUPID_HIT_HEARTS.map((heart) => (
      <Heart
        key={`${heart.x}_${heart.delaySec}`}
        className="absolute text-[#FF5E7E] fill-[#FF5E7E] animate-guest-cupid-heart"
        strokeWidth={2.2}
        style={{
          left: `${heart.x - heart.size / 2}px`,
          width: `${heart.size}px`,
          height: `${heart.size}px`,
          animationDelay: `${heart.delaySec}s`,
        }}
      />
    ))}
  </div>
);

const GuestCharacterView: React.FC<GuestCharacterViewProps> = React.memo(({
  nickname,
  avatarUrl,
  shirtColor,
  bottomColor,
  styleIdx,
  isVip,
  hasVipBadge = false,
  hasFollowerBadge = false,
  isSignature,
  vipRank,
  vipGuestLabel,
  isHeadOfQueue = false,
  cupCount = 1,
  isHappy = false,
  isPartyCheering = false,
  isReaching = false,
  holdingCupColor,
  bobClass = 'animate-guest-eager',
  bobDelaySec = 0,
  bubbleText,
  bubbleKey,
  bubblePositionClass = 'top-[6px] -right-[78px]',
  keepBubbleVisible = false,
  cupidHitAt,
}) => {
  const isCupidHit = cupidHitAt !== undefined;
  const bubbleAnimClass = keepBubbleVisible ? 'animate-bubble-pop' : 'animate-guest-bubble';
  const tier = resolveGuestVisualTier(vipRank, isVip, hasVipBadge, isSignature);
  const tierSpec = GUEST_TIER_STYLES[tier];
  const pillText = resolveTierPillLabel(tier, tierSpec, vipGuestLabel);
  return (
    <>
      {bubbleText && (
        <div
          key={bubbleKey}
          className={`absolute min-w-[78px] max-w-[168px] bg-[#FFFDF9] border-[2.4px] border-[#3B2820] rounded-[12px] px-2.5 py-[3.5px] shadow-[0_2px_0_#3B2820] z-40 ${bubbleAnimClass} ${bubblePositionClass}`}
        >
          <p className="text-[12.5px] font-black text-[#2B1B15] tracking-tight leading-tight text-center whitespace-nowrap truncate">
            {bubbleText}
          </p>
        </div>
      )}

      {isCupidHit && <GuestCupidHearts key={cupidHitAt} />}
      <div className={`flex flex-col items-center ${isCupidHit ? 'animate-guest-cupid-swoon' : ''}`}>
      <div
        className={`relative flex flex-col items-center ${bobClass}`}
        style={bobDelaySec > 0 ? { animationDelay: `${bobDelaySec}s` } : undefined}
      >
        {isHeadOfQueue && (
          <span
            className={`absolute -top-[6px] left-[8px] px-1.5 py-[1px] rounded-full border-[1.8px] border-[#3B2820] text-[9px] font-black text-[#2B1B15] leading-none z-30 shadow-[0_1.5px_0_#3B2820] ${
              isVip ? 'bg-[#FFF1C2]' : 'bg-[#FDE8EE]'
            }`}
          >
            #1
          </span>
        )}
        {tier !== 'NORMAL' ? (
          <span
            className={`absolute -top-[6px] right-[12px] w-5 h-5 rounded-full border-[2px] flex items-center justify-center z-30 shadow-[0_1.5px_0_#3B2820] ${tierSpec.cornerPillClass}`}
          >
            <Crown className={`w-3 h-3 ${tierSpec.cornerIconClass}`} strokeWidth={2.8} />
          </span>
        ) : (
          hasFollowerBadge && (
            <span className="absolute -top-[6px] right-[12px] w-5 h-5 rounded-full bg-[#FFE4EC] border-[2px] border-[#3B2820] flex items-center justify-center z-30 shadow-[0_1.5px_0_#3B2820]">
              <Heart className="w-2.5 h-2.5 text-[#E84A6F] fill-[#E84A6F]" strokeWidth={2.6} />
            </span>
          )
        )}

        <StandingChibiSvg
          shirtColor={shirtColor}
          bottomColor={bottomColor}
          styleIdx={styleIdx}
          tier={tier}
          isSignature={isSignature}
          isHappy={isHappy}
          isPartyCheering={isPartyCheering}
          isReaching={isReaching}
          holdingCupColor={holdingCupColor}
          hasMultiCupTray={cupCount > 1}
        />
        <GuestHeadAvatarBadge
          nickname={nickname}
          avatarUrl={avatarUrl}
          bgColor={shirtColor}
          tier={tier}
        />
      </div>
      </div>

      {pillText && (
        <div className="-mt-[6px] mb-[2px] z-10 flex items-center justify-center gap-1 flex-wrap">
          <span
            className={`rounded-full border-[1.6px] px-1.5 py-[1.5px] text-[9px] font-black leading-none whitespace-nowrap ${tierSpec.tierPillClass}`}
          >
            {pillText}
          </span>
        </div>
      )}
      <div
        className={`-mt-[4px] px-2.5 py-[3px] rounded-full border-[2.4px] max-w-[162px] flex items-center justify-center gap-1 ${tierSpec.nameplateClass}`}
      >
        <span className="text-[12.5px] font-black tracking-tight text-[#2B1B15] truncate leading-none">
          {nickname}
        </span>
        {cupCount > 1 && (
          <span className="shrink-0 rounded-full bg-[#F7C95B] border-[1.5px] border-[#3B2820] px-1.5 py-[1px] text-[10px] font-black text-[#2B1B15] leading-none">
            x{cupCount}
          </span>
        )}
      </div>
    </>
  );
});

interface GroupedWaitingOrder {
  representativeOrder: DrinkOrder;
  userKey: string;
  cupCount: number;
  isVip: boolean;
  hasVipBadge?: boolean;
  hasFollowerBadge?: boolean;
  isSignature: boolean;
  isHousePick: boolean;
  celeb?: CelebratingGuestState;
}

interface WaitingLobbySnapshot {
  groups: GroupedWaitingOrder[];
  cupCountByUser: Map<string, number>;
}

function groupWaitingOrdersByUser(
  vipQueue: readonly DrinkOrder[],
  normalQueue: readonly DrinkOrder[],
  excludedUserKeys: ReadonlySet<string>,
  celebratingByOrderId: Readonly<Record<string, CelebratingGuestState>>
): WaitingLobbySnapshot {
  const byUser = new Map<string, GroupedWaitingOrder>();
  const cupCountByUser = new Map<string, number>();

  const ingestQueue = (orders: readonly DrinkOrder[]): void => {
    for (const order of orders) {
      const userKey = normalizeUserId(order.user);
      cupCountByUser.set(userKey, (cupCountByUser.get(userKey) ?? 0) + 1);
      if (excludedUserKeys.has(userKey)) {
        continue;
      }

      const orderCeleb = celebratingByOrderId[order.orderId];
      const existing = byUser.get(userKey);
      if (existing) {
        existing.cupCount += 1;
        if (order.isVip) existing.isVip = true;
        if (order.isVip || order.hasVipBadge) existing.hasVipBadge = true;
        if (order.hasFollowerBadge) existing.hasFollowerBadge = true;
        if (order.isSignature) existing.isSignature = true;
        if (order.isHousePick) existing.isHousePick = true;
        if (!existing.celeb && orderCeleb) existing.celeb = orderCeleb;
        continue;
      }

      byUser.set(userKey, {
        representativeOrder: order,
        userKey,
        cupCount: 1,
        isVip: order.isVip,
        hasVipBadge: Boolean(order.isVip || order.hasVipBadge),
        hasFollowerBadge: Boolean(order.hasFollowerBadge),
        isSignature: order.isSignature,
        isHousePick: Boolean(order.isHousePick),
        celeb: orderCeleb,
      });
    }
  };

  ingestQueue(vipQueue);
  ingestQueue(normalQueue);

  return { groups: Array.from(byUser.values()), cupCountByUser };
}

function resolveGuestRingColor(isSignature: boolean, isVip: boolean): string {
  if (isSignature) return '#D99526';
  if (isVip) return '#F7C95B';
  return OUTLINE_COLOR;
}

const PAUSED_LOBBY_COLORS = {
  BADGE_BG: '#D9667F',
  CARD_FROM: '#FFF5F7',
  CARD_TO: '#FFE8EE',
  DASHED_BORDER: '#F2B4C4',
  MEDALLION_FROM: '#FCE1E8',
  MEDALLION_TO: '#F6C2D0',
  HEADLINE: '#881337',
} as const;

const QUEUED_SYNTAX_BAR_TOP_Y = STAGE_METRICS.LOBBY_MAT_BOTTOM_Y - 12;

/** Cozy chibi café signboard CTA shown on the lobby mat while nobody is queuing. */
const EmptyLobbyCard: React.FC<{ language: Language; ordersPaused: boolean }> = ({
  language,
  ordersPaused,
}) => {
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const activeMenuCategory = useDrinkBarStore((s) => s.activeMenuCategory);
  const theme = getDrinkBarTheme(themeId);
  const msg = getMessages(language);

  const suggestedIds = getSuggestedRecipeIdsForCategory(activeMenuCategory);
  const activeCategoryMeta = DRINK_CATEGORY_MAP[activeMenuCategory];
  const categoryBadgeLabel =
    language === 'EN' ? activeCategoryMeta.slideTitleEn : activeCategoryMeta.slideTitleVi;
  const featuredRecipeId = ordersPaused ? 'matcha' : suggestedIds[0];

  const badgeBgColor = ordersPaused ? PAUSED_LOBBY_COLORS.BADGE_BG : theme.palette.bannerAccent;
  const cardFrom = ordersPaused ? PAUSED_LOBBY_COLORS.CARD_FROM : theme.palette.boardBodyFrom;
  const cardTo = ordersPaused ? PAUSED_LOBBY_COLORS.CARD_TO : theme.palette.boardBodyTo;
  const dashedBorder = ordersPaused
    ? PAUSED_LOBBY_COLORS.DASHED_BORDER
    : theme.palette.boardDashedBorder;
  const medallionFrom = ordersPaused
    ? PAUSED_LOBBY_COLORS.MEDALLION_FROM
    : theme.palette.menuHeaderFrom;
  const medallionTo = ordersPaused
    ? PAUSED_LOBBY_COLORS.MEDALLION_TO
    : theme.palette.menuHeaderTo;
  const headlineColor = ordersPaused ? PAUSED_LOBBY_COLORS.HEADLINE : OUTLINE_COLOR;

  return (
    <section
      className="absolute pointer-events-none z-30 flex items-center justify-center"
      style={{
        top: STAGE_METRICS.LOBBY_MAT_TOP_Y,
        left: 0,
        width: STAGE_METRICS.WIDTH,
        height: STAGE_METRICS.LOBBY_MAT_BOTTOM_Y - STAGE_METRICS.LOBBY_MAT_TOP_Y,
      }}
      aria-label="Empty lobby order guide"
    >
      <div className="relative mt-[6px] w-[592px] max-w-[calc(100%-48px)] animate-lobby-card-float">
        {/* Centered floating signboard ribbon pill along the top border */}
        <div className="absolute -top-[11px] left-1/2 -translate-x-1/2 z-20">
          <span
            className="relative inline-flex items-center gap-1.5 rounded-full border-[2px] border-[#3B2820] px-3.5 py-[2px] text-[10px] font-black uppercase tracking-[0.06em] text-white shadow-[0_2px_0_#3B2820] whitespace-nowrap transition-colors duration-300"
            style={{ backgroundColor: badgeBgColor }}
          >
            <span className="pointer-events-none absolute inset-x-3 top-[1.5px] h-[2px] rounded-full bg-white/35" />
            <Sparkles className="w-3 h-3 text-[#FFF4B8] shrink-0" strokeWidth={2.8} />
            <span>{ordersPaused ? msg.ordersPausedLobbyBadge : msg.lobbyIdleBadge}</span>
            <Sparkles className="w-3 h-3 text-[#FFF4B8] shrink-0" strokeWidth={2.8} />
          </span>
        </div>

        {/* Double-framed chibi café card with stitched inner dashed border */}
        <div
          className="relative rounded-[18px] border-[2.5px] border-[#3B2820] pt-[10px] pb-[5px] px-[10px] shadow-[0_4px_0_#3B2820,0_8px_16px_rgba(59,40,32,0.14)] transition-colors duration-300"
          style={{ backgroundImage: `linear-gradient(180deg, ${cardFrom}, ${cardTo})` }}
        >
          {/* Stitched inner dashed frame matching MENU / DANCE café boards */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[3.5px] rounded-[14px] border-[1.3px] border-dashed transition-colors duration-300"
            style={{ borderColor: dashedBorder }}
          />

          {/* Top Row: Drink Medallion + Active Menu Tab Pills (or Paused Text) */}
          <div className="relative z-10 flex items-center gap-2">
            <div className="relative shrink-0">
              <div
                className="relative w-[40px] h-[40px] rounded-[12px] border-[2px] border-[#3B2820] shadow-[0_2px_0_#3B2820] flex items-center justify-center transition-colors duration-300"
                style={{ backgroundImage: `linear-gradient(180deg, ${medallionFrom}, ${medallionTo})` }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[2px] rounded-[8px] bg-white/50"
                />
                <MiniDrinkSvg
                  drink={LOBBY_SAMPLE_DRINKS[featuredRecipeId]}
                  sizeClassName="relative z-10 w-[30px] h-[32px]"
                />
              </div>
              <span
                aria-hidden="true"
                className="absolute -top-[5px] -right-[5px] w-[16px] h-[16px] rounded-full bg-[#FCE397] border-[1.6px] border-[#3B2820] flex items-center justify-center shadow-[0_1px_0_#3B2820] text-[9px] leading-none"
              >
                {ordersPaused ? '⏸️' : activeCategoryMeta.icon}
              </span>
            </div>

            {ordersPaused ? (
              <div className="flex-1 min-w-0 flex flex-col items-start gap-1">
                <p
                  className="text-[14px] font-black leading-[1.2] tracking-tight"
                  style={{ color: headlineColor }}
                >
                  {msg.ordersPausedLobbyHint}
                </p>
              </div>
            ) : (
              <div className="flex-1 min-w-0 flex flex-col items-start gap-[4px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#3B2820] px-2 py-[2px] text-[9.5px] font-black text-[#3B2820] leading-none shrink-0"
                    style={{ backgroundColor: activeCategoryMeta.headerBg }}
                  >
                    <span aria-hidden="true">{activeCategoryMeta.icon}</span>
                    <span>{categoryBadgeLabel}</span>
                  </span>
                  <div
                    key={activeMenuCategory}
                    className="flex items-center gap-1.5 animate-order-slide"
                  >
                    {suggestedIds.map((recipeId) => (
                      <span
                        key={recipeId}
                        className="inline-flex items-center gap-1 rounded-full border-[1.7px] border-[#3B2820]/75 bg-[#FFFDF9] pl-[2.5px] pr-2.5 py-[2px] shadow-[0_1.5px_0_rgba(59,40,32,0.2)] transition-colors duration-300"
                      >
                        <span
                          className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: theme.palette.headerBadgeBg }}
                        >
                          <MiniDrinkSvg
                            drink={LOBBY_SAMPLE_DRINKS[recipeId]}
                            sizeClassName="w-[14px] h-[15px]"
                          />
                        </span>
                        <span className="text-[10.5px] font-black text-[#3B2820] leading-none whitespace-nowrap">
                          {getRecipeLabel(recipeId, language, true)}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom High-Contrast Bilingual 2-Step Order Syntax Guide */}
          {!ordersPaused && (
            <div
              className="relative z-10 mt-[3px] rounded-[9px] border-[1.4px] bg-[#FFFDF9]/92 px-2 py-[3px] flex flex-col gap-[2px] transition-colors duration-300"
              style={{ borderColor: dashedBorder }}
            >
              <div className="flex flex-col">
                <p className="text-[9.5px] leading-[1.15] text-[#3B2820] truncate">
                  <span aria-hidden="true" className="mr-1">💬</span>
                  <span className="font-black">{msg.lobbySyntaxOrderLead}</span>{' '}
                  <span
                    className="font-extrabold"
                    style={{ color: theme.palette.headerBadgeText }}
                  >
                    {msg.lobbySyntaxOrderExample}
                  </span>
                </p>
                <p className="pl-[15px] text-[8.2px] leading-[1.1] font-bold text-[#6E5045] truncate">
                  {msg.lobbySyntaxOrderEn}
                </p>
              </div>
              <div className="flex flex-col">
                <p className="text-[9.5px] leading-[1.15] text-[#3B2820] truncate">
                  <span aria-hidden="true" className="mr-1">🧋</span>
                  <span className="font-black">{msg.lobbySyntaxToppingLead}</span>{' '}
                  <span
                    className="font-extrabold"
                    style={{ color: theme.palette.headerBadgeText }}
                  >
                    {msg.lobbySyntaxToppingExample}
                  </span>
                </p>
                <p className="pl-[15px] text-[8.2px] leading-[1.1] font-bold text-[#6E5045] truncate">
                  {msg.lobbySyntaxToppingEn}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Corner floating charms kept neatly inside mat bounds */}
        <Heart
          className="absolute -top-[8px] -right-[10px] w-[17px] h-[17px] text-[#3B2820] animate-lobby-charm"
          style={{ fill: theme.palette.headerAccent }}
          strokeWidth={2.2}
        />
        <Sparkles
          className="absolute -bottom-[7px] -left-[9px] w-[15px] h-[15px] text-[#3B2820] fill-[#FCE397] animate-lobby-charm [animation-delay:1.1s]"
          strokeWidth={2.2}
        />
      </div>
    </section>
  );
};

/** Compact 1-line order syntax reminder docked cleanly at the bottom edge when customers are queuing. */
const CompactQueuedSyntaxReminder: React.FC<{ language: Language }> = React.memo(({ language }) => {
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const theme = getDrinkBarTheme(themeId);
  const msg = getMessages(language);

  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 z-30 pointer-events-none"
      style={{ top: QUEUED_SYNTAX_BAR_TOP_Y }}
      aria-label="Order syntax quick reminder"
    >
      <div
        className="rounded-full border-[1.8px] border-[#3B2820] px-3 py-[2px] shadow-[0_1.5px_0_#3B2820] transition-colors duration-300"
        style={{
          backgroundImage: `linear-gradient(180deg, ${theme.palette.boardBodyFrom}, ${theme.palette.boardBodyTo})`,
        }}
      >
        <p className="text-[9.8px] font-black text-[#3B2820] leading-none whitespace-nowrap">
          {msg.lobbyCompactReminder}
        </p>
      </div>
    </div>
  );
});

/** Waiting viewers beyond the standing slots: a few stacked avatars + "+N", parked mid-mat between the lanes. */
const OverflowGuestsChip: React.FC<{
  shownGroups: readonly GroupedWaitingOrder[];
  totalCount: number;
}> = React.memo(({ shownGroups, totalCount }) => {
  return (
    <div
      className="absolute z-30 -translate-x-1/2 flex items-center rounded-full border-[2px] border-[#3B2820] bg-[#FFFDF9] pl-1 pr-2 py-[2px] shadow-[0_2px_0_#3B2820]"
      style={{ left: STAGE_METRICS.WIDTH * 0.5, top: OVERFLOW_CHIP_TOP_Y }}
      aria-label="Remaining queued customers"
    >
      {shownGroups.map((group, i) => {
        const styleIdx = hashOrderStyle(group.userKey);
        const bgColor = GUEST_SHIRT_COLORS[styleIdx % GUEST_SHIRT_COLORS.length];
        return (
          <div
            key={group.representativeOrder.orderId}
            className="w-[20px] h-[20px] shrink-0 rounded-full overflow-hidden flex items-center justify-center"
            style={{
              border: `2px solid ${resolveGuestRingColor(group.isSignature, group.isVip)}`,
              backgroundColor: bgColor,
              marginLeft: i === 0 ? 0 : -7,
            }}
          >
            <AvatarPortraitImg
              nickname={group.representativeOrder.user.nickname}
              avatarUrl={group.representativeOrder.user.avatarUrl}
              bgColor={bgColor}
            />
          </div>
        );
      })}
      <span className="ml-1 text-[11px] font-black text-[#7A2340] leading-none">+{totalCount}</span>
    </div>
  );
});

function resolveGuestBobClass(
  isDonorCheer: boolean,
  isPartyCheer: boolean,
  isEager: boolean
): string {
  if (isDonorCheer) return 'animate-guest-cheer-jump';
  if (isPartyCheer) return 'animate-guest-crowd-cheer';
  if (isEager) return 'animate-guest-eager';
  return 'animate-guest-bob';
}

export const WaitingGuestsStrip: React.FC = () => {
  const language = useDrinkBarStore((s) => s.config.language);
  const ordersPaused = useDrinkBarStore((s) => Boolean(s.config.ordersPaused));
  const lastGiftCheerId = useDrinkBarStore((s) => s.lastGiftEvent?.id ?? '');
  const lastGiftCheerAt = useDrinkBarStore((s) => s.lastGiftEvent?.fxAt ?? 0);
  const lastGiftCheerRank = useDrinkBarStore((s) => s.lastGiftEvent?.rewardRank ?? 0);
  const lastGiftCheerUserId = useDrinkBarStore((s) => s.lastGiftEvent?.userId ?? '');
  const danceUntil = useDrinkBarStore((s) => s.danceUntil);
  const [cheerNowMs, setCheerNowMs] = useState<number>(() => Date.now());
  const activeOrderId = useDrinkBarStore((s) => s.activeDrink?.orderId ?? null);
  const activeUserId = useDrinkBarStore((s) => s.activeDrink?.user.id ?? '');
  const activeNickname = useDrinkBarStore((s) => s.activeDrink?.user.nickname ?? '');
  const activeAvatarUrl = useDrinkBarStore((s) => s.activeDrink?.user.avatarUrl);
  const activeIsVip = useDrinkBarStore((s) => Boolean(s.activeDrink?.isVip));
  const activeHasVipBadge = useDrinkBarStore((s) =>
    Boolean(s.activeDrink?.isVip || s.activeDrink?.hasVipBadge)
  );
  const activeHasFollowerBadge = useDrinkBarStore((s) =>
    Boolean(s.activeDrink?.hasFollowerBadge)
  );
  const activeIsSignature = useDrinkBarStore((s) => Boolean(s.activeDrink?.isSignature));
  const activeIsHousePick = useDrinkBarStore((s) => Boolean(s.activeDrink?.isHousePick));
  const vipQueue = useDrinkBarStore((s) => s.vipQueue);
  const normalQueue = useDrinkBarStore((s) => s.normalQueue);
  const vipLeaderboard = useDrinkBarStore((s) => s.vipLeaderboard);
  const guestLaneByUserKey = useDrinkBarStore((s) => s.guestLaneByUserKey);
  const guestLaneByOrderId = useDrinkBarStore((s) => s.guestLaneByOrderId);
  const celebratingByOrderId = useDrinkBarStore((s) => s.celebratingByOrderId);
  const departingGuests = useDrinkBarStore((s) => s.departingGuests);

  // Keep customer standing continuously at center counter during brewing AND intermediate showcase cups of a multi-cup order
  const hasActiveCounterCustomer =
    activeOrderId !== null &&
    !departingGuests.some((dep) => dep.order.orderId === activeOrderId);
  const activeCounterUserKey = hasActiveCounterCustomer
    ? normalizeUserId({ id: activeUserId, nickname: activeNickname })
    : null;

  const vipRankByUserKey = useMemo(() => {
    const rankMap = new Map<string, VipRank>();
    const topEntries = (vipLeaderboard ?? []).slice(0, 3);
    topEntries.forEach((entry, index) => {
      const rank = (index + 1) as VipRank;
      const key = normalizeUserId({ id: entry.userId, nickname: entry.nickname });
      rankMap.set(key, rank);
    });
    return rankMap;
  }, [vipLeaderboard]);

  const { guests, overflowChipGroups, overflowTotalCount, cupCountByUser } = useMemo(() => {
    const counterUserKeys = new Set<string>();
    if (activeCounterUserKey) {
      counterUserKeys.add(activeCounterUserKey);
    }
    for (const dep of departingGuests) {
      counterUserKeys.add(normalizeUserId(dep.order.user));
    }
    const { groups: groupedWaiting, cupCountByUser: nextCupCountByUser } = groupWaitingOrdersByUser(
      vipQueue,
      normalQueue,
      counterUserKeys,
      celebratingByOrderId
    );
    const visibleWaiting = groupedWaiting.slice(0, GAMEPLAY_LIMITS.MAX_GUEST_SLOTS);
    const overflowTotal = Math.max(0, groupedWaiting.length - visibleWaiting.length);
    const overflowChip = groupedWaiting.slice(
      GAMEPLAY_LIMITS.MAX_GUEST_SLOTS,
      GAMEPLAY_LIMITS.MAX_GUEST_SLOTS + OVERFLOW_CHIP_AVATARS
    );

    const laneRowCounts: [number, number] = [0, 0];
    const mappedGuests: (DisplayGuestSlot & { isHappy: boolean; holdingCupColor?: string })[] =
      visibleWaiting.map((group, idx) => {
        const order = group.representativeOrder;
        const fallbackLane: GuestLaneIndex = laneRowCounts[0] <= laneRowCounts[1] ? 0 : 1;
        const assigned = guestLaneByUserKey[group.userKey] ?? guestLaneByOrderId[order.orderId];
        const lane: GuestLaneIndex =
          assigned !== undefined && laneRowCounts[assigned] < MAX_PER_LANE
            ? assigned
            : fallbackLane;
        const baseRow = laneRowCounts[lane];
        laneRowCounts[lane] += 1;

        const styleIdx = hashOrderStyle(group.userKey);
        const celeb = group.celeb;

        return {
          id: order.orderId,
          userKey: group.userKey,
          nickname: order.user.nickname,
          avatarUrl: order.user.avatarUrl,
          shirtColor: GUEST_SHIRT_COLORS[styleIdx % GUEST_SHIRT_COLORS.length],
          bottomColor: GUEST_BOTTOM_COLORS[styleIdx % GUEST_BOTTOM_COLORS.length],
          isVip: group.isVip,
          hasVipBadge: group.hasVipBadge,
          hasFollowerBadge: group.hasFollowerBadge,
          isSignature: group.isSignature,
          vipRank: vipRankByUserKey.get(group.userKey),
          isHousePick: group.isHousePick,
          cupCount: group.cupCount,
          bubbleText: celeb?.text,
          bubbleKey: celeb ? `celeb_${order.orderId}` : undefined,
          styleIdx,
          lane,
          row: baseRow,
          isHeadOfQueue: idx === 0,
          isHappy: Boolean(celeb),
          holdingCupColor: celeb?.recipeColor,
        };
      });

    return {
      guests: mappedGuests,
      overflowChipGroups: overflowChip,
      overflowTotalCount: overflowTotal,
      cupCountByUser: nextCupCountByUser,
    };
  }, [
    vipQueue,
    normalQueue,
    activeCounterUserKey,
    departingGuests,
    celebratingByOrderId,
    guestLaneByUserKey,
    guestLaneByOrderId,
    vipRankByUserKey,
  ]);

  const { vipGuestBadge } = getMessages(language);

  const activeBrewingGuest = useMemo(() => {
    if (!hasActiveCounterCustomer || !activeOrderId || !activeCounterUserKey) {
      return null;
    }
    const queuedForActiveUser = cupCountByUser.get(activeCounterUserKey) ?? 0;
    const styleIdx = hashOrderStyle(activeCounterUserKey);
    return {
      id: activeOrderId,
      userKey: activeCounterUserKey,
      nickname: activeNickname,
      avatarUrl: activeAvatarUrl,
      shirtColor: GUEST_SHIRT_COLORS[styleIdx % GUEST_SHIRT_COLORS.length],
      bottomColor: GUEST_BOTTOM_COLORS[styleIdx % GUEST_BOTTOM_COLORS.length],
      isVip: activeIsVip,
      hasVipBadge: activeHasVipBadge,
      hasFollowerBadge: activeHasFollowerBadge,
      isSignature: activeIsSignature,
      vipRank: vipRankByUserKey.get(activeCounterUserKey),
      isHousePick: activeIsHousePick,
      cupCount: 1 + queuedForActiveUser,
      styleIdx,
    };
  }, [
    hasActiveCounterCustomer,
    activeOrderId,
    activeCounterUserKey,
    activeNickname,
    activeAvatarUrl,
    activeIsVip,
    activeHasVipBadge,
    activeHasFollowerBadge,
    activeIsSignature,
    activeIsHousePick,
    cupCountByUser,
    vipRankByUserKey,
  ]);

  // Bắn Tim targets: tell the canvas where every guest stands (head point, stage px) only when floor layout changes
  useLayoutEffect(() => {
    const headOffset = CUPID_TARGET_RULES.GUEST_HEAD_OFFSET_Y;
    const anchors = guests.map((guest) => {
      const coord = computeLaneFloorCoord(guest.lane, guest.row);
      return { userKey: guest.userKey, x: coord.left, y: coord.top + headOffset * coord.scale };
    });
    if (activeBrewingGuest) {
      anchors.push({
        userKey: activeBrewingGuest.userKey,
        x: CENTER_PICKUP_COORD.left,
        y: CENTER_PICKUP_COORD.top + headOffset * CENTER_PICKUP_COORD.scale,
      });
    }
    setGuestStageAnchors(anchors);
  }, [guests, activeBrewingGuest]);
  useEffect(() => () => setGuestStageAnchors([]), []);

  // Swoon of the guest the arrow just hit; re-render once it ends to drop the animation
  const cupidHit = useSyncExternalStore(subscribeGuestCupidHit, getGuestCupidHit);
  const [, refreshAfterCupidHit] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!cupidHit) return undefined;
    const timer = window.setTimeout(refreshAfterCupidHit, CUPID_TARGET_RULES.HIT_REACTION_MS);
    return () => window.clearTimeout(timer);
  }, [cupidHit]);

  // Crowd cheer reaction window: re-renders once per new gift/rank-up or dance end (ignores intermediate combo ticks)
  useEffect(() => {
    const current = Date.now();
    const giftCheerUntil = lastGiftCheerAt > 0 ? lastGiftCheerAt + GIFT_SHOW_EFFECT_RULES.CROWD_CHEER_DURATION_MS : 0;
    const nextExpiry = Math.max(giftCheerUntil, danceUntil);
    if (nextExpiry <= current) return undefined;
    setCheerNowMs(current);
    const timer = window.setTimeout(() => setCheerNowMs(Date.now()), nextExpiry - current + 25);
    return () => window.clearTimeout(timer);
  }, [lastGiftCheerId, lastGiftCheerAt, lastGiftCheerRank, danceUntil]);

  const isDanceCrowdCheering = cheerNowMs < danceUntil;
  const isGiftWindowActive = Boolean(
    lastGiftCheerAt > 0 && cheerNowMs < lastGiftCheerAt + GIFT_SHOW_EFFECT_RULES.CROWD_CHEER_DURATION_MS
  );
  const isGiftCrowdCheering = Boolean(
    isGiftWindowActive && lastGiftCheerRank >= GIFT_SHOW_EFFECT_RULES.CROWD_PARTY_MIN_RANK
  );
  const isPartyCrowdCheering = isDanceCrowdCheering || isGiftCrowdCheering;
  const donorCheerUserKey = isGiftWindowActive && lastGiftCheerUserId ? lastGiftCheerUserId : null;
  const cupidHitUserKey =
    cupidHit && Date.now() - cupidHit.at < CUPID_TARGET_RULES.HIT_REACTION_MS ? cupidHit.userKey : null;
  const resolveCupidHitAt = (userKey: string): number | undefined =>
    cupidHit && userKey === cupidHitUserKey ? cupidHit.at : undefined;

  // After every hook: React needs the same hook order on each render
  if (!hasActiveCounterCustomer && guests.length === 0 && departingGuests.length === 0) {
    return <EmptyLobbyCard language={language} ordersPaused={ordersPaused} />;
  }

  return (
    <section
      className="absolute inset-0 pointer-events-none z-30"
      aria-label="Waiting guests standing dynamically on floor"
    >
      {/* Customer currently being served at center counter: stands right in front of barista on floor mat */}
      {activeBrewingGuest && (
        <div
          key={`counter_${activeBrewingGuest.userKey}`}
          className="absolute w-[136px] transition-[left,top] duration-700 ease-out"
          style={{
            left: `${CENTER_PICKUP_COORD.left - 68}px`,
            top: `${CENTER_PICKUP_COORD.top}px`,
            zIndex: CENTER_PICKUP_COORD.zIndex,
          }}
        >
          <div className="w-full flex flex-col items-center animate-queue-enter-vertical">
            <div
              className="w-full flex flex-col items-center transition-transform duration-500 ease-in-out"
              style={{
                transform: `scale(${CENTER_PICKUP_COORD.scale})`,
                transformOrigin: 'top center',
              }}
            >
              <GuestCharacterView
                nickname={activeBrewingGuest.nickname}
                avatarUrl={activeBrewingGuest.avatarUrl}
                shirtColor={activeBrewingGuest.shirtColor}
                bottomColor={activeBrewingGuest.bottomColor}
                styleIdx={activeBrewingGuest.styleIdx}
                isVip={activeBrewingGuest.isVip}
                hasVipBadge={activeBrewingGuest.hasVipBadge}
                hasFollowerBadge={activeBrewingGuest.hasFollowerBadge}
                isSignature={activeBrewingGuest.isSignature}
                vipRank={activeBrewingGuest.vipRank}
                vipGuestLabel={vipGuestBadge}
                cupCount={activeBrewingGuest.cupCount}
                isHappy={activeBrewingGuest.userKey === donorCheerUserKey}
                isPartyCheering={isPartyCrowdCheering || activeBrewingGuest.userKey === donorCheerUserKey}
                bobClass={resolveGuestBobClass(
                  activeBrewingGuest.userKey === donorCheerUserKey,
                  isPartyCrowdCheering,
                  true
                )}
                cupidHitAt={resolveCupidHitAt(activeBrewingGuest.userKey)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Active queued customers: step orderly forward along their assigned lane without crossing Left <-> Right */}
      {guests.map((guest, idx) => {
        const coord = computeLaneFloorCoord(guest.lane, guest.row);
        const isDonorCheer = guest.userKey === donorCheerUserKey;
        const bobClass = resolveGuestBobClass(isDonorCheer, isPartyCrowdCheering, guest.isHeadOfQueue || guest.isHappy);

        return (
          <div
            key={`guest_${guest.userKey}`}
            className="absolute left-0 top-0 w-[136px] transition-transform duration-700 ease-out will-change-transform"
            style={{
              transform: `translate3d(${coord.left - 68}px, ${coord.top}px, 0)`,
              zIndex: coord.zIndex,
            }}
          >
            <div className="w-full flex flex-col items-center animate-queue-enter-vertical">
              <div
                className="w-full flex flex-col items-center transition-transform duration-500 ease-in-out"
                style={{
                  transform: `scale(${coord.scale})`,
                  transformOrigin: 'top center',
                }}
              >
                <GuestCharacterView
                  nickname={guest.nickname}
                  avatarUrl={guest.avatarUrl}
                  shirtColor={guest.shirtColor}
                  bottomColor={guest.bottomColor}
                  styleIdx={guest.styleIdx}
                  isVip={guest.isVip}
                  hasVipBadge={guest.hasVipBadge}
                  hasFollowerBadge={guest.hasFollowerBadge}
                  isSignature={guest.isSignature}
                  vipRank={guest.vipRank}
                  vipGuestLabel={vipGuestBadge}
                  isHeadOfQueue={guest.isHeadOfQueue}
                  cupCount={guest.cupCount}
                  isHappy={guest.isHappy || isDonorCheer}
                  isPartyCheering={isPartyCrowdCheering || isDonorCheer}
                  holdingCupColor={guest.holdingCupColor}
                  bobClass={bobClass}
                  bobDelaySec={idx * 0.28}
                  bubbleText={guest.bubbleText}
                  bubbleKey={guest.bubbleKey}
                  bubblePositionClass={resolveBubblePositionClass(coord.left)}
                  keepBubbleVisible={idx < 2}
                  cupidHitAt={resolveCupidHitAt(guest.userKey)}
                />
              </div>
            </div>
          </div>
        );
      })}

      {/* Departing guests: wait empty-handed while cup slides (0..680ms) -> grab cup & celebrate -> step away with cup */}
      {departingGuests.map((dep) => {
        const coord = dep.isCenterPickup
          ? CENTER_PICKUP_COORD
          : computeLaneFloorCoord(dep.lane, dep.row);
        const depUserKey = normalizeUserId(dep.order.user);
        const styleIdx = hashOrderStyle(depUserKey);
        const depQueuedRemaining = dep.isCenterPickup
          ? cupCountByUser.get(depUserKey) ?? 0
          : 0;
        const shirtColor = GUEST_SHIRT_COLORS[styleIdx % GUEST_SHIRT_COLORS.length];
        const bottomColor = GUEST_BOTTOM_COLORS[styleIdx % GUEST_BOTTOM_COLORS.length];
        const isReaching = Boolean(dep.isCenterPickup && dep.phase === 'REACHING');
        const isExiting = dep.phase === 'EXITING';
        const exitShiftX = coord.left < 360 ? -96 : 96;

        return (
          <div
            key={`depart_${dep.order.orderId}`}
            className="absolute w-[136px] transition-all duration-500 ease-out"
            style={{
              left: `${coord.left - 68}px`,
              top: `${coord.top}px`,
              zIndex: coord.zIndex + 6,
              opacity: isExiting ? 0 : 1,
              transform: isExiting
                ? `translateX(${exitShiftX}px) translateY(12px) scale(${coord.scale * 0.92})`
                : `translateX(0px) translateY(0px) scale(${coord.scale})`,
              transformOrigin: 'top center',
            }}
          >
            <div className="w-full flex flex-col items-center">
              <GuestCharacterView
                nickname={dep.order.user.nickname}
                avatarUrl={dep.order.user.avatarUrl}
                shirtColor={shirtColor}
                bottomColor={bottomColor}
                styleIdx={styleIdx}
                isVip={dep.order.isVip}
                hasVipBadge={dep.order.hasVipBadge}
                isSignature={dep.order.isSignature}
                vipRank={vipRankByUserKey.get(normalizeUserId(dep.order.user))}
                vipGuestLabel={vipGuestBadge}
                cupCount={dep.deliveredCupsCount ?? (1 + depQueuedRemaining)}
                isHappy={!isReaching}
                isReaching={isReaching}
                holdingCupColor={isReaching ? undefined : dep.recipeColor}
                bobClass={isReaching ? 'animate-guest-eager' : 'animate-guest-sip-happy'}
                bubbleText={!isReaching ? dep.bubbleText : undefined}
                bubblePositionClass={
                  dep.isCenterPickup ? 'top-[6px] -right-[78px]' : resolveBubblePositionClass(coord.left)
                }
                keepBubbleVisible
              />
            </div>
          </div>
        );
      })}

      {/* Viewers beyond the standing slots: compact chip between the lanes (above the chat zone) */}
      {overflowTotalCount > 0 && (
        <OverflowGuestsChip shownGroups={overflowChipGroups} totalCount={overflowTotalCount} />
      )}

      {/* Compact 1-line order syntax reminder at the bottom edge of the waiting lobby */}
      {!ordersPaused && <CompactQueuedSyntaxReminder language={language} />}
    </section>
  );
};
