import { LIVE_PLATFORM, type LivePlatform } from './types.js';

export const CONNECTOR_HTTP_STATUS = {
  OK: 200,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  INTERNAL_ERROR: 500,
} as const;

export const CONNECTOR_SOCKET_EVENT = {
  ALL_STATUS: 'live:connectors-status',
  SINGLE_STATUS: 'live:connector-status',
  LIVE_EVENT: 'live:event',
  PIPELINE_STATS: 'tiktok:pipeline-stats',
} as const;

export const CONNECTOR_ROOM = {
  ALL: 'live:all',
  PREFIX: 'connector:',
} as const;

export const CONNECTOR_DEFAULTS = {
  CHECK_TIMEOUT_MS: 8000,
  POLL_INTERVAL_MIN_MS: 2000,
  POLL_INTERVAL_DEFAULT_MS: 4000,
  TWITCH_RECONNECT_DELAY_MS: 5000,
  YOUTUBE_MAX_RESULTS: 200,
  MAX_RAW_AMOUNT: 1_000_000,
} as const;

/**
 * Approximate conversion multipliers into standard game coins ("TikTok coin" baseline: 1 coin ~ $0.01 USD).
 * Override any platform multiplier via env `CONNECTOR_COIN_RATE_<PLATFORM>` (e.g. CONNECTOR_COIN_RATE_TWITCH=1.2).
 */
export const DEFAULT_PLATFORM_COIN_MULTIPLIER: Readonly<Record<string, number>> = {
  [LIVE_PLATFORM.TIKTOK]: 1,
  [LIVE_PLATFORM.TWITCH]: 1, // 1 Bit ~ $0.01 USD ~ 1 coin
  [LIVE_PLATFORM.YOUTUBE]: 1, // Super Chat already converted to USD cents (100 cents = $1 = 100 coins)
  [LIVE_PLATFORM.NIMOTV]: 1,
  [LIVE_PLATFORM.GATEWAY]: 1,
};

/** Approximate USD-per-unit rates for YouTube Super Chat / multi-currency donations -> 1 USD = 100 coins. */
const CURRENCY_TO_USD: Readonly<Record<string, number>> = {
  USD: 1,
  VND: 0.00004,
  EUR: 1.08,
  GBP: 1.27,
  JPY: 0.0067,
  KRW: 0.00073,
  TWD: 0.031,
  THB: 0.029,
  IDR: 0.000063,
  PHP: 0.018,
  MYR: 0.22,
  SGD: 0.74,
  HKD: 0.128,
  CAD: 0.73,
  AUD: 0.65,
};

const COINS_PER_USD = 100;

export function resolvePlatformCoinMultiplier(platform: LivePlatform): number {
  const envKey = `CONNECTOR_COIN_RATE_${String(platform).toUpperCase()}`;
  const raw = process.env[envKey];
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return DEFAULT_PLATFORM_COIN_MULTIPLIER[String(platform).toLowerCase()] ?? 1;
}

/**
 * Converts a platform gift/donation amount into normalized game coins.
 */
export function normalizeCoinsForPlatform(
  platform: LivePlatform,
  rawAmount: number | undefined,
  currency?: string
): number {
  const safeAmount = typeof rawAmount === 'number' && Number.isFinite(rawAmount) && rawAmount > 0
    ? Math.min(rawAmount, CONNECTOR_DEFAULTS.MAX_RAW_AMOUNT)
    : 1;

  const multiplier = resolvePlatformCoinMultiplier(platform);
  if (currency) {
    const upperCurrency = currency.trim().toUpperCase();
    const usdRate = CURRENCY_TO_USD[upperCurrency];
    if (usdRate !== undefined) {
      return Math.max(1, Math.round(safeAmount * usdRate * COINS_PER_USD * multiplier));
    }
  }

  return Math.max(1, Math.round(safeAmount * multiplier));
}
