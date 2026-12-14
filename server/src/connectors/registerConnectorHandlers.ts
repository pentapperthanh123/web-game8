import type { Socket } from 'socket.io';
import { getErrorMessage } from '../utils/payloadSanitizers.js';
import { CONNECTOR_ROOM } from './connectorConfig.js';
import type { ConnectorManager } from './connectorManager.js';

/**
 * Registers Socket.IO handlers for multi-platform connector control, room subscription, and simulation.
 */
export function registerConnectorHandlers(socket: Socket, manager: ConnectorManager): void {
  socket.on('live:subscribe', (payload: { connectorIds?: unknown }) => {
    const ids = Array.isArray(payload?.connectorIds)
      ? payload.connectorIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    if (ids.length === 0) return;
    void socket.leave(CONNECTOR_ROOM.ALL);
    for (const id of ids) {
      void socket.join(`${CONNECTOR_ROOM.PREFIX}${id.trim()}`);
    }
    socket.emit('live:subscribed', { connectorIds: ids.map((id) => id.trim()) });
  });

  socket.on('live:unsubscribe', (payload: { connectorIds?: unknown }) => {
    const ids = Array.isArray(payload?.connectorIds)
      ? payload.connectorIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    if (ids.length === 0) {
      for (const room of socket.rooms) {
        if (room.startsWith(CONNECTOR_ROOM.PREFIX)) {
          void socket.leave(room);
        }
      }
      void socket.join(CONNECTOR_ROOM.ALL);
      return;
    }
    for (const id of ids) {
      void socket.leave(`${CONNECTOR_ROOM.PREFIX}${id.trim()}`);
    }
  });
  socket.on(
    'admin:connector-connect',
    async (payload: { connectorId?: string; targetId?: string; config?: Record<string, string> }) => {
      const connectorId = typeof payload?.connectorId === 'string' ? payload.connectorId.trim() : '';
      const targetId = typeof payload?.targetId === 'string' ? payload.targetId.trim() : '';
      if (!connectorId || !targetId) {
        socket.emit('live:connector-error', { connectorId, error: 'connectorId and targetId are required' });
        return;
      }
      try {
        await manager.connect(connectorId, { targetId, config: payload?.config });
      } catch (error) {
        socket.emit('live:connector-error', {
          connectorId,
          error: getErrorMessage(error, 'Connector connection failed'),
        });
      }
    }
  );

  socket.on('admin:connector-disconnect', async (payload: { connectorId?: string }) => {
    const connectorId = typeof payload?.connectorId === 'string' ? payload.connectorId.trim() : '';
    if (!connectorId) return;
    try {
      await manager.disconnect(connectorId);
    } catch (error) {
      socket.emit('live:connector-error', {
        connectorId,
        error: getErrorMessage(error, 'Connector disconnect failed'),
      });
    }
  });

  socket.on('admin:connector-simulate', (payload: { connectorId?: string; [key: string]: unknown }) => {
    const connectorId = typeof payload?.connectorId === 'string' ? payload.connectorId.trim() : '';
    if (!connectorId) return;
    const result = manager.simulateEvent(connectorId, payload);
    if (result.accepted) {
      socket.emit('live:connector-simulate-result', result);
    }
  });
}
