import { io, type Socket } from 'socket.io-client';
import { NAIL_SPA_SOCKET_EVENTS, type AdminCommandEnvelope, type HostStatePayload } from '@shared/protocol';

const SOCKET_OPTIONS = {
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 3000,
  timeout: 2500,
};

type StateHandler = (payload: HostStatePayload) => void;
type CommandHandler = (envelope: AdminCommandEnvelope) => void;

/**
 * Admin <-> client relay through the Core Server hub (port 4000): admin commands come in,
 * the host's state goes out, and client windows in other browsers (e.g. an OBS browser source)
 * see each other's state for host election.
 */
export class HubLink {
  private socket: Socket | null = null;

  public open(onCommand: CommandHandler, onState: StateHandler): void {
    if (this.socket) return;
    const serverUrl = import.meta.env.VITE_SERVER_URL?.trim() || window.location.origin;
    this.socket = io(serverUrl, SOCKET_OPTIONS);
    this.socket.on(NAIL_SPA_SOCKET_EVENTS.COMMAND, (envelope: AdminCommandEnvelope) => onCommand(envelope));
    this.socket.on(NAIL_SPA_SOCKET_EVENTS.STATE, (payload: HostStatePayload) => onState(payload));
  }

  public close(): void {
    this.socket?.disconnect();
    this.socket = null;
  }

  public publishState(payload: HostStatePayload): void {
    if (this.socket?.connected) this.socket.emit(NAIL_SPA_SOCKET_EVENTS.STATE, payload);
  }
}
