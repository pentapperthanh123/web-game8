import {
  DEMO_BOT_NAMES,
  DRINK_BAR_STORAGE_KEYS,
  GAMEPLAY_LIMITS,
  ORDER_STORM,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import { isRecipeAvailable } from '@shared/inventory';
import { MENU_RECIPE_LIST, RECIPE_MAP } from '@shared/recipes';
import { sharedSoundEngine } from '@shared/soundEngine';
import {
  readStoredDrinkBarTheme,
  saveStoredDrinkBarTheme,
  type DrinkBarThemeId,
} from '@shared/themes';
import type { CharacterSettings } from '@shared/characterCatalog';
import type { PoseTunerState } from '@shared/poseTuner';
import type { FrogMascotTestMode } from '@shared/frogMascot';
import type {
  BaristaExpression,
  DanceStyle,
  DrinkCategoryId,
  GiftStingerId,
  GiftTier,
  IceLevel,
  MishapKind,
  RecipeId,
  ViewerProfile,
  WeatherMode,
  WindowNatureTriggerKind,
} from '@shared/types';
import { pickVirtualGuestName } from '@shared/virtualGuests';
import type { WindowTimeMode } from '@shared/windowTimePhase';
import { buildViewerAvatarUrl, drinkBarAdminBridge, randomGuestProfile } from './adminBridge';

const MENU_KEYWORDS: readonly string[] = MENU_RECIPE_LIST.map((recipe) => recipe.botKeyword);

let botGuestCursor = 0;
let menuRotateCursor = 0;

function nextBotGuestProfile(): ViewerProfile {
  const name = DEMO_BOT_NAMES[botGuestCursor % DEMO_BOT_NAMES.length];
  botGuestCursor += 1;
  return {
    id: `bot_${name.toLowerCase().replace(/\s+/g, '_')}`,
    nickname: name,
    avatarUrl: buildViewerAvatarUrl(name),
  };
}

function pickAvailableMenuKeyword(): string {
  const snapshot = drinkBarAdminBridge.getLatestSnapshot();
  if (!snapshot) {
    const kw = MENU_KEYWORDS[menuRotateCursor % MENU_KEYWORDS.length];
    menuRotateCursor += 1;
    return kw;
  }
  const stocked = MENU_RECIPE_LIST.filter((r) => isRecipeAvailable(snapshot.inventory, r.id));
  if (stocked.length === 0) {
    const kw = MENU_KEYWORDS[menuRotateCursor % MENU_KEYWORDS.length];
    menuRotateCursor += 1;
    return kw;
  }
  const chosen = stocked[menuRotateCursor % stocked.length];
  menuRotateCursor += 1;
  return chosen.botKeyword;
}

const ICE_CHAT_MODIFIER_MAP: Record<IceLevel, string> = {
  NORMAL: '',
  LESS: ' it da',
  EXTRA: ' nhieu da',
  NONE: ' khong da',
};

export function triggerSpecificOrderSimulation(
  recipeId: RecipeId,
  iceLevel: IceLevel = 'NORMAL',
  source: 'SIMULATOR' | 'AUTOBOT' = 'SIMULATOR'
): void {
  if (drinkBarAdminBridge.isOrdersPaused()) {
    return;
  }
  const user = source === 'AUTOBOT' ? nextBotGuestProfile() : randomGuestProfile();
  const baseKw = RECIPE_MAP[recipeId].botKeyword;
  const text = `${baseKw}${ICE_CHAT_MODIFIER_MAP[iceLevel]}`;
  drinkBarAdminBridge.emitLiveEvent({
    type: 'CHAT',
    source,
    timestamp: Date.now(),
    user,
    text,
    cleanText: text,
  });
}

export function triggerCustomChatSimulation(
  nickname: string,
  commentText: string,
  avatarUrl?: string
): void {
  const cleanComment = commentText.trim();
  if (!cleanComment) return;
  const cleanName = nickname.trim() || 'Minh Anh';
  const userId = `viewer_${cleanName.toLowerCase().replace(/\s+/g, '_')}`;
  const resolvedAvatar = avatarUrl?.trim() || buildViewerAvatarUrl(cleanName);
  drinkBarAdminBridge.emitLiveEvent({
    type: 'CHAT',
    source: 'SIMULATOR',
    timestamp: Date.now(),
    user: {
      id: userId,
      nickname: cleanName,
      avatarUrl: resolvedAvatar,
    },
    text: cleanComment,
    cleanText: cleanComment,
  });
}

export function triggerOrderSimulation(source: 'SIMULATOR' | 'AUTOBOT' = 'SIMULATOR'): void {
  if (drinkBarAdminBridge.isOrdersPaused()) {
    return;
  }
  const user = source === 'AUTOBOT' ? nextBotGuestProfile() : randomGuestProfile();
  const keyword = pickAvailableMenuKeyword();
  drinkBarAdminBridge.emitLiveEvent({
    type: 'CHAT',
    source,
    timestamp: Date.now(),
    user,
    text: keyword,
    cleanText: keyword,
  });
}

/** Push several random orders at once to walk through order-storm level 1 → 2 → exhausted. */
export function triggerOrderStormTest(): void {
  for (let i = 0; i < ORDER_STORM.TEST_ORDER_COUNT; i += 1) {
    window.setTimeout(() => triggerOrderSimulation('SIMULATOR'), i * ORDER_STORM.TEST_ORDER_STAGGER_MS);
  }
}

/** Mishap rate (0–25 %): kept in this admin's localStorage too, so the slider survives a reload. */
export function setMishapRate(mishapRatePercent: number): void {
  try {
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.MISHAP_RATE, String(mishapRatePercent));
  } catch {
    // Ignore localStorage errors
  }
  drinkBarAdminBridge.emitAdminAction('SET_MISHAP_RATE', { mishapRatePercent });
}

export function loadStoredMishapRate(): number | null {
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.MISHAP_RATE);
    const parsed = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function loadStoredIdleAutoOrder(): boolean {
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
    // Ignore localStorage errors
  }
}

export function loadStoredJoinGreeting(): boolean {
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
    // Ignore localStorage errors
  }
}

export function loadStoredTheme(): DrinkBarThemeId {
  return readStoredDrinkBarTheme();
}

export function saveStoredTheme(themeId: DrinkBarThemeId): void {
  saveStoredDrinkBarTheme(themeId);
}

/** Show / hide the sunflower frog on the espresso machine (overlay keeps it in its own localStorage). */
export function triggerFrogMascotEnabled(frogMascotEnabled: boolean): void {
  drinkBarAdminBridge.emitAdminAction('SET_FROG_MASCOT', { frogMascotEnabled });
}

/** Play the frog's shake / frenzy animation for a few seconds on the overlay. */
export function triggerFrogMascotTest(frogMascotTestMode: FrogMascotTestMode): void {
  drinkBarAdminBridge.emitAdminAction('TEST_FROG_MASCOT', { frogMascotTestMode });
}

/** Character model, outfit skin and debug skeleton of the stage barista (overlay keeps the first two). */
export function triggerCharacterSettings(characterSettings: CharacterSettings): void {
  drinkBarAdminBridge.emitAdminAction('SET_CHARACTER_SETTINGS', { characterSettings });
}

/** Admin-only manual pose tuner override, scrub clock and debug joints overlay. */
export function triggerPoseTuner(poseTuner: PoseTunerState): void {
  drinkBarAdminBridge.emitAdminAction('SET_POSE_TUNER', { poseTuner });
}

/** Window sky on the overlay: follow the real clock (`auto`) or force dawn / day / sunset / night to test it. */
export function triggerWindowTimeMode(windowTimeMode: WindowTimeMode): void {
  drinkBarAdminBridge.emitAdminAction('SET_WINDOW_TIME_MODE', { windowTimeMode });
}

/** Ambient weather on the overlay: auto-cycle or lock clear / sunset / rain ASMR / cozy night. */
export function triggerWindowWeatherMode(weatherMode: WeatherMode): void {
  drinkBarAdminBridge.emitAdminAction('SET_WEATHER_MODE', { weatherMode });
}

/** Trigger an immediate outdoor window event (birds, wind gust, or passing rain shower). */
export function triggerWindowNatureEffect(windowNatureTrigger: WindowNatureTriggerKind): void {
  drinkBarAdminBridge.emitAdminAction('TRIGGER_WINDOW_NATURE', { windowNatureTrigger });
}

/** Queue a sample order that always gets this mishap (ignores rate & cooldown). */
export function triggerMishapTest(mishapKind: MishapKind | 'random'): void {
  drinkBarAdminBridge.emitAdminAction('TEST_MISHAP', { mishapKind });
}

export function triggerBaristaExpressionTest(baristaExpression: BaristaExpression): void {
  drinkBarAdminBridge.emitAdminAction('TEST_BARISTA_EXPRESSION', { baristaExpression });
}

export function triggerFlavorChatSimulation(
  source: 'SIMULATOR' | 'AUTOBOT' = 'AUTOBOT'
): void {
  if (drinkBarAdminBridge.isOrdersPaused()) {
    return;
  }
  const user = nextBotGuestProfile();
  const keyword = pickAvailableMenuKeyword();
  const modifiers = ['', '', ' it duong', ' nhieu da'];
  const mod = modifiers[Math.floor(Math.random() * modifiers.length)];
  const text = `${keyword}${mod}`;
  drinkBarAdminBridge.emitLiveEvent({
    type: 'CHAT',
    source,
    timestamp: Date.now(),
    user,
    text,
    cleanText: text,
  });
}

export function triggerJumpBrewStep(progress: number): void {
  drinkBarAdminBridge.emitAdminAction('SET_BREW_PROGRESS', {
    progress,
  });
}

export function triggerMenuCategorySwitch(category: DrinkCategoryId): void {
  drinkBarAdminBridge.emitAdminAction('SET_MENU_CATEGORY', { category });
}

export function triggerSpeakCustomText(
  speechText: string,
  showSpeechBubble = true
): void {
  const clean = speechText.trim().slice(0, GAMEPLAY_LIMITS.MANUAL_TTS_MAX_CHARS).trim();
  if (!clean) return;
  drinkBarAdminBridge.emitAdminAction('SPEAK_CUSTOM_TEXT', {
    speechText: clean,
    showSpeechBubble,
  });
}

function buildSimulatedViewerProfile(
  nickname?: string,
  fallbackName = 'Minh Anh'
): { id: string; nickname: string; avatarUrl?: string } {
  const cleanName = nickname?.trim() || fallbackName;
  const userId = `viewer_${cleanName.toLowerCase().replace(/\s+/g, '_')}`;
  return {
    id: userId,
    nickname: cleanName,
    avatarUrl: buildViewerAvatarUrl(cleanName),
  };
}

export function triggerJoinSimulation(nickname?: string, isFollower = false): void {
  const user = buildSimulatedViewerProfile(nickname, pickVirtualGuestName());
  drinkBarAdminBridge.emitLiveEvent({
    type: 'JOIN',
    source: 'SIMULATOR',
    timestamp: Date.now(),
    user,
    followRole: isFollower ? 1 : 0,
    isFollower,
  });
}

export function triggerFollowSimulation(nickname?: string): void {
  const user = buildSimulatedViewerProfile(nickname);
  drinkBarAdminBridge.emitLiveEvent({
    type: 'FOLLOW',
    source: 'SIMULATOR',
    timestamp: Date.now(),
    user,
  });
}

export function triggerShareSimulation(nickname?: string): void {
  const user = buildSimulatedViewerProfile(nickname);
  drinkBarAdminBridge.emitLiveEvent({
    type: 'SHARE',
    source: 'SIMULATOR',
    timestamp: Date.now(),
    user,
  });
}

export function triggerUnlockUserToppings(
  userIdOrNickname?: string,
  unlocked = true,
  explicitNickname?: string
): void {
  const raw = userIdOrNickname?.trim() ?? '';
  if (explicitNickname?.trim() || raw.toLowerCase().startsWith('viewer_')) {
    const cleanId = raw || buildSimulatedViewerProfile(explicitNickname).id;
    drinkBarAdminBridge.emitAdminAction('UNLOCK_USER_TOPPINGS', {
      userId: cleanId,
      nickname: explicitNickname?.trim() || undefined,
      unlocked,
    });
    return;
  }
  const profile = buildSimulatedViewerProfile(raw);
  drinkBarAdminBridge.emitAdminAction('UNLOCK_USER_TOPPINGS', {
    userId: profile.id,
    nickname: profile.nickname,
    unlocked,
  });
}

export function triggerTikTokDanceTest(
  danceTier: GiftTier = 'LARGE',
  danceStyle?: DanceStyle,
  danceTempoScale?: number
): void {
  drinkBarAdminBridge.emitAdminAction('TRIGGER_TIKTOK_DANCE', {
    danceTier,
    danceStyle,
    danceTempoScale,
  });
}

export function triggerLikeSimulation(
  count = 8,
  source: 'SIMULATOR' | 'AUTOBOT' = 'AUTOBOT'
): void {
  drinkBarAdminBridge.emitLiveEvent({
    type: 'LIKE',
    source,
    timestamp: Date.now(),
    count,
  });
}

function pickGiftDonorProfile(
  source: 'SIMULATOR' | 'AUTOBOT',
  preferredName?: string
): ViewerProfile {
  const snapshot = drinkBarAdminBridge.getLatestSnapshot();
  const cleanPreferred = preferredName?.trim().toLowerCase() ?? '';

  if (snapshot) {
    const candidates: ViewerProfile[] = [
      ...(snapshot.activeDrink ? [snapshot.activeDrink.user] : []),
      ...snapshot.vipQueue.map((o) => o.user),
      ...snapshot.normalQueue.map((o) => o.user),
    ];

    if (cleanPreferred) {
      const matched = candidates.find(
        (u) => u.nickname.trim().toLowerCase() === cleanPreferred
      );
      if (matched) {
        return matched;
      }
    }

    // Upgrade the customer already at the counter/queue instead of spawning a stranger into VIP
    if (snapshot.activeDrink) {
      return snapshot.activeDrink.user;
    }
    if (snapshot.normalQueue.length > 0) {
      return snapshot.normalQueue[0].user;
    }
    if (snapshot.vipQueue.length > 0) {
      return snapshot.vipQueue[0].user;
    }
  }

  return source === 'AUTOBOT' ? nextBotGuestProfile() : randomGuestProfile();
}

export function triggerGiftSmallSimulation(
  source: 'SIMULATOR' | 'AUTOBOT' = 'SIMULATOR',
  preferredName?: string
): void {
  const user = pickGiftDonorProfile(source, preferredName);
  const coins = 1;
  drinkBarAdminBridge.emitLiveEvent({
    type: 'GIFT',
    source,
    timestamp: Date.now(),
    user,
    giftName: 'Rose (Hoa Hồng)',
    coinValue: coins,
    repeatCount: 1,
  });
}

export function triggerGiftMediumSimulation(
  source: 'SIMULATOR' | 'AUTOBOT' = 'SIMULATOR',
  preferredName?: string
): void {
  const user = pickGiftDonorProfile(source, preferredName);
  const coins = 5;
  drinkBarAdminBridge.emitLiveEvent({
    type: 'GIFT',
    source,
    timestamp: Date.now(),
    user,
    giftName: 'Glow Cup Gift (5 Coins)',
    coinValue: coins,
    repeatCount: 1,
  });
}

export function triggerGiftLargeSimulation(
  source: 'SIMULATOR' | 'AUTOBOT' = 'SIMULATOR',
  preferredName?: string
): void {
  const user = pickGiftDonorProfile(source, preferredName);
  const coins = 10;
  drinkBarAdminBridge.emitLiveEvent({
    type: 'GIFT',
    source,
    timestamp: Date.now(),
    user,
    giftName: 'Signature Crown (10 Coins)',
    coinValue: coins,
    repeatCount: 1,
  });
}

/** Admin test for one gift reward rung: the rung's anchor TikTok gift at its coin price (see GIFT_REWARD_LADDER). */
export function triggerGiftRungSimulation(giftName: string, coins: number, preferredName?: string): void {
  const user = pickGiftDonorProfile('SIMULATOR', preferredName);
  drinkBarAdminBridge.emitLiveEvent({
    type: 'GIFT',
    source: 'SIMULATOR',
    timestamp: Date.now(),
    user,
    giftName,
    coinValue: coins,
    repeatCount: 1,
  });
}

/** Gap between the ticks of the simulated Rose combo (well inside GIFT_COMBO_RULES.BURST_WINDOW_MS). */
const ROSE_COMBO_TICK_MS = 80;

/** Admin test for a combo of cheap gifts climbing the ladder: `count` Roses from one viewer, one tick each. */
export function triggerRoseComboSimulation(count: number, preferredName?: string): void {
  const user = pickGiftDonorProfile('SIMULATOR', preferredName);
  for (let i = 1; i <= count; i += 1) {
    window.setTimeout(() => {
      drinkBarAdminBridge.emitLiveEvent({
        type: 'GIFT',
        source: 'SIMULATOR',
        timestamp: Date.now(),
        user,
        giftName: 'Rose',
        coinValue: 1,
        repeatCount: i,
        isStreakEnd: i === count,
      });
    }, (i - 1) * ROSE_COMBO_TICK_MS);
  }
}

/** Plays a gift reward sting in the Admin (listening check; the stage plays its own copy on real gifts). */
export function previewGiftStinger(id: GiftStingerId): void {
  sharedSoundEngine.playGiftStinger(id);
}

export function triggerClearHonoraryOwner(): void {
  drinkBarAdminBridge.emitAdminAction('CLEAR_HONORARY_OWNER');
}

export function triggerGiftSuperSimulation(
  source: 'SIMULATOR' | 'AUTOBOT' = 'SIMULATOR',
  preferredName?: string
): void {
  const user = pickGiftDonorProfile(source, preferredName);
  const coins = 20;
  drinkBarAdminBridge.emitLiveEvent({
    type: 'GIFT',
    source,
    timestamp: Date.now(),
    user,
    giftName: 'Super Idol Star (20 Coins)',
    coinValue: coins,
    repeatCount: 1,
  });
}
