import React from 'react';
import { Heart, Sparkles } from 'lucide-react';
import { STAGE_METRICS } from '@shared/config';
import { getCategorySlideTitle, getMessages } from '@shared/i18n';
import { normalizeUserId } from '@shared/queue';
import {
  DRINK_CATEGORY_MAP,
  getRecipeLabel,
  getSuggestedRecipeIdsForCategory,
} from '@shared/recipes';
import { getDrinkBarTheme } from '@shared/themes';
import type { DrinkOrder, Language } from '@shared/types';
import { MiniDrinkSvg } from '../MiniDrinkSvg';
import { selectActiveThemeId, useDrinkBarStore, type CelebratingGuestState } from '../../store/drinkBarStore';
import { AvatarPortraitImg } from './GuestCharacterView';
import {
  LOBBY_SAMPLE_DRINKS,
  OVERFLOW_CHIP_TOP_Y,
  resolveEmptyLobbyBoxHeight,
} from './guestTierSpecs';

import { GUEST_SHIRT_COLORS, OUTLINE_COLOR, hashOrderStyle } from './guestTierSpecs';
export interface GroupedWaitingOrder {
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

export interface WaitingLobbySnapshot {
  groups: GroupedWaitingOrder[];
  cupCountByUser: Map<string, number>;
}

export function groupWaitingOrdersByUser(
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

export function resolveGuestRingColor(isSignature: boolean, isVip: boolean): string {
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
export const EmptyLobbyCard: React.FC<{
  language: Language;
  ordersPaused: boolean;
  stageLogicalHeight?: number;
}> = ({
  language,
  ordersPaused,
  stageLogicalHeight = STAGE_METRICS.HEIGHT,
}) => {
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const activeMenuCategory = useDrinkBarStore((s) => s.activeMenuCategory);
  const theme = getDrinkBarTheme(themeId);
  const msg = getMessages(language);

  const suggestedIds = getSuggestedRecipeIdsForCategory(activeMenuCategory);
  const activeCategoryMeta = DRINK_CATEGORY_MAP[activeMenuCategory];
  const categoryBadgeLabel = getCategorySlideTitle(activeCategoryMeta, language);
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
        height: resolveEmptyLobbyBoxHeight(stageLogicalHeight),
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
export const CompactQueuedSyntaxReminder: React.FC<{
  language: Language;
  topY?: number;
}> = React.memo(({ language, topY = QUEUED_SYNTAX_BAR_TOP_Y }) => {
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const theme = getDrinkBarTheme(themeId);
  const msg = getMessages(language);

  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 z-30 pointer-events-none"
      style={{ top: topY }}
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
export const OverflowGuestsChip: React.FC<{
  shownGroups: readonly GroupedWaitingOrder[];
  totalCount: number;
  topY?: number;
}> = React.memo(({ shownGroups, totalCount, topY = OVERFLOW_CHIP_TOP_Y }) => {
  return (
    <div
      className="absolute z-30 -translate-x-1/2 flex items-center rounded-full border-[2px] border-[#3B2820] bg-[#FFFDF9] pl-1 pr-2 py-[2px] shadow-[0_2px_0_#3B2820]"
      style={{ left: STAGE_METRICS.WIDTH * 0.5, top: topY }}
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

export function resolveGuestBobClass(
  isDonorCheer: boolean,
  isPartyCheer: boolean,
  isEager: boolean
): string {
  if (isDonorCheer) return 'animate-guest-cheer-jump';
  if (isPartyCheer) return 'animate-guest-crowd-cheer';
  if (isEager) return 'animate-guest-eager';
  return 'animate-guest-bob';
}
