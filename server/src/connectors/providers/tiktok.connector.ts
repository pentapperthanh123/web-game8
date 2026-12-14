import type { TikTokConnectionService } from '../services/tiktokConnectionService.js';
import {
  LIVE_PLATFORM,
  type ConnectorCheckResult,
  type ConnectorConnectOptions,
  type ConnectorHooks,
  type ILiveConnector,
  type LiveConnectorMeta,
} from '../types.js';

/**
 * Adapter that exposes the existing `TikTokConnectionService` through `ILiveConnector`
 * so TikTok can be managed alongside YouTube, Twitch, and NimoTV in `ConnectorRegistry`.
 */
export class TikTokConnector implements ILiveConnector {
  public readonly meta: LiveConnectorMeta = {
    id: LIVE_PLATFORM.TIKTOK,
    platform: LIVE_PLATFORM.TIKTOK,
    label: 'TikTok LIVE',
    capabilities: ['chat', 'gift', 'like', 'follow', 'share', 'join', 'room_stats'],
    configFields: [
      { key: 'targetId', label: 'TikTok Username / Room URL', type: 'text', placeholder: '@username', required: true },
    ],
  };

  constructor(private readonly tiktokService: TikTokConnectionService) {}

  public async connect(options: ConnectorConnectOptions, hooks: ConnectorHooks): Promise<void> {
    const { cleanUsername } = this.tiktokService.connectToRoom(options.targetId);
    hooks.onStatus({ status: 'CONNECTING', targetId: cleanUsername });
  }

  public disconnect(): void {
    this.tiktokService.disconnectFromRoom();
  }

  public async checkStatus(options: ConnectorConnectOptions): Promise<ConnectorCheckResult> {
    const res = await this.tiktokService.checkConnection(options.targetId);
    return {
      success: res.success,
      connectorId: this.meta.id,
      platform: this.meta.platform,
      targetId: res.username,
      isLive: res.isLive,
      status: res.status,
      title: res.title,
      streamerNickname: res.streamerNickname,
      viewerCount: res.viewerCount,
      latencyMs: res.latencyMs,
      message: res.message,
      checkedAt: res.checkedAt,
    };
  }
}
