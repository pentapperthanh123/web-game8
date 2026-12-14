import { io, type Socket } from 'socket.io-client';
import type { GatewayEvent } from '../../services/gatewayAdapter.js';
import {
  LIVE_PLATFORM,
  type ConnectorConnectOptions,
  type ConnectorHooks,
  type ILiveConnector,
  type LiveConnectorMeta,
  type NormalizedEventType,
} from '../types.js';

const SUPPORTED_GATEWAY_TYPES: ReadonlySet<string> = new Set([
  'CHAT',
  'GIFT',
  'LIKE',
  'FOLLOW',
  'SHARE',
  'JOIN',
  'ROOM_STATS',
]);

/**
 * Connector that bridges an external `live-connect-gateway` (multi-platform Socket.IO service)
 * into `ConnectorRegistry` and `ConnectorManager`.
 */
export class GatewayConnector implements ILiveConnector {
  public readonly meta: LiveConnectorMeta;

  constructor(customId: string = LIVE_PLATFORM.GATEWAY) {
    this.meta = {
      id: customId,
      platform: LIVE_PLATFORM.GATEWAY,
      label: 'Live Connect Gateway',
      capabilities: ['chat', 'gift', 'like', 'follow', 'share', 'join', 'room_stats'],
      requiresExternalGateway: true,
      configFields: [
        { key: 'targetId', label: 'Gateway URL', type: 'text', placeholder: 'http://127.0.0.1:5000', required: true },
        { key: 'apiKey', label: 'Gateway API Key', type: 'password', placeholder: 'optional' },
      ],
    };
  }

  private socket: Socket | null = null;

  public async connect(options: ConnectorConnectOptions, hooks: ConnectorHooks): Promise<void> {
    this.disconnect();
    const gatewayUrl = options.targetId.trim() || process.env.LIVE_GATEWAY_URL?.trim() || '';
    if (!gatewayUrl) {
      throw new Error('Gateway URL is required');
    }
    const apiKey = options.config?.apiKey?.trim() || process.env.GATEWAY_API_KEY?.trim();

    this.socket = io(gatewayUrl, {
      auth: { apiKey },
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      hooks.onStatus({ status: 'CONNECTED', targetId: gatewayUrl, error: '' });
    });

    this.socket.on('disconnect', () => {
      hooks.onStatus({ status: 'DISCONNECTED', targetId: gatewayUrl });
    });

    this.socket.on('live:status', (status: { state?: string; targetId?: string; message?: string }) => {
      if (status.state === 'connected') {
        hooks.onStatus({ status: 'CONNECTED', targetId: status.targetId || gatewayUrl, error: '' });
      } else if (status.state === 'error') {
        hooks.onStatus({ status: 'ERROR', error: status.message || 'Gateway error' });
      }
    });

    this.socket.on('live:event', (event: GatewayEvent) => {
      if (!SUPPORTED_GATEWAY_TYPES.has(event.type)) return;
      const user = event.user || { id: 'anonymous', username: 'anonymous', nickname: 'Viewer' };
      hooks.onEvent({
        type: event.type as NormalizedEventType,
        platform: event.platform || LIVE_PLATFORM.GATEWAY,
        connectorId: this.meta.id,
        timestamp: event.timestamp || Date.now(),
        eventId: typeof event.eventId === 'string' ? event.eventId : undefined,
        user,
        text: typeof event.text === 'string' ? event.text : typeof event.cleanText === 'string' ? event.cleanText : undefined,
        giftId: typeof event.giftId === 'string' || typeof event.giftId === 'number' ? event.giftId : undefined,
        giftName: typeof event.giftName === 'string' ? event.giftName : undefined,
        coinValue: typeof event.coinValue === 'number' ? event.coinValue : undefined,
        rawAmount: typeof event.rawAmount === 'number' ? event.rawAmount : undefined,
        currency: typeof event.currency === 'string' ? event.currency : undefined,
        giftType: typeof event.giftType === 'number' ? event.giftType : undefined,
        repeatCount: typeof event.repeatCount === 'number' ? event.repeatCount : undefined,
        isStreakEnd: typeof event.isStreakEnd === 'boolean' ? event.isStreakEnd : undefined,
        count: typeof event.count === 'number' ? event.count : undefined,
        viewerCount: typeof event.viewerCount === 'number' ? event.viewerCount : undefined,
        topViewerIds: Array.isArray(event.topViewerIds) ? (event.topViewerIds as string[]) : undefined,
      });
    });
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
