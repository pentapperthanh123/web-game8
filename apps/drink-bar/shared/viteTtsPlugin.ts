import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadRawChatbotConfigFromDisk,
  maskChatbotConfigForUi,
  saveChatbotConfigToDisk,
  type StoredChatbotConfig,
} from '../../../server/src/services/drinkBarChatbotConfigStore';
import {
  generateChatbotReply,
  getChatbotEnvKeyStatus,
  testChatbotProvider,
  type ChatbotProviderSlot,
  type ChatbotReplyRequest,
} from '../../../server/src/services/drinkBarChatbotLlm';

interface ViteDevServerLike {
  middlewares: {
    use: (
      route: string,
      handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void | Promise<void>
    ) => void;
  };
}

export interface DrinkBarViteTtsPlugin {
  name: string;
  configureServer: (server: ViteDevServerLike) => void;
}

const SHARED_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ENV_PATH = path.resolve(SHARED_DIR, '../../../.env');
let loadedEnvMtimeMs = -1;

/** Load or reload chatbot keys from root .env during Vite dev when .env changes. */
function ensureChatbotEnvLoaded(): void {
  if (!existsSync(WORKSPACE_ENV_PATH)) return;
  try {
    const mtimeMs = statSync(WORKSPACE_ENV_PATH).mtimeMs;
    if (mtimeMs === loadedEnvMtimeMs) return;
    loadedEnvMtimeMs = mtimeMs;
    const content = readFileSync(WORKSPACE_ENV_PATH, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (val) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore .env read errors in dev middleware
  }
}
const AUDIO_SEARCH_DIRS: readonly string[] = [
  path.resolve(SHARED_DIR, '../admin/public/audio'),
  path.resolve(SHARED_DIR, '../client/public/audio'),
];

function resolveAudioFilePath(fileName: string): string | null {
  const safeName = path.basename(fileName);
  if (!safeName.endsWith('.mp3')) return null;
  for (const dir of AUDIO_SEARCH_DIRS) {
    const candidate = path.join(dir, safeName);
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const GOOGLE_TTS_URL = 'https://translate.google.com/translate_tts';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_CACHE_ENTRIES = 240;
const MAX_TEXT_CHARS = 180;
const FETCH_TIMEOUT_MS = 6000;

const ttsAudioCache = new Map<string, Buffer>();
const inFlightTtsFetches = new Map<string, Promise<Buffer | null>>();
const sseSyncClients = new Set<ServerResponse>();
let latestSyncSnapshotPayload: string | null = null;
let latestOrdersPausedState: { ordersPaused: boolean; updatedAt: number } | null = null;

function applyHubPausePatchToSnapshot(
  snapshotObj: Record<string, unknown>
): boolean {
  if (!latestOrdersPausedState) return false;
  const cfg =
    snapshotObj.config && typeof snapshotObj.config === 'object'
      ? (snapshotObj.config as Record<string, unknown>)
      : null;
  if (!cfg) return false;
  const incomingTs =
    typeof cfg.ordersPausedUpdatedAt === 'number' ? cfg.ordersPausedUpdatedAt : 0;
  if (incomingTs >= latestOrdersPausedState.updatedAt) {
    return false;
  }
  cfg.ordersPaused = latestOrdersPausedState.ordersPaused;
  cfg.ordersPausedUpdatedAt = latestOrdersPausedState.updatedAt;
  return true;
}

function broadcastToSseClients(rawJson: string): void {
  let outgoingJson = rawJson;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (
      parsed.type === 'ADMIN_ACTION' &&
      parsed.action === 'SET_ORDERS_PAUSED' &&
      parsed.payload &&
      typeof parsed.payload === 'object'
    ) {
      const payload = parsed.payload as Record<string, unknown>;
      if (typeof payload.ordersPaused === 'boolean') {
        const updatedAt =
          typeof payload.ordersPausedUpdatedAt === 'number'
            ? payload.ordersPausedUpdatedAt
            : Date.now();
        if (!latestOrdersPausedState || updatedAt >= latestOrdersPausedState.updatedAt) {
          latestOrdersPausedState = {
            ordersPaused: payload.ordersPaused,
            updatedAt,
          };
          if (latestSyncSnapshotPayload) {
            try {
              const cachedMsg = JSON.parse(latestSyncSnapshotPayload) as Record<string, unknown>;
              if (
                cachedMsg.snapshot &&
                typeof cachedMsg.snapshot === 'object' &&
                applyHubPausePatchToSnapshot(cachedMsg.snapshot as Record<string, unknown>)
              ) {
                latestSyncSnapshotPayload = JSON.stringify(cachedMsg);
              }
            } catch {
              // Ignore cached snapshot patch errors
            }
          }
        }
      }
    } else if (
      parsed.type === 'STATE_SNAPSHOT' &&
      parsed.snapshot &&
      typeof parsed.snapshot === 'object'
    ) {
      if (applyHubPausePatchToSnapshot(parsed.snapshot as Record<string, unknown>)) {
        outgoingJson = JSON.stringify(parsed);
      }
      latestSyncSnapshotPayload = outgoingJson;
    }
  } catch {
    // Ignore parse check error
  }
  const frame = `data: ${outgoingJson}\n\n`;
  for (const client of sseSyncClients) {
    try {
      client.write(frame);
    } catch {
      sseSyncClients.delete(client);
    }
  }
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
      if (body.length > 512_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function storeCachedAudio(cacheKey: string, audio: Buffer): void {
  if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) {
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(cacheKey, audio);
}

/**
 * Serves Google Translate TTS ("Chị Google") on `/api/tts` during local Vite dev
 * even when the Core backend on port 4000 is not running.
 */
export function drinkBarGoogleTtsPlugin(): DrinkBarViteTtsPlugin {
  return {
    name: 'drink-bar-google-tts-middleware',
    configureServer(server) {
      server.middlewares.use('/api/drinkbar-sync/events', (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.write(': connected\n\n');
        if (latestSyncSnapshotPayload) {
          res.write(`data: ${latestSyncSnapshotPayload}\n\n`);
        }
        if (latestOrdersPausedState) {
          res.write(
            `data: ${JSON.stringify({
              type: 'ADMIN_ACTION',
              eventId: `hub_init_${latestOrdersPausedState.updatedAt}`,
              action: 'SET_ORDERS_PAUSED',
              payload: {
                ordersPaused: latestOrdersPausedState.ordersPaused,
                ordersPausedUpdatedAt: latestOrdersPausedState.updatedAt,
              },
              timestamp: Date.now(),
            })}\n\n`
          );
        }
        sseSyncClients.add(res);
        req.on('close', () => {
          sseSyncClients.delete(res);
        });
      });

      server.middlewares.use('/api/drinkbar-sync/emit', async (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          next();
          return;
        }
        try {
          const rawBody = await readRequestBody(req);
          if (rawBody) {
            broadcastToSseClients(rawBody);
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify({ ok: true, listeners: sseSyncClients.size }));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false }));
        }
      });

      server.middlewares.use('/audio', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        const rawUrl = (req.url ?? '').split('?')[0];
        const filePath = resolveAudioFilePath(rawUrl);
        if (!filePath) {
          next();
          return;
        }
        try {
          const stat = statSync(filePath);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Content-Length', String(stat.size));
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          createReadStream(filePath).pipe(res);
        } catch {
          next();
        }
      });

      server.middlewares.use('/api/drinkbar-chatbot/status', (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        ensureChatbotEnvLoaded();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.end(JSON.stringify(getChatbotEnvKeyStatus()));
      });

      server.middlewares.use('/api/drinkbar-chatbot/config', async (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        ensureChatbotEnvLoaded();
        if (req.method === 'GET') {
          const stored = loadRawChatbotConfigFromDisk();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(
            JSON.stringify({
              ok: true,
              config: stored ? maskChatbotConfigForUi(stored) : null,
              envStatus: getChatbotEnvKeyStatus(),
            })
          );
          return;
        }
        if (req.method === 'POST') {
          try {
            const rawBody = await readRequestBody(req);
            const payload = JSON.parse(rawBody || '{}') as StoredChatbotConfig;
            const saved = saveChatbotConfigToDisk(payload);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.end(JSON.stringify({ ok: true, config: saved }));
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'INVALID_CONFIG' }));
          }
          return;
        }
        next();
      });

      server.middlewares.use('/api/drinkbar-chatbot/test-provider', async (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          next();
          return;
        }
        ensureChatbotEnvLoaded();
        try {
          const rawBody = await readRequestBody(req);
          const slot = JSON.parse(rawBody || '{}') as ChatbotProviderSlot;
          const result = await testChatbotProvider(slot);
          res.statusCode = result.ok ? 200 : 400;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify(result));
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'INVALID_REQUEST' }));
        }
      });

      server.middlewares.use('/api/drinkbar-chatbot/reply', async (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          next();
          return;
        }
        ensureChatbotEnvLoaded();
        try {
          const rawBody = await readRequestBody(req);
          const payload = JSON.parse(rawBody || '{}') as ChatbotReplyRequest;
          const result = await generateChatbotReply(payload);
          res.statusCode = result.ok ? 200 : 400;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify(result));
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'INVALID_REQUEST' }));
        }
      });

      server.middlewares.use('/api/tts', async (req, res, next) => {
        // Only the bare /api/tts Google route lives here; /api/tts/providers, /synthesize... go to the Core server
        const subPath = (req.url ?? '').split('?')[0];
        if (req.method !== 'GET' || (subPath !== '' && subPath !== '/')) {
          next();
          return;
        }

        const rawUrl = req.url ?? '';
        const queryStr = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?') + 1) : '';
        const params = new URLSearchParams(queryStr);
        const text = (params.get('text') ?? '').trim();

        if (!text) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing required query parameter: text' }));
          return;
        }

        if (text.length > MAX_TEXT_CHARS) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: `Text exceeds ${MAX_TEXT_CHARS} characters` }));
          return;
        }

        const tl = params.get('tl') === 'en' ? 'en' : 'vi';
        const cacheKey = `${tl}:${text}`;
        const cached = ttsAudioCache.get(cacheKey);
        if (cached) {
          ttsAudioCache.delete(cacheKey);
          ttsAudioCache.set(cacheKey, cached);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.end(cached);
          return;
        }

        const upstreamUrl = `${GOOGLE_TTS_URL}?ie=UTF-8&tl=${tl}&client=tw-ob&q=${encodeURIComponent(text)}`;
        let pendingFetch = inFlightTtsFetches.get(cacheKey);
        if (!pendingFetch) {
          pendingFetch = (async (): Promise<Buffer | null> => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
            try {
              const upstream = await fetch(upstreamUrl, {
                signal: controller.signal,
                headers: {
                  'User-Agent': USER_AGENT,
                  Referer: 'https://translate.google.com/',
                },
              });
              clearTimeout(timeout);
              if (!upstream.ok) return null;
              const arrayBuffer = await upstream.arrayBuffer();
              const buf = Buffer.from(arrayBuffer);
              if (buf.length === 0) return null;
              storeCachedAudio(cacheKey, buf);
              return buf;
            } catch {
              clearTimeout(timeout);
              return null;
            } finally {
              inFlightTtsFetches.delete(cacheKey);
            }
          })();
          inFlightTtsFetches.set(cacheKey, pendingFetch);
        }

        const audio = await pendingFetch;
        if (!audio) {
          next();
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.end(audio);
      });
    },
  };
}
