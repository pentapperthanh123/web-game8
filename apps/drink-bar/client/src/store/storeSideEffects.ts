import { GAMEPLAY_LIMITS, GIFT_STINGER_RULES } from '@shared/config';
import { GIFT_STINGERS } from '@shared/giftStingers';
import { type PendingDancePlan, type QueueStepSideEffects } from '@shared/queue';
import { RECIPE_MAP } from '@shared/recipes';
import type { DrinkBarLiveState, GiftTier } from '@shared/types';
import { MANEKI_NEKO_ANCHOR } from '../engine/drawBarScene';
import { drinkParticles } from '../engine/particlePool';
import { drinkBarAudio } from '../services/audioManager';
import { drinkBarTts } from '../services/ttsEngine';

const PENDING_DANCE_FALLBACK_MS = GAMEPLAY_LIMITS.TTS_WATCHDOG_MS + 1500;
const TIER_PRIORITY: Record<GiftTier, number> = { SMALL: 1, MEDIUM: 2, LARGE: 3, SUPER: 4 };
const MAX_ANNOUNCED_READY_IDS = 40;
export const EXTERNAL_READY_RECENT_WINDOW_MS = 2500;
export const TOPPING_BOARD_FLASH_MS = 1000;

export const announcedReadyOrderIds = new Set<string>();

export function claimReadyAnnouncement(orderId: string): boolean {
  if (!orderId || announcedReadyOrderIds.has(orderId)) {
    return false;
  }
  if (announcedReadyOrderIds.size >= MAX_ANNOUNCED_READY_IDS) {
    const oldest = announcedReadyOrderIds.values().next().value;
    if (oldest) {
      announcedReadyOrderIds.delete(oldest);
    }
  }
  announcedReadyOrderIds.add(orderId);
  return true;
}

export const pendingDanceRuntime = {
  activePlan: null as PendingDancePlan | null,
  safetyTimer: null as ReturnType<typeof setTimeout> | null,
  spectacleTtsTimers: new Set<ReturnType<typeof setTimeout>>(),
};

export function clearPendingDanceSync(): void {
  pendingDanceRuntime.activePlan = null;
  if (pendingDanceRuntime.safetyTimer) {
    clearTimeout(pendingDanceRuntime.safetyTimer);
    pendingDanceRuntime.safetyTimer = null;
  }
  for (const timer of pendingDanceRuntime.spectacleTtsTimers) {
    clearTimeout(timer);
  }
  pendingDanceRuntime.spectacleTtsTimers.clear();
}

export function schedulePendingDance(
  plan: PendingDancePlan,
  onActivate: () => void
): void {
  if (
    pendingDanceRuntime.activePlan &&
    TIER_PRIORITY[pendingDanceRuntime.activePlan.tier] > TIER_PRIORITY[plan.tier]
  ) {
    pendingDanceRuntime.activePlan = {
      ...pendingDanceRuntime.activePlan,
      // Merged plans stay within one dance's cap unless a big gift's repeated routines already exceed it
      durationMs: Math.min(
        Math.max(GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS, pendingDanceRuntime.activePlan.durationMs),
        pendingDanceRuntime.activePlan.durationMs + plan.durationMs
      ),
      thanksText: plan.thanksText,
    };
  } else {
    pendingDanceRuntime.activePlan = plan;
  }

  if (pendingDanceRuntime.safetyTimer) {
    clearTimeout(pendingDanceRuntime.safetyTimer);
  }
  pendingDanceRuntime.safetyTimer = setTimeout(() => {
    pendingDanceRuntime.safetyTimer = null;
    onActivate();
  }, PENDING_DANCE_FALLBACK_MS);
}

export function runTtsSideEffect(
  state: DrinkBarLiveState,
  effects: QueueStepSideEffects,
  onDonateSpeechDone?: () => void
): void {
  const hint = effects.ttsHint;
  if (!hint) return;
  const lang = state.config.language;
  if (hint.kind === 'donate') {
    drinkBarTts.enqueueDonate(
      hint.nickname,
      hint.danceStyle ?? state.danceStyle,
      lang,
      Boolean(hint.isManual),
      onDonateSpeechDone
    );
    return;
  }
  if (hint.kind === 'follow_hint') {
    drinkBarTts.enqueueFollowHint(hint.nickname, lang, hint.lockedToppings);
    return;
  }
  if (hint.kind === 'order' && hint.recipeId) {
    drinkBarTts.enqueueOrder(
      hint.nickname,
      hint.recipeId,
      lang,
      hint.cups,
      hint.totalUserCups ?? 1,
      hint.sugarLevel,
      hint.iceLevel,
      hint.isHot,
      hint.isSeparateIce,
      hint.isExtraBold,
      hint.isExtraCreamy,
      hint.hasChatSizeRequest,
      hint.hasChatToppingRequest,
      hint.toppings,
      hint.secretComboName,
      hint.lockedToppings,
      Boolean(hint.isHousePick),
      Boolean(hint.isRegularCustomer),
      Boolean(hint.isSameRecipeAsLast)
    );
    return;
  }
  if (hint.kind === 'start_brew' && hint.recipeId) {
    drinkBarTts.enqueueStartBrew(
      hint.nickname,
      hint.recipeId,
      lang,
      hint.secretComboName,
      hint.toppings,
      Boolean(hint.isHot)
    );
    return;
  }
  if (hint.kind === 'ready' && hint.recipeId) {
    if (hint.orderId && !claimReadyAnnouncement(hint.orderId)) {
      return;
    }
    drinkBarTts.enqueueReady(
      hint.nickname,
      hint.recipeId,
      lang,
      hint.isFinalBatchCup ?? true,
      hint.batchCupsCount ?? 1,
      hint.orderId,
      hint.secretComboName,
      hint.toppings,
      Boolean(hint.isHot)
    );
    return;
  }
  if (hint.kind === 'switch' && hint.recipeId) {
    drinkBarTts.enqueueFlavorSwitch(hint.nickname, hint.recipeId, lang, hint.switchCount ?? 1);
    if (hint.lockedToppings && hint.lockedToppings.length > 0) {
      drinkBarTts.enqueueFollowHint(hint.nickname, lang, hint.lockedToppings);
    }
    return;
  }
  if (hint.kind === 'like') {
    drinkBarTts.enqueueLikeCheer(lang);
    return;
  }
  if (hint.kind === 'fatigue') {
    drinkBarTts.enqueueFatigue(lang, hint.rushAction);
    return;
  }
  if (hint.kind === 'turbo') {
    drinkBarTts.enqueueTurbo(lang);
    return;
  }
  if (hint.kind === 'over_limit') {
    drinkBarTts.enqueueOverLimit(hint.nickname, hint.maxAllowed ?? 1, lang);
    return;
  }
  if (hint.kind === 'brewing_active' && hint.recipeId) {
    drinkBarTts.enqueueBrewingActiveReminder(hint.nickname, hint.recipeId, lang);
    return;
  }
  if (hint.kind === 'mishap' && hint.mishapKind) {
    drinkBarTts.enqueueMishap(hint.nickname, hint.mishapKind, lang);
    return;
  }
  if (hint.kind === 'recruitment') {
    drinkBarTts.enqueueRecruitmentTease(hint.nickname, lang);
    return;
  }
  if (hint.kind === 'gift_thanks' || hint.kind === 'gift_combo') {
    drinkBarTts.enqueueGiftThanks(hint.nickname, lang, hint.giftName, hint.giftCount);
    return;
  }
  // Follow / share thanks stay quiet while a dance plays (the banner already thanked them)
  if (hint.kind === 'social_thanks' && hint.socialKind && hint.socialNames && Date.now() >= state.danceUntil) {
    drinkBarTts.enqueueSocialThanks(hint.socialKind, hint.socialNames, hint.socialTotal ?? hint.socialNames.length, lang);
  }
}

export function runSideEffects(
  state: DrinkBarLiveState,
  effects: QueueStepSideEffects,
  onActivatePendingDance?: () => void
): void {
  if (effects.sfxToPlay) {
    const danceDurationMs =
      effects.sfxToPlay === 'dance_jingle' && state.danceStartedAt > 0 && state.danceUntil > state.danceStartedAt
        ? state.danceUntil - state.danceStartedAt
        : undefined;
    drinkBarAudio.play(effects.sfxToPlay, state.danceTier, state.danceStyle, 1, danceDurationMs, state.danceStartedAt);
  }
  if (
    effects.ttsHint?.kind === 'order' ||
    effects.ttsHint?.kind === 'donate' ||
    Boolean(effects.prewarmDonate)
  ) {
    drinkParticles.emitNekoBellSparkles(MANEKI_NEKO_ANCHOR.X, MANEKI_NEKO_ANCHOR.BELL_Y);
  }
  if (effects.prewarmDonate) {
    drinkBarTts.prewarmDonate(
      effects.prewarmDonate.nickname,
      effects.prewarmDonate.danceStyle,
      state.config.language,
      Boolean(effects.prewarmDonate.isManual)
    );
  }
  if (effects.pendingDance && onActivatePendingDance) {
    schedulePendingDance(effects.pendingDance, onActivatePendingDance);
  }
  runTtsSideEffect(
    state,
    effects,
    effects.pendingDance ? onActivatePendingDance : undefined
  );
  if (effects.stinger) {
    drinkBarAudio.playGiftStinger(effects.stinger.id);
  }
  if (effects.spectacle) {
    const { kind, nickname } = effects.spectacle;
    const language = state.config.language;
    // The announcement starts as the sting ends, so the voice never talks over the fanfare
    const sting = effects.stinger ? GIFT_STINGERS[effects.stinger.id] : null;
    const delayMs = sting ? Math.max(0, sting.durationMs - GIFT_STINGER_RULES.TTS_OVERLAP_MS) : 0;
    if (delayMs > 0) {
      const timer = setTimeout(() => {
        pendingDanceRuntime.spectacleTtsTimers.delete(timer);
        drinkBarTts.enqueueGiftSpectacle(kind, nickname, language);
      }, delayMs);
      pendingDanceRuntime.spectacleTtsTimers.add(timer);
    } else {
      drinkBarTts.enqueueGiftSpectacle(kind, nickname, language);
    }
  }
  const burstScale = effects.burstScale ?? 1;
  if (effects.burstKind) {
    const isCompletion =
      effects.burstKind === 'complete' || effects.burstKind === 'signature';

    if (isCompletion) {
      const hasShow1 = state.activeDrink?.phase === 'SHOWCASE';
      if (hasShow1 && state.activeDrink) {
        drinkParticles.emitBurst(
          effects.burstKind,
          RECIPE_MAP[state.activeDrink.recipeId].accentColor,
          1,
          burstScale
        );
      } else {
        drinkParticles.emitBurst(effects.burstKind, '#F49E60', 1, burstScale);
      }
      return;
    }

    if (effects.burstKind === 'like') {
      drinkParticles.emitHeartRechargeBurst(360, 520);
      return;
    }

    if (state.activeDrink) {
      drinkParticles.emitBurst(
        effects.burstKind,
        RECIPE_MAP[state.activeDrink.recipeId].accentColor,
        1,
        burstScale
      );
    } else {
      drinkParticles.emitBurst(effects.burstKind, '#F48BA3', 1, burstScale);
    }
  }
}
