import { EventDeduper } from '../services/eventDeduper.js';
import { getErrorMessage } from '../utils/payloadSanitizers.js';
import { CONNECTOR_ROOM, CONNECTOR_SOCKET_EVENT, normalizeCoinsForPlatform } from './connectorConfig.js';
import { ConnectorRegistry } from './connectorRegistry.js';
import {
  LIVE_PLATFORM,
  type ConnectorCheckResult,
  type ConnectorConnectOptions,
  type ConnectorRuntimeState,
  type ConnectorStatusUpdate,
  type LivePlatform,
  type NormalizedEventType,
  type NormalizedLiveEvent,
} from './types.js';

export interface LivePipelineSink {
  handleChat(input: {
    platform?: string;
    uniqueId?: string;
    nickname?: string;
    userAvatarUrl?: string;
    comment: string;
    fansLevel?: number;
    followRole?: number;
    isFollower?: boolean;
  }): unknown;
  handleGift(input: {
    platform?: string;
    uniqueId?: string;
    nickname?: string;
    userAvatarUrl?: string;
    giftId?: string | number;
    giftName?: string;
    diamondCount?: number;
    giftType?: number;
    repeatCount?: number;
    repeatEnd?: boolean;
    fansLevel?: number;
  }): unknown;
  handleLike(input: {
    platform?: string;
    uniqueId?: string;
    nickname?: string;
    userAvatarUrl?: string;
    likeCount?: number;
  }): unknown;
  handleFollow(input: {
    platform?: string;
    uniqueId?: string;
    nickname?: string;
  }): unknown;
  handleShare(input: {
    platform?: string;
    uniqueId?: string;
    nickname?: string;
  }): unknown;
  getStats(): unknown;
}

export interface ConnectorManagerDeps {
  registry: ConnectorRegistry;
  pipeline: LivePipelineSink;
  emit: (eventName: string, payload: unknown) => void;
  emitToRoom?: (room: string, eventName: string, payload: unknown) => void;
  deduper?: EventDeduper;
}

const VALID_SIM_TYPES: ReadonlySet<NormalizedEventType> = new Set([
  'CHAT',
  'GIFT',
  'LIKE',
  'FOLLOW',
  'SHARE',
  'JOIN',
  'ROOM_STATS',
]);

/**
 * Orchestrates multiple concurrent platform connectors, normalizes their events
 * (dedupe, currency -> coins, platform-scoped viewer identity), and feeds the game pipeline.
 */
export class ConnectorManager {
  private readonly states = new Map<string, ConnectorRuntimeState>();
  private readonly dynamicIds = new Set<string>();
  private readonly deduper: EventDeduper;

  constructor(private readonly deps: ConnectorManagerDeps) {
    this.deduper = deps.deduper ?? new EventDeduper();
    for (const meta of deps.registry.listMeta()) {
      this.states.set(meta.id, {
        connectorId: meta.id,
        platform: meta.platform,
        label: meta.label,
        status: 'DISCONNECTED',
        targetId: '',
        lastError: '',
        reconnectAttempt: 0,
        nextRetryAt: null,
        eventsReceived: 0,
        lastEventAt: null,
      });
    }
  }

  public getRegistry(): ConnectorRegistry {
    return this.deps.registry;
  }

  public getStates(): ConnectorRuntimeState[] {
    return Array.from(this.states.values(), (state) => ({ ...state }));
  }

  public getState(connectorId: string): ConnectorRuntimeState | undefined {
    const state = this.states.get(connectorId);
    return state ? { ...state } : undefined;
  }

  public async connect(connectorId: string, options: ConnectorConnectOptions): Promise<ConnectorRuntimeState> {
    const connector = this.deps.registry.get(connectorId);
    if (!connector) {
      throw new Error(`Unknown connector: ${connectorId}`);
    }

    const cleanTarget = options.targetId.trim();
    if (!cleanTarget) {
      throw new Error('targetId is required');
    }

    this.updateState(connectorId, {
      status: 'CONNECTING',
      targetId: cleanTarget,
      error: '',
      attempt: 0,
      nextRetryAt: null,
    });

    try {
      await connector.connect(
        { targetId: cleanTarget, config: options.config },
        {
          onEvent: (event) => this.ingestEvent(event),
          onStatus: (update) => this.updateState(connectorId, update),
        }
      );
    } catch (error) {
      const message = getErrorMessage(error, `Failed to connect ${connectorId}`);
      this.updateState(connectorId, { status: 'ERROR', error: message });
      throw error;
    }

    return this.getState(connectorId)!;
  }

  public getOrCreateDynamicConnector(platform: LivePlatform, instanceId: string): ConnectorRuntimeState {
    const cleanId = instanceId.trim();
    if (!cleanId) {
      throw new Error('instanceId is required');
    }
    if (!this.deps.registry.has(cleanId)) {
      const created = this.deps.registry.createInstance(platform, cleanId);
      this.dynamicIds.add(cleanId);
      this.states.set(cleanId, {
        connectorId: cleanId,
        platform: created.meta.platform,
        label: created.meta.label,
        status: 'DISCONNECTED',
        targetId: '',
        lastError: '',
        reconnectAttempt: 0,
        nextRetryAt: null,
        eventsReceived: 0,
        lastEventAt: null,
      });
    }
    return this.getState(cleanId)!;
  }

  public async disconnect(connectorId: string): Promise<ConnectorRuntimeState> {
    const connector = this.deps.registry.get(connectorId);
    if (!connector) {
      throw new Error(`Unknown connector: ${connectorId}`);
    }
    await connector.disconnect();
    this.updateState(connectorId, {
      status: 'DISCONNECTED',
      roomId: undefined,
      error: '',
      attempt: 0,
      nextRetryAt: null,
    });
    const finalState = this.getState(connectorId)!;
    if (this.dynamicIds.has(connectorId)) {
      this.dynamicIds.delete(connectorId);
      this.states.delete(connectorId);
      this.deps.registry.removeInstance(connectorId);
      this.deps.emit(CONNECTOR_SOCKET_EVENT.ALL_STATUS, this.getStates());
    }
    return finalState;
  }

  public async disconnectAll(): Promise<void> {
    const tasks = this.deps.registry.listIds().map(async (id) => {
      const connector = this.deps.registry.get(id);
      if (!connector) return;
      try {
        await connector.disconnect();
      } catch (err) {
        console.warn(`[ConnectorManager] Error disconnecting ${id}:`, getErrorMessage(err, 'unknown'));
      }
    });
    await Promise.all(tasks);
  }

  public async checkStatus(
    connectorId: string,
    options: ConnectorConnectOptions
  ): Promise<ConnectorCheckResult> {
    const connector = this.deps.registry.get(connectorId);
    if (!connector) {
      throw new Error(`Unknown connector: ${connectorId}`);
    }
    if (!connector.checkStatus) {
      return {
        success: true,
        connectorId,
        platform: connector.meta.platform,
        targetId: options.targetId.trim(),
        isLive: this.states.get(connectorId)?.status === 'CONNECTED',
        status: this.states.get(connectorId)?.status ?? 'DISCONNECTED',
        latencyMs: 0,
        message: `${connector.meta.label} does not implement pre-flight live check.`,
        checkedAt: Date.now(),
      };
    }
    return connector.checkStatus(options);
  }

  public simulateEvent(connectorId: string, rawPayload: unknown): { accepted: boolean; event?: NormalizedLiveEvent } {
    const connector = this.deps.registry.get(connectorId);
    if (!connector || !rawPayload || typeof rawPayload !== 'object') {
      return { accepted: false };
    }
    const src = rawPayload as Record<string, unknown>;
    const rawType = typeof src.type === 'string' ? src.type.toUpperCase() : 'CHAT';
    if (!VALID_SIM_TYPES.has(rawType as NormalizedEventType)) {
      return { accepted: false };
    }

    const username = typeof src.username === 'string' && src.username.trim()
      ? src.username.trim()
      : `${connector.meta.platform}_fan`;
    const nickname = typeof src.nickname === 'string' && src.nickname.trim()
      ? src.nickname.trim()
      : username;

    const event: NormalizedLiveEvent = {
      type: rawType as NormalizedEventType,
      platform: connector.meta.platform,
      connectorId,
      timestamp: Date.now(),
      user: {
        id: username,
        username,
        nickname,
        avatarUrl: typeof src.avatarUrl === 'string' ? src.avatarUrl : undefined,
      },
      text: typeof src.text === 'string' ? src.text : typeof src.comment === 'string' ? src.comment : undefined,
      giftId: typeof src.giftId === 'string' || typeof src.giftId === 'number' ? src.giftId : undefined,
      giftName: typeof src.giftName === 'string' ? src.giftName : `${connector.meta.label} Gift`,
      rawAmount: typeof src.rawAmount === 'number' ? src.rawAmount : typeof src.coinValue === 'number' ? src.coinValue : 1,
      currency: typeof src.currency === 'string' ? src.currency : undefined,
      coinValue: typeof src.coinValue === 'number' ? src.coinValue : undefined,
      repeatCount: typeof src.repeatCount === 'number' ? src.repeatCount : 1,
      isStreakEnd: typeof src.isStreakEnd === 'boolean' ? src.isStreakEnd : true,
      count: typeof src.count === 'number' ? src.count : 1,
      viewerCount: typeof src.viewerCount === 'number' ? src.viewerCount : undefined,
    };

    this.ingestEvent(event);
    return { accepted: true, event };
  }

  public broadcastLiveEvent(event: NormalizedLiveEvent): void {
    if (this.deps.emitToRoom) {
      this.deps.emitToRoom(CONNECTOR_ROOM.ALL, CONNECTOR_SOCKET_EVENT.LIVE_EVENT, event);
      this.deps.emitToRoom(
        `${CONNECTOR_ROOM.PREFIX}${event.connectorId}`,
        CONNECTOR_SOCKET_EVENT.LIVE_EVENT,
        event
      );
      return;
    }
    this.deps.emit(CONNECTOR_SOCKET_EVENT.LIVE_EVENT, event);
  }

  public ingestEvent(event: NormalizedLiveEvent): void {
    if (this.isDuplicateEvent(event)) return;

    const state = this.states.get(event.connectorId);
    if (state) {
      state.eventsReceived += 1;
      state.lastEventAt = event.timestamp || Date.now();
    }

    const user = event.user ?? { id: 'anonymous', username: 'anonymous', nickname: 'Viewer' };
    const uniqueId = user.username || user.id;

    // Normalize coinValue once so both `live:event` subscribers and game pipeline see the same amount
    let normalizedEvent = event;
    if (event.type === 'GIFT') {
      const unitCoins =
        typeof event.coinValue === 'number' && Number.isFinite(event.coinValue) && event.coinValue > 0
          ? Math.round(event.coinValue)
          : normalizeCoinsForPlatform(event.platform, event.rawAmount, event.currency);
      normalizedEvent = { ...event, coinValue: unitCoins };
    }

    this.broadcastLiveEvent(normalizedEvent);

    switch (event.type) {
      case 'CHAT': {
        this.deps.pipeline.handleChat({
          platform: event.platform,
          uniqueId,
          nickname: user.nickname,
          userAvatarUrl: user.avatarUrl,
          comment: (event.text ?? '').trim(),
          fansLevel: user.fansLevel,
          followRole: user.followRole,
          isFollower: user.isFollower,
        });
        this.deps.emit(CONNECTOR_SOCKET_EVENT.PIPELINE_STATS, this.deps.pipeline.getStats());
        break;
      }

      case 'GIFT': {
        const unitCoins = normalizedEvent.coinValue ?? 1;

        this.deps.pipeline.handleGift({
          platform: event.platform,
          uniqueId,
          nickname: user.nickname,
          userAvatarUrl: user.avatarUrl,
          giftId: event.giftId,
          giftName: event.giftName || `${String(event.platform)} Gift`,
          diamondCount: unitCoins,
          giftType: event.giftType,
          repeatCount: event.repeatCount,
          repeatEnd: event.isStreakEnd,
          fansLevel: user.fansLevel,
        });
        this.deps.emit(CONNECTOR_SOCKET_EVENT.PIPELINE_STATS, this.deps.pipeline.getStats());
        break;
      }

      case 'LIKE': {
        this.deps.pipeline.handleLike({
          platform: event.platform,
          uniqueId,
          nickname: user.nickname,
          userAvatarUrl: user.avatarUrl,
          likeCount: event.count ?? 1,
        });
        break;
      }

      case 'FOLLOW': {
        this.deps.pipeline.handleFollow({
          platform: event.platform,
          uniqueId,
          nickname: user.nickname,
        });
        this.deps.emit(CONNECTOR_SOCKET_EVENT.PIPELINE_STATS, this.deps.pipeline.getStats());
        break;
      }

      case 'SHARE': {
        this.deps.pipeline.handleShare({
          platform: event.platform,
          uniqueId,
          nickname: user.nickname,
        });
        this.deps.emit(CONNECTOR_SOCKET_EVENT.PIPELINE_STATS, this.deps.pipeline.getStats());
        break;
      }

      case 'JOIN': {
        const scopedId =
          event.platform === LIVE_PLATFORM.TIKTOK
            ? uniqueId.trim().toLowerCase()
            : `${event.platform}:${uniqueId.trim().toLowerCase()}`;
        this.deps.emit('game:join', {
          uniqueId: scopedId || undefined,
          userName: user.nickname || uniqueId || 'Khách',
          followRole: user.followRole ?? 0,
          isFollower: Boolean(user.isFollower),
          platform: event.platform,
        });
        break;
      }

      case 'ROOM_STATS': {
        const viewerCount = typeof event.viewerCount === 'number' ? event.viewerCount : 0;
        const topViewerIds = Array.isArray(event.topViewerIds) ? event.topViewerIds : [];
        if (viewerCount > 0 || topViewerIds.length > 0) {
          this.deps.emit('game:join', {
            viewerCount: viewerCount > 0 ? viewerCount : undefined,
            topViewerIds: topViewerIds.length > 0 ? topViewerIds : undefined,
            platform: event.platform,
          });
        }
        break;
      }
    }
  }

  public updateState(connectorId: string, update: ConnectorStatusUpdate): void {
    const existing = this.states.get(connectorId);
    if (!existing) return;

    existing.status = update.status;
    if (update.targetId !== undefined) existing.targetId = update.targetId;
    if (update.roomId !== undefined || update.status === 'DISCONNECTED') existing.roomId = update.roomId;
    if (update.error !== undefined) existing.lastError = update.error;
    if (update.attempt !== undefined) existing.reconnectAttempt = update.attempt;
    if (update.nextRetryAt !== undefined) existing.nextRetryAt = update.nextRetryAt;

    const snapshot = { ...existing };
    this.deps.emit(CONNECTOR_SOCKET_EVENT.SINGLE_STATUS, snapshot);
    this.deps.emit(CONNECTOR_SOCKET_EVENT.ALL_STATUS, this.getStates());
  }

  private isDuplicateEvent(event: NormalizedLiveEvent): boolean {
    if (!event.eventId) return false;
    const key =
      event.type === 'GIFT'
        ? `${event.platform}:${event.type}:${event.eventId}:${String(event.repeatCount)}:${String(event.isStreakEnd)}`
        : `${event.platform}:${event.type}:${event.eventId}`;
    return this.deduper.isDuplicate(key, Date.now());
  }
}
