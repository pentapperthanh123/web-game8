import type { Express } from 'express';
import { getErrorMessage } from '../utils/payloadSanitizers.js';
import { CONNECTOR_HTTP_STATUS } from './connectorConfig.js';
import type { ConnectorManager } from './connectorManager.js';

function sanitizeConfigMap(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) {
      clean[key] = value.trim();
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key] = String(value);
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Registers platform-agnostic REST API routes for multi-connector management:
 * - GET  /api/connectors
 * - GET  /api/connectors/status
 * - POST /api/connectors/:id/check
 * - POST /api/connectors/:id/connect
 * - POST /api/connectors/:id/disconnect
 * - POST /api/connectors/:id/simulate
 */
export function registerConnectorRoutes(app: Express, manager: ConnectorManager): void {
  const registry = manager.getRegistry();

  app.get('/api/connectors', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      platforms: registry.listPlatforms(),
      connectors: registry.listMeta(),
      states: manager.getStates(),
    });
  });

  app.get('/api/connectors/status', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      states: manager.getStates(),
    });
  });

  app.post('/api/connectors/connect', async (req, res) => {
    const platform = typeof req.body?.platform === 'string' ? req.body.platform.trim().toLowerCase() : '';
    const instanceId = typeof req.body?.instanceId === 'string' && req.body.instanceId.trim()
      ? req.body.instanceId.trim()
      : platform;
    const targetId =
      typeof req.body?.targetId === 'string'
        ? req.body.targetId
        : typeof req.body?.username === 'string'
          ? req.body.username
          : '';

    if (!platform || !targetId.trim()) {
      res.status(CONNECTOR_HTTP_STATUS.BAD_REQUEST).json({ error: 'platform and targetId are required' });
      return;
    }

    if (!registry.has(instanceId) && !registry.hasFactory(platform)) {
      res.status(CONNECTOR_HTTP_STATUS.NOT_FOUND).json({ error: `Unsupported platform: ${platform}` });
      return;
    }

    try {
      if (!registry.has(instanceId)) {
        manager.getOrCreateDynamicConnector(platform, instanceId);
      }
      const state = await manager.connect(instanceId, {
        targetId,
        config: sanitizeConfigMap(req.body?.config),
      });
      res.json({ success: true, connectorId: instanceId, state });
    } catch (error) {
      res.status(CONNECTOR_HTTP_STATUS.INTERNAL_ERROR).json({
        success: false,
        connectorId: instanceId,
        error: getErrorMessage(error, `Failed to connect ${platform}`),
      });
    }
  });

  app.post('/api/connectors/disconnect', async (req, res) => {
    const connectorId =
      typeof req.body?.connectorId === 'string'
        ? req.body.connectorId.trim()
        : typeof req.body?.instanceId === 'string'
          ? req.body.instanceId.trim()
          : '';
    if (!connectorId) {
      res.status(CONNECTOR_HTTP_STATUS.BAD_REQUEST).json({ error: 'connectorId is required' });
      return;
    }
    if (!registry.has(connectorId)) {
      res.status(CONNECTOR_HTTP_STATUS.NOT_FOUND).json({ error: `Unknown connector: ${connectorId}` });
      return;
    }
    try {
      const state = await manager.disconnect(connectorId);
      res.json({ success: true, state });
    } catch (error) {
      res.status(CONNECTOR_HTTP_STATUS.INTERNAL_ERROR).json({
        success: false,
        connectorId,
        error: getErrorMessage(error, `Failed to disconnect ${connectorId}`),
      });
    }
  });

  app.post('/api/connectors/:id/check', async (req, res) => {
    const id = req.params.id;
    if (!registry.has(id)) {
      res.status(CONNECTOR_HTTP_STATUS.NOT_FOUND).json({ error: `Unknown connector: ${id}` });
      return;
    }
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : '';
    try {
      const result = await manager.checkStatus(id, {
        targetId,
        config: sanitizeConfigMap(req.body?.config),
      });
      res.json(result);
    } catch (error) {
      res.status(CONNECTOR_HTTP_STATUS.INTERNAL_ERROR).json({
        success: false,
        connectorId: id,
        error: getErrorMessage(error, 'Failed to check connector status'),
      });
    }
  });

  app.post('/api/connectors/:id/connect', async (req, res) => {
    const id = req.params.id;
    if (!registry.has(id)) {
      res.status(CONNECTOR_HTTP_STATUS.NOT_FOUND).json({ error: `Unknown connector: ${id}` });
      return;
    }
    const targetId =
      typeof req.body?.targetId === 'string'
        ? req.body.targetId
        : typeof req.body?.username === 'string'
          ? req.body.username
          : '';

    if (!targetId.trim()) {
      res.status(CONNECTOR_HTTP_STATUS.BAD_REQUEST).json({ error: 'targetId is required' });
      return;
    }

    try {
      const state = await manager.connect(id, {
        targetId,
        config: sanitizeConfigMap(req.body?.config),
      });
      res.json({ success: true, state });
    } catch (error) {
      res.status(CONNECTOR_HTTP_STATUS.INTERNAL_ERROR).json({
        success: false,
        connectorId: id,
        error: getErrorMessage(error, `Failed to connect ${id}`),
      });
    }
  });

  app.post('/api/connectors/:id/disconnect', async (req, res) => {
    const id = req.params.id;
    if (!registry.has(id)) {
      res.status(CONNECTOR_HTTP_STATUS.NOT_FOUND).json({ error: `Unknown connector: ${id}` });
      return;
    }
    try {
      const state = await manager.disconnect(id);
      res.json({ success: true, state });
    } catch (error) {
      res.status(CONNECTOR_HTTP_STATUS.INTERNAL_ERROR).json({
        success: false,
        connectorId: id,
        error: getErrorMessage(error, `Failed to disconnect ${id}`),
      });
    }
  });

  app.post('/api/connectors/:id/simulate', (req, res) => {
    const id = req.params.id;
    if (!registry.has(id)) {
      res.status(CONNECTOR_HTTP_STATUS.NOT_FOUND).json({ error: `Unknown connector: ${id}` });
      return;
    }
    const result = manager.simulateEvent(id, req.body);
    if (!result.accepted) {
      res.status(CONNECTOR_HTTP_STATUS.BAD_REQUEST).json({ error: 'Invalid connector simulation payload' });
      return;
    }
    res.json(result);
  });
}
