import { normalizeTtsSettings, storeTtsSettings } from '@shared/tts/ttsSettings';
import { isFrogMascotTestMode, storeFrogMascotEnabled } from '@shared/frogMascot';
import { normalizeCharacterSettings, storeCharacterSettings } from '@shared/characterCatalog';
import { setCharacterSettings } from '../engine/riggedBarista';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  isDrinkBarThemeId,
  type DrinkBarThemeId,
} from '@shared/themes';
import { setFrogMascotEnabled, startFrogMascotTest } from '../engine/frogMascotState';
import { triggerManualWindowNature } from '../engine/drawThemeDecor';
import { setWindowTimeMode, setWindowWeatherMode } from '../engine/windowTimeState';
import { isWindowTimeMode } from '@shared/windowTimePhase';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import { io, type Socket } from 'socket.io-client';
import { startBackgroundTicker, type BackgroundTickerHandle } from '@shared/backgroundTicker';
import {
  DRINK_BAR_LOCAL_SYNC_ENDPOINTS,
  DRINK_BAR_SOCKET_EVENTS,
  DRINK_BAR_SYNC_CHANNEL,
  GAMEPLAY_LIMITS,
  IDLE_AUTO_ORDER_RULES,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import { normalizeUserId } from '@shared/queue';
import { DRINK_CATEGORY_MAP } from '@shared/recipes';
import {
  isWeatherMode,
  isWindowNatureTriggerKind,
  type DrinkBarSyncMessage,
  type NormalizedLiveEvent,
  type ViewerProfile,
} from '@shared/types';
import { requestBaristaForceSleep } from '../engine/drinkBarLoop';
import { drinkBarTts } from './ttsEngine';
import { useDrinkBarStore } from '../store/drinkBarStore';
import { markGiftOverlayLiveDetected } from '../store/giftOverlayStore';

interface ServerChatPayload {
  uniqueId?: string;
  userName?: string;
  text?: string;
  rawText?: string;
  avatarUrl?: string;
  userAvatar?: string;
  followRole?: number;
  isFollower?: boolean;
}

interface ServerGiftPayload {
  /** Unique per accepted gift tick; every connected stage gets the same id. */
  eventId?: string;
  uniqueId?: string;
  donorName?: string;
  userName?: string;
  donorAvatarUrl?: string;
  userAvatar?: string;
  avatarUrl?: string;
  giftName?: string;
  coins?: number;
  diamonds?: number;
  streakCount?: number;
  isComboFinal?: boolean;
}

function buildTikTokUserId(uniqueId: string | undefined, nickname: string): string {
  const userKey = (uniqueId || nickname).trim().toLowerCase().replace(/\s+/g, '_');
  return `tt_${userKey}`;
}

interface ServerLikePayload {
  uniqueId?: string;
  count?: number;
  userName?: string;
}

/** game:follow / game:share from the core server. */
interface ServerSocialPayload {
  uniqueId?: string;
  userName?: string;
}

interface ServerJoinPayload {
  uniqueId?: string;
  userName?: string;
  viewerCount?: number;
  topViewerIds?: string[];
  followRole?: number;
  isFollower?: boolean;
}

const MAX_SEEN_EVENT_IDS = 600;
const SNAPSHOT_PUSH_INTERVAL_MS = 850;
const SNAPSHOT_IMMEDIATE_THROTTLE_MS = 120;
const SNAPSHOT_HEARTBEAT_MAX_IDLE_MS = 3500;

const PRIMARY_RECEIVER_ID_PREFIX = 'rx_primary_';
const MIRROR_RECEIVER_ID_PREFIX = 'rx_mirror_';

function createReceiverInstanceId(): string {
  const isMirror = useDrinkBarStore.getState().isMirrorPreview;
  const prefix = isMirror ? MIRROR_RECEIVER_ID_PREFIX : PRIMARY_RECEIVER_ID_PREFIX;
  return `${prefix}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function computeSnapshotFingerprint(s: {
  resetEpoch?: number;
  activeDrink: { orderId: string; progress: number; phase: string } | null;
  vipQueue: readonly unknown[];
  normalQueue: readonly unknown[];
  pendingDances?: readonly unknown[];
  todayDoneCount: number;
  sessionVipCount?: number;
  heartGoalProgress?: number;
  bartenderMood: string;
  danceUntil: number;
  config: {
    language: string;
    brewDurationSec: number;
    ordersPaused?: boolean;
    idleAutoOrderEnabled?: boolean;
    joinGreetingEnabled?: boolean;
    themeId?: DrinkBarThemeId;
    unlimitedInventory: boolean;
    speechBannerDonateOnly?: boolean;
  };
}): string {
  const act = s.activeDrink;
  const pctBucket = act ? Math.floor(act.progress / 3) : -1;
  return `${s.resetEpoch ?? 0}|${act?.orderId ?? ''}|${pctBucket}|${act?.phase ?? ''}|${s.vipQueue.length}|${s.normalQueue.length}|${s.pendingDances?.length ?? 0}|${s.todayDoneCount}|${s.sessionVipCount ?? 0}|${s.heartGoalProgress ?? 0}|${s.bartenderMood}|${s.danceUntil}|${s.config.language}|${s.config.brewDurationSec}|${Boolean(s.config.ordersPaused)}|${Boolean(s.config.idleAutoOrderEnabled)}|${s.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED}|${s.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID}|${s.config.unlimitedInventory}|${s.config.speechBannerDonateOnly ?? true}`;
}

let activeCoreReceiver: DrinkBarCoreReceiver | null = null;
let localVirtualOrderSeq = 0;

export function hasLiveExternalStagePeer(now = Date.now()): boolean {
  return activeCoreReceiver ? activeCoreReceiver.hasLiveExternalPeer(now) : false;
}

export function dispatchIdleVirtualOrder(user: ViewerProfile, text: string): void {
  if (activeCoreReceiver) {
    activeCoreReceiver.emitLocalVirtualOrder(user, text);
    return;
  }
  useDrinkBarStore.getState().processChat(user, text);
}

export class DrinkBarCoreReceiver {
  private readonly instanceId = createReceiverInstanceId();
  private lastExternalSnapshotAt = 0;
  private socket: Socket | null = null;
  private channel: BroadcastChannel | null = null;
  private eventSource: EventSource | null = null;
  private pendingLikes = 0;
  private lastLikeFlushMs = 0;
  private lastImmediatePushAt = 0;
  private lastBroadcastFingerprint = '';
  private lastBroadcastAt = 0;
  private immediatePushTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeStore: (() => void) | null = null;
  private likeBatchTicker: BackgroundTickerHandle | null = null;
  private snapshotTicker: BackgroundTickerHandle | null = null;
  private messageHandler: ((event: MessageEvent<unknown>) => void) | null = null;
  private readonly seenEventIds = new Set<string>();

  public start(): void {
    activeCoreReceiver = this;
    // 1. Direct postMessage listener (Admin :8071 -> Live Preview iframe :8070?mirror=1)
    if (typeof window !== 'undefined') {
      this.messageHandler = (event: MessageEvent<unknown>) => {
        if (!isSyncMessage(event.data)) return;
        this.handleIncomingSync(event.data, 'POST_MESSAGE');
      };
      window.addEventListener('message', this.messageHandler);
    }

    // 2. Same-origin BroadcastChannel (syncs :8070 tabs together)
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(DRINK_BAR_SYNC_CHANNEL);
        this.channel.onmessage = (event: MessageEvent<unknown>) => {
          if (!isSyncMessage(event.data)) return;
          this.handleIncomingSync(event.data, 'BROADCAST');
        };
      } catch (err) {
        console.warn('[DrinkBarCoreReceiver] BroadcastChannel unavailable:', err);
      }
    }

    // 3. Batch LIKE ticker (60ms, active even when tab is inactive)
    this.likeBatchTicker = startBackgroundTicker(
      GAMEPLAY_LIMITS.LIKE_BATCH_INTERVAL_MS,
      () => {
        if (this.pendingLikes <= 0) return;
        const count = this.pendingLikes;
        this.pendingLikes = 0;
        this.lastLikeFlushMs = Date.now();
        useDrinkBarStore.getState().processLikes(count);
      }
    );

    // 4. Periodic snapshot push to Admin (via window.parent & BroadcastChannel)
    this.snapshotTicker = startBackgroundTicker(SNAPSHOT_PUSH_INTERVAL_MS, () => {
      this.broadcastSnapshot();
    });

    // Push key count/queue transitions promptly (throttled to 100ms) so Admin stays 1:1 synced
    this.unsubscribeStore = useDrinkBarStore.subscribe((next, prev) => {
      const didImportantFieldChange =
        next.todayDoneCount !== prev.todayDoneCount ||
        next.resetEpoch !== prev.resetEpoch ||
        next.activeDrink?.orderId !== prev.activeDrink?.orderId ||
        next.activeDrink?.phase !== prev.activeDrink?.phase ||
        next.vipQueue.length !== prev.vipQueue.length ||
        next.normalQueue.length !== prev.normalQueue.length ||
        Boolean(next.config.ordersPaused) !== Boolean(prev.config.ordersPaused) ||
        (next.config.ordersPausedUpdatedAt ?? 0) !== (prev.config.ordersPausedUpdatedAt ?? 0) ||
        Boolean(next.config.idleAutoOrderEnabled) !== Boolean(prev.config.idleAutoOrderEnabled) ||
        (next.config.idleAutoOrderUpdatedAt ?? 0) !== (prev.config.idleAutoOrderUpdatedAt ?? 0) ||
        (next.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED) !==
          (prev.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED) ||
        (next.config.joinGreetingUpdatedAt ?? 0) !== (prev.config.joinGreetingUpdatedAt ?? 0) ||
        (next.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID) !==
          (prev.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID) ||
        (next.config.themeUpdatedAt ?? 0) !== (prev.config.themeUpdatedAt ?? 0);
      if (didImportantFieldChange) {
        this.scheduleImmediateSnapshot();
      }
    });

    // 5. Connect to Local Vite SSE Sync Hub (100% reliable across all tabs/windows & OBS even when BroadcastChannel is partitioned)
    this.connectSseHub();

    // 6. Connect to Core Connect Service (server:4000 via Vite proxy)
    this.connectSocket();
    const initialSnap = useDrinkBarStore.getState().getSnapshot();
    if (!isPristineInitialSnapshot(initialSnap)) {
      this.broadcastSnapshot();
    }
    this.requestExternalSnapshot();
  }

  public stop(): void {
    if (activeCoreReceiver === this) {
      activeCoreReceiver = null;
    }
    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = null;
    }
    if (this.immediatePushTimer) {
      clearTimeout(this.immediatePushTimer);
      this.immediatePushTimer = null;
    }
    if (this.likeBatchTicker) {
      this.likeBatchTicker.stop();
      this.likeBatchTicker = null;
    }
    if (this.snapshotTicker) {
      this.snapshotTicker.stop();
      this.snapshotTicker = null;
    }
    if (this.messageHandler && typeof window !== 'undefined') {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  public hasLiveExternalPeer(now = Date.now()): boolean {
    return (
      this.lastExternalSnapshotAt > 0 &&
      now - this.lastExternalSnapshotAt < IDLE_AUTO_ORDER_RULES.EXTERNAL_PEER_TTL_MS
    );
  }

  public emitLocalVirtualOrder(user: ViewerProfile, text: string): void {
    localVirtualOrderSeq += 1;
    const now = Date.now();
    const eventId = `idle_vorder_${this.instanceId}_${now}_${localVirtualOrderSeq}`;
    const event: NormalizedLiveEvent = {
      type: 'CHAT',
      source: 'AUTOBOT',
      eventId,
      timestamp: now,
      user,
      text,
      cleanText: text,
    };
    const message: DrinkBarSyncMessage = {
      type: 'LIVE_EVENT',
      eventId,
      event,
      timestamp: now,
    };

    this.rememberEventId(eventId);
    this.processNormalizedEvent(event);
    this.scheduleImmediateSnapshot();

    this.dispatchToSharedHubs(message);
  }

  private rememberEventId(eventId: string): boolean {
    if (this.seenEventIds.has(eventId)) {
      return false;
    }
    if (this.seenEventIds.size >= MAX_SEEN_EVENT_IDS) {
      const oldest = this.seenEventIds.values().next().value;
      if (oldest) {
        this.seenEventIds.delete(oldest);
      }
    }
    this.seenEventIds.add(eventId);
    return true;
  }

  private handleIncomingSync(
    msg: DrinkBarSyncMessage,
    origin: 'POST_MESSAGE' | 'BROADCAST' | 'SOCKET' | 'SSE'
  ): void {
    if (msg.type === 'REQUEST_SNAPSHOT') {
      const currentSnap = useDrinkBarStore.getState().getSnapshot();
      if (!isPristineInitialSnapshot(currentSnap)) {
        this.broadcastSnapshot(true);
      }
      return;
    }

    if (msg.type === 'RELAY_TTS' && msg.action === 'DONE') {
      drinkBarTts.notifyRelayedSpeechDone(msg.utteranceId);
      return;
    }

    if (msg.type === 'STATE_SNAPSHOT') {
      if (msg.senderId && msg.senderId === this.instanceId) {
        return;
      }
      const isFromExternalPrimary =
        origin !== 'POST_MESSAGE' &&
        Boolean(msg.senderId?.startsWith(PRIMARY_RECEIVER_ID_PREFIX)) &&
        Boolean(msg.snapshot.config.idleAutoOrderEnabled);
      if (isFromExternalPrimary) {
        this.lastExternalSnapshotAt = Date.now();
      }
      useDrinkBarStore.getState().applyExternalSnapshot(msg.snapshot);
      return;
    }

    if (msg.type === 'RELAY_SFX' || msg.type === 'RELAY_GIFT_STINGER' || msg.type === 'RELAY_TTS') {
      return;
    }

    if (!this.rememberEventId(msg.eventId)) {
      return;
    }

    // Relay live Admin postMessage into same-origin BroadcastChannel (skip preview-only init sync)
    const isPreviewInitSync =
      msg.eventId.startsWith('init_') || msg.eventId.startsWith('hub_init_');
    if (origin === 'POST_MESSAGE' && !isPreviewInitSync && this.channel) {
      try {
        this.channel.postMessage(msg);
      } catch {
        // Ignore closed channel
      }
    }

    if (msg.type === 'LIVE_EVENT') {
      this.processNormalizedEvent({ ...msg.event, eventId: msg.event.eventId ?? msg.eventId });
      this.scheduleImmediateSnapshot();
      return;
    }

    if (msg.type === 'ADMIN_ACTION') {
      this.applyAdminAction(msg, isPreviewInitSync);
      this.scheduleImmediateSnapshot();
    }
  }

  private applyAdminAction(
    msg: Extract<DrinkBarSyncMessage, { type: 'ADMIN_ACTION' }>,
    isSilentInit = false
  ): void {
    const store = useDrinkBarStore.getState();
    const payload = msg.payload ?? {};

    switch (msg.action) {
      case 'SET_LANGUAGE':
        if (payload.language) store.setLanguage(payload.language);
        break;
      case 'SET_MENU_CATEGORY':
        if (payload.category && payload.category in DRINK_CATEGORY_MAP) {
          store.setActiveMenuCategory(payload.category, true);
        }
        break;
      case 'SET_BREW_DURATION':
        if (typeof payload.brewDurationSec === 'number') {
          store.setBrewDuration(payload.brewDurationSec);
        }
        break;
      case 'SET_SFX_ENABLED':
        if (typeof payload.sfxEnabled === 'boolean') {
          store.setSfxEnabled(payload.sfxEnabled);
        }
        break;
      case 'SET_MUSIC_ENABLED':
        if (typeof payload.sfxMusicEnabled === 'boolean') {
          store.setMusicEnabled(payload.sfxMusicEnabled);
        }
        break;
      case 'SET_BGM_ENABLED':
        if (typeof payload.bgmEnabled === 'boolean') {
          store.setBgmEnabled(payload.bgmEnabled);
        }
        break;
      case 'SET_TTS_ENABLED':
        if (typeof payload.ttsEnabled === 'boolean') {
          store.setTtsEnabled(payload.ttsEnabled);
        }
        break;
      case 'SET_MASTER_VOLUME':
        if (typeof payload.masterVolume === 'number') {
          store.setMasterVolume(payload.masterVolume);
        }
        break;
      case 'SET_MIC_MODE':
        if (typeof payload.micMode === 'boolean') {
          store.setMicMode(payload.micMode);
        }
        break;
      case 'SET_SAFE_ZONE':
        if (typeof payload.showSafeZone === 'boolean') {
          store.setShowSafeZone(payload.showSafeZone);
        }
        break;
      case 'SET_VIP_LEADERBOARD':
        if (typeof payload.showVipLeaderboard === 'boolean') {
          store.setShowVipLeaderboard(payload.showVipLeaderboard);
        }
        break;
      case 'SET_SPEECH_BANNER_DONATE_ONLY':
        if (typeof payload.speechBannerDonateOnly === 'boolean') {
          store.setSpeechBannerDonateOnly(payload.speechBannerDonateOnly);
        }
        break;
      case 'SET_GIFT_OVERLAY_SFX_VOLUME':
        if (typeof payload.giftOverlaySfxVolume === 'number') {
          store.setGiftOverlaySfxVolume(payload.giftOverlaySfxVolume);
        }
        break;
      case 'COMPLETE_NOW':
        store.completeNow();
        break;
      case 'ADD_TOPPING':
        store.addTopping(payload.toppingId);
        break;
      case 'NEXT_CUSTOMER':
        store.nextCustomer();
        break;
      case 'CLEAR_SHELF':
        store.clearShelf();
        break;
      case 'RESET_DEFAULT':
        store.resetToDefaultEmpty();
        break;
      case 'FORCE_IDLE_SLEEP':
        store.prepareIdleSleep();
        requestBaristaForceSleep();
        break;
      case 'TRIGGER_RUSH_FATIGUE':
        store.triggerRushFatigue();
        break;
      case 'TRIGGER_TURBO_BOOST':
        store.triggerTurboBoost();
        break;
      case 'CLEAR_HONORARY_OWNER':
        store.clearHonoraryOwner();
        break;
      case 'TRIGGER_TIKTOK_DANCE':
        store.triggerTikTokDance(payload.danceTier, payload.danceStyle, payload.danceTempoScale);
        break;
      case 'SET_BREW_PROGRESS':
        if (typeof payload.progress === 'number') {
          store.setBrewProgress(payload.progress);
        }
        break;
      case 'RESTOCK_RECIPE':
        if (payload.recipeId) {
          store.restockRecipe(payload.recipeId, payload.addMl);
        }
        break;
      case 'RESTOCK_ALL':
        store.restockAll();
        break;
      case 'SET_DEFAULT_CAPACITY':
        if (typeof payload.defaultCapacityMl === 'number') {
          store.setDefaultCapacity(payload.defaultCapacityMl);
        }
        break;
      case 'SET_AUTO_RESTOCK':
        if (typeof payload.autoRestockEnabled === 'boolean') {
          store.setAutoRestock(payload.autoRestockEnabled);
        }
        break;
      case 'SET_UNLIMITED_INVENTORY':
        if (typeof payload.unlimitedInventory === 'boolean') {
          store.setUnlimitedInventory(payload.unlimitedInventory);
        }
        break;
      case 'SET_MAX_ORDERS_PER_USER':
        if (typeof payload.maxOrdersPerUser === 'number') {
          store.setMaxOrdersPerUser(payload.maxOrdersPerUser);
        }
        break;
      case 'SET_ORDERS_PAUSED':
        if (typeof payload.ordersPaused === 'boolean') {
          store.setOrdersPaused(payload.ordersPaused, payload.ordersPausedUpdatedAt, isSilentInit);
        }
        break;
      case 'SET_IDLE_AUTO_ORDER':
        if (typeof payload.idleAutoOrderEnabled === 'boolean') {
          store.setIdleAutoOrderEnabled(
            payload.idleAutoOrderEnabled,
            payload.idleAutoOrderUpdatedAt
          );
        }
        break;
      case 'SET_JOIN_GREETING':
        if (typeof payload.joinGreetingEnabled === 'boolean') {
          store.setJoinGreetingEnabled(
            payload.joinGreetingEnabled,
            payload.joinGreetingUpdatedAt
          );
        }
        break;
      case 'SET_THEME':
        if (isDrinkBarThemeId(payload.themeId)) {
          store.setThemeId(payload.themeId, payload.themeUpdatedAt);
        }
        break;
      case 'SPEAK_CUSTOM_TEXT':
        if (typeof payload.speechText === 'string' && payload.speechText.trim()) {
          store.speakCustomText(payload.speechText, payload.showSpeechBubble ?? true);
        }
        break;
      case 'UNLOCK_USER_TOPPINGS':
        if (typeof payload.userId === 'string' && payload.userId.trim()) {
          store.unlockUserToppings(payload.userId, payload.unlocked ?? true, {
            nickname: payload.nickname,
            forceAnnounce: true,
          });
        }
        break;
      case 'SET_MISHAP_RATE':
        if (typeof payload.mishapRatePercent === 'number') {
          store.setMishapRate(payload.mishapRatePercent);
        }
        break;
      case 'TEST_MISHAP':
        store.testMishap(payload.mishapKind ?? 'random');
        break;
      case 'SET_TTS_SETTINGS':
        if (payload.ttsSettings) {
          // Admin picked a voice engine chain: use it now and keep it for the next OBS start
          const ttsSettings = normalizeTtsSettings(payload.ttsSettings);
          sharedTtsPlayer.setSettings(ttsSettings);
          storeTtsSettings(ttsSettings);
        }
        break;
      case 'SET_FROG_MASCOT':
        if (typeof payload.frogMascotEnabled === 'boolean') {
          setFrogMascotEnabled(payload.frogMascotEnabled);
          storeFrogMascotEnabled(payload.frogMascotEnabled);
        }
        break;
      case 'SET_CHARACTER_SETTINGS':
        if (payload.characterSettings) {
          const characterSettings = normalizeCharacterSettings(payload.characterSettings);
          setCharacterSettings(characterSettings);
          storeCharacterSettings(characterSettings);
        }
        break;
      case 'TEST_FROG_MASCOT':
        if (isFrogMascotTestMode(payload.frogMascotTestMode)) {
          startFrogMascotTest(payload.frogMascotTestMode);
        }
        break;
      case 'SET_WINDOW_TIME_MODE':
        // Test only: kept for this page session, a reload goes back to the real clock
        if (isWindowTimeMode(payload.windowTimeMode)) {
          setWindowTimeMode(payload.windowTimeMode);
        }
        break;
      case 'SET_WEATHER_MODE':
        if (isWeatherMode(payload.weatherMode)) {
          setWindowWeatherMode(payload.weatherMode);
        }
        break;
      case 'TRIGGER_WINDOW_NATURE':
        if (isWindowNatureTriggerKind(payload.windowNatureTrigger)) {
          triggerManualWindowNature(payload.windowNatureTrigger);
        }
        break;
      case 'TEST_BARISTA_EXPRESSION':
        if (payload.baristaExpression) {
          store.testBaristaExpression(payload.baristaExpression);
        }
        break;
    }
  }

  private scheduleImmediateSnapshot(): void {
    const now = Date.now();
    const elapsed = now - this.lastImmediatePushAt;
    if (elapsed >= SNAPSHOT_IMMEDIATE_THROTTLE_MS) {
      this.lastImmediatePushAt = now;
      this.broadcastSnapshot();
      return;
    }
    if (this.immediatePushTimer) {
      return;
    }
    this.immediatePushTimer = setTimeout(() => {
      this.immediatePushTimer = null;
      this.lastImmediatePushAt = Date.now();
      this.broadcastSnapshot();
    }, SNAPSHOT_IMMEDIATE_THROTTLE_MS - elapsed);
  }

  private postToParentFrame(message: DrinkBarSyncMessage): void {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) return;
    try {
      window.parent.postMessage(message, '*');
    } catch {
      // Ignore cross-frame error
    }
  }

  private dispatchToSharedHubs(message: DrinkBarSyncMessage): void {
    if (this.channel) {
      try {
        this.channel.postMessage(message);
      } catch {
        // Ignore closed channel
      }
    }
    if (this.socket?.connected) {
      this.socket.emit(DRINK_BAR_SOCKET_EVENTS.SYNC, message);
    }
    if (typeof fetch !== 'undefined') {
      void fetch(DRINK_BAR_LOCAL_SYNC_ENDPOINTS.EMIT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      }).catch(() => {});
    }
  }

  private requestExternalSnapshot(): void {
    const requestMsg: DrinkBarSyncMessage = {
      type: 'REQUEST_SNAPSHOT',
      timestamp: Date.now(),
    };
    this.postToParentFrame(requestMsg);
    this.dispatchToSharedHubs(requestMsg);
  }

  private broadcastSnapshot(force = false): void {
    const now = Date.now();
    const snapshot = useDrinkBarStore.getState().getSnapshot();
    const fingerprint = computeSnapshotFingerprint(snapshot);
    if (
      !force &&
      fingerprint === this.lastBroadcastFingerprint &&
      now - this.lastBroadcastAt < SNAPSHOT_HEARTBEAT_MAX_IDLE_MS
    ) {
      return;
    }
    this.lastBroadcastFingerprint = fingerprint;
    this.lastBroadcastAt = now;

    const message: DrinkBarSyncMessage = {
      type: 'STATE_SNAPSHOT',
      snapshot,
      senderId: this.instanceId,
      timestamp: now,
    };

    this.postToParentFrame(message);

    // Do not push pristine boot state across shared hubs so newly mounted previews absorb live state instead of overwriting it
    if (isPristineInitialSnapshot(snapshot)) {
      return;
    }

    this.dispatchToSharedHubs(message);
  }

  private connectSseHub(): void {
    if (typeof EventSource === 'undefined' || this.eventSource) return;
    try {
      this.eventSource = new EventSource(DRINK_BAR_LOCAL_SYNC_ENDPOINTS.EVENTS);
      this.eventSource.onmessage = (ev: MessageEvent<string>) => {
        if (ev.data.includes(this.instanceId)) {
          return;
        }
        try {
          const parsed = JSON.parse(ev.data) as unknown;
          if (!isSyncMessage(parsed)) return;
          this.handleIncomingSync(parsed, 'SSE');
        } catch {
          // Ignore malformed SSE payload
        }
      };
    } catch (err) {
      console.warn('[DrinkBarCoreReceiver] SSE Hub unavailable:', err);
    }
  }

  private connectSocket(): void {
    try {
      const socketUrl =
        import.meta.env.VITE_SERVER_URL?.trim() ||
        (typeof window !== 'undefined' ? window.location.origin : '');

      this.socket = io(socketUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 800,
        reconnectionDelayMax: 3000,
        timeout: 2500,
      });

      // Canonical NormalizedLiveEvent stream from Core Connect / Gateway
      this.socket.on('live:event', (event: NormalizedLiveEvent) => {
        this.processNormalizedEvent({ ...event, source: event.source ?? 'REAL' });
      });

      // Cross-process Admin <-> OBS relay via server/
      this.socket.on(DRINK_BAR_SOCKET_EVENTS.SYNC, (msg: unknown) => {
        if (!isSyncMessage(msg)) return;
        this.handleIncomingSync(msg, 'SOCKET');
      });

      // Core server legacy events normalized into NormalizedLiveEvent
      this.socket.on('game:chat', (data: ServerChatPayload) => {
        const nickname = (data.userName || data.uniqueId || 'Guest').trim();
        if (nickname === 'Hệ Thống') return;
        const chatText = data.rawText || data.text || '';
        const followRole = typeof data.followRole === 'number' ? data.followRole : undefined;
        const isFollower = Boolean(data.isFollower) || (followRole !== undefined && followRole >= 1);
        this.processNormalizedEvent({
          type: 'CHAT',
          source: 'REAL',
          timestamp: Date.now(),
          user: {
            id: buildTikTokUserId(data.uniqueId, nickname),
            nickname,
            avatarUrl: data.avatarUrl || data.userAvatar,
          },
          text: chatText,
          cleanText: chatText,
          followRole,
          isFollower,
        });
        this.scheduleImmediateSnapshot();
      });

      this.socket.on('game:gift', (data: ServerGiftPayload) => {
        const nickname = (data.donorName || data.userName || 'VIP').trim();
        const coinValue = Math.max(1, Number(data.coins ?? data.diamonds ?? 1) || 1);
        this.processNormalizedEvent({
          type: 'GIFT',
          eventId: data.eventId,
          source: 'REAL',
          timestamp: Date.now(),
          user: {
            id: buildTikTokUserId(data.uniqueId, nickname),
            nickname,
            avatarUrl: data.donorAvatarUrl || data.userAvatar || data.avatarUrl,
          },
          giftName: data.giftName || 'Gift',
          coinValue,
          repeatCount: data.streakCount ?? 1,
          isStreakEnd: data.isComboFinal,
        });
        this.scheduleImmediateSnapshot();
      });

      this.socket.on('game:like', (data: ServerLikePayload) => {
        const nickname = (data.userName || data.uniqueId || '').trim();
        const user =
          data.uniqueId || nickname
            ? {
                id: buildTikTokUserId(data.uniqueId, nickname || 'guest'),
                nickname: nickname || 'Guest',
              }
            : undefined;
        this.processNormalizedEvent({
          type: 'LIKE',
          source: 'REAL',
          timestamp: Date.now(),
          user,
          count: Math.max(1, Number(data.count) || 1),
        });
      });

      this.socket.on('game:join', (data: ServerJoinPayload) => {
        if (data.uniqueId || data.userName) {
          const nickname = (data.userName || data.uniqueId || 'Guest').trim();
          const followRole = typeof data.followRole === 'number' ? data.followRole : undefined;
          const isFollower = Boolean(data.isFollower) || (followRole !== undefined && followRole >= 1);
          this.processNormalizedEvent({
            type: 'JOIN',
            source: 'REAL',
            timestamp: Date.now(),
            user: {
              id: buildTikTokUserId(data.uniqueId, nickname),
              nickname,
            },
            followRole,
            isFollower,
          });
        }
        const hasViewerCount =
          typeof data.viewerCount === 'number' &&
          Number.isFinite(data.viewerCount) &&
          data.viewerCount > 0;
        const hasTopViewers = Array.isArray(data.topViewerIds) && data.topViewerIds.length > 0;
        if (hasViewerCount || hasTopViewers) {
          this.processNormalizedEvent({
            type: 'ROOM_STATS',
            source: 'REAL',
            timestamp: Date.now(),
            viewerCount: hasViewerCount ? data.viewerCount : undefined,
            activeUserIds: hasTopViewers
              ? data.topViewerIds!.map((id) => buildTikTokUserId(id, id))
              : undefined,
          });
        }
      });

      // Follow / share unlock that viewer's toppings (same user id as their chat orders)
      const forwardSocialEvent = (type: 'FOLLOW' | 'SHARE') => (data: ServerSocialPayload) => {
        if (!data.uniqueId && !data.userName) return;
        const nickname = (data.userName || data.uniqueId || 'Guest').trim();
        this.processNormalizedEvent({
          type,
          source: 'REAL',
          timestamp: Date.now(),
          user: { id: buildTikTokUserId(data.uniqueId, nickname), nickname },
        });
        this.scheduleImmediateSnapshot();
      };
      this.socket.on('game:follow', forwardSocialEvent('FOLLOW'));
      this.socket.on('game:share', forwardSocialEvent('SHARE'));
    } catch (err) {
      console.warn('[DrinkBarCoreReceiver] Socket init warning:', err);
    }
  }

  public processNormalizedEvent(event: NormalizedLiveEvent): void {
    const store = useDrinkBarStore.getState();
    // A real TikTok event means this stage is live: the gift overlay test mode switches off
    if (event.source === 'REAL') markGiftOverlayLiveDetected();

    switch (event.type) {
      case 'CHAT': {
        const text = event.cleanText || event.text || '';
        if (!text.trim()) return;
        const user = event.user ?? { id: 'anon_guest', nickname: 'Guest' };
        const isFollower =
          Boolean(event.isFollower) ||
          (typeof event.followRole === 'number' && event.followRole >= 1);
        store.setLastLiveTicker({
          kind: 'chat',
          text: `💬 ${user.nickname}: ${text.trim()}`,
          ts: event.timestamp || Date.now(),
        });
        store.processChat(user, text, isFollower);
        break;
      }
      case 'LIKE': {
        if (event.user) {
          store.markUsersOnline([normalizeUserId(event.user)]);
        }
        const added = Math.max(1, event.count ?? 1);
        const now = Date.now();
        const likeWho = event.user?.nickname?.trim() || 'Khách';
        store.setLastLiveTicker({
          kind: 'like',
          text: `❤️ ${likeWho} thả ${added} tim`,
          ts: now,
        });
        // Leading-edge immediate reaction: flush first like burst at 0ms, batch rapid follow-up taps within 60ms
        if (this.pendingLikes === 0 && now - this.lastLikeFlushMs >= GAMEPLAY_LIMITS.LIKE_BATCH_INTERVAL_MS) {
          this.lastLikeFlushMs = now;
          store.processLikes(added);
        } else {
          this.pendingLikes += added;
        }
        break;
      }
      case 'JOIN': {
        if (event.user) {
          const isFollower =
            Boolean(event.isFollower) ||
            (typeof event.followRole === 'number' && event.followRole >= 1);
          store.setLastLiveTicker({
            kind: 'join',
            text: `🟢 ${event.user.nickname} vừa vào quán`,
            ts: event.timestamp || Date.now(),
          });
          store.processRoomJoin(event.user, event.source, isFollower);
        }
        break;
      }
      case 'FOLLOW':
      case 'SHARE': {
        if (event.user) {
          const uid = normalizeUserId(event.user);
          store.markUsersOnline([uid]);
          store.unlockUserToppings(uid, true, {
            nickname: event.user.nickname,
            silent: true,
          });
          store.processSocial(event.user, event.type);
        }
        break;
      }
      case 'ROOM_STATS': {
        if (typeof event.viewerCount === 'number' && event.viewerCount > 0) {
          store.updateViewerCount(event.viewerCount);
        }
        if (event.activeUserIds && event.activeUserIds.length > 0) {
          store.markUsersOnline(event.activeUserIds);
        }
        break;
      }
      case 'GIFT': {
        const user = event.user ?? { id: `gift_${Date.now()}`, nickname: 'VIP' };
        const coins = Math.max(1, event.coinValue ?? 1);
        const giftLabel = event.giftName || 'quà';
        const countPrefix = (event.repeatCount ?? 1) > 1 ? `${event.repeatCount}x ` : '';
        store.setLastLiveTicker({
          kind: 'gift',
          text: `🎁 ${user.nickname} tặng ${countPrefix}${giftLabel} (${coins} xu)`,
          ts: event.timestamp || Date.now(),
        });
        store.processGift(user, coins, event.eventId, event.giftName, {
          repeatCount: event.repeatCount,
          isStreakEnd: event.isStreakEnd,
        });
        break;
      }
      default:
        break;
    }
  }
}

function isPristineInitialSnapshot(snapshot: {
  config?: {
    ordersPaused?: boolean;
    ordersPausedUpdatedAt?: number;
    idleAutoOrderEnabled?: boolean;
    idleAutoOrderUpdatedAt?: number;
    joinGreetingUpdatedAt?: number;
    themeId?: DrinkBarThemeId;
    themeUpdatedAt?: number;
  };
  resetEpoch?: number;
  activeDrink: unknown;
  vipQueue: readonly unknown[];
  normalQueue: readonly unknown[];
  todayDoneCount: number;
}): boolean {
  return (
    (snapshot.resetEpoch ?? 0) === 0 &&
    snapshot.activeDrink === null &&
    snapshot.vipQueue.length === 0 &&
    snapshot.normalQueue.length === 0 &&
    snapshot.todayDoneCount === 0 &&
    !snapshot.config?.ordersPaused &&
    (snapshot.config?.ordersPausedUpdatedAt ?? 0) === 0 &&
    !snapshot.config?.idleAutoOrderEnabled &&
    (snapshot.config?.idleAutoOrderUpdatedAt ?? 0) === 0 &&
    (snapshot.config?.joinGreetingUpdatedAt ?? 0) === 0 &&
    (snapshot.config?.themeUpdatedAt ?? 0) === 0 &&
    (snapshot.config?.themeId ?? DEFAULT_DRINK_BAR_THEME_ID) === DEFAULT_DRINK_BAR_THEME_ID
  );
}

function isSyncMessage(value: unknown): value is DrinkBarSyncMessage {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'type' in value &&
      typeof (value as { type: unknown }).type === 'string'
  );
}
