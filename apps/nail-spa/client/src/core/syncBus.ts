import { SYNC_CHANNEL_NAME } from '@shared/constants/stage';
import type { AdminCommandEnvelope, HostStatePayload } from '@shared/protocol';

/**
 * Same-origin window sync between client windows (Mirror Live, the admin's preview iframe, QA)
 * over BroadcastChannel: the host publishes its state, followers ask for it with HELLO, and an
 * embedded preview that receives an admin command it cannot run forwards it to the host.
 */

type SyncMessage =
  | { type: 'STATE'; payload: HostStatePayload }
  | { type: 'HELLO'; fromId: string }
  | { type: 'COMMAND'; envelope: AdminCommandEnvelope };

type StateHandler = (payload: HostStatePayload) => void;
type CommandHandler = (envelope: AdminCommandEnvelope) => void;

function isSyncMessage(value: unknown): value is SyncMessage {
  return typeof value === 'object' && value !== null && 'type' in value;
}

export class SyncBus {
  private channel: BroadcastChannel | null = null;
  private stateHandlers = new Set<StateHandler>();
  private helloHandlers = new Set<() => void>();
  private commandHandlers = new Set<CommandHandler>();

  public constructor(private readonly instanceId: string) {}

  public open(): void {
    if (this.channel || typeof BroadcastChannel === 'undefined') return;
    this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    this.channel.onmessage = (event: MessageEvent<unknown>) => this.dispatch(event.data);
  }

  public close(): void {
    this.channel?.close();
    this.channel = null;
  }

  public publishState(payload: HostStatePayload): void {
    this.post({ type: 'STATE', payload });
  }

  public requestState(): void {
    this.post({ type: 'HELLO', fromId: this.instanceId });
  }

  public forwardCommand(envelope: AdminCommandEnvelope): void {
    this.post({ type: 'COMMAND', envelope });
  }

  public onState(handler: StateHandler): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  public onHello(handler: () => void): () => void {
    this.helloHandlers.add(handler);
    return () => this.helloHandlers.delete(handler);
  }

  public onCommand(handler: CommandHandler): () => void {
    this.commandHandlers.add(handler);
    return () => this.commandHandlers.delete(handler);
  }

  private post(message: SyncMessage): void {
    try {
      this.channel?.postMessage(message);
    } catch (error) {
      console.warn('[nail-spa] Sync message dropped', error);
    }
  }

  private dispatch(data: unknown): void {
    if (!isSyncMessage(data)) return;
    if (data.type === 'STATE') {
      this.stateHandlers.forEach((handler) => handler(data.payload));
    } else if (data.type === 'COMMAND') {
      this.commandHandlers.forEach((handler) => handler(data.envelope));
    } else if (data.fromId !== this.instanceId) {
      this.helloHandlers.forEach((handler) => handler());
    }
  }
}
