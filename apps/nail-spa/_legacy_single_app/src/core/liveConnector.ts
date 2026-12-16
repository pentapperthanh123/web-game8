import { io, type Socket } from 'socket.io-client';
import {
  CORE_SERVER_ENDPOINTS,
  CORE_SOCKET_EVENTS,
  LIVE_EVENT_TYPES,
  MAX_SEEN_EVENT_IDS,
  TIKTOK_CONNECTOR_ID,
  TIKTOK_PLATFORM_ID,
} from '../constants/stage';
import type { LiveConnectionStatus, LiveStatus, Viewer } from './types';

/**
 * Bridge to the monorepo Core Server (port 4000): the server owns the TikTok LIVE
 * connection; this client asks it to connect and listens to normalised `live:event`s.
 */

interface ServerLiveUser {
  id?: string;
  username?: string;
  nickname?: string;
  avatarUrl?: string;
}

interface ServerLiveEvent {
  type?: string;
  eventId?: string;
  text?: string;
  cleanText?: string;
  platform?: string;
  user?: ServerLiveUser;
}

interface ServerStatusPayload {
  status?: string;
  username?: string;
  targetId?: string;
  error?: string;
  lastError?: string;
}

export interface LiveConnectorHandlers {
  onComment: (viewer: Viewer, text: string) => void;
  onJoin: (viewer: Viewer) => void;
  onStatus: (status: LiveStatus) => void;
}

const KNOWN_STATUSES: LiveConnectionStatus[] = ['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'RECONNECTING', 'ERROR'];
const SOCKET_OPTIONS = {
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 3000,
  timeout: 2500,
};

function toViewer(platform: string | undefined, user: ServerLiveUser | undefined): Viewer {
  const nickname = (user?.nickname || user?.username || user?.id || 'Guest').trim();
  const rawId = (user?.username || user?.id || nickname).trim().toLowerCase().replace(/\s+/g, '_');
  return { id: `${platform || TIKTOK_PLATFORM_ID}_${rawId}`, nickname, avatarUrl: user?.avatarUrl };
}

function toStatus(payload: ServerStatusPayload): LiveStatus {
  const raw = (payload.status || 'DISCONNECTED').toUpperCase() as LiveConnectionStatus;
  return {
    status: KNOWN_STATUSES.includes(raw) ? raw : 'DISCONNECTED',
    username: payload.username || payload.targetId || '',
    error: payload.error || payload.lastError || undefined,
  };
}

export class LiveConnector {
  private socket: Socket | null = null;
  private handlers: LiveConnectorHandlers | null = null;
  private seenEventIds: string[] = [];
  private seenEventSet = new Set<string>();

  public start(handlers: LiveConnectorHandlers): void {
    this.handlers = handlers;
    if (this.socket) return;
    const serverUrl = import.meta.env.VITE_SERVER_URL?.trim() || window.location.origin;
    this.socket = io(serverUrl, SOCKET_OPTIONS);
    this.socket.on(CORE_SOCKET_EVENTS.LIVE_EVENT, (event: ServerLiveEvent) => this.handleLiveEvent(event));
    this.socket.on(CORE_SOCKET_EVENTS.TIKTOK_STATUS, (payload: ServerStatusPayload) => this.handlers?.onStatus(toStatus(payload)));
    this.socket.on(CORE_SOCKET_EVENTS.CONNECTOR_STATUS, (payload: ServerStatusPayload) => this.handlers?.onStatus(toStatus(payload)));
  }

  public stop(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.handlers = null;
  }

  public async connect(username: string): Promise<{ isOk: boolean; error?: string }> {
    this.handlers?.onStatus({ status: 'CONNECTING', username });
    try {
      const response = await fetch(CORE_SERVER_ENDPOINTS.CONNECT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: TIKTOK_PLATFORM_ID, targetId: username }),
      });
      if (response.ok) return { isOk: true };
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      this.handlers?.onStatus({ status: 'ERROR', username, error: body.error });
      return { isOk: false, error: body.error };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.handlers?.onStatus({ status: 'ERROR', username, error: message });
      return { isOk: false, error: message };
    }
  }

  public async disconnect(): Promise<void> {
    try {
      await fetch(CORE_SERVER_ENDPOINTS.DISCONNECT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: TIKTOK_CONNECTOR_ID }),
      });
    } catch (error) {
      console.warn('[nail-spa] Disconnect request failed', error);
    }
    this.handlers?.onStatus({ status: 'DISCONNECTED', username: '' });
  }

  private handleLiveEvent(event: ServerLiveEvent): void {
    if (!this.handlers || this.isDuplicate(event.eventId)) return;
    const viewer = toViewer(event.platform, event.user);
    if (event.type === LIVE_EVENT_TYPES.CHAT) {
      const text = event.cleanText ?? event.text ?? '';
      if (text.trim()) this.handlers.onComment(viewer, text);
      return;
    }
    if (event.type === LIVE_EVENT_TYPES.MEMBER || event.type === LIVE_EVENT_TYPES.JOIN) this.handlers.onJoin(viewer);
  }

  private isDuplicate(eventId: string | undefined): boolean {
    if (!eventId) return false;
    if (this.seenEventSet.has(eventId)) return true;
    this.seenEventSet.add(eventId);
    this.seenEventIds.push(eventId);
    if (this.seenEventIds.length > MAX_SEEN_EVENT_IDS) {
      const oldest = this.seenEventIds.shift();
      if (oldest) this.seenEventSet.delete(oldest);
    }
    return false;
  }
}
