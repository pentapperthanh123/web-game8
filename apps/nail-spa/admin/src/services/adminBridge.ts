import { io, type Socket } from 'socket.io-client';
import { NAIL_SPA_PORTS } from '@shared/config';
import { CORE_SERVER_ENDPOINTS, CORE_SOCKET_EVENTS, SYNC_TIMING, TIKTOK_CONNECTOR_ID, TIKTOK_PLATFORM_ID } from '@shared/constants/stage';
import { toLiveStatus, type ServerStatusPayload } from '@shared/core/liveStatus';
import {
  CLIENT_QUERY,
  EMBED_MESSAGE_SOURCE,
  isEmbedMessage,
  NAIL_SPA_SOCKET_EVENTS,
  outranks,
  type AdminCommand,
  type AdminCommandEnvelope,
  type HostStatePayload,
} from '@shared/protocol';
import { useSpaStore } from '../store/spaStore';

const SOCKET_OPTIONS = {
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 3000,
  timeout: 2500,
};

/** Game client origin: `VITE_CLIENT_URL`, else this host on the client port (8040). */
export function getClientOrigin(): string {
  const configured = import.meta.env.VITE_CLIENT_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return `${window.location.protocol}//${window.location.hostname}:${NAIL_SPA_PORTS.CLIENT}`;
}

/** Stage URL: the admin preview iframe (`embed=1`, lower host priority) or a stand-alone window. */
export function getClientStageUrl(isEmbedded: boolean): string {
  const origin = getClientOrigin();
  return isEmbedded ? `${origin}/?${CLIENT_QUERY.EMBED}=${CLIENT_QUERY.ON}` : `${origin}/`;
}

/**
 * Admin side of the admin <-> client protocol: sends commands through the hub and the preview
 * iframe, and keeps the store on the state of the client window that runs the engine.
 */
class AdminBridge {
  private socket: Socket | null = null;
  private previewFrame: HTMLIFrameElement | null = null;
  private commandSeq = 0;
  /** Last applied state seq per host: the throttled hub copy can arrive after the iframe copy. */
  private lastSeq = { hostId: '', seq: 0 };
  private messageHandler: ((event: MessageEvent<unknown>) => void) | null = null;
  private isPreviewHudVisible = false;

  public start(): void {
    if (!this.messageHandler) {
      this.messageHandler = (event) => this.handleFrameMessage(event);
      window.addEventListener('message', this.messageHandler);
    }
    if (this.socket) return;
    const serverUrl = import.meta.env.VITE_SERVER_URL?.trim() || window.location.origin;
    this.socket = io(serverUrl, SOCKET_OPTIONS);
    this.socket.on('connect', () => this.send({ type: 'requestState' }));
    this.socket.on(NAIL_SPA_SOCKET_EVENTS.STATE, (payload: HostStatePayload) => this.acceptState(payload));
    const onStatus = (payload: ServerStatusPayload) => useSpaStore.getState().setLiveStatus(toLiveStatus(payload));
    this.socket.on(CORE_SOCKET_EVENTS.TIKTOK_STATUS, onStatus);
    this.socket.on(CORE_SOCKET_EVENTS.CONNECTOR_STATUS, onStatus);
  }

  public stop(): void {
    if (this.messageHandler) window.removeEventListener('message', this.messageHandler);
    this.messageHandler = null;
    this.socket?.disconnect();
    this.socket = null;
  }

  public setPreviewFrame(frame: HTMLIFrameElement | null): void {
    this.previewFrame = frame;
  }

  /** Sends a command to the host: over the hub (other browsers, OBS) and to the preview iframe. */
  public send(command: AdminCommand): void {
    this.commandSeq += 1;
    const envelope: AdminCommandEnvelope = { id: `admin_${Date.now()}_${this.commandSeq}`, command, sentAt: Date.now() };
    // Model bytes are too big for the hub relay; they go through the preview iframe only
    if (command.type !== 'customModel' && this.socket?.connected) {
      this.socket.emit(NAIL_SPA_SOCKET_EVENTS.COMMAND, envelope);
    }
    const target = this.previewFrame?.contentWindow;
    if (!target) return;
    try {
      target.postMessage({ source: EMBED_MESSAGE_SOURCE.ADMIN, kind: 'command', envelope }, getClientOrigin());
    } catch (error) {
      console.warn('[nail-spa-admin] Could not reach the preview', error);
    }
  }

  /** Shows / hides the info panels inside the preview iframe only. */
  public setPreviewHud(isVisible: boolean): void {
    this.isPreviewHudVisible = isVisible;
    this.postPreviewHud();
  }

  private postPreviewHud(): void {
    this.previewFrame?.contentWindow?.postMessage(
      { source: EMBED_MESSAGE_SOURCE.ADMIN, kind: 'previewHud', isVisible: this.isPreviewHudVisible },
      getClientOrigin(),
    );
  }

  public hasPreviewFrame(): boolean {
    return Boolean(this.previewFrame?.contentWindow);
  }

  public async connectLive(username: string): Promise<void> {
    const store = useSpaStore.getState();
    store.setLiveStatus({ status: 'CONNECTING', username });
    try {
      const response = await fetch(CORE_SERVER_ENDPOINTS.CONNECT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: TIKTOK_PLATFORM_ID, targetId: username }),
      });
      if (response.ok) return;
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      store.setLiveStatus({ status: 'ERROR', username, error: body.error });
    } catch (error) {
      store.setLiveStatus({ status: 'ERROR', username, error: error instanceof Error ? error.message : String(error) });
    }
  }

  public async disconnectLive(): Promise<void> {
    try {
      await fetch(CORE_SERVER_ENDPOINTS.DISCONNECT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: TIKTOK_CONNECTOR_ID }),
      });
    } catch (error) {
      console.warn('[nail-spa-admin] Disconnect request failed', error);
    }
    useSpaStore.getState().setLiveStatus({ status: 'DISCONNECTED', username: '' });
  }

  private handleFrameMessage(event: MessageEvent<unknown>): void {
    if (event.origin !== getClientOrigin() || !isEmbedMessage(event.data)) return;
    if (event.data.source !== EMBED_MESSAGE_SOURCE.CLIENT) return;
    if (event.data.kind === 'state') this.acceptState(event.data.payload);
    else if (event.data.kind === 'ready') this.postPreviewHud();
  }

  /** Two hosts can overlap for a moment during election: follow the one that will win. */
  private acceptState(payload: HostStatePayload): void {
    const { host, lastStateAt, applyHostState } = useSpaStore.getState();
    const isCurrentSilent = Date.now() - lastStateAt > SYNC_TIMING.HOST_SILENCE_MS;
    if (host && host.hostId !== payload.hostId && !isCurrentSilent && !outranks(payload, host)) return;
    if (payload.hostId === this.lastSeq.hostId && payload.seq <= this.lastSeq.seq) return;
    this.lastSeq = { hostId: payload.hostId, seq: payload.seq };
    applyHostState(payload);
  }
}

export const adminBridge = new AdminBridge();
