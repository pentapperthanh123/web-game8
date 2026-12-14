import { io, Socket } from 'socket.io-client';
import { TikTokLivePipeline } from './tiktokLivePipeline.js';
import { ServerContext } from '../types/serverState.js';

export interface GatewayAdapterOptions {
  gatewayUrl: string;
  apiKey?: string;
}

export interface GatewayUser {
  id: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
  fansLevel?: number;
  followRole?: number;
  isFollower?: boolean;
}

export interface GatewayEvent {
  type: 'CHAT' | 'GIFT' | 'LIKE' | 'JOIN' | 'FOLLOW' | 'SHARE' | 'ROOM_STATS' | 'SESSION_STATUS';
  platform: string;
  timestamp: number;
  user?: GatewayUser;
  [key: string]: unknown;
}

const DEFAULT_GATEWAY_LABEL = 'live-gateway';

/**
 * Adapter allows the Boss Arena Game server to seamlessly consume normalized events
 * from live-connect-gateway via Socket.IO, mapping them cleanly to TikTokLivePipeline.
 */
export class GatewayAdapter {
  private socket: Socket | null = null;
  private currentTargetId = DEFAULT_GATEWAY_LABEL;

  constructor(
    private readonly ctx: ServerContext,
    private readonly pipeline: TikTokLivePipeline,
    private readonly options: GatewayAdapterOptions
  ) {}

  public start(): void {
    if (this.socket) return;

    console.log(`[GatewayAdapter] Connecting to Live Connect Gateway at ${this.options.gatewayUrl}...`);

    this.socket = io(this.options.gatewayUrl, {
      auth: {
        apiKey: this.options.apiKey,
      },
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      console.log(`[GatewayAdapter] Connected to Live Connect Gateway!`);
      this.ctx.state.connectionStatus = 'CONNECTED';
      this.ctx.io.emit('tiktok:status', {
        status: 'CONNECTED',
        username: this.currentTargetId,
        attempt: 0,
        nextRetryAt: null,
      });
    });

    this.socket.on('disconnect', () => {
      console.warn(`[GatewayAdapter] Disconnected from Live Connect Gateway.`);
      this.ctx.state.connectionStatus = 'DISCONNECTED';
      this.ctx.io.emit('tiktok:status', {
        status: 'DISCONNECTED',
        username: this.currentTargetId,
      });
    });

    this.socket.on('live:status', (status: { state: string; targetId: string; message?: string }) => {
      console.log(`[GatewayAdapter] Gateway status changed: ${status.state} (@${status.targetId})`);
      if (status.state === 'connected' && status.targetId) {
        this.currentTargetId = status.targetId;
        this.ctx.state.tiktokUsername = status.targetId;
      }
    });

    this.socket.on('live:event', (event: GatewayEvent) => {
      this.handleGatewayEvent(event);
    });
  }

  public stop(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private handleGatewayEvent(event: GatewayEvent): void {
    try {
      const user = event.user || { id: 'anonymous', username: 'anonymous', nickname: 'Viewer' };

      switch (event.type) {
        case 'CHAT': {
          const text = String(event.text || event.cleanText || '');
          this.pipeline.handleChat({
            platform: event.platform,
            uniqueId: user.username || user.id,
            nickname: user.nickname,
            userAvatarUrl: user.avatarUrl,
            comment: text,
            fansLevel: user.fansLevel,
            followRole: user.followRole,
            isFollower: user.isFollower,
          });
          this.ctx.io.emit('tiktok:pipeline-stats', this.pipeline.getStats());
          break;
        }

        case 'GIFT': {
          const giftId = event.giftId as string | number;
          const giftName = String(event.giftName || 'Gift');
          const unitCoins = Number(event.coinValue) || 1;
          const repeatCount = Number(event.repeatCount) || 1;
          const repeatEnd = Boolean(event.isStreakEnd);
          // Combo detection needs the gift type; without it every streak tick would count as a new gift
          const giftType = typeof event.giftType === 'number' ? event.giftType : undefined;

          this.pipeline.handleGift({
            platform: event.platform,
            uniqueId: user.username || user.id,
            nickname: user.nickname,
            userAvatarUrl: user.avatarUrl,
            giftId,
            giftName,
            diamondCount: unitCoins,
            giftType,
            repeatCount,
            repeatEnd,
            fansLevel: user.fansLevel,
          });
          this.ctx.io.emit('tiktok:pipeline-stats', this.pipeline.getStats());
          break;
        }

        case 'LIKE': {
          const count = Number(event.count) || 1;
          this.pipeline.handleLike({
            platform: event.platform,
            uniqueId: user.username || user.id,
            nickname: user.nickname,
            likeCount: count,
          });
          break;
        }

        case 'FOLLOW': {
          this.pipeline.handleFollow({
            platform: event.platform,
            uniqueId: user.username || user.id,
            nickname: user.nickname,
          });
          this.ctx.io.emit('tiktok:pipeline-stats', this.pipeline.getStats());
          break;
        }

        case 'SHARE': {
          this.pipeline.handleShare({
            platform: event.platform,
            uniqueId: user.username || user.id,
            nickname: user.nickname,
          });
          this.ctx.io.emit('tiktok:pipeline-stats', this.pipeline.getStats());
          break;
        }

        case 'JOIN': {
          this.ctx.io.emit('game:join', {
            uniqueId: (user.username || user.id).trim().toLowerCase() || undefined,
            userName: user.nickname || user.username || 'Khách',
            followRole: user.followRole ?? 0,
            isFollower: Boolean(user.isFollower),
            platform: event.platform,
          });
          break;
        }

        case 'ROOM_STATS': {
          const viewerCount = Number(event.viewerCount);
          const topViewerIds = Array.isArray(event.topViewerIds) ? (event.topViewerIds as string[]) : [];
          if ((Number.isFinite(viewerCount) && viewerCount > 0) || topViewerIds.length > 0) {
            this.ctx.io.emit('game:join', {
              viewerCount: Number.isFinite(viewerCount) && viewerCount > 0 ? viewerCount : undefined,
              topViewerIds: topViewerIds.length > 0 ? topViewerIds : undefined,
              platform: event.platform,
            });
          }
          break;
        }
      }
    } catch (err) {
      console.error('[GatewayAdapter] Error processing gateway event:', err);
    }
  }
}

