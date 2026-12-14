import {
  FLAN_FETCH,
  GAMEPLAY_LIMITS,
  GIFT_COMBO_RULES,
  HONORARY_OWNER_RULES,
  MISHAP_SFX,
  SOCIAL_THANKS_RULES,
} from '../config';
import { formatFatigueSpeechBubble, formatSocialThanksSpeech } from '../i18n';
import { tickInventoryAutoRestock } from '../inventory';
import { pickBonusTopping } from '../mishaps';
import { isHotDrinkOrder } from '../recipes';
import type {
  ActiveDrink,
  BartenderMood,
  DrinkBarLiveState,
  GiftBurst,
  SocialActionKind,
  SocialThanksBatch,
  ViewerProfile,
} from '../types';
import { promoteNextFromQueue, unlockUserToppingsInState, grantLockedToppingsToUser } from './helpers';
import { resolveGiftComboSummaryHint } from './giftHandler';
import { syncDancePauseTimers } from './likeAndDance';
import { openRecruitmentWindow, pickNextRushBanterKind, spamRuntime } from './spamTracker';
import { completeDrinkInSlot } from './stateMutations';
import { normalizeUserId, type QueueStepSideEffects, type QueueTransitionResult, type QueueTtsHint } from './types';

import { buildPendingDancePreActivation, isGiftDancePreActivating, isHonoraryOwnerActive } from './likeAndDance';
import { pruneInactiveQueueOrders } from './spamTracker';
import { computeCrowdSpeedMultiplier } from './types';
function tickSingleStation(
  drink: ActiveDrink | null,
  dtSec: number,
  speedMultiplier: number,
  durationSec: number,
  now: number
): {
  drink: ActiveDrink | null;
  justHit100: boolean;
  finishedShowcase: boolean;
  mishapStarted?: boolean;
} {
  if (!drink) {
    return { drink: null, justHit100: false, finishedShowcase: false };
  }

  if (drink.phase === 'SHOWCASE') {
    const remainingMs = drink.showcaseRemainingMs - dtSec * 1000;
    if (remainingMs > 0) {
      return {
        drink: { ...drink, showcaseRemainingMs: remainingMs },
        justHit100: false,
        finishedShowcase: false,
      };
    }
    return { drink: null, justHit100: false, finishedShowcase: true };
  }

  const progressDelta = (dtSec / durationSec) * 100 * speedMultiplier;
  const nextProgress = Math.min(100, drink.progress + progressDelta);

  const mishap = drink.mishap;
  if (mishap) {
    if (mishap.startedAt !== undefined && now < mishap.startedAt + mishap.durationMs) {
      // Mishap playing out: progress holds so the fix-up fits in its 1.2–1.8 s
      return { drink: { ...drink, lastUpdatedAt: now }, justHit100: false, finishedShowcase: false };
    }
    if (mishap.startedAt === undefined && nextProgress >= mishap.atProgress) {
      const bonusTopping = mishap.kind === 'bonus_topping' ? pickBonusTopping(drink) : null;
      return {
        drink: {
          ...drink,
          progress: mishap.atProgress,
          mishap: { ...mishap, startedAt: now },
          toppings: bonusTopping ? [...drink.toppings, bonusTopping] : drink.toppings,
          lastUpdatedAt: now,
        },
        justHit100: false,
        finishedShowcase: false,
        mishapStarted: true,
      };
    }
  }

  // Flan lives in the fridge: hold the brew while the barista fetches a flan cup
  const flanFetch = drink.flanFetch;
  if (flanFetch && now < flanFetch.startedAt + flanFetch.durationMs) {
    return { drink: { ...drink, lastUpdatedAt: now }, justHit100: false, finishedShowcase: false };
  }
  if (
    !flanFetch &&
    drink.toppings.includes('egg_pudding') &&
    drink.progress <= FLAN_FETCH.AT_PROGRESS &&
    nextProgress >= FLAN_FETCH.AT_PROGRESS
  ) {
    return {
      drink: {
        ...drink,
        progress: FLAN_FETCH.AT_PROGRESS,
        flanFetch: { startedAt: now, durationMs: FLAN_FETCH.DURATION_MS },
        lastUpdatedAt: now,
      },
      justHit100: false,
      finishedShowcase: false,
    };
  }

  return {
    drink: {
      ...drink,
      progress: nextProgress,
      lastUpdatedAt: now,
    },
    justHit100: nextProgress >= 100,
    finishedShowcase: false,
  };
}

/** Was this viewer's follow / share already thanked (follow once per live, share once per SHARE_REPEAT_MS)? */
function wasSocialActionThanked(state: DrinkBarLiveState, userId: string, kind: SocialActionKind, now: number): boolean {
  return (state.socialThanksLog ?? []).some(
    (e) =>
      e.userId === userId &&
      e.kind === kind &&
      (kind === 'FOLLOW' || now - e.at < SOCIAL_THANKS_RULES.SHARE_REPEAT_MS)
  );
}

/** Spoken thanks for a finished follow / share batch. */
function resolveSocialThanksHint(batch: SocialThanksBatch): QueueTtsHint {
  return {
    kind: 'social_thanks',
    nickname: batch.names[0] ?? '',
    socialKind: batch.kind,
    socialNames: batch.names,
    socialTotal: batch.total,
  };
}

/**
 * A follow or share: thanked right away on the speech banner (unless a dance owns it) with a frog cheer; close
 * follows / shares join one batch that is spoken once it goes quiet (see advanceDrinkBarTick).
 */
export function applySocialToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  kind: SocialActionKind,
  now: number
): QueueTransitionResult {
  const userId = normalizeUserId(user);
  if (wasSocialActionThanked(state, userId, kind, now)) return { state, effects: {} };

  const log = [...(state.socialThanksLog ?? []), { userId, kind, at: now }].slice(-SOCIAL_THANKS_RULES.LOG_MAX);
  const open = state.socialThanks;
  const isSameBatch = Boolean(open && open.kind === kind && now - open.openedAt < SOCIAL_THANKS_RULES.BATCH_MAX_MS);
  const nickname = user.nickname.trim() || 'Guest';
  const batch: SocialThanksBatch =
    open && isSameBatch
      ? {
          ...open,
          names: open.names.length < SOCIAL_THANKS_RULES.MAX_NAMES ? [...open.names, nickname] : open.names,
          total: open.total + 1,
          lastAt: now,
        }
      : { kind, names: [nickname], total: 1, openedAt: now, lastAt: now };

  const isDancing = now < state.danceUntil;
  const prevFollowers = state.followedUserIds ?? [];
  const nextFollowedUserIds =
    kind === 'FOLLOW' && !prevFollowers.includes(userId)
      ? [...prevFollowers, userId].slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED)
      : prevFollowers;
  // Both Follow & Share unlock full toppings for the active session, including cups already ordered
  const unlockedState = grantLockedToppingsToUser(unlockUserToppingsInState(state, userId, true), userId);
  const nextState: DrinkBarLiveState = {
    ...unlockedState,
    followedUserIds: nextFollowedUserIds,
    socialThanks: batch,
    socialThanksLog: log,
    giftCheerAt: now,
    giftCheerTier: 'SMALL',
    // Follow / share cheers keep the short fixed length (not the last gift's beat length)
    giftCheerDurationMs: undefined,
    bartenderSpeech: isDancing
      ? state.bartenderSpeech
      : {
          text: formatSocialThanksSpeech(kind, batch.names, batch.total, state.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
    lastEventAt: now,
  };
  // Hearts only when a batch opens (a burst of follows would bury the barista's face);
  // a batch of the other kind still waiting is spoken now instead of being lost
  const effects: QueueStepSideEffects = isSameBatch ? {} : { burstKind: 'like' };
  if (open && !isSameBatch) effects.ttsHint = resolveSocialThanksHint(open);
  return { state: nextState, effects };
}

/** Speaks a follow / share batch once it went quiet (or got too old); waits a step when this one already speaks. */
function flushSocialThanks(result: QueueTransitionResult, now: number): QueueTransitionResult {
  const batch = result.state.socialThanks;
  if (!batch || result.effects.ttsHint) return result;
  const isDue =
    now - batch.lastAt >= SOCIAL_THANKS_RULES.BATCH_QUIET_MS || now - batch.openedAt >= SOCIAL_THANKS_RULES.BATCH_MAX_MS;
  if (!isDue) return result;
  return {
    state: { ...result.state, socialThanks: null },
    effects: { ...result.effects, ttsHint: resolveSocialThanksHint(batch) },
  };
}

/** First open combo whose last tick is older than the combo window (TikTok never sent its final tick). */
function findStaleGiftBurst(bursts: readonly GiftBurst[] | undefined, now: number): GiftBurst | undefined {
  return bursts?.find((b) => !b.isFinal && now - b.lastTickAt > GIFT_COMBO_RULES.BURST_WINDOW_MS);
}

/**
 * One simulation step. Also closes a combo that stopped ticking and thanks for it; when this step already
 * speaks, the close waits for the next step so the summary is never dropped.
 */
export function advanceDrinkBarTick(
  state: DrinkBarLiveState,
  dtSec: number,
  now: number,
  isDonateTtsSpeaking = false
): QueueTransitionResult {
  const result = flushSocialThanks(advanceDrinkBarTickCore(state, dtSec, now, isDonateTtsSpeaking), now);
  const staleBurst = findStaleGiftBurst(result.state.giftBursts, now);
  if (!staleBurst || result.effects.ttsHint) return result;
  const closedBurst: GiftBurst = { ...staleBurst, isFinal: true };
  const summary = resolveGiftComboSummaryHint(closedBurst);
  return {
    state: {
      ...result.state,
      giftBursts: (result.state.giftBursts ?? []).map((b) => (b === staleBurst ? closedBurst : b)),
    },
    effects: summary ? { ...result.effects, ttsHint: summary } : result.effects,
  };
}

function advanceDrinkBarTickCore(
  state: DrinkBarLiveState,
  dtSec: number,
  now: number,
  isDonateTtsSpeaking: boolean
): QueueTransitionResult {
  let nextSpeech = state.bartenderSpeech;
  if (nextSpeech && now >= nextSpeech.expiresAt) {
    nextSpeech = null;
  }

  const hasExpiredBubble =
    state.guestBubbles.length > 0 && state.guestBubbles.some((b) => b.expiresAt <= now);
  const nextBubbles = hasExpiredBubble
    ? state.guestBubbles.filter((b) => b.expiresAt > now)
    : state.guestBubbles;

  const nextInventory = tickInventoryAutoRestock(
    state.inventory,
    state.config.autoRestockEnabled,
    now
  );

  const nextFreeToppingTreat =
    state.freeToppingTreat && now >= state.freeToppingTreat.until ? null : state.freeToppingTreat;
  const nextThemeTreat =
    state.themeTreat && now >= state.themeTreat.until ? null : state.themeTreat;

  let workingState: DrinkBarLiveState =
    nextSpeech === state.bartenderSpeech &&
    nextBubbles === state.guestBubbles &&
    nextInventory === state.inventory &&
    nextFreeToppingTreat === state.freeToppingTreat &&
    nextThemeTreat === state.themeTreat
      ? state
      : {
          ...state,
          bartenderSpeech: nextSpeech,
          guestBubbles: nextBubbles,
          inventory: nextInventory,
          freeToppingTreat: nextFreeToppingTreat,
          themeTreat: nextThemeTreat,
        };

  workingState = pruneInactiveQueueOrders(workingState, now);
  workingState = promoteNextFromQueue(workingState, now);
  workingState = syncDancePauseTimers(workingState, now);

  // PAUSE brewing progress cleanly while barista is performing TikTok Dance
  if (now < workingState.danceUntil) {
    return {
      state:
        workingState.bartenderMood === 'TIKTOK_DANCE'
          ? workingState
          : {
              ...workingState,
              bartenderMood: 'TIKTOK_DANCE',
            },
      effects: {},
    };
  }

  // Hold cleanly while waiting for a pre-activating gift/manual thank-you TTS to start dancing
  if (isGiftDancePreActivating(workingState, now)) {
    return { state: workingState, effects: {} };
  }

  // Current dance song finished: if pending donate dances are queued, wait for any active
  // donate thank-you speech to finish completely, then transition into the next pending dance!
  const pendingList = workingState.pendingDances ?? [];
  if (pendingList.length > 0) {
    if (isDonateTtsSpeaking) {
      const holdUntil = now + 120;
      return {
        state: {
          ...workingState,
          bartenderMood: 'TIKTOK_DANCE',
          danceUntil: holdUntil,
          waveUntil: Math.max(workingState.waveUntil, holdUntil),
          bartenderSpeech: state.bartenderSpeech
            ? {
                ...state.bartenderSpeech,
                expiresAt: Math.max(state.bartenderSpeech.expiresAt, holdUntil),
              }
            : null,
        },
        effects: {},
      };
    }

    const [nextDance, ...remainingDances] = pendingList;
    const queuedBurst =
      nextDance.tier === 'LARGE' || nextDance.tier === 'SUPER' ? 'signature' : 'topping';
    return buildPendingDancePreActivation(
      {
        ...workingState,
        pendingDances: remainingDances,
      },
      nextDance.style,
      nextDance.tier,
      nextDance.durationMs,
      nextDance.thanksText,
      queuedBurst,
      {
        kind: 'donate',
        nickname: nextDance.nickname,
        danceStyle: nextDance.style,
        tier: nextDance.tier,
        isManual: Boolean(nextDance.isManual),
      },
      now,
      nextDance.donorUserId,
      nextDance.nickname || undefined,
      nextDance.donorAvatarUrl
    );
  }

  if (!workingState.activeDrink) {
    const settledMood = resolveSettledBartenderMood(workingState, false, now);
    if (settledMood === workingState.bartenderMood) {
      return { state: workingState, effects: {} };
    }
    return { state: { ...workingState, bartenderMood: settledMood }, effects: {} };
  }

  const waitingCount = workingState.vipQueue.length + workingState.normalQueue.length;
  const isRushActive = waitingCount >= GAMEPLAY_LIMITS.RUSH_QUEUE_THRESHOLD;
  if (!isRushActive) {
    spamRuntime.rushStartedAt = 0;
  } else if (spamRuntime.rushStartedAt === 0) {
    spamRuntime.rushStartedAt = now;
  }

  const isTurboActive = now < (workingState.turboUntil ?? 0);
  const isOwnerActive = isHonoraryOwnerActive(workingState, now);
  const crowdSpeedMultiplier = computeCrowdSpeedMultiplier(waitingCount);
  const turboMult = isTurboActive ? GAMEPLAY_LIMITS.TURBO_BREW_MULTIPLIER : 1;
  const ownerMult = isOwnerActive ? HONORARY_OWNER_RULES.BREW_SPEED_MULTIPLIER : 1;
  const effectiveSpeedMultiplier = crowdSpeedMultiplier * turboMult * ownerMult;
  const durationSec = Math.max(
    GAMEPLAY_LIMITS.MIN_BREW_DURATION_SEC,
    workingState.config.brewDurationSec
  );

  const s1 = tickSingleStation(
    workingState.activeDrink,
    dtSec,
    effectiveSpeedMultiplier,
    durationSec,
    now
  );

  workingState = {
    ...workingState,
    activeDrink: s1.drink,
    secondaryDrink: null,
    activeSlots: [s1.drink, null],
  };

  let effects: QueueStepSideEffects = {};

  if (s1.mishapStarted && s1.drink?.mishap) {
    effects = {
      sfxToPlay: MISHAP_SFX[s1.drink.mishap.kind],
      ttsHint: {
        kind: 'mishap',
        nickname: s1.drink.user.nickname,
        mishapKind: s1.drink.mishap.kind,
      },
    };
  }

  if (s1.justHit100) {
    const res1 = completeDrinkInSlot(workingState, 1, now);
    workingState = res1.state;
    effects = res1.effects;
  }

  if (s1.finishedShowcase) {
    const before1 = workingState.activeDrink;
    workingState = promoteNextFromQueue(workingState, now);
    if (!before1 && workingState.activeDrink) {
      effects = {
        ...effects,
        sfxToPlay: effects.sfxToPlay ?? 'pour',
        ttsHint: effects.ttsHint ?? {
          kind: 'start_brew',
          nickname: workingState.activeDrink.user.nickname,
          recipeId: workingState.activeDrink.recipeId,
          isHot: isHotDrinkOrder(workingState.activeDrink),
          secretComboName: workingState.activeDrink.secretComboName,
          toppings: workingState.activeDrink.toppings,
        },
      };
    }
  }

  const isDancing = now < workingState.danceUntil;
  const isWaving = now < workingState.waveUntil;
  const isCurrentlyTired = now < (workingState.tiredUntil ?? 0);

  // Trigger occasional rush fatigue when queue stays busy for too long
  if (
    isRushActive &&
    !workingState.config.ordersPaused &&
    !isDancing &&
    !isWaving &&
    !isCurrentlyTired &&
    !effects.ttsHint &&
    spamRuntime.rushStartedAt > 0 &&
    now - spamRuntime.rushStartedAt >= GAMEPLAY_LIMITS.RUSH_FATIGUE_TRIGGER_MS &&
    now - spamRuntime.lastFatigueAt >= GAMEPLAY_LIMITS.RUSH_FATIGUE_COOLDOWN_MS
  ) {
    const rushAction = pickNextRushBanterKind();
    openRecruitmentWindow(now);
    workingState = {
      ...workingState,
      tiredUntil: now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS,
      rushAction,
      bartenderSpeech: {
        text: formatFatigueSpeechBubble(workingState.config.language, rushAction),
        expiresAt: now + GAMEPLAY_LIMITS.RUSH_FATIGUE_DURATION_MS,
      },
    };
    effects = {
      ...effects,
      ttsHint: {
        kind: 'fatigue',
        nickname: '',
        rushAction,
      },
    };
  }

  const nextMood = resolveSettledBartenderMood(workingState, true, now);

  return {
    state: {
      ...workingState,
      bartenderMood: nextMood,
    },
    effects,
  };
}

function resolveSettledBartenderMood(
  state: DrinkBarLiveState,
  hasAnyActive: boolean,
  now: number
): BartenderMood {
  if (now < state.danceUntil) return 'TIKTOK_DANCE';
  const isWaving = now < state.waveUntil;
  const isTired = now < (state.tiredUntil ?? 0);
  if (isTired && !isWaving) return 'TIRED';
  if (!isWaving) return hasAnyActive ? 'BREWING' : 'IDLE';
  return state.bartenderMood;
}
