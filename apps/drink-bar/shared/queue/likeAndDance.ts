import {
  CHAT_DANCE_TRIGGER,
  GAMEPLAY_LIMITS,
  GIFT_DANCE_REPEAT_MAX_MS,
  GIFT_SPECTACLE_LADDER,
  LIKE_CYCLE_MAX,
  LIKE_DANCE_RANDOM_POOLS,
  LIKE_MILESTONES,
  type LikeDanceWeightSpec,
  type LikeMilestoneSpec,
} from '../config';
import {
  formatChatKeywordDanceSpeech,
  formatFatigueSpeechBubble,
  formatHeartRechargeSpeechBubble,
  formatLikeMilestoneDanceSpeech,
  formatShortThanks,
  formatTurboActivatedSpeechBubble,
} from '../i18n';
import { DEFAULT_DRINK_BAR_THEME_ID, type DrinkBarThemeId } from '../themes';
import { mergeUniqueToppings, pickNextMissingTopping } from '../toppings';
import type {
  BartenderMood,
  DanceStyle,
  DrinkBarLiveState,
  DrinkOrder,
  GiftBurst,
  GiftSpectacle,
  GiftSpectacleKind,
  GiftTier,
  PendingDanceItem,
  RecipeId,
  ToppingId,
  ViewerProfile,
} from '../types';
import { openRecruitmentWindow, pickNextRushBanterKind, type UserChatSpamRecord } from './spamTracker';
import {
  createOrderId,
  getDanceDurationMs,
  resolveDanceStyleForTier,
  resolveTierForDanceStyle,
  type PendingDancePlan,
  type QueueStepSideEffects,
  type QueueTransitionResult,
} from './types';

import { isBobaExcludedRecipe } from './stateMutations';
/** A gift dance (playing, pre-activating on TTS speech, or queued) always wins over a like-milestone dance. */
export function isGiftDancePreActivating(state: DrinkBarLiveState, now: number): boolean {
  return typeof state.pendingDanceSpeechUntil === 'number' && now < state.pendingDanceSpeechUntil;
}

export function isGiftDanceRunning(state: DrinkBarLiveState, now: number): boolean {
  return (
    (now < state.danceUntil && state.danceStartedAt > 0 && state.danceSource !== 'like') ||
    isGiftDancePreActivating(state, now)
  );
}

export function isGiftDanceBusy(state: DrinkBarLiveState, now: number): boolean {
  return isGiftDanceRunning(state, now) || (state.pendingDances?.length ?? 0) > 0;
}

/** True when the chat names a CHAT_DANCE_TRIGGER keyword as whole word(s) (text already lowercase, no accents). */
function matchesChatDanceKeyword(normalizedText: string): boolean {
  const padded = ` ${normalizedText.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return CHAT_DANCE_TRIGGER.KEYWORDS.some((keyword) => padded.includes(` ${keyword} `));
}

/**
 * Free chat keyword (CHAT_DANCE_TRIGGER) -> a short room dance started like a like milestone: no gift, no
 * donor spotlight, and a gift dance still takes over. Ignored while any dance plays or waits, within the global
 * cooldown after the last dance ended, and within the viewer's own cooldown. Returns null when nothing starts.
 */
export function tryStartChatKeywordDance(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  normalizedText: string,
  spamRecord: UserChatSpamRecord,
  now: number
): DrinkBarLiveState | null {
  const rules = CHAT_DANCE_TRIGGER;
  if (!matchesChatDanceKeyword(normalizedText)) return null;
  if (now < state.danceUntil + rules.GLOBAL_COOLDOWN_MS || isGiftDanceBusy(state, now)) return null;
  if (spamRecord.lastChatDanceAt > 0 && now - spamRecord.lastChatDanceAt < rules.USER_COOLDOWN_MS) return null;
  spamRecord.lastChatDanceAt = now;
  const style = rules.STYLE;
  const danceUntil = now + getDanceDurationMs(style);
  return {
    ...state,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: {
      text: formatChatKeywordDanceSpeech(user.nickname, style, state.config.language, GAMEPLAY_LIMITS.SPEECH_MAX_CHARS),
      expiresAt: danceUntil,
    },
    waveUntil: danceUntil,
    danceUntil,
    danceStartedAt: now,
    danceTier: resolveTierForDanceStyle(style),
    danceStyle: style,
    danceSource: 'like',
    danceDonorUserId: null,
    lastEventAt: now,
  };
}

/** Turbo Brew Mode: the 100-heart milestone (and the admin turbo test button). */
export function activateTurboOnState(state: DrinkBarLiveState, now: number): DrinkBarLiveState {
  const isDancing = now < state.danceUntil;
  let nextMood: BartenderMood = state.activeDrink ? 'BREWING' : 'CHEERING';
  if (isDancing) {
    nextMood = 'TIKTOK_DANCE';
  }
  return syncDancePauseTimers(
    {
      ...state,
      turboUntil: now + GAMEPLAY_LIMITS.TURBO_BREW_DURATION_MS,
      speedBoostUntil: now + GAMEPLAY_LIMITS.TURBO_BREW_DURATION_MS,
      tiredUntil: 0,
      bartenderMood: nextMood,
      // A running dance keeps its own banner text
      bartenderSpeech: isDancing
        ? state.bartenderSpeech
        : {
            text: formatTurboActivatedSpeechBubble(state.config.language),
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
      lastEventAt: now,
    },
    now
  );
}

/**
 * Picks a random dance style from a weighted probability pool.
 */
function pickWeightedLikeDanceStyle(
  pool: readonly LikeDanceWeightSpec[],
  fallbackStyle: DanceStyle
): DanceStyle {
  let totalWeight = 0;
  for (const item of pool) {
    totalWeight += Math.max(0, item.weight);
  }
  if (totalWeight <= 0) return fallbackStyle;

  let cursor = Math.random() * totalWeight;
  for (const item of pool) {
    const w = Math.max(0, item.weight);
    if (cursor < w) return item.style;
    cursor -= w;
  }
  return pool[pool.length - 1]?.style ?? fallbackStyle;
}

/**
 * Picks the dance style & bilingual speech for a 500 / 1,000 like milestone across all active dances.
 */
function resolveLikeMilestoneDance(
  state: DrinkBarLiveState,
  milestone: LikeMilestoneSpec
): { style: DanceStyle; speechText: string } {
  const poolKey = milestone.kind === 'LIKE_DANCE_2' ? 'LIKE_DANCE_2' : 'LIKE_DANCE_1';
  const fallbackStyle = milestone.danceStyle ?? 'heart_sway';
  const style = pickWeightedLikeDanceStyle(LIKE_DANCE_RANDOM_POOLS[poolKey], fallbackStyle);
  const speechText = formatLikeMilestoneDanceSpeech(
    milestone.threshold,
    style,
    state.config.language
  );
  return { style, speechText };
}

/** Short thank-you dance for a like milestone: no donor name, no spotlight, brewing resumes when it ends. */
function startLikeDanceOnState(
  state: DrinkBarLiveState,
  milestone: LikeMilestoneSpec,
  now: number
): DrinkBarLiveState {
  const { style, speechText } = resolveLikeMilestoneDance(state, milestone);
  const danceUntil = now + getDanceDurationMs(style);
  return {
    ...state,
    bartenderMood: 'TIKTOK_DANCE',
    bartenderSpeech: { text: speechText, expiresAt: danceUntil },
    waveUntil: danceUntil,
    danceUntil,
    danceStartedAt: now,
    danceTier: resolveTierForDanceStyle(style),
    danceStyle: style,
    danceSource: 'like',
    danceDonorUserId: null,
    lastEventAt: now,
  };
}

/**
 * Like cycle 0 → LIKE_CYCLE_MAX: each milestone in LIKE_MILESTONES fires once when the counter crosses it
 * (100 = Turbo Brew, 500 = Nhảy 1 mini, 1000 = Nhảy 2 party). Reaching the cycle max wraps the counter
 * and keeps the remainder (1020 → 20).
 */
export function applyLikesToState(
  state: DrinkBarLiveState,
  likeCount: number,
  now: number
): QueueTransitionResult {
  if (likeCount <= 0) {
    return { state, effects: {} };
  }

  const prevProgress = state.heartGoalProgress ?? 0;
  const rawProgress = prevProgress + likeCount;
  const nextProgress = rawProgress >= LIKE_CYCLE_MAX ? rawProgress % LIKE_CYCLE_MAX : rawProgress;

  let reachedTurbo = false;
  let reachedDance: LikeMilestoneSpec | null = null;
  for (const milestone of LIKE_MILESTONES) {
    if (prevProgress < milestone.threshold && rawProgress >= milestone.threshold) {
      if (milestone.kind === 'SPEED_BOOST') {
        reachedTurbo = true;
      } else {
        // Several milestones in one batch: the biggest dance wins
        reachedDance = milestone;
      }
    }
  }

  if (reachedTurbo || reachedDance) {
    let nextState: DrinkBarLiveState = { ...state, heartGoalProgress: nextProgress };
    if (reachedTurbo) {
      nextState = activateTurboOnState(nextState, now);
    }
    // Gift dances keep absolute priority: a like dance is skipped while one plays or waits in line
    const startsDance = reachedDance !== null && !isGiftDanceBusy(nextState, now);
    if (startsDance && reachedDance) {
      nextState = startLikeDanceOnState(nextState, reachedDance, now);
    }
    return {
      state: nextState,
      effects: {
        burstKind: 'like',
        sfxToPlay: startsDance ? 'dance_jingle' : 'signature',
        ...(reachedTurbo ? { ttsHint: { kind: 'turbo' as const, nickname: '' } } : {}),
      },
    };
  }

  const isTired = now < (state.tiredUntil ?? 0);
  if (isTired) {
    const isDancing = now < state.danceUntil;
    let nextMood: BartenderMood = state.activeDrink ? 'BREWING' : 'HAPPY';
    if (isDancing) {
      nextMood = 'TIKTOK_DANCE';
    }
    return {
      state: {
        ...state,
        heartGoalProgress: nextProgress,
        tiredUntil: 0,
        bartenderMood: nextMood,
        bartenderSpeech: {
          text: formatHeartRechargeSpeechBubble(state.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        lastEventAt: now,
      },
      effects: {
        burstKind: 'like',
        sfxToPlay: 'chime',
        ttsHint: {
          kind: 'like',
          nickname: '',
        },
      },
    };
  }

  return {
    state: {
      ...state,
      heartGoalProgress: nextProgress,
      lastEventAt: now,
    },
    effects: {},
  };
}

export function isHonoraryOwnerActive(state: DrinkBarLiveState, now: number): boolean {
  return Boolean(state.honoraryOwner && now < state.honoraryOwner.until);
}

export function isRoomFreeToppingActive(
  state: Pick<DrinkBarLiveState, 'freeToppingTreat'>,
  now: number
): boolean {
  return Boolean(state.freeToppingTreat && now < state.freeToppingTreat.until);
}

export function resolveEffectiveThemeId(
  state: Pick<DrinkBarLiveState, 'config' | 'themeTreat'>,
  now: number
): DrinkBarThemeId {
  if (state.themeTreat && now < state.themeTreat.until) {
    return state.themeTreat.themeId;
  }
  return state.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID;
}

export function isUserActiveHonoraryOwner(state: DrinkBarLiveState, userId: string, now: number): boolean {
  return Boolean(isHonoraryOwnerActive(state, now) && state.honoraryOwner?.userId === userId);
}

export function addFreeOwnerTopping(
  toppings: readonly ToppingId[],
  recipeId: RecipeId,
  isHot?: boolean
): ToppingId[] {
  if (isHot || toppings.length >= GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP) {
    return [...toppings];
  }
  const candidate = pickNextMissingTopping(toppings, undefined, recipeId);
  if (candidate === 'boba_pearls' && isBobaExcludedRecipe(recipeId)) {
    return [...toppings];
  }
  return mergeUniqueToppings(toppings, [candidate]).slice(0, GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP);
}

export function applyHonoraryOwnerOrderPerks(
  orders: readonly DrinkOrder[],
  state: DrinkBarLiveState,
  userId: string,
  now: number
): { orders: DrinkOrder[]; isOwnerOrder: boolean } {
  const isOwnerActive = isHonoraryOwnerActive(state, now);
  const isOwnerOrder = isUserActiveHonoraryOwner(state, userId, now);
  if (!isOwnerActive) {
    return { orders: [...orders], isOwnerOrder: false };
  }
  const treated = orders.map((order) => {
    const nextToppings = addFreeOwnerTopping(order.toppings, order.recipeId, order.isHot);
    if (!isOwnerOrder) {
      return nextToppings.length === order.toppings.length ? order : { ...order, toppings: nextToppings };
    }
    return {
      ...order,
      toppings: nextToppings,
      isVip: true,
      hasVipBadge: true,
      isGlowUpgraded: true,
      isSignature: true,
    };
  });
  return { orders: treated, isOwnerOrder };
}

export function resolveSpectacleRank(coins: number): number {
  let rank = 0;
  for (let i = 0; i < GIFT_SPECTACLE_LADDER.length; i += 1) {
    if (coins >= GIFT_SPECTACLE_LADDER[i].minCoins) rank = i + 1;
  }
  return rank;
}

export function resolveSpectacleKindRank(kind: GiftSpectacleKind): number {
  return GIFT_SPECTACLE_LADDER.findIndex((spec) => spec.kind === kind) + 1;
}

/** Newest combo of this viewer and gift. */
export function findLatestGiftBurst(
  bursts: readonly GiftBurst[] | undefined,
  userId: string,
  giftName: string
): GiftBurst | undefined {
  if (!bursts) return undefined;
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    if (bursts[i].userId === userId && bursts[i].giftName === giftName) return bursts[i];
  }
  return undefined;
}

export function isDanceBlockingCountdown(state: DrinkBarLiveState, now: number): boolean {
  if (now < state.danceUntil) return true;
  if (isGiftDancePreActivating(state, now)) return true;
  return (state.pendingDances?.length ?? 0) > 0;
}

export function resolveSpectacleRemainingMs(spectacle: GiftSpectacle, now: number): number {
  if (spectacle.pausedRemainingMs !== undefined) {
    return Math.max(0, spectacle.pausedRemainingMs);
  }
  return Math.max(0, spectacle.until - now);
}

function buildUnpausedSpectacle(spectacle: GiftSpectacle, until: number): GiftSpectacle {
  const { pausedRemainingMs: _paused, ...rest } = spectacle;
  return { ...rest, until };
}

/**
 * Freezes gift spectacle and turbo countdowns while the barista is dancing (or speaking her
 * pre-dance thank-you), and resumes their `until` timestamps cleanly once brewing resumes.
 */
export function syncDancePauseTimers(state: DrinkBarLiveState, now: number): DrinkBarLiveState {
  const isBlocked = isDanceBlockingCountdown(state, now);
  const spectacle = state.giftSpectacle ?? null;

  if (isBlocked) {
    let nextSpectacle = spectacle;
    if (spectacle && spectacle.pausedRemainingMs === undefined && spectacle.until > now) {
      nextSpectacle = { ...spectacle, pausedRemainingMs: spectacle.until - now };
    }
    const hasUnpausedTurbo =
      (state.turboUntil ?? 0) > now && state.turboPausedRemainingMs === undefined;
    if (nextSpectacle === spectacle && !hasUnpausedTurbo) return state;
    return {
      ...state,
      ...(nextSpectacle !== spectacle ? { giftSpectacle: nextSpectacle } : {}),
      ...(hasUnpausedTurbo
        ? { turboPausedRemainingMs: (state.turboUntil ?? 0) - now }
        : {}),
    };
  }

  const hasPausedSpectacle = Boolean(spectacle && spectacle.pausedRemainingMs !== undefined);
  const hasPausedTurbo = state.turboPausedRemainingMs !== undefined;
  if (!hasPausedSpectacle && !hasPausedTurbo) return state;

  let nextSpectacle = spectacle;
  let minResumedTurboUntil = 0;
  if (spectacle && spectacle.pausedRemainingMs !== undefined) {
    const remainingMs = Math.max(0, spectacle.pausedRemainingMs);
    const resumedUntil = now + remainingMs;
    nextSpectacle = buildUnpausedSpectacle(spectacle, resumedUntil);
    minResumedTurboUntil = resumedUntil;
  }
  if (state.turboPausedRemainingMs !== undefined) {
    minResumedTurboUntil = Math.max(
      minResumedTurboUntil,
      now + Math.max(0, state.turboPausedRemainingMs)
    );
  }
  return {
    ...state,
    ...(hasPausedSpectacle ? { giftSpectacle: nextSpectacle } : {}),
    turboUntil: Math.max(state.turboUntil ?? 0, minResumedTurboUntil),
    turboPausedRemainingMs: undefined,
  };
}


export function triggerManualTurboBoost(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  return {
    state: activateTurboOnState(state, now),
    effects: {
      burstKind: 'like',
      sfxToPlay: 'signature',
      ttsHint: { kind: 'turbo', nickname: '' },
    },
  };
}

export function triggerManualRushFatigue(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  const tiredUntil = now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS;
  const rushAction = pickNextRushBanterKind();
  openRecruitmentWindow(now);
  return {
    state: {
      ...state,
      tiredUntil,
      rushAction,
      waveUntil: 0,
      danceUntil: 0,
      pendingDanceSpeechUntil: 0,
      pendingDances: [],
      bartenderMood: 'TIRED',
      bartenderSpeech: {
        text: formatFatigueSpeechBubble(state.config.language, rushAction),
        expiresAt: tiredUntil,
      },
      lastEventAt: now,
    },
    effects: {
      ttsHint: {
        kind: 'fatigue',
        nickname: '',
        rushAction,
      },
    },
  };
}

/**
 * Admin / test-mode dance. `tempoScale` > 1 (test preview) shortens the dance by the same factor the
 * sound engine speeds its music up (see `setNextDanceTestTempo`), so the routine still ends on its last bar.
 */
export function triggerManualTikTokDance(
  state: DrinkBarLiveState,
  tier: GiftTier = 'MEDIUM',
  now: number,
  requestedStyle?: DanceStyle,
  tempoScale = 1
): QueueTransitionResult {
  const effectiveTier = requestedStyle ? resolveTierForDanceStyle(requestedStyle) : tier;
  const effectiveStyle = requestedStyle ?? resolveDanceStyleForTier(effectiveTier);
  const danceDurationMs = Math.round(getDanceDurationMs(effectiveStyle) / tempoScale);
  const thanksText = formatShortThanks(
    'TikTok Dance',
    state.config.language,
    GAMEPLAY_LIMITS.SPEECH_MAX_CHARS
  );
  const burstKind = effectiveTier === 'LARGE' || effectiveTier === 'SUPER' ? 'signature' : 'topping';
  const wasAlreadyDancing = isGiftDanceRunning(state, now);

  if (wasAlreadyDancing) {
    const pendingItem: PendingDanceItem = {
      id: createOrderId('dance'),
      nickname: '',
      tier: effectiveTier,
      style: effectiveStyle,
      durationMs: danceDurationMs,
      thanksText,
      isManual: true,
      createdAt: now,
    };
    return {
      state: {
        ...state,
        pendingDances: [...(state.pendingDances ?? []), pendingItem],
        lastEventAt: now,
      },
      effects: {
        burstKind,
        prewarmDonate: {
          nickname: '',
          danceStyle: effectiveStyle,
          isManual: true,
        },
      },
    };
  }

  const result = buildPendingDancePreActivation(
    state,
    effectiveStyle,
    effectiveTier,
    danceDurationMs,
    thanksText,
    burstKind,
    {
      kind: 'donate',
      nickname: '',
      danceStyle: effectiveStyle,
      tier: effectiveTier,
      isManual: true,
    },
    now
  );
  return { state: syncDancePauseTimers(result.state, now), effects: result.effects };
}

/**
 * Holds the barista in a waving thank-you speech state while TTS speaks; once speech ends,
 * `activatePendingDanceOnState` switches into `TIKTOK_DANCE` and starts the dance music track.
 */
export function buildPendingDancePreActivation(
  state: DrinkBarLiveState,
  style: DanceStyle,
  tier: GiftTier,
  durationMs: number,
  thanksText: string,
  burstKind: NonNullable<QueueStepSideEffects['burstKind']>,
  ttsHint: NonNullable<QueueStepSideEffects['ttsHint']>,
  now: number,
  donorUserId?: string,
  donorNickname?: string,
  donorAvatarUrl?: string
): QueueTransitionResult {
  const speechHoldUntil = now + GAMEPLAY_LIMITS.TTS_WATCHDOG_MS;
  return {
    state: {
      ...state,
      bartenderMood: 'CHEERING',
      bartenderSpeech: {
        text: thanksText,
        expiresAt: speechHoldUntil,
        isDonate: true,
        ...(donorNickname ? { donorNickname } : {}),
        ...(donorAvatarUrl ? { donorAvatarUrl } : {}),
      },
      waveUntil: speechHoldUntil,
      danceUntil: 0,
      pendingDanceSpeechUntil: speechHoldUntil,
      danceTier: tier,
      danceStyle: style,
      danceDonorUserId: donorUserId ?? null,
      lastEventAt: now,
    },
    effects: {
      burstKind,
      pendingDance: {
        style,
        tier,
        durationMs,
        thanksText,
        donorUserId,
        ...(donorNickname ? { donorNickname } : {}),
        ...(donorAvatarUrl ? { donorAvatarUrl } : {}),
      },
      ttsHint,
    },
  };
}

export function activatePendingDanceOnState(
  state: DrinkBarLiveState,
  plan: PendingDancePlan,
  now: number
): QueueTransitionResult {
  // A big gift's dance may be two routines (resolveGiftDanceDurationMs); one routine is already capped
  const cappedDurationMs = Math.min(GIFT_DANCE_REPEAT_MAX_MS, plan.durationMs);
  const danceUntil = now + cappedDurationMs;
  return {
    state: {
      ...state,
      bartenderMood: 'TIKTOK_DANCE',
      bartenderSpeech: {
        text: plan.thanksText,
        expiresAt: danceUntil,
        isDonate: true,
        ...(plan.donorNickname ? { donorNickname: plan.donorNickname } : {}),
        ...(plan.donorAvatarUrl ? { donorAvatarUrl: plan.donorAvatarUrl } : {}),
      },
      waveUntil: danceUntil,
      danceUntil,
      pendingDanceSpeechUntil: 0,
      danceStartedAt: now,
      danceTier: plan.tier,
      danceStyle: plan.style,
      danceSource: 'gift',
      danceDonorUserId: plan.donorUserId ?? null,
      lastEventAt: now,
    },
    effects: {
      sfxToPlay: 'dance_jingle',
      burstKind: plan.tier === 'LARGE' || plan.tier === 'SUPER' ? 'signature' : 'topping',
    },
  };
}
