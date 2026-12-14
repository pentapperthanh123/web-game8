import { io, type Socket } from 'socket.io-client';
import {
  DEMO_BOT_NAMES,
  DRINK_BAR_LOCAL_SYNC_ENDPOINTS,
  DRINK_BAR_PORTS,
  DRINK_BAR_SOCKET_EVENTS,
  DRINK_BAR_STORAGE_KEYS,
  GAMEPLAY_LIMITS,
  ORDER_STORM,
  ROOM_JOIN_GREETING_RULES,
  TIKTOK_API_ENDPOINTS,
} from '@shared/config';
import { MENU_RECIPE_LIST, RECIPE_MAP } from '@shared/recipes';
import { buildVirtualGuestAvatarUrl, buildVirtualGuestId, pickVirtualGuestName } from '@shared/virtualGuests';
import { isRecipeAvailable } from '@shared/inventory';
import { shouldAcceptExternalSnapshot } from '@shared/queue';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  isDrinkBarThemeId,
  readStoredDrinkBarTheme,
  saveStoredDrinkBarTheme,
  type DrinkBarThemeId,
} from '@shared/themes';
import type { FrogMascotTestMode } from '@shared/frogMascot';
import type { CharacterSettings } from '@shared/characterCatalog';
import type { WeatherMode, WindowNatureTriggerKind } from '@shared/types';
import type { WindowTimeMode } from '@shared/windowTimePhase';
import { sharedSoundEngine } from '@shared/soundEngine';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import type {
  BaristaExpression,
  DanceStyle,
  DrinkCategoryId,
  MishapKind,
  DrinkBarAdminActionName,
  DrinkBarAdminActionPayload,
  DrinkBarLiveState,
  DrinkBarSyncMessage,
  GiftStingerId,
  GiftTier,
  IceLevel,
  NormalizedLiveEvent,
  RecipeId,
  TikTokCheckResult,
  TikTokStatusPayload,
  ViewerProfile,
} from '@shared/types';

type SnapshotListener = (snapshot: DrinkBarLiveState) => void;
type StatusListener = (status: TikTokStatusPayload) => void;

let syncSeq = 0;

function createEventId(prefix: string): string {
  syncSeq += 1;
  return `${prefix}_${Date.now()}_${syncSeq}`;
}

function buildViewerAvatarUrl(seed: string): string | undefined {
  return buildVirtualGuestAvatarUrl(seed);
}

let randomGuestSeq = 0;

function randomGuestProfile(): ViewerProfile {
  const nickname = pickVirtualGuestName();
  randomGuestSeq += 1;
  return {
    id: buildVirtualGuestId('guest_', nickname, randomGuestSeq),
    nickname,
    avatarUrl: buildViewerAvatarUrl(nickname),
  };
}

function computeAdminSnapshotKey(s: DrinkBarLiveState): string {
  const act = s.activeDrink;
  const pct = act ? Math.floor(act.progress / 3) : -1;
  return `${s.resetEpoch ?? 0}|${act?.orderId ?? ''}|${pct}|${act?.phase ?? ''}|${s.vipQueue.length}|${s.normalQueue.length}|${s.finishedShelf.length}|${s.todayDoneCount}|${s.sessionVipCount ?? 0}|${s.heartGoalProgress ?? 0}|${s.bartenderMood}|${s.config.language}|${s.config.themeId ?? DEFAULT_DRINK_BAR_THEME_ID}|${s.config.brewDurationSec}|${Boolean(s.config.ordersPaused)}|${Boolean(s.config.idleAutoOrderEnabled)}|${s.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED}|${s.config.unlimitedInventory}|${s.config.maxOrdersPerUser}`;
}

class DrinkBarAdminBridge {
  private socket: Socket | null = null;
  private eventSource: EventSource | null = null;
  private previewIframe: HTMLIFrameElement | null = null;
  private messageHandler: ((event: MessageEvent<unknown>) => void) | null = null;
  private readonly snapshotListeners = new Set<SnapshotListener>();
  private readonly statusListeners = new Set<StatusListener>();
  private latestSnapshot: DrinkBarLiveState | null = null;
  private latestSnapshotKey = '';
  private localOrdersPaused: { value: boolean; updatedAt: number } | null = null;
  private localIdleAutoOrder: { value: boolean; updatedAt: number } | null = null;
  private localJoinGreeting: { value: boolean; updatedAt: number } | null = null;
  private localTheme: { value: DrinkBarThemeId; updatedAt: number } | null = null;
  private danceEndTimer: ReturnType<typeof setTimeout> | null = null;
  private lastStatus: TikTokStatusPayload = {
    status: 'DISCONNECTED',
    username: '',
  };

  public getLatestSnapshot(): DrinkBarLiveState | null {
    return this.latestSnapshot;
  }

  public isOrdersPaused(): boolean {
    if (this.localOrdersPaused) {
      return this.localOrdersPaused.value;
    }
    return Boolean(this.latestSnapshot?.config.ordersPaused);
  }

  public start(): void {
    if (typeof window !== 'undefined' && !this.messageHandler) {
      this.messageHandler = (event: MessageEvent<unknown>) => {
        const data = event.data;
        if (!data || typeof data !== 'object' || !('type' in data)) return;
        const msg = data as DrinkBarSyncMessage;
        if (msg.type === 'STATE_SNAPSHOT') {
          this.acceptIncomingSnapshot(msg.snapshot);
        } else if (msg.type === 'RELAY_SFX') {
          if (!this.previewIframe) return;
          sharedSoundEngine.play(msg.kind, msg.tier, msg.danceStyle, msg.pitchScale, msg.danceDurationMs, msg.danceStartedAt);
        } else if (msg.type === 'RELAY_GIFT_STINGER') {
          if (!this.previewIframe) return;
          sharedSoundEngine.playGiftStinger(msg.id);
        } else if (msg.type === 'RELAY_TTS') {
          if (!this.previewIframe) return;
          handleRelayedTts(msg, (utteranceId) => {
            if (this.previewIframe?.contentWindow) {
              try {
                this.previewIframe.contentWindow.postMessage(
                  {
                    type: 'RELAY_TTS',
                    action: 'DONE',
                    utteranceId,
                    timestamp: Date.now(),
                  } satisfies DrinkBarSyncMessage,
                  '*'
                );
              } catch {
                // Ignore cross-frame error
              }
            }
          });
        }
      };
      window.addEventListener('message', this.messageHandler);
    }

    if (!this.socket) {
      try {
        const serverOrigin =
          import.meta.env.VITE_SERVER_URL?.trim() ||
          (typeof window !== 'undefined' ? window.location.origin : '');
    this.socket = io(serverOrigin, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 800,
          reconnectionDelayMax: 3000,
          timeout: 2500,
        });

        this.socket.on('tiktok:status', (payload: TikTokStatusPayload) => {
          this.lastStatus = payload;
          this.statusListeners.forEach((cb) => cb(payload));
        });

        this.socket.on(DRINK_BAR_SOCKET_EVENTS.SYNC, (raw: unknown) => {
          if (!raw || typeof raw !== 'object' || !('type' in raw)) return;
          const msg = raw as DrinkBarSyncMessage;
          if (msg.type === 'STATE_SNAPSHOT') {
            this.acceptIncomingSnapshot(msg.snapshot);
          }
        });
      } catch {
        // Core server optional during offline local testing
      }
    }

    if (typeof EventSource !== 'undefined' && !this.eventSource) {
      try {
        const clientHubEventsUrl = `${getClientStageUrl(false)}${DRINK_BAR_LOCAL_SYNC_ENDPOINTS.EVENTS}`;
        this.eventSource = new EventSource(clientHubEventsUrl);
        this.eventSource.onmessage = (ev: MessageEvent<string>) => {
          try {
            const parsed = JSON.parse(ev.data) as DrinkBarSyncMessage;
            if (parsed.type === 'STATE_SNAPSHOT') {
              this.acceptIncomingSnapshot(parsed.snapshot);
            }
          } catch {
            // Ignore malformed SSE message
          }
        };
      } catch {
        // Ignore SSE init warning
      }
    }
  }

  public stop(): void {
    if (this.danceEndTimer) {
      clearTimeout(this.danceEndTimer);
      this.danceEndTimer = null;
    }
    sharedSoundEngine.setExternalDanceActive(false);
    if (this.messageHandler && typeof window !== 'undefined') {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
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

  public setPreviewIframe(iframe: HTMLIFrameElement | null): void {
    this.previewIframe = iframe;
    if (!iframe) {
      sharedTtsPlayer.stopAll();
      return;
    }
    if (iframe.contentWindow) {
      if (this.latestSnapshot) {
        try {
          iframe.contentWindow.postMessage(
            {
              type: 'STATE_SNAPSHOT',
              snapshot: this.latestSnapshot,
              timestamp: Date.now(),
            } satisfies DrinkBarSyncMessage,
            '*'
          );
        } catch {
          // Ignore cross-frame timing error
        }
      }
      this.requestSnapshot();
    }
  }

  public requestSnapshot(): void {
    if (!this.previewIframe?.contentWindow) return;
    try {
      this.previewIframe.contentWindow.postMessage(
        { type: 'REQUEST_SNAPSHOT', timestamp: Date.now() } satisfies DrinkBarSyncMessage,
        '*'
      );
    } catch {
      // Ignore frame timing error
    }
  }

  private syncAdminBgmForDance(danceUntil: number): void {
    if (this.danceEndTimer) {
      clearTimeout(this.danceEndTimer);
      this.danceEndTimer = null;
    }
    const remainingMs = danceUntil - Date.now();
    if (remainingMs <= 0) {
      sharedSoundEngine.setExternalDanceActive(false);
      return;
    }
    sharedSoundEngine.setExternalDanceActive(true);
    this.danceEndTimer = setTimeout(() => {
      this.danceEndTimer = null;
      sharedSoundEngine.setExternalDanceActive(false);
    }, remainingMs + 50);
  }

  private acceptIncomingSnapshot(incoming: DrinkBarLiveState): void {
    if (!shouldAcceptExternalSnapshot(this.latestSnapshot, incoming)) {
      return;
    }
    const incomingPausedTs = incoming.config.ordersPausedUpdatedAt ?? 0;
    let resolvedIncoming = incoming;
    if (this.localOrdersPaused && incomingPausedTs < this.localOrdersPaused.updatedAt) {
      resolvedIncoming = {
        ...incoming,
        config: {
          ...incoming.config,
          ordersPaused: this.localOrdersPaused.value,
          ordersPausedUpdatedAt: this.localOrdersPaused.updatedAt,
        },
      };
    } else if (
      incomingPausedTs > (this.localOrdersPaused?.updatedAt ?? 0) ||
      (!this.localOrdersPaused && incoming.config.ordersPaused)
    ) {
      this.localOrdersPaused = {
        value: Boolean(incoming.config.ordersPaused),
        updatedAt: incomingPausedTs,
      };
    }

    const incomingIdleAutoTs = resolvedIncoming.config.idleAutoOrderUpdatedAt ?? 0;
    if (this.localIdleAutoOrder && incomingIdleAutoTs < this.localIdleAutoOrder.updatedAt) {
      resolvedIncoming = {
        ...resolvedIncoming,
        config: {
          ...resolvedIncoming.config,
          idleAutoOrderEnabled: this.localIdleAutoOrder.value,
          idleAutoOrderUpdatedAt: this.localIdleAutoOrder.updatedAt,
        },
      };
    } else if (
      incomingIdleAutoTs > (this.localIdleAutoOrder?.updatedAt ?? 0) ||
      (!this.localIdleAutoOrder && resolvedIncoming.config.idleAutoOrderEnabled)
    ) {
      this.localIdleAutoOrder = {
        value: Boolean(resolvedIncoming.config.idleAutoOrderEnabled),
        updatedAt: incomingIdleAutoTs,
      };
    }

    const incomingJoinGreetTs = resolvedIncoming.config.joinGreetingUpdatedAt ?? 0;
    const incomingJoinGreetVal =
      resolvedIncoming.config.joinGreetingEnabled ?? ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED;
    if (this.localJoinGreeting && incomingJoinGreetTs < this.localJoinGreeting.updatedAt) {
      resolvedIncoming = {
        ...resolvedIncoming,
        config: {
          ...resolvedIncoming.config,
          joinGreetingEnabled: this.localJoinGreeting.value,
          joinGreetingUpdatedAt: this.localJoinGreeting.updatedAt,
        },
      };
    } else if (
      incomingJoinGreetTs > (this.localJoinGreeting?.updatedAt ?? 0) ||
      (!this.localJoinGreeting && incomingJoinGreetVal !== ROOM_JOIN_GREETING_RULES.DEFAULT_ENABLED)
    ) {
      this.localJoinGreeting = {
        value: incomingJoinGreetVal,
        updatedAt: incomingJoinGreetTs,
      };
    }

    const incomingThemeTs = resolvedIncoming.config.themeUpdatedAt ?? 0;
    const incomingThemeVal: DrinkBarThemeId = isDrinkBarThemeId(resolvedIncoming.config.themeId)
      ? resolvedIncoming.config.themeId
      : DEFAULT_DRINK_BAR_THEME_ID;
    if (this.localTheme && incomingThemeTs < this.localTheme.updatedAt) {
      resolvedIncoming = {
        ...resolvedIncoming,
        config: {
          ...resolvedIncoming.config,
          themeId: this.localTheme.value,
          themeUpdatedAt: this.localTheme.updatedAt,
        },
      };
    } else if (
      incomingThemeTs > (this.localTheme?.updatedAt ?? 0) ||
      (!this.localTheme && incomingThemeVal !== DEFAULT_DRINK_BAR_THEME_ID)
    ) {
      this.localTheme = {
        value: incomingThemeVal,
        updatedAt: incomingThemeTs,
      };
    }
    this.syncAdminBgmForDance(resolvedIncoming.danceUntil);
    const nextKey = computeAdminSnapshotKey(resolvedIncoming);
    this.latestSnapshot = resolvedIncoming;
    if (nextKey === this.latestSnapshotKey) {
      return;
    }
    this.latestSnapshotKey = nextKey;
    this.snapshotListeners.forEach((cb) => cb(resolvedIncoming));
  }

  public subscribeSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    if (this.latestSnapshot) {
      listener(this.latestSnapshot);
    }
    this.requestSnapshot();
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public subscribeTikTokStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.lastStatus);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private dispatchSync(msg: DrinkBarSyncMessage): void {
    // 1. Direct postMessage to embedded Mirror Preview iframe (:8070?mirror=1)
    if (this.previewIframe?.contentWindow) {
      try {
        this.previewIframe.contentWindow.postMessage(msg, '*');
      } catch {
        // Ignore cross-frame error
      }
    }

    // 2. Socket.IO relay via Core Connect server (:4000) when running
    if (this.socket?.connected) {
      this.socket.emit(DRINK_BAR_SOCKET_EVENTS.SYNC, msg);
    }

    // 3. Built-in Vite HTTP/SSE Hub relay on Client Stage (:8070) — syncs all standalone :8070 tabs & OBS browser sources even when Preview is hidden!
    if (typeof fetch !== 'undefined') {
      const clientHubEmitUrl = `${getClientStageUrl(false)}${DRINK_BAR_LOCAL_SYNC_ENDPOINTS.EMIT}`;
      void fetch(clientHubEmitUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg),
      }).catch(() => {});
    }
  }

  public emitLiveEvent(event: NormalizedLiveEvent): void {
    if (this.previewIframe) {
      void sharedSoundEngine.unlock(false);
    }
    this.dispatchSync({
      type: 'LIVE_EVENT',
      eventId: createEventId('ev'),
      event,
      timestamp: Date.now(),
    });
  }

  public syncLocalAudioConfig(payload: DrinkBarAdminActionPayload): void {
    if (typeof payload.sfxEnabled === 'boolean') {
      sharedSoundEngine.setSfxEnabled(payload.sfxEnabled);
    }
    if (typeof payload.sfxMusicEnabled === 'boolean') {
      sharedSoundEngine.setMusicEnabled(payload.sfxMusicEnabled);
    }
    if (typeof payload.bgmEnabled === 'boolean') {
      sharedSoundEngine.setBgmEnabled(payload.bgmEnabled);
    }
    if (typeof payload.ttsEnabled === 'boolean' && !payload.ttsEnabled) {
      sharedTtsPlayer.stopAll();
    }
    if (typeof payload.masterVolume === 'number') {
      sharedSoundEngine.setMasterVolume(payload.masterVolume);
    }
    if (typeof payload.micMode === 'boolean') {
      sharedSoundEngine.setMicMode(payload.micMode);
    }
    if (isDrinkBarThemeId(payload.themeId)) {
      sharedSoundEngine.setTheme(payload.themeId);
    }
  }

  public emitAdminAction(
    action: DrinkBarAdminActionName,
    payload?: DrinkBarAdminActionPayload
  ): void {
    if (this.previewIframe) {
      void sharedSoundEngine.unlock(false);
    }
    if (action === 'SET_ORDERS_PAUSED' && typeof payload?.ordersPaused === 'boolean') {
      const updatedAt = payload.ordersPausedUpdatedAt ?? Date.now();
      this.localOrdersPaused = {
        value: payload.ordersPaused,
        updatedAt,
      };
      if (this.latestSnapshot) {
        this.latestSnapshot = {
          ...this.latestSnapshot,
          config: {
            ...this.latestSnapshot.config,
            ordersPaused: payload.ordersPaused,
            ordersPausedUpdatedAt: updatedAt,
          },
        };
      }
    }
    if (action === 'SET_IDLE_AUTO_ORDER' && typeof payload?.idleAutoOrderEnabled === 'boolean') {
      const updatedAt = payload.idleAutoOrderUpdatedAt ?? Date.now();
      this.localIdleAutoOrder = {
        value: payload.idleAutoOrderEnabled,
        updatedAt,
      };
      if (this.latestSnapshot) {
        this.latestSnapshot = {
          ...this.latestSnapshot,
          config: {
            ...this.latestSnapshot.config,
            idleAutoOrderEnabled: payload.idleAutoOrderEnabled,
            idleAutoOrderUpdatedAt: updatedAt,
          },
        };
      }
    }
    if (action === 'SET_JOIN_GREETING' && typeof payload?.joinGreetingEnabled === 'boolean') {
      const updatedAt = payload.joinGreetingUpdatedAt ?? Date.now();
      this.localJoinGreeting = {
        value: payload.joinGreetingEnabled,
        updatedAt,
      };
      if (this.latestSnapshot) {
        this.latestSnapshot = {
          ...this.latestSnapshot,
          config: {
            ...this.latestSnapshot.config,
            joinGreetingEnabled: payload.joinGreetingEnabled,
            joinGreetingUpdatedAt: updatedAt,
          },
        };
      }
    }
    if (action === 'SET_THEME' && isDrinkBarThemeId(payload?.themeId)) {
      const updatedAt = payload.themeUpdatedAt ?? Date.now();
      this.localTheme = {
        value: payload.themeId,
        updatedAt,
      };
      if (this.latestSnapshot) {
        this.latestSnapshot = {
          ...this.latestSnapshot,
          config: {
            ...this.latestSnapshot.config,
            themeId: payload.themeId,
            themeUpdatedAt: updatedAt,
          },
        };
      }
    }
    if (payload) {
      this.syncLocalAudioConfig(payload);
    }
    this.dispatchSync({
      type: 'ADMIN_ACTION',
      eventId: createEventId('act'),
      action,
      payload,
      timestamp: Date.now(),
    });
  }

  public syncConfigToPreviewOnly(
    action: DrinkBarAdminActionName,
    payload: DrinkBarAdminActionPayload
  ): void {
    this.syncLocalAudioConfig(payload);
    if (!this.previewIframe?.contentWindow) return;
    try {
      this.previewIframe.contentWindow.postMessage(
        {
          type: 'ADMIN_ACTION',
          eventId: createEventId('init'),
          action,
          payload,
          timestamp: Date.now(),
        } satisfies DrinkBarSyncMessage,
        '*'
      );
    } catch {
      // Ignore frame timing error
    }
  }

  public async checkTikTok(username?: string): Promise<TikTokCheckResult> {
    const res = await fetch(TIKTOK_API_ENDPOINTS.CHECK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      throw new Error(
        body.message || body.error || `HTTP ${res.status}: Không thể kiểm tra TikTok Connector`
      );
    }
    return (await res.json()) as TikTokCheckResult;
  }

  public async connectTikTok(username: string): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(TIKTOK_API_ENDPOINTS.CONNECT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body.error };
    }
    return { ok: true };
  }

  public async disconnectTikTok(): Promise<void> {
    await fetch(TIKTOK_API_ENDPOINTS.DISCONNECT, { method: 'POST' }).catch(() => {});
  }
}

function handleRelayedTts(
  msg: Extract<DrinkBarSyncMessage, { type: 'RELAY_TTS' }>,
  onDone?: (utteranceId?: number) => void
): void {
  if (msg.action === 'CANCEL') {
    sharedTtsPlayer.stopAll();
    return;
  }
  if (msg.action === 'DONE' || !msg.text) return;
  // Allow overlapping voices so newly completed cups never chop off the tail of the previous sentence
  void sharedTtsPlayer.speak({
    text: msg.text,
    fallbackTexts: msg.fallbackTexts,
    language: msg.language ?? 'VI',
    emotion: msg.emotion,
    rate: msg.rate ?? GAMEPLAY_LIMITS.TTS_RATE,
    pitch: msg.pitch ?? GAMEPLAY_LIMITS.TTS_PITCH,
    volume: msg.volume ?? GAMEPLAY_LIMITS.NORMAL_VOLUME_GAIN,
    allowIframeRelay: false,
    onFinish: () => {
      onDone?.(msg.utteranceId);
    },
  });
}

export const drinkBarAdminBridge = new DrinkBarAdminBridge();

export function getClientStageUrl(isMirror = false): string {
  const base =
    typeof window === 'undefined'
      ? `http://localhost:${DRINK_BAR_PORTS.CLIENT}`
      : `${window.location.protocol}//${window.location.hostname || 'localhost'}:${DRINK_BAR_PORTS.CLIENT}`;
  return isMirror ? `${base}?mirror=1` : base;
}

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
