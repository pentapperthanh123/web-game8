import type { TtsEmotion, TtsLanguage } from './types.js';

/** Routes, cache and protection settings of the modular TTS (Drink Bar barista voice). */
export const TTS_MODULE = {
  ROUTES: {
    PROVIDERS: '/api/tts/providers',
    SYNTHESIZE: '/api/tts/synthesize',
    STATUS: '/api/tts/status',
    PREWARM: '/api/tts/prewarm',
    REGISTER_STATIC: '/api/tts/static-phrases',
  },
  /** server/cache/tts-static/{providerId}/ (relative to the server root). */
  CACHE_DIR: 'cache/tts-static',
  /** Optional static phrases file for prewarm (override via TTS_PHRASES_FILE env var). */
  PHRASES_FILE: '',
  /** Default chain on the overlay: Chị Google, browser voice as backup (Hoài My selectable in the Admin). */
  DEFAULT_PRIMARY: 'google',
  DEFAULT_FALLBACK: 'web-speech',
  /** Providers pre-rendered at startup (comma list in TTS_PREWARM_PROVIDERS overrides). */
  DEFAULT_PREWARM_PROVIDERS: ['edge-hoaimy'],
  MAX_TEXT_CHARS: 240,
  /** Dynamic lines kept in RAM, all providers together (least recently used dropped first). */
  DYNAMIC_LRU_MAX: 300,
  /** Static pre-render: one line at a time, this pause between lines. */
  PREWARM_GAP_MS: 300,
  PREWARM_ATTEMPTS_PER_LINE: 4,
  PREWARM_RETRY_BACKOFF_MS: 1500,
  /** Lines still missing after a pass are retried in the next pass, after this pause. */
  PREWARM_PASSES: 3,
  PREWARM_PASS_PAUSE_MS: 30_000,
  /** 403 / 429: that provider stops being called for this long (HTTP 503 to the overlay). */
  BLOCKED_BREAKER_MS: 10 * 60_000,
  /** Live lines failing this many times in a row also open the provider's breaker, shorter. */
  LIVE_FAILURE_STREAK_LIMIT: 4,
  LIVE_FAILURE_BREAKER_MS: 2 * 60_000,
  /** A live line gets one quick retry (the free Edge endpoint drops some requests after ~2.4s). */
  LIVE_MAX_ATTEMPTS: 2,
  /** Look-ahead lines (prefetch, upcoming "ready" announcement) have time: retry more, with a short pause. */
  BACKGROUND_MAX_ATTEMPTS: 5,
  BACKGROUND_RETRY_PAUSE_MS: 800,
  /** Menu pieces registered by the overlay (composed lines), kept next to the clips for the next start. */
  REGISTERED_PHRASES_FILE: 'registered-phrases.json',
  MAX_REGISTERED_PHRASES: 400,
  MAX_REGISTERED_PHRASE_CHARS: 120,
  MIN_AUDIO_BYTES: 512,
} as const;

export const TTS_ENV = {
  /** Comma list of provider ids pre-rendered at startup ("none" = off). */
  PREWARM_PROVIDERS: 'TTS_PREWARM_PROVIDERS',
  PHRASES_FILE: 'TTS_PHRASES_FILE',
  CACHE_DIR: 'TTS_CACHE_DIR',
} as const;

export interface TtsProsody {
  rate: string;
  pitch: string;
}

/** Hoài My (Microsoft Edge neural voice via msedge-tts). */
export const EDGE_HOAIMY = {
  ID: 'edge-hoaimy',
  LABEL: 'Hoài My (Edge Neural)',
  VOICES: { VI: 'vi-VN-HoaiMyNeural', EN: 'en-US-AvaNeural' } as Record<TtsLanguage, string>,
  /** Prosody per emotion: upbeat orders, flustered mishaps, soft idle invitations. */
  EMOTION_PROSODY: {
    normal: { rate: '+6%', pitch: '+3%' },
    mishap: { rate: '+12%', pitch: '+6%' },
    idle: { rate: '+2%', pitch: '+2%' },
  } as Record<TtsEmotion, TtsProsody>,
  /** Fresh socket per line: ~0.3s to first audio vs ~5s when one socket is reused. */
  CONNECT_TIMEOUT_MS: 4000,
  SYNTH_TIMEOUT_MS: 8000,
  /** Word boundary offsets arrive in 100-nanosecond ticks. */
  TICKS_PER_MS: 10_000,
} as const;

/** Chị Google (translate_tts): no word boundaries, the overlay spreads the words over the clip. */
export const GOOGLE_TTS = {
  ID: 'google',
  LABEL: 'Chị Google',
  URL: 'https://translate.google.com/translate_tts',
  REFERER: 'https://translate.google.com/',
  LANG: { VI: 'vi', EN: 'en' } as Record<TtsLanguage, string>,
  MAX_CHARS: 200,
  TIMEOUT_MS: 6000,
  USER_AGENT:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
} as const;

/** Template adapter for any HTTP / MCP TTS bridge (POST JSON in, audio or JSON out). */
export const CUSTOM_ENDPOINT_TTS = {
  ID: 'custom-endpoint',
  LABEL: 'Custom endpoint (HTTP / MCP bridge)',
  TIMEOUT_MS: 8000,
} as const;
