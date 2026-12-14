import voiceConfig from './baristaVoice.json';
import type { TtsEmotion } from './tts/types';
import type { Language } from './types';

/**
 * Barista voice lines. baristaVoice.json is the single source of every STATIC line (no viewer / drink names):
 * the overlay speaks these exact strings and the Core server pre-renders them per provider at startup, so both
 * sides hit the same cache. Voices and prosody belong to each server provider (server/src/tts/ttsConfig.ts).
 */
export type BaristaPhraseGroup =
  | 'idle'
  | 'sleepy'
  | 'likeCheer'
  | 'turbo'
  | 'rushRecruit'
  | 'rushRaisePay'
  | 'rushSelfCheer'
  | 'wakeUp'
  | 'ordersPaused'
  | 'ordersOpened'
  // Pieces and generic lines that keep dynamic announcements in the same voice when live synthesis fails
  | 'orderIntro'
  | 'orderOutro'
  | 'readyIntro'
  | 'readyOutro'
  | 'startBrewIntro'
  | 'switchGeneric'
  | 'overLimitGeneric'
  | 'toppingHintGeneric'
  | 'welcomeGeneric'
  | 'joinWelcomeGeneric'
  | 'followerJoinWelcomeGeneric'
  | 'mishapForgotTopping'
  | 'mishapWrongIce'
  | 'mishapTooMuchSugar'
  | 'mishapShakerOverflow'
  | 'mishapDroppedIce'
  | 'mishapBonusTopping'
  | 'thanksGeneric'
  | 'reminderGeneric';

interface BaristaVoiceConfig {
  groupEmotions: Record<BaristaPhraseGroup, TtsEmotion>;
  phrases: Record<Language, Record<BaristaPhraseGroup, readonly string[]>>;
  /**
   * Per-drink / per-topping pieces ("một ly {drink}", "thêm {topping}"), generated from the menu; `fullTopping`
   * replaces a long topping list (SPOKEN_TOPPING_RULES).
   */
  segmentTemplates: Record<Language, SegmentTemplates>;
}

export interface SegmentTemplates {
  drink: string;
  topping: string;
  fullTopping: string;
}

const CONFIG = voiceConfig as BaristaVoiceConfig;

export function getBaristaPhrases(language: Language, group: BaristaPhraseGroup): readonly string[] {
  return CONFIG.phrases[language][group];
}

export function getBaristaGroupEmotion(group: BaristaPhraseGroup): TtsEmotion {
  return CONFIG.groupEmotions[group];
}

export function getSegmentTemplates(language: Language): SegmentTemplates {
  return CONFIG.segmentTemplates[language];
}

export interface StaticTtsPhrase {
  language: Language;
  emotion: TtsEmotion;
  text: string;
}

/** Every fixed line the barista can say, pre-rendered by the server for each provider. */
export const STATIC_TTS_PHRASES: readonly StaticTtsPhrase[] = (['VI', 'EN'] as const).flatMap((language) =>
  (Object.keys(CONFIG.phrases[language]) as BaristaPhraseGroup[]).flatMap((group) =>
    CONFIG.phrases[language][group].map((text) => ({ language, emotion: CONFIG.groupEmotions[group], text }))
  )
);

/** Overlay side of the modular TTS: routes, default engine chain, timeouts, queue and storage. */
export const BARISTA_TTS_CLIENT = {
  ROUTES: {
    PROVIDERS: '/api/tts/providers',
    SYNTHESIZE: '/api/tts/synthesize',
    STATUS: '/api/tts/status',
    PREWARM: '/api/tts/prewarm',
  },
  /** Default chain = the classic Chị Google voice, browser voice as backup. Hoài My can be picked in the Admin. */
  DEFAULT_PRIMARY: 'google',
  DEFAULT_FALLBACK: 'web-speech',
  /** Chị Google is fetched straight from the overlay's own /api/tts (works even without the Core server). */
  GOOGLE_PROVIDER: 'google',
  GOOGLE_DIRECT_ROUTE: '/api/tts',
  /** The always-available last resort (browser voice, works offline). */
  LOCAL_PROVIDER: 'web-speech',
  /** Wait for the main engine; past this the line goes to the fallback engine. */
  PRIMARY_TIMEOUT_MS: 1800,
  FALLBACK_TIMEOUT_MS: 3500,
  /** After a 503 skip that engine for its Retry-After, capped here. */
  UNAVAILABLE_BACKOFF_MAX_MS: 10 * 60_000,
  /** After a timeout / network error (server down) skip that engine briefly so lines do not wait each time. */
  NETWORK_BACKOFF_MS: 15_000,
  /** Fetched + decoded lines kept for look-ahead and repeats. */
  MAX_CACHED_CLIPS: 40,
  /** Look-ahead fetches running at once. */
  MAX_PREFETCH_IN_FLIGHT: 2,
  /** With this many unspoken lines queued, the middle ones are dropped so the voice keeps up with the bar. */
  QUEUE_COMPRESS_AT: 4,
  /** Engines that already speak at the right pace play their clip at 1.0 (a faster rate would raise the pitch). */
  NATIVE_RATE_PROVIDERS: ['edge-hoaimy', 'custom-endpoint'] as readonly string[],
  /** Safety finish after a clip should have ended. */
  CLIP_WATCHDOG_PAD_MS: 1500,
  /** Web-speech has no clip length: estimate per character for the subtitle. */
  WEB_SPEECH_MS_PER_CHAR: 62,
  /** v2: older saved chains (Hoài My first) are ignored so every screen starts on Chị Google again. */
  STORAGE_KEY: 'drink_bar_tts_settings_v2',
  STATUS_POLL_MS: 5000,
  /** Menu pieces (drinks / toppings) the overlay registers so the server pre-renders them for composed lines. */
  STATIC_REGISTER_ROUTE: '/api/tts/static-phrases',
  /** Look-ahead fetches (prefetch / ready lines) may take this long: the server retries the voice meanwhile. */
  BACKGROUND_TIMEOUT_MS: 30_000,
  /** "🔊 Nghe thử" sample line. */
  SAMPLE_TEXT: {
    VI: 'Xin chào cả nhà, mình là barista của quán! Gõ tên món vào chat để mình pha liền nha!',
    EN: 'Hi everyone, I am the barista! Type a drink name in chat and I will make it right away!',
  } as Record<Language, string>,
} as const;

/** Lip-sync: voice loudness (RMS of the analyser waveform) mapped to mouth openness 0..1. */
export const BARISTA_LIP_SYNC = {
  ANALYSER_FFT_SIZE: 512,
  /** RMS below this reads as a closed mouth. */
  RMS_FLOOR: 0.015,
  /** RMS at which the mouth is fully open. */
  RMS_FULL: 0.18,
  /** Exponential smoothing per frame (0..1, higher = snappier). */
  SMOOTHING: 0.45,
  /** Web-speech plays outside Web Audio: a soft synthetic flap instead. */
  SYNTHETIC_FLAP_HZ: 7,
  SYNTHETIC_FLAP_DEPTH: 0.55,
} as const;
