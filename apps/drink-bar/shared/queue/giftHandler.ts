import { findDanceStyleForGift } from '../danceCatalog';
import { isPricedGiftMatch } from '../giftMatch';
import { resolveGiftCheerDurationMs, resolveGiftRewardRung } from '../giftStingers';
import {
  GAMEPLAY_LIMITS,
  GIFT_COMBO_REWARD_MIN_UNIT_COINS,
  GIFT_COMBO_RULES,
  GIFT_DANCE_REPEAT_MAX_MS,
  GIFT_SPECTACLE_LADDER,
  GIFT_SPECTACLE_RULES,
  HONORARY_OWNER_RULES,
  resolveHonoraryOwnerTier,
  SHOP_TREAT_RULES,
} from '../config';
import { formatShortThanks } from '../i18n';
import { pickAvailableRecipeId, resupplyLowestOnGift } from '../inventory';
import { pickRandomRecipeId } from '../recipes';
import { type DrinkBarThemeId } from '../themes';
import { mergeUniqueToppings, pickNextMissingTopping, resolveGiftTier } from '../toppings';
import type {
  ActiveDrink,
  DrinkBarLiveState,
  DrinkOrder,
  GiftBurst,
  GiftSpectacle,
  GiftSpectacleKind,
  GiftTier,
  DanceStyle,
  PendingDanceItem,
  ViewerProfile,
  VipLeaderEntry,
} from '../types';
import {
  promoteNextFromQueue,
  recordVipUserInMap,
  resolveOrderSpecialName,
  unlockUserToppingsInState,
  updateVipLeaderboard,
} from './helpers';
import {
  addFreeOwnerTopping,
  buildPendingDancePreActivation,
  findLatestGiftBurst,
  isGiftDanceRunning,
  resolveSpectacleKindRank,
  resolveSpectacleRank,
  resolveSpectacleRemainingMs,
  syncDancePauseTimers,
} from './likeAndDance';
import { resolveActiveDrinkToppings, resolveOrderToppingsForTier } from './stateMutations';
import {
  createOrderId,
  getDanceDurationMs,
  normalizeUserId,
  TIER_RANK,
  type GiftComboInfo,
  type QueueStepSideEffects,
  type QueueTransitionResult,
  type QueueTtsHint,
} from './types';

import { grantLockedToppingsToUser } from './helpers';
import { isDanceBlockingCountdown, resolveEffectiveThemeId } from './likeAndDance';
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

export function insertVipOrdersByTier(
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
export function resolveGiftComboSummaryHint(burst: GiftBurst): QueueTtsHint | null {
  if (burst.count < GIFT_COMBO_RULES.SUMMARY_MIN_COUNT) return null;
  return { kind: 'gift_combo', nickname: burst.nickname, giftName: burst.giftName, giftCount: burst.count };
}

/** Big-gift show rank (1-based) reached by `coins`; 0 when below the first rung. */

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
  const rank = resolveGiftSpectacleRank(burst);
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
  // Matched per gift: a combo of Peach is still Peach at its unit price
  const unitCoins = resolveGiftUnitCoins(burst);
  const isFreeToppingGift = isPricedGiftMatch(SHOP_TREAT_RULES.FREE_TOPPING_GIFT, burst.giftName, unitCoins);
  const isThemeSwitchGift = isPricedGiftMatch(SHOP_TREAT_RULES.THEME_SWITCH_GIFT, burst.giftName, unitCoins);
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
  const unitCoins = resolveGiftUnitCoins(burst);
  return unitCoins < GIFT_COMBO_REWARD_MIN_UNIT_COINS ? unitCoins : burst.coins;
}

/** Price of one gift of a combo. */
function resolveGiftUnitCoins(burst: GiftBurst): number {
  return burst.count > 0 ? burst.coins / burst.count : burst.coins;
}

/** True when the combo's gift is one of the owner board gifts, at exactly its price. */
function isOwnerBoardGift(burst: GiftBurst): boolean {
  const unitCoins = resolveGiftUnitCoins(burst);
  return HONORARY_OWNER_RULES.OWNER_GIFTS.some((gift) => isPricedGiftMatch(gift, burst.giftName, unitCoins));
}

/**
 * Show rank of a combo. Shows that put the donor on the shop sign (Honorary Owner and above) need an owner board
 * gift; any other gift stops at the highest show below them (Shop Party).
 */
function resolveGiftSpectacleRank(burst: GiftBurst): number {
  const rank = resolveSpectacleRank(resolveGiftRewardCoins(burst));
  if (rank === 0 || !GIFT_SPECTACLE_LADDER[rank - 1].honoraryOwnerMs || isOwnerBoardGift(burst)) return rank;
  let cappedRank = rank;
  while (cappedRank > 0 && GIFT_SPECTACLE_LADDER[cappedRank - 1].honoraryOwnerMs) cappedRank -= 1;
  return cappedRank;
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
  // Only a gift on the dance board, at exactly its board price, starts its own dance. Any other gift (another gift,
  // or the right gift at another price) gets no dance, only a thank-you.
  const nextStyle = findDanceStyleForGift(giftName, coins, combo?.repeatCount);
  const burstKind = tier === 'LARGE' || tier === 'SUPER' ? 'signature' : 'topping';
  const wasAlreadyDancing = isGiftDanceRunning(state, now);

  // No dance for this gift, or a gift storm (the waiting dances are capped): a frog cheer and a spoken thank-you
  if (
    nextStyle === null ||
    (wasAlreadyDancing && (state.pendingDances?.length ?? 0) >= GIFT_COMBO_RULES.MAX_PENDING_DANCES)
  ) {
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

  const danceDurationMs = resolveGiftDanceDurationMs(nextStyle, coins);
  const thanksText = formatShortThanks(
    normalizedUser.nickname,
    state.config.language,
    GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
  );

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
