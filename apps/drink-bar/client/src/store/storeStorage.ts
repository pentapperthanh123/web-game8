import {
  DANCE_TEST_TEMPO,
  DEFAULT_MISHAP_RATE,
  DRINK_BAR_STORAGE_KEYS,
  GAMEPLAY_LIMITS,
  MISHAP_RULES,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import { getDanceDurationMs, resolveEffectiveThemeId } from '@shared/queue';
import { reconcileInventorySlots } from '@shared/inventory';
import { RECIPE_MAP } from '@shared/recipes';
import type { ActiveDrink, BartenderMood, DrinkBarLiveState, PendingDanceItem, RecipeId } from '@shared/types';
import type { DrinkBarThemeId } from '@shared/themes';

export function detectIsMirrorPreview(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mirror') === '1';
}

export function loadStoredUnlockedUsers(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.UNLOCKED_TOPPING_USERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((id) => String(id).trim().toLowerCase()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function saveStoredUnlockedUsers(userIds: readonly string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      DRINK_BAR_STORAGE_KEYS.UNLOCKED_TOPPING_USERS,
      JSON.stringify(userIds.slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED))
    );
  } catch {
    // Ignore localStorage errors
  }
}

export function clampDanceTestTempo(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(DANCE_TEST_TEMPO.MIN_SCALE, Math.min(DANCE_TEST_TEMPO.MAX_SCALE, scale));
}

export function clampMishapRate(ratePercent: number): number {
  const rounded = Math.round(ratePercent / MISHAP_RULES.RATE_STEP_PERCENT) * MISHAP_RULES.RATE_STEP_PERCENT;
  return Math.max(MISHAP_RULES.MIN_RATE_PERCENT, Math.min(MISHAP_RULES.MAX_RATE_PERCENT, rounded));
}

export function loadStoredMishapRate(): number {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_MISHAP_RATE;
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.MISHAP_RATE);
    const parsed = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(parsed) ? clampMishapRate(parsed) : DEFAULT_MISHAP_RATE;
  } catch {
    return DEFAULT_MISHAP_RATE;
  }
}

export function saveStoredMishapRate(ratePercent: number): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.MISHAP_RATE, String(ratePercent));
  } catch {
    // Ignore localStorage errors (private mode / blocked storage)
  }
}

export function loadStoredIdleAutoOrder(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.IDLE_AUTO_ORDER) === 'true';
  } catch {
    return false;
  }
}

export function saveStoredIdleAutoOrder(enabled: boolean): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.IDLE_AUTO_ORDER, String(enabled));
  } catch {
    // Ignore localStorage errors (private mode / blocked storage)
  }
}

export function loadStoredJoinGreeting(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
  }
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.JOIN_GREETING);
    if (raw === null) return ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
    return raw === 'true';
  } catch {
    return ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
  }
}

export function saveStoredJoinGreeting(enabled: boolean): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.JOIN_GREETING, String(enabled));
  } catch {
    // Ignore localStorage errors (private mode / blocked storage)
  }
}

const PERSISTED_STATE_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const PERSIST_THROTTLE_MS = 800;
export const PROGRESS_PERSIST_THROTTLE_MS = 5000;

interface PersistedLiveStateEnvelope {
  savedAt: number;
  state: DrinkBarLiveState;
}

function isDemoScenePreviewUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).has('demoScene');
  } catch {
    return false;
  }
}

export function toLiveStateSnapshot(s: DrinkBarLiveState): DrinkBarLiveState {
  return {
    config: s.config,
    resetEpoch: s.resetEpoch,
    activeDrink: s.activeDrink,
    secondaryDrink: null,
    activeSlots: [s.activeDrink, null],
    vipQueue: s.vipQueue,
    normalQueue: s.normalQueue,
    finishedShelf: s.finishedShelf,
    inventory: s.inventory,
    todayDoneCount: s.todayDoneCount,
    sessionVipCount: s.sessionVipCount ?? 0,
    bartenderMood: s.bartenderMood,
    bartenderSpeech: s.bartenderSpeech,
    speedBoostUntil: s.speedBoostUntil,
    waveUntil: s.waveUntil,
    tiredUntil: s.tiredUntil ?? 0,
    rushAction: s.rushAction,
    heartGoalProgress: s.heartGoalProgress ?? 0,
    turboUntil: s.turboUntil ?? 0,
    turboPausedRemainingMs: s.turboPausedRemainingMs,
    danceUntil: s.danceUntil,
    danceStartedAt: s.danceStartedAt,
    danceTier: s.danceTier,
    danceStyle: s.danceStyle,
    danceSource: s.danceSource,
    danceDonorUserId: s.danceDonorUserId ?? null,
    pendingDanceSpeechUntil: s.pendingDanceSpeechUntil ?? 0,
    ordersSinceMishap: s.ordersSinceMishap,
    pendingDances: s.pendingDances ?? [],
    vipLeaderboard: s.vipLeaderboard ?? [],
    recentGiftEventIds: s.recentGiftEventIds ?? [],
    giftBursts: s.giftBursts ?? [],
    giftSpectacle: s.giftSpectacle ?? null,
    honoraryOwner: s.honoraryOwner ?? null,
    freeToppingTreat: s.freeToppingTreat ?? null,
    themeTreat: s.themeTreat ?? null,
    lastGiftEvent: s.lastGiftEvent ?? null,
    socialThanks: s.socialThanks ?? null,
    socialThanksLog: s.socialThanksLog ?? [],
    giftCheerAt: s.giftCheerAt,
    giftCheerTier: s.giftCheerTier,
    giftCheerDurationMs: s.giftCheerDurationMs,
    guestBubbles: s.guestBubbles,
    unlockedToppingUserIds: s.unlockedToppingUserIds ?? [],
    vipUsers: s.vipUsers ?? {},
    followedUserIds: s.followedUserIds ?? [],
    customerHistory: s.customerHistory ?? {},
    lastLiveTicker: s.lastLiveTicker ?? null,
    recentChatbotReplies: s.recentChatbotReplies ?? [],
    lastEventAt: s.lastEventAt,
  };
}

export function savePersistedLiveStateNow(snapshot: DrinkBarLiveState): void {
  if (typeof window === 'undefined' || !window.localStorage || isDemoScenePreviewUrl()) return;
  try {
    const payload: PersistedLiveStateEnvelope = {
      savedAt: Date.now(),
      state: toLiveStateSnapshot(snapshot),
    };
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.LIVE_STATE_SNAPSHOT, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota / private mode errors
  }
}

function isKnownRecipeOrder<T extends { recipeId: RecipeId }>(order: T | null | undefined): order is T {
  return Boolean(order && typeof order === 'object' && order.recipeId in RECIPE_MAP);
}

function resolveRestoredActiveDrink(drink: ActiveDrink | null, now: number): ActiveDrink | null {
  if (!isKnownRecipeOrder(drink)) return null;
  if (drink.phase === 'BREWING') {
    return { ...drink, lastUpdatedAt: now };
  }
  return drink;
}

function resolveRestoredBartenderMood(
  saved: Partial<DrinkBarLiveState>,
  restoredActive: ActiveDrink | null,
  now: number
): BartenderMood {
  const savedMood = saved.bartenderMood ?? 'IDLE';
  if (savedMood === 'TIKTOK_DANCE') return restoredActive ? 'BREWING' : 'IDLE';
  if (savedMood === 'CHEERING' && (saved.waveUntil ?? 0) <= now) {
    return restoredActive ? 'BREWING' : 'IDLE';
  }
  if (savedMood === 'TIRED' && (saved.tiredUntil ?? 0) <= now) {
    return restoredActive ? 'BREWING' : 'IDLE';
  }
  return savedMood;
}

export function loadPersistedLiveState(fallback: DrinkBarLiveState): DrinkBarLiveState {
  if (typeof window === 'undefined' || !window.localStorage || isDemoScenePreviewUrl()) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.LIVE_STATE_SNAPSHOT);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedLiveStateEnvelope> | null;
    const saved = parsed?.state;
    const savedAt = parsed?.savedAt ?? 0;
    const now = Date.now();
    if (!saved || typeof saved !== 'object' || now - savedAt > PERSISTED_STATE_MAX_AGE_MS) {
      return fallback;
    }

    const restoredActive = resolveRestoredActiveDrink(saved.activeDrink ?? null, now);
    const mergedUnlocked = Array.from(
      new Set([
        ...(Array.isArray(saved.unlockedToppingUserIds) ? saved.unlockedToppingUserIds : []),
        ...(fallback.unlockedToppingUserIds ?? []),
      ])
    ).slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    // A dance cut off by the reload is not resumed (its music, style and start time are not restored); the wave and
    // thank-you speech that run until the dance's end go with it
    const savedDanceUntil = typeof saved.danceUntil === 'number' ? saved.danceUntil : 0;
    const wasDancing = savedDanceUntil > now;
    const hasActiveSpeech =
      Boolean(saved.bartenderSpeech) &&
      (saved.bartenderSpeech?.expiresAt ?? 0) > now &&
      !(wasDancing && saved.bartenderSpeech?.expiresAt === savedDanceUntil);
    const existingPendingDances = Array.isArray(saved.pendingDances) ? saved.pendingDances : [];
    const interruptedDanceStyle =
      typeof saved.pendingDanceSpeechUntil === 'number' &&
      saved.pendingDanceSpeechUntil > now
        ? saved.danceStyle
        : undefined;
    const recoveredPendingList: PendingDanceItem[] = interruptedDanceStyle
      ? [
          {
            id: `dance_rec_${now}`,
            nickname: saved.bartenderSpeech?.donorNickname ?? '',
            tier: saved.danceTier ?? 'SMALL',
            style: interruptedDanceStyle,
            durationMs: getDanceDurationMs(interruptedDanceStyle),
            thanksText: saved.bartenderSpeech?.text ?? '',
            donorUserId: saved.danceDonorUserId ?? undefined,
            donorAvatarUrl: saved.bartenderSpeech?.donorAvatarUrl,
            createdAt: now,
          },
          ...existingPendingDances,
        ]
      : existingPendingDances;

    const mergedConfig = {
      ...fallback.config,
      ...(saved.config ?? {}),
      showSafeZone: false,
    };

    return {
      ...fallback,
      ...saved,
      config: mergedConfig,
      activeDrink: restoredActive,
      secondaryDrink: null,
      activeSlots: [restoredActive, null],
      vipQueue: Array.isArray(saved.vipQueue) ? saved.vipQueue.filter(isKnownRecipeOrder) : [],
      normalQueue: Array.isArray(saved.normalQueue) ? saved.normalQueue.filter(isKnownRecipeOrder) : [],
      finishedShelf: Array.isArray(saved.finishedShelf) ? saved.finishedShelf.filter(isKnownRecipeOrder) : [],
      inventory: reconcileInventorySlots(saved.inventory, mergedConfig.defaultCapacityMl),
      todayDoneCount: typeof saved.todayDoneCount === 'number' ? saved.todayDoneCount : 0,
      sessionVipCount: typeof saved.sessionVipCount === 'number' ? saved.sessionVipCount : 0,
      bartenderMood: resolveRestoredBartenderMood(saved, restoredActive, now),
      bartenderSpeech: hasActiveSpeech ? saved.bartenderSpeech : null,
      danceUntil: 0,
      waveUntil: wasDancing && saved.waveUntil === savedDanceUntil ? 0 : (saved.waveUntil ?? fallback.waveUntil),
      pendingDanceSpeechUntil: 0,
      pendingDances: recoveredPendingList,
      vipLeaderboard: Array.isArray(saved.vipLeaderboard) ? saved.vipLeaderboard : [],
      recentGiftEventIds: Array.isArray(saved.recentGiftEventIds) ? saved.recentGiftEventIds : [],
      giftBursts: Array.isArray(saved.giftBursts) ? saved.giftBursts : [],
      socialThanksLog: Array.isArray(saved.socialThanksLog) ? saved.socialThanksLog : [],
      guestBubbles: Array.isArray(saved.guestBubbles) ? saved.guestBubbles : [],
      recentChatbotReplies: Array.isArray(saved.recentChatbotReplies) ? saved.recentChatbotReplies : [],
      unlockedToppingUserIds: mergedUnlocked,
      vipUsers: saved.vipUsers ?? {},
      followedUserIds: Array.isArray(saved.followedUserIds) ? saved.followedUserIds : [],
      customerHistory: saved.customerHistory ?? {},
    };
  } catch {
    return fallback;
  }
}

let lastPersistedAt = 0;
let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;
export const PERSIST_TRAILING_DELAY_MS = 320;

export function flushPersistedLiveStateNow(snapshot: DrinkBarLiveState): void {
  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }
  lastPersistedAt = Date.now();
  savePersistedLiveStateNow(snapshot);
}

export function schedulePersistedLiveStateSave(
  structural: boolean,
  getSnapshot: () => DrinkBarLiveState,
  now = Date.now()
): void {
  const throttleMs = structural ? PERSIST_THROTTLE_MS : PROGRESS_PERSIST_THROTTLE_MS;
  if (now - lastPersistedAt >= throttleMs) {
    flushPersistedLiveStateNow(getSnapshot());
    return;
  }
  if (structural && !pendingPersistTimer) {
    pendingPersistTimer = setTimeout(() => {
      pendingPersistTimer = null;
      flushPersistedLiveStateNow(getSnapshot());
    }, PERSIST_TRAILING_DELAY_MS);
  }
}

export function hasStructuralChangeForPersist(prev: DrinkBarLiveState, next: DrinkBarLiveState): boolean {
  return (
    prev.resetEpoch !== next.resetEpoch ||
    prev.activeDrink?.orderId !== next.activeDrink?.orderId ||
    prev.activeDrink?.phase !== next.activeDrink?.phase ||
    prev.vipQueue !== next.vipQueue ||
    prev.normalQueue !== next.normalQueue ||
    prev.finishedShelf !== next.finishedShelf ||
    prev.todayDoneCount !== next.todayDoneCount ||
    prev.vipLeaderboard !== next.vipLeaderboard ||
    prev.unlockedToppingUserIds !== next.unlockedToppingUserIds ||
    prev.followedUserIds !== next.followedUserIds ||
    prev.vipUsers !== next.vipUsers ||
    prev.honoraryOwner !== next.honoraryOwner ||
    prev.freeToppingTreat !== next.freeToppingTreat ||
    prev.themeTreat !== next.themeTreat ||
    prev.giftSpectacle !== next.giftSpectacle ||
    prev.pendingDances !== next.pendingDances ||
    prev.danceUntil !== next.danceUntil ||
    prev.config !== next.config ||
    prev.inventory !== next.inventory
  );
}

export function selectActiveThemeId(
  state: Pick<DrinkBarLiveState, 'config' | 'themeTreat'>
): DrinkBarThemeId {
  return resolveEffectiveThemeId(state, Date.now());
}
