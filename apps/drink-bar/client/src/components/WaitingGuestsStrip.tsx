import React, { useEffect, useLayoutEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import { GIFT_SHOW_EFFECT_RULES } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { normalizeUserId } from '@shared/queue';
import type { GuestLaneIndex } from '../store/drinkBarStore';
import { useDrinkBarStore } from '../store/drinkBarStore';
import { pickBalancedGuestLane } from '../store/guestLanes';
import {
  CUPID_TARGET_RULES,
  getGuestCupidHit,
  setGuestStageAnchors,
  subscribeGuestCupidHit,
} from '../engine/cupidTargets';
import { GuestCharacterView } from './waitingGuests/GuestCharacterView';
import {
  LOBBY_SLOTS_PER_ROW,
  resolveVisibleLobbyCapacity,
  useStageLogicalHeight,
} from '../core/stageViewport';
import {
  CENTER_PICKUP_COORD,
  computeLaneFloorCoord,
  GUEST_BOTTOM_COLORS,
  GUEST_SHIRT_COLORS,
  hashOrderStyle,
  resolveExtendedOverflowTopY,
  resolveExtendedSyntaxBarTopY,
  type DisplayGuestSlot,
} from './waitingGuests/guestTierSpecs';
import {
  CompactQueuedSyntaxReminder,
  EmptyLobbyCard,
  groupWaitingOrdersByUser,
  OverflowGuestsChip,
  resolveGuestBobClass,
} from './waitingGuests/LobbyEmptyAndOverflow';

import { OVERFLOW_CHIP_AVATARS, resolveBubblePositionClass, type VipRank } from './waitingGuests/guestTierSpecs';
export const WaitingGuestsStrip: React.FC = () => {
  const stageLogicalHeight = useStageLogicalHeight();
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

  const { maxPerLane, centerSlots, totalSlots } = resolveVisibleLobbyCapacity(stageLogicalHeight);

  const { guests, overflowChipGroups, overflowTotalCount, cupCountByUser, maxVisibleRowIndex } = useMemo(() => {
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
    const visibleWaiting = groupedWaiting.slice(0, totalSlots);
    const overflowTotal = Math.max(0, groupedWaiting.length - visibleWaiting.length);
    const overflowChip = groupedWaiting.slice(
      totalSlots,
      totalSlots + OVERFLOW_CHIP_AVATARS
    );

    const laneCaps: readonly [number, number, number] = [maxPerLane, maxPerLane, centerSlots];
    const laneRowCounts: [number, number, number] = [0, 0, 0];
    const mappedGuests: (DisplayGuestSlot & { isHappy: boolean; holdingCupColor?: string })[] =
      visibleWaiting.map((group, idx) => {
        const order = group.representativeOrder;
        const assigned = guestLaneByUserKey[group.userKey] ?? guestLaneByOrderId[order.orderId];
        const lane: GuestLaneIndex =
          assigned !== undefined && laneRowCounts[assigned] < laneCaps[assigned]
            ? assigned
            : pickBalancedGuestLane(laneRowCounts, laneCaps);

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

    const maxSideSlot = Math.max(laneRowCounts[0], laneRowCounts[1]) - 1;
    const maxSideRow = maxSideSlot >= 0 ? Math.floor(maxSideSlot / LOBBY_SLOTS_PER_ROW) : 0;
    const maxCenterRow = laneRowCounts[2] > 0 ? 2 + (laneRowCounts[2] - 1) * 2 : 0;
    const computedMaxRow = Math.max(maxSideRow, maxCenterRow);

    return {
      guests: mappedGuests,
      overflowChipGroups: overflowChip,
      overflowTotalCount: overflowTotal,
      cupCountByUser: nextCupCountByUser,
      maxVisibleRowIndex: computedMaxRow,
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
    maxPerLane,
    centerSlots,
    totalSlots,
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
      const coord = computeLaneFloorCoord(guest.lane, guest.row, stageLogicalHeight);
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
  }, [guests, activeBrewingGuest, stageLogicalHeight]);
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
    return (
      <EmptyLobbyCard
        language={language}
        ordersPaused={ordersPaused}
        stageLogicalHeight={stageLogicalHeight}
      />
    );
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
        const coord = computeLaneFloorCoord(guest.lane, guest.row, stageLogicalHeight);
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
          : computeLaneFloorCoord(dep.lane, dep.row, stageLogicalHeight);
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
        <OverflowGuestsChip
          shownGroups={overflowChipGroups}
          totalCount={overflowTotalCount}
          topY={resolveExtendedOverflowTopY(stageLogicalHeight, maxVisibleRowIndex)}
        />
      )}

      {/* Compact 1-line order syntax reminder at the bottom edge of the waiting lobby */}
      {!ordersPaused && (
        <CompactQueuedSyntaxReminder
          language={language}
          topY={resolveExtendedSyntaxBarTopY(stageLogicalHeight)}
        />
      )}
    </section>
  );
};
