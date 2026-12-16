import type { TechnicianClipName } from './constants/scene';
import type { BotPace, LiveStatus, ServiceCategoryFilter, SpaSettings, SpaSnapshot, Viewer } from './core/types';

/**
 * Admin (port 8041) <-> game client (port 8040) protocol.
 *
 * - Commands go from the admin to whichever client window runs the engine ("host"), through the
 *   Core Server hub (socket.io relay) and through postMessage to the admin's preview iframe, so the
 *   admin still works when the hub is down. The host drops repeated command ids.
 * - The host publishes its state the same two ways (hub + the embedded preview's postMessage).
 * - Client windows in one browser also elect the host and share snapshots over BroadcastChannel.
 */

export const NAIL_SPA_SOCKET_EVENTS = {
  COMMAND: 'nailspa:command',
  STATE: 'nailspa:state',
} as const;

/** Client URL query flags. */
export const CLIENT_QUERY = {
  /** The admin's preview iframe: lower host priority than a stand-alone (OBS / Mirror) window. */
  EMBED: 'embed',
  /** QA screenshots: becomes host right away. */
  QA: 'qa',
  ON: '1',
} as const;

export interface BotState {
  isRunning: boolean;
  pace: BotPace;
  filter: ServiceCategoryFilter;
}

export const DEFAULT_BOT_STATE: BotState = { isRunning: false, pace: 'normal', filter: 'all' };

export type ModelSource = 'glb' | 'procedural';

export interface ModelStatus {
  fileName: string;
  source: ModelSource;
  triangles: number;
}

export interface HostTelemetry {
  fps: number;
  drawCalls: number;
  triangles: number;
  models: ModelStatus[];
}

export type AdminCommand =
  | { type: 'updateSettings'; patch: Partial<SpaSettings> }
  | { type: 'testClip'; clip: TechnicianClipName }
  | { type: 'completeNow' }
  | { type: 'nextCustomer' }
  | { type: 'resetEmpty' }
  | { type: 'clearQueue' }
  | { type: 'enqueueTestOrder'; serviceId: string; viewer?: Viewer }
  | { type: 'enqueueBulk'; count: number }
  | { type: 'comment'; viewer: Viewer; text: string }
  | { type: 'setBot'; bot: BotState }
  /** A client window saw the active guest reach her station: the host starts the session clock. */
  | { type: 'guestSeated'; ticketId: string }
  /** Custom character GLB bytes: postMessage / BroadcastChannel only (too big for the hub). */
  | { type: 'customModel'; fileName: string; bytes: ArrayBuffer }
  | { type: 'requestState' };

export interface AdminCommandEnvelope {
  id: string;
  command: AdminCommand;
  sentAt: number;
}

export interface HostIdentity {
  hostId: string;
  /** 1 = stand-alone window (OBS / Mirror Live), 0 = admin preview iframe. */
  rank: number;
  startedAt: number;
}

export interface HostStatePayload extends HostIdentity {
  seq: number;
  sentAt: number;
  snapshot: SpaSnapshot;
  bot: BotState;
  liveStatus: LiveStatus;
  telemetry: HostTelemetry;
}

/** postMessage between the admin page and its preview iframe. */
export const EMBED_MESSAGE_SOURCE = {
  ADMIN: 'nail-spa-admin',
  CLIENT: 'nail-spa-client',
} as const;

export type EmbedMessage =
  | { source: typeof EMBED_MESSAGE_SOURCE.ADMIN; kind: 'command'; envelope: AdminCommandEnvelope }
  /** Preview-only: show the stage info panels inside the admin preview (hidden by default). */
  | { source: typeof EMBED_MESSAGE_SOURCE.ADMIN; kind: 'previewHud'; isVisible: boolean }
  | { source: typeof EMBED_MESSAGE_SOURCE.CLIENT; kind: 'state'; payload: HostStatePayload }
  /** The preview iframe is mounted and listening: the admin replies with its preview options. */
  | { source: typeof EMBED_MESSAGE_SOURCE.CLIENT; kind: 'ready' };

export function isEmbedMessage(value: unknown): value is EmbedMessage {
  if (typeof value !== 'object' || value === null) return false;
  const source = (value as { source?: unknown }).source;
  return source === EMBED_MESSAGE_SOURCE.ADMIN || source === EMBED_MESSAGE_SOURCE.CLIENT;
}

/** True when `a` should stay host over `b` (stand-alone first, then the older window, then id). */
export function outranks(a: HostIdentity, b: HostIdentity): boolean {
  if (a.rank !== b.rank) return a.rank > b.rank;
  if (a.startedAt !== b.startedAt) return a.startedAt < b.startedAt;
  return a.hostId < b.hostId;
}

export const BOT_PACE_ORDER: BotPace[] = ['slow', 'normal', 'fast'];
