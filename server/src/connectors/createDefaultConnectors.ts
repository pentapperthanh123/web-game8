import type { TikTokConnectionService } from '../services/tiktokConnectionService.js';
import { ConnectorManager, type LivePipelineSink } from './connectorManager.js';
import { ConnectorRegistry } from './connectorRegistry.js';
import { GatewayConnector } from './providers/gateway.connector.js';
import { NimoTvConnector } from './providers/nimotv.connector.js';
import { TikTokConnector } from './providers/tiktok.connector.js';
import { TwitchConnector } from './providers/twitch.connector.js';
import { YouTubeConnector } from './providers/youtube.connector.js';
import { LIVE_PLATFORM } from './types.js';

export interface CreateDefaultConnectorsDeps {
  tiktokService: TikTokConnectionService;
  pipeline: LivePipelineSink;
  emit: (eventName: string, payload: unknown) => void;
  emitToRoom?: (room: string, eventName: string, payload: unknown) => void;
}

/**
 * Registers all built-in platform connectors and dynamic factories (TikTok, YouTube, Twitch, NimoTV, Gateway).
 * External apps can spin up isolated per-app connector instances via `POST /api/connectors/connect`.
 */
export function createDefaultConnectorRegistry(tiktokService: TikTokConnectionService): ConnectorRegistry {
  return new ConnectorRegistry()
    .register(new TikTokConnector(tiktokService))
    .register(new YouTubeConnector())
    .register(new TwitchConnector())
    .register(new NimoTvConnector())
    .register(new GatewayConnector())
    .registerFactory(LIVE_PLATFORM.YOUTUBE, (id) => new YouTubeConnector(id))
    .registerFactory(LIVE_PLATFORM.TWITCH, (id) => new TwitchConnector(id))
    .registerFactory(LIVE_PLATFORM.NIMOTV, (id) => new NimoTvConnector(id))
    .registerFactory(LIVE_PLATFORM.GATEWAY, (id) => new GatewayConnector(id));
}

export function createConnectorManager(deps: CreateDefaultConnectorsDeps): ConnectorManager {
  const registry = createDefaultConnectorRegistry(deps.tiktokService);
  const manager = new ConnectorManager({
    registry,
    pipeline: deps.pipeline,
    emit: deps.emit,
    emitToRoom: deps.emitToRoom,
  });
  deps.tiktokService.setNormalizedEventListener((event) => {
    manager.broadcastLiveEvent(event);
  });
  return manager;
}
