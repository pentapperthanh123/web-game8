import { SYNC_CHANNEL_NAME } from '../constants/stage';
import type { SpaSnapshot } from './types';

/**
 * Same-origin window sync (admin <-> Mirror Live window) over BroadcastChannel.
 * The host broadcasts snapshots; followers ask for one with HELLO when they open.
 */

type SyncMessage =
  | { type: 'SNAPSHOT'; hostId: string; snapshot: SpaSnapshot }
  | { type: 'HELLO'; fromId: string };

type SnapshotHandler = (snapshot: SpaSnapshot, hostId: string) => void;

function isSyncMessage(value: unknown): value is SyncMessage {
  return typeof value === 'object' && value !== null && 'type' in value;
}

export class SyncBus {
  public readonly instanceId = `w_${Math.random().toString(36).slice(2, 10)}`;
  private channel: BroadcastChannel | null = null;
  private snapshotHandlers = new Set<SnapshotHandler>();
  private helloHandlers = new Set<() => void>();

  public open(): void {
    if (this.channel || typeof BroadcastChannel === 'undefined') return;
    this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    this.channel.onmessage = (event: MessageEvent<unknown>) => this.dispatch(event.data);
  }

  public close(): void {
    this.channel?.close();
    this.channel = null;
  }

  public publishSnapshot(snapshot: SpaSnapshot): void {
    this.post({ type: 'SNAPSHOT', hostId: this.instanceId, snapshot });
  }

  public requestSnapshot(): void {
    this.post({ type: 'HELLO', fromId: this.instanceId });
  }

  public onSnapshot(handler: SnapshotHandler): () => void {
    this.snapshotHandlers.add(handler);
    return () => this.snapshotHandlers.delete(handler);
  }

  public onHello(handler: () => void): () => void {
    this.helloHandlers.add(handler);
    return () => this.helloHandlers.delete(handler);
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
    if (data.type === 'SNAPSHOT') {
      this.snapshotHandlers.forEach((handler) => handler(data.snapshot, data.hostId));
      return;
    }
    if (data.fromId !== this.instanceId) this.helloHandlers.forEach((handler) => handler());
  }
}
