import type { ILiveConnector, LiveConnectorMeta, LivePlatform } from './types.js';

export type ConnectorFactory = (instanceId: string) => ILiveConnector;

/**
 * Dynamic registry of live-stream platform connectors and factories.
 * Register built-in connectors (`register`) and factories (`registerFactory`) so external apps
 * can spin up isolated per-app or per-channel instances via API without modifying the server.
 */
export class ConnectorRegistry {
  private readonly connectors = new Map<string, ILiveConnector>();
  private readonly factories = new Map<string, ConnectorFactory>();

  register(connector: ILiveConnector): this {
    const id = connector.meta.id;
    if (this.connectors.has(id)) {
      throw new Error(`Live connector "${id}" is already registered`);
    }
    this.connectors.set(id, connector);
    return this;
  }

  registerFactory(platform: LivePlatform, factory: ConnectorFactory): this {
    this.factories.set(String(platform).toLowerCase(), factory);
    return this;
  }

  hasFactory(platform: LivePlatform): boolean {
    return this.factories.has(String(platform).toLowerCase());
  }

  createInstance(platform: LivePlatform, instanceId: string): ILiveConnector {
    const existing = this.connectors.get(instanceId);
    if (existing) return existing;

    const factory = this.factories.get(String(platform).toLowerCase());
    if (!factory) {
      throw new Error(`No factory registered for platform "${platform}"`);
    }
    const instance = factory(instanceId);
    this.connectors.set(instanceId, instance);
    return instance;
  }

  removeInstance(instanceId: string): boolean {
    return this.connectors.delete(instanceId);
  }

  get(id: string): ILiveConnector | undefined {
    return this.connectors.get(id);
  }

  has(id: string): boolean {
    return this.connectors.has(id);
  }

  listMeta(): LiveConnectorMeta[] {
    return Array.from(this.connectors.values(), (connector) => connector.meta);
  }

  listPlatforms(): string[] {
    return Array.from(this.factories.keys());
  }

  listIds(): string[] {
    return Array.from(this.connectors.keys());
  }
}
