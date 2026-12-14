/**
 * Platform-agnostic live connector contract.
 * Copy this directory (`src/connectors/`) to any project and wire `ConnectorManager`
 * to your game pipeline to support TikTok, YouTube, Twitch, NimoTV, and external gateways.
 */

export const LIVE_PLATFORM = {
  TIKTOK: 'tiktok',
  YOUTUBE: 'youtube',
  TWITCH: 'twitch',
  NIMOTV: 'nimotv',
  GATEWAY: 'gateway',
} as const;

export type LivePlatform = (typeof LIVE_PLATFORM)[keyof typeof LIVE_PLATFORM] | (string & {});

export type ConnectorCapability = 'chat' | 'gift' | 'like' | 'follow' | 'share' | 'join' | 'room_stats';

export type ConnectorConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export type NormalizedEventType =
  | 'CHAT'
  | 'GIFT'
  | 'LIKE'
  | 'FOLLOW'
  | 'SHARE'
  | 'JOIN'
  | 'ROOM_STATS';

export interface NormalizedUser {
  id: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
  fansLevel?: number;
  followRole?: number;
  isFollower?: boolean;
}

export interface NormalizedLiveEvent {
  type: NormalizedEventType;
  platform: LivePlatform;
  connectorId: string;
  timestamp: number;
  eventId?: string;
  user?: NormalizedUser;
  text?: string;
  giftId?: string | number;
  giftName?: string;
  /** Raw unit value from the source platform (coins, bits, USD cents, beans, etc.). */
  rawAmount?: number;
  /** Source currency code when monetary (e.g. 'USD', 'VND', 'BITS', 'COINS', 'BEANS'). */
  currency?: string;
  /** Normalized game coins (computed by ConnectorManager if omitted). */
  coinValue?: number;
  giftType?: number;
  repeatCount?: number;
  isStreakEnd?: boolean;
  count?: number;
  viewerCount?: number;
  topViewerIds?: string[];
}

export interface ConnectorConfigField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'number';
  placeholder?: string;
  required?: boolean;
}

export interface LiveConnectorMeta {
  id: string;
  platform: LivePlatform;
  label: string;
  capabilities: readonly ConnectorCapability[];
  configFields?: readonly ConnectorConfigField[];
  requiresExternalGateway?: boolean;
}

export interface ConnectorConnectOptions {
  targetId: string;
  config?: Record<string, string>;
}

export interface ConnectorCheckResult {
  success: boolean;
  connectorId: string;
  platform: LivePlatform;
  targetId: string;
  isLive: boolean;
  status: string;
  title?: string;
  streamerNickname?: string;
  viewerCount?: number;
  latencyMs: number;
  message: string;
  checkedAt: number;
}

export interface ConnectorRuntimeState {
  connectorId: string;
  platform: LivePlatform;
  label: string;
  status: ConnectorConnectionStatus;
  targetId: string;
  roomId?: string;
  lastError: string;
  reconnectAttempt: number;
  nextRetryAt: number | null;
  eventsReceived: number;
  lastEventAt: number | null;
}

export interface ConnectorStatusUpdate {
  status: ConnectorConnectionStatus;
  targetId?: string;
  roomId?: string;
  error?: string;
  attempt?: number;
  nextRetryAt?: number | null;
}

export interface ConnectorHooks {
  onEvent: (event: NormalizedLiveEvent) => void;
  onStatus: (update: ConnectorStatusUpdate) => void;
}

export interface ILiveConnector {
  readonly meta: LiveConnectorMeta;
  connect(options: ConnectorConnectOptions, hooks: ConnectorHooks): Promise<void>;
  disconnect(): Promise<void> | void;
  checkStatus?(options: ConnectorConnectOptions): Promise<ConnectorCheckResult>;
}
