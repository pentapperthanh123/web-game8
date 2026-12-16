import type { LiveConnectionStatus, LiveStatus } from './types';

/** `tiktok:status` / `live:connector-status` payload from the Core Server hub. */
export interface ServerStatusPayload {
  status?: string;
  username?: string;
  targetId?: string;
  error?: string;
  lastError?: string;
}

const KNOWN_STATUSES: LiveConnectionStatus[] = ['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'RECONNECTING', 'ERROR'];

export function toLiveStatus(payload: ServerStatusPayload): LiveStatus {
  const raw = (payload.status || 'DISCONNECTED').toUpperCase() as LiveConnectionStatus;
  return {
    status: KNOWN_STATUSES.includes(raw) ? raw : 'DISCONNECTED',
    username: payload.username || payload.targetId || '',
    error: payload.error || payload.lastError || undefined,
  };
}
