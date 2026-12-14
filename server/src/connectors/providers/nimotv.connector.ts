import { getErrorMessage } from '../../utils/payloadSanitizers.js';
import { CONNECTOR_DEFAULTS } from '../connectorConfig.js';
import {
  LIVE_PLATFORM,
  type ConnectorCheckResult,
  type ConnectorConnectOptions,
  type ConnectorHooks,
  type ILiveConnector,
  type LiveConnectorMeta,
  type NormalizedEventType,
} from '../types.js';

function normalizeNimoRoomId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/nimo\.tv\/(?:live\/)?([a-zA-Z0-9_-]+)/i);
  return match ? match[1] : trimmed;
}

/**
 * NimoTV connector.
 * Supports connecting via a NimoTV WebSocket bridge (`wsUrl` / `NIMOTV_WS_URL`) that emits
 * normalized JSON events, or delegating through `live-connect-gateway` (`gateway` connector).
 */
export class NimoTvConnector implements ILiveConnector {
  public readonly meta: LiveConnectorMeta;

  constructor(customId: string = LIVE_PLATFORM.NIMOTV) {
    this.meta = {
      id: customId,
      platform: LIVE_PLATFORM.NIMOTV,
      label: 'NimoTV',
      capabilities: ['chat', 'gift', 'follow', 'join'],
      configFields: [
        { key: 'targetId', label: 'NimoTV Room ID / URL', type: 'text', placeholder: 'https://www.nimo.tv/live/...', required: true },
        { key: 'wsUrl', label: 'NimoTV WS Bridge URL (optional)', type: 'text', placeholder: 'ws://127.0.0.1:5050/nimo' },
      ],
    };
  }

  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isConnectionWanted = false;
  private activeRoomId = '';
  private activeWsUrl = '';
  private activeHooks: ConnectorHooks | null = null;

  public async connect(options: ConnectorConnectOptions, hooks: ConnectorHooks): Promise<void> {
    const roomId = normalizeNimoRoomId(options.targetId);
    const wsUrl = options.config?.wsUrl?.trim() || process.env.NIMOTV_WS_URL?.trim() || '';
    if (!roomId) {
      throw new Error('NimoTV Room ID is required');
    }
    if (!wsUrl) {
      throw new Error('NIMOTV_WS_URL (or wsUrl) is required for direct NimoTV connector, or use the Gateway connector.');
    }

    this.disconnect();
    this.isConnectionWanted = true;
    this.activeRoomId = roomId;
    this.activeWsUrl = wsUrl;
    this.activeHooks = hooks;

    this.openSocket();
  }

  public disconnect(): void {
    this.isConnectionWanted = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.activeHooks?.onStatus({ status: 'DISCONNECTED', targetId: this.activeRoomId });
    this.activeHooks = null;
  }

  public async checkStatus(options: ConnectorConnectOptions): Promise<ConnectorCheckResult> {
    const roomId = normalizeNimoRoomId(options.targetId);
    const startMs = Date.now();
    try {
      const response = await fetch(`https://www.nimo.tv/live/${encodeURIComponent(roomId)}`, {
        method: 'HEAD',
        signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS),
      });
      return {
        success: response.ok,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId: roomId,
        isLive: response.ok,
        status: response.ok ? 'REACHABLE' : 'OFFLINE',
        latencyMs: Date.now() - startMs,
        message: response.ok
          ? `NimoTV room "${roomId}" is reachable.`
          : `NimoTV room "${roomId}" returned HTTP ${response.status}.`,
        checkedAt: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId: roomId,
        isLive: false,
        status: 'ERROR',
        latencyMs: Date.now() - startMs,
        message: getErrorMessage(error, 'Failed to check NimoTV room'),
        checkedAt: Date.now(),
      };
    }
  }

  private openSocket(): void {
    if (!this.isConnectionWanted || !this.activeHooks) return;

    const separator = this.activeWsUrl.includes('?') ? '&' : '?';
    const ws = new WebSocket(`${this.activeWsUrl}${separator}roomId=${encodeURIComponent(this.activeRoomId)}`);
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.activeHooks?.onStatus({
        status: 'CONNECTED',
        targetId: this.activeRoomId,
        roomId: this.activeRoomId,
        error: '',
        attempt: 0,
        nextRetryAt: null,
      });
    });

    ws.addEventListener('message', (event) => {
      if (this.ws !== ws || !this.activeHooks) return;
      try {
        const raw = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)) as Record<string, unknown>;
        const type = typeof raw.type === 'string' ? (raw.type.toUpperCase() as NormalizedEventType) : 'CHAT';
        const username = String(raw.username || raw.userId || 'nimo_viewer');
        this.activeHooks.onEvent({
          type,
          platform: LIVE_PLATFORM.NIMOTV,
          connectorId: this.meta.id,
          timestamp: Date.now(),
          eventId: typeof raw.eventId === 'string' ? raw.eventId : undefined,
          user: {
            id: String(raw.userId || username),
            username,
            nickname: String(raw.nickname || username),
            avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : undefined,
          },
          text: typeof raw.text === 'string' ? raw.text : undefined,
          giftId: typeof raw.giftId === 'string' || typeof raw.giftId === 'number' ? raw.giftId : undefined,
          giftName: typeof raw.giftName === 'string' ? raw.giftName : undefined,
          rawAmount: typeof raw.rawAmount === 'number' ? raw.rawAmount : typeof raw.coinValue === 'number' ? raw.coinValue : undefined,
          currency: typeof raw.currency === 'string' ? raw.currency : 'BEANS',
          repeatCount: typeof raw.repeatCount === 'number' ? raw.repeatCount : 1,
          isStreakEnd: typeof raw.isStreakEnd === 'boolean' ? raw.isStreakEnd : true,
        });
      } catch {
        // Ignore malformed bridge frames
      }
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws || !this.isConnectionWanted) return;
      this.ws = null;
      this.activeHooks?.onStatus({
        status: 'RECONNECTING',
        targetId: this.activeRoomId,
        error: 'NimoTV WebSocket closed. Reconnecting...',
      });
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.openSocket();
      }, CONNECTOR_DEFAULTS.TWITCH_RECONNECT_DELAY_MS);
    });
  }
}
