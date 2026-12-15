import { io, type Socket } from 'socket.io-client';
import {
  CHATBOT_PROVIDER_ORDER,
  CHATBOT_PROVIDER_PRESETS,
  CONNECTOR_API_ENDPOINTS,
  DEFAULT_DRINK_BAR_CONFIG,
  DRINK_BAR_CHATBOT_ENDPOINTS,
  DRINK_BAR_LOCAL_SYNC_ENDPOINTS,
  DRINK_BAR_PORTS,
  DRINK_BAR_SOCKET_EVENTS,
  DRINK_BAR_STORAGE_KEYS,
  GAMEPLAY_LIMITS,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import { buildVirtualGuestAvatarUrl, buildVirtualGuestId, pickVirtualGuestName } from '@shared/virtualGuests';
import { shouldAcceptExternalSnapshot } from '@shared/queue';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  isDrinkBarThemeId,
  type DrinkBarThemeId,
} from '@shared/themes';
import { sharedSoundEngine } from '@shared/soundEngine';
import { sharedTtsPlayer } from '@shared/ttsPlayer';
import { validateTtsText } from '@tts-safety/ttsSafetyFilter';
import type {
  ChatbotConfig,
  ChatbotProvider,
  ChatbotProviderSlot,
  ConnectorStatusItem,
  DrinkBarAdminActionName,
  DrinkBarAdminActionPayload,
  DrinkBarLiveState,
  DrinkBarSyncMessage,
  Language,
  LivePlatformId,
  NormalizedLiveEvent,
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

export function buildViewerAvatarUrl(seed: string): string | undefined {
  return buildVirtualGuestAvatarUrl(seed);
}

let randomGuestSeq = 0;

export function randomGuestProfile(): ViewerProfile {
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
          this.lastStatus = {
            ...payload,
            platform: payload.platform ?? 'tiktok',
            connectorId: payload.connectorId ?? 'tiktok',
          };
          this.statusListeners.forEach((cb) => cb(this.lastStatus));
        });

        this.socket.on('live:connector-status', (item: ConnectorStatusItem) => {
          const isStaleDisconnect =
            item.connectorId === 'tiktok' &&
            item.status === 'DISCONNECTED' &&
            Boolean(this.lastStatus.connectorId) &&
            this.lastStatus.connectorId !== 'tiktok';
          if (isStaleDisconnect) return;

          if (item.status !== 'DISCONNECTED' || item.connectorId === this.lastStatus.connectorId) {
            this.lastStatus = {
              status: item.status,
              username: item.targetId || this.lastStatus.username,
              platform: item.platform,
              connectorId: item.connectorId,
              roomId: item.roomId,
              error: item.lastError || undefined,
              attempt: item.reconnectAttempt,
              nextRetryAt: item.nextRetryAt,
            };
            this.statusListeners.forEach((cb) => cb(this.lastStatus));
          }
        });

        this.socket.on('live:connectors-status', (items: ConnectorStatusItem[]) => {
          if (!Array.isArray(items)) return;
          const active = items.find((item) => item.status !== 'DISCONNECTED');
          if (!active) return;
          this.lastStatus = {
            status: active.status,
            username: active.targetId || this.lastStatus.username,
            platform: active.platform,
            connectorId: active.connectorId,
            roomId: active.roomId,
            error: active.lastError || undefined,
            attempt: active.reconnectAttempt,
            nextRetryAt: active.nextRetryAt,
          };
          this.statusListeners.forEach((cb) => cb(this.lastStatus));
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

  public async checkPlatform(
    platform: LivePlatformId,
    targetId?: string,
    config?: Record<string, string>
  ): Promise<TikTokCheckResult> {
    const res = await fetch(CONNECTOR_API_ENDPOINTS.CHECK(platform), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId, config }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      throw new Error(
        body.message || body.error || `HTTP ${res.status}: Không thể kiểm tra Live Connector`
      );
    }
    return (await res.json()) as TikTokCheckResult;
  }

  public async connectPlatform(
    platform: LivePlatformId,
    targetId: string,
    config?: Record<string, string>
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(CONNECTOR_API_ENDPOINTS.CONNECT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform, targetId, config }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body.error };
    }
    return { ok: true };
  }

  public async disconnectPlatform(connectorId: string): Promise<void> {
    await fetch(CONNECTOR_API_ENDPOINTS.DISCONNECT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ connectorId }),
    }).catch(() => {});
  }

  public async checkTikTok(username?: string): Promise<TikTokCheckResult> {
    return this.checkPlatform('tiktok', username);
  }

  public async connectTikTok(username: string): Promise<{ ok: boolean; error?: string }> {
    return this.connectPlatform('tiktok', username);
  }

  public async disconnectTikTok(): Promise<void> {
    const activeId = this.lastStatus.connectorId || 'tiktok';
    await this.disconnectPlatform(activeId);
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

export function stripChatbotKeysForSync(chatbotConfig: ChatbotConfig): ChatbotConfig {
  return {
    ...chatbotConfig,
    apiKey: '',
    providers: chatbotConfig.providers?.map((slot) => ({
      ...slot,
      apiKey: '',
      clearApiKey: undefined,
    })),
  };
}

export function normalizeLoadedChatbotConfig(
  parsed?: Partial<ChatbotConfig> | null
): ChatbotConfig {
  const fallback = DEFAULT_DRINK_BAR_CONFIG.chatbot!;
  if (!parsed) return fallback;
  const validProvider =
    typeof parsed.provider === 'string' &&
    (CHATBOT_PROVIDER_ORDER as readonly string[]).includes(parsed.provider)
      ? parsed.provider
      : fallback.provider;
  const preset = CHATBOT_PROVIDER_PRESETS[validProvider];
  const providers =
    Array.isArray(parsed.providers) && parsed.providers.length > 0
      ? parsed.providers.map((s) => ({
          ...s,
          apiKey: '',
          hasStoredKey: Boolean(s.hasStoredKey),
        }))
      : [
          {
            id: `slot_${validProvider}_0`,
            provider: validProvider,
            enabled: true,
            model: parsed.model?.trim() || preset.defaultModel,
            baseUrl: parsed.baseUrl?.trim() || preset.defaultBaseUrl,
            apiKey: '',
          },
        ];
  return {
    ...fallback,
    ...parsed,
    provider: validProvider,
    baseUrl: parsed.baseUrl?.trim() || preset.defaultBaseUrl,
    apiKey: '',
    providers,
  };
}

export function loadStoredChatbotConfig(): ChatbotConfig {
  const fallback = DEFAULT_DRINK_BAR_CONFIG.chatbot!;
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.CHATBOT_CONFIG);
    if (!raw) return fallback;
    return normalizeLoadedChatbotConfig(JSON.parse(raw) as Partial<ChatbotConfig>);
  } catch {
    return fallback;
  }
}

export function saveStoredChatbotConfig(chatbotConfig: ChatbotConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DRINK_BAR_STORAGE_KEYS.CHATBOT_CONFIG,
      JSON.stringify(stripChatbotKeysForSync(chatbotConfig))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function emitChatbotConfig(chatbotConfig: ChatbotConfig): void {
  const sanitized = stripChatbotKeysForSync({
    ...chatbotConfig,
    updatedAt: Date.now(),
  });
  saveStoredChatbotConfig(sanitized);
  drinkBarAdminBridge.emitAdminAction('SET_CHATBOT_CONFIG', {
    chatbotConfig: sanitized,
  });
}

export async function loadServerChatbotConfig(): Promise<{
  config: ChatbotConfig | null;
  envStatus: Partial<Record<ChatbotProvider, boolean>>;
}> {
  try {
    const res = await fetch(DRINK_BAR_CHATBOT_ENDPOINTS.CONFIG);
    if (!res.ok) return { config: null, envStatus: {} };
    const data = (await res.json()) as {
      ok?: boolean;
      config?: Partial<ChatbotConfig> | null;
      envStatus?: Partial<Record<ChatbotProvider, boolean>>;
    };
    return {
      config: data.ok && data.config ? normalizeLoadedChatbotConfig(data.config) : null,
      envStatus: data.envStatus ?? {},
    };
  } catch {
    return { config: null, envStatus: {} };
  }
}

export async function saveServerChatbotConfig(
  chatbotConfig: ChatbotConfig
): Promise<ChatbotConfig> {
  const withTimestamp: ChatbotConfig = {
    ...chatbotConfig,
    updatedAt: Date.now(),
  };
  try {
    const res = await fetch(DRINK_BAR_CHATBOT_ENDPOINTS.CONFIG, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withTimestamp),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; config?: Partial<ChatbotConfig> };
      if (data.ok && data.config) {
        const masked = normalizeLoadedChatbotConfig(data.config);
        emitChatbotConfig(masked);
        return masked;
      }
    }
  } catch {
    // Fallback to sync without persisting key on server
  }
  const stripped = stripChatbotKeysForSync(withTimestamp);
  emitChatbotConfig(stripped);
  return stripped;
}

export interface ChatbotProviderPingResult {
  ok: boolean;
  provider: ChatbotProvider;
  model: string;
  latencyMs: number;
  reply?: string;
  error?: string;
}

export async function pingChatbotProvider(
  slot: ChatbotProviderSlot
): Promise<ChatbotProviderPingResult> {
  try {
    const res = await fetch(DRINK_BAR_CHATBOT_ENDPOINTS.TEST_PROVIDER, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(slot),
    });
    const data = (await res.json()) as ChatbotProviderPingResult;
    return data;
  } catch (err) {
    return {
      ok: false,
      provider: slot.provider,
      model: slot.model,
      latencyMs: 0,
      error: err instanceof Error ? err.message : 'NETWORK_ERROR',
    };
  }
}

export interface ChatbotTestReplyResult {
  ok: boolean;
  reply?: string;
  provider?: ChatbotProvider;
  model?: string;
  error?: string;
}

export async function triggerTestChatbotReply(
  nickname: string,
  text: string,
  chatbotConfig: ChatbotConfig,
  language: Language
): Promise<ChatbotTestReplyResult> {
  const cleanUser = nickname.trim() || 'Minh Anh';
  const cleanText = text.trim();
  if (!cleanText) {
    return { ok: false, error: 'EMPTY_COMMENT' };
  }

  try {
    const res = await fetch(DRINK_BAR_CHATBOT_ENDPOINTS.REPLY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: cleanUser,
        comment: cleanText,
        language,
        provider: chatbotConfig.provider,
        model: chatbotConfig.model,
        baseUrl: chatbotConfig.baseUrl,
        providers: chatbotConfig.providers,
        personaPrompt: chatbotConfig.personaPrompt,
        maxReplyChars: chatbotConfig.maxReplyChars,
        isTest: true,
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      reply?: string;
      provider?: ChatbotProvider;
      model?: string;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.reply) {
      return {
        ok: false,
        provider: data.provider ?? chatbotConfig.provider,
        model: data.model,
        error: data.error || `HTTP_${res.status}`,
      };
    }

    const safety = validateTtsText(data.reply, { maxChars: chatbotConfig.maxReplyChars });
    if (!safety.allowed || !safety.cleanedText) {
      return {
        ok: false,
        provider: data.provider ?? chatbotConfig.provider,
        model: data.model,
        error: 'BLOCKED_BY_SAFETY_FILTER',
      };
    }

    drinkBarAdminBridge.emitAdminAction('SPEAK_CUSTOM_TEXT', {
      speechText: safety.cleanedText,
      showSpeechBubble: true,
    });

    return {
      ok: true,
      reply: safety.cleanedText,
      provider: data.provider ?? chatbotConfig.provider,
      model: data.model,
    };
  } catch (err) {
    return {
      ok: false,
      provider: chatbotConfig.provider,
      error: err instanceof Error ? err.message : 'NETWORK_ERROR',
    };
  }
}

export * from './liveSimulator';
