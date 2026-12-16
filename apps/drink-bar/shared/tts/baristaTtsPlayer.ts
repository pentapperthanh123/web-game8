import { BARISTA_LIP_SYNC, BARISTA_TTS_CLIENT } from '../baristaVoice';
import { GAMEPLAY_LIMITS } from '../config';
import { getLocaleMeta } from '../i18n';
import { sharedSoundEngine } from '../soundEngine';
import type { Language } from '../types';
import { WebSpeechProvider } from './providers/webSpeech.provider';
import { createDefaultTtsSettings, loadStoredTtsSettings } from './ttsSettings';
import type {
  TtsEmotion,
  TtsEngineSettings,
  TtsSynthesizeRequest,
  TtsSynthesizeResponse,
  WordBoundary,
} from './types';

export interface TtsSpeakRequest {
  text: string;
  fallbackTexts?: readonly string[];
  language: Language;
  /** Prosody preset for server engines (normal orders, flustered mishaps, soft idle lines). */
  emotion?: TtsEmotion;
  rate?: number;
  pitch?: number;
  volume?: number;
  allowIframeRelay?: boolean;
  onStart?: () => void;
  onFinish: () => void;
  onBlockedRelay?: () => boolean;
  /**
   * Same voice when live synthesis fails: pre-rendered pieces played back to back
   * ("Chốt đơn nha!" + "một ly Trà vải" + ...), tried before switching to the fallback engine.
   */
  composed?: { emotion: TtsEmotion; segments: readonly string[] };
}

interface ClipRequestOptions {
  timeoutMs: number;
  cacheOnly?: boolean;
  background?: boolean;
}

/** A fetched line: encoded bytes (HTML audio fallback) + decoded buffer (gapless Web Audio) + word timings. */
interface TtsClip {
  providerId: string;
  bytes: ArrayBuffer;
  mimeType: string;
  decoded: AudioBuffer | null;
  boundaries: WordBoundary[];
}

/** Subtitle state read by the canvas every frame (reused object: no allocations per frame). */
export interface TtsSubtitleFrame {
  active: boolean;
  /** Changes whenever a new line starts (lets the renderer cache its layout). */
  lineId: number;
  words: readonly string[];
  /** Index of the word being spoken (-1 before the first word). */
  activeIndex: number;
}

/** Engine that actually voiced the last line (Admin status). */
export interface TtsPlaybackReport {
  providerId: string;
  at: number;
  fellBack: boolean;
}

const LOCAL_PROVIDER = BARISTA_TTS_CLIENT.LOCAL_PROVIDER;

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** Google's limit: cut at a word boundary (same rule as the old player). */
function clampToWord(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars).trimEnd();
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxChars * 0.6) ? sliced.slice(0, lastSpace) : sliced).trim();
}

function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/**
 * Barista voice player: engine chain (primary -> fallback -> browser voice), look-ahead decode, word-synced
 * subtitles and lip-sync levels. Engines are pluggable: server engines are just provider ids.
 */
export class BaristaTtsPlayer {
  private settings: TtsEngineSettings = createDefaultTtsSettings();
  private readonly webSpeech = new WebSpeechProvider();
  private readonly clipCache = new Map<string, TtsClip>();
  private readonly inFlight = new Map<string, Promise<TtsClip | null>>();
  /** Engine id -> time before which it is skipped (503 / timeouts). */
  private readonly unavailableUntil = new Map<string, number>();
  private stopEpoch = 0;
  private activePlaybackCount = 0;
  private pendingSpeakOnUnlock: TtsSpeakRequest | null = null;
  private readonly activeWatchdogs = new Set<ReturnType<typeof setTimeout>>();
  private activeHtmlAudio: { audio: HTMLAudioElement; url: string } | null = null;
  private lastReport: TtsPlaybackReport | null = null;
  private readonly reportListeners = new Set<(report: TtsPlaybackReport) => void>();

  // Subtitle timing (clip: audio clock; web-speech: performance clock + browser boundaries)
  private readonly subtitle: TtsSubtitleFrame = { active: false, lineId: 0, words: [], activeIndex: -1 };
  private subtitleStarts: number[] = [];
  private subtitleClockStartMs = 0;
  private subtitleUsesAudioClock = true;
  private subtitleEndMs = 0;
  private webSpeechCharStarts: number[] = [];
  private isWebSpeechTalking = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.settings = loadStoredTtsSettings();
    }
    sharedSoundEngine.subscribeUnlocked((unlocked) => {
      if (!unlocked || !this.pendingSpeakOnUnlock) return;
      const pending = this.pendingSpeakOnUnlock;
      this.pendingSpeakOnUnlock = null;
      void this.speak(pending);
    });
  }

  setSettings(settings: TtsEngineSettings): void {
    this.settings = settings;
    this.unavailableUntil.clear();
    this.clipCache.clear();
  }

  getSettings(): TtsEngineSettings {
    return this.settings;
  }

  getLastReport(): TtsPlaybackReport | null {
    return this.lastReport;
  }

  subscribeReports(listener: (report: TtsPlaybackReport) => void): () => void {
    this.reportListeners.add(listener);
    return () => this.reportListeners.delete(listener);
  }

  /** Barista mouth 0..1 for this frame (analyser level, or a soft flap for the browser voice). */
  getMouthOpenness(): number {
    if (this.isWebSpeechTalking) {
      const t = performance.now() / 1000;
      return (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * BARISTA_LIP_SYNC.SYNTHETIC_FLAP_HZ)) *
        BARISTA_LIP_SYNC.SYNTHETIC_FLAP_DEPTH;
    }
    return sharedSoundEngine.getMouthOpenness();
  }

  /** Word-synced subtitle for the canvas speech bubble (call once per frame). */
  getSubtitleFrame(): Readonly<TtsSubtitleFrame> {
    if (!this.subtitle.active) return this.subtitle;
    const now = this.subtitleUsesAudioClock ? sharedSoundEngine.getVoiceClockMs() : performance.now();
    const elapsed = now - this.subtitleClockStartMs;
    if (elapsed > this.subtitleEndMs) {
      this.subtitle.activeIndex = this.subtitle.words.length - 1;
      return this.subtitle;
    }
    if (this.subtitleUsesAudioClock || this.webSpeechCharStarts.length === 0) {
      let index = -1;
      for (let i = 0; i < this.subtitleStarts.length; i += 1) {
        if (this.subtitleStarts[i] <= elapsed) index = i;
        else break;
      }
      this.subtitle.activeIndex = index;
    }
    return this.subtitle;
  }

  /** Warm generic lines (normal emotion) so they play instantly later. */
  prewarmPhrases(texts: readonly string[], language: Language): void {
    for (const text of texts) this.prefetch(text, language, 'normal');
  }

  /**
   * Look-ahead: fetch + decode a line with the main engine while other lines play. Marked "background" so the
   * server keeps retrying a flaky voice; the clip lands in the cache whenever it is ready.
   */
  prefetch(rawText: string, language: Language, emotion: TtsEmotion = 'normal'): void {
    const text = rawText.trim();
    if (!text || this.inFlight.size >= BARISTA_TTS_CLIENT.MAX_PREFETCH_IN_FLIGHT) return;
    const providerId = this.resolveServerChain()[0];
    if (!providerId) return;
    void this.getClip(providerId, text, language, emotion, {
      timeoutMs: BARISTA_TTS_CLIENT.BACKGROUND_TIMEOUT_MS,
      background: true,
    });
  }

  stopAll(): void {
    this.stopEpoch += 1;
    this.activePlaybackCount = 0;
    this.pendingSpeakOnUnlock = null;
    for (const timer of this.activeWatchdogs) clearTimeout(timer);
    this.activeWatchdogs.clear();
    sharedSoundEngine.stopVoiceAudio();
    this.stopHtmlAudio();
    this.webSpeech.cancel();
    this.isWebSpeechTalking = false;
    this.subtitle.active = false;
    sharedSoundEngine.setTtsDucking(false);
  }

  async speak(req: TtsSpeakRequest): Promise<void> {
    const epoch = this.stopEpoch;
    const text = req.text.trim();
    if (!text) {
      req.onFinish();
      return;
    }
    const emotion = req.emotion ?? 'normal';
    let finished = false;
    let countedActive = false;
    let watchdog: ReturnType<typeof setTimeout> | null = null;

    const clearWatchdog = () => {
      if (!watchdog) return;
      clearTimeout(watchdog);
      this.activeWatchdogs.delete(watchdog);
      watchdog = null;
    };
    const armWatchdog = (ms: number) => {
      clearWatchdog();
      watchdog = setTimeout(() => {
        watchdog = null;
        finishOnce();
      }, ms);
      this.activeWatchdogs.add(watchdog);
    };
    const markStarted = () => {
      if (countedActive || finished) return;
      countedActive = true;
      this.activePlaybackCount += 1;
      sharedSoundEngine.setTtsDucking(true);
      req.onStart?.();
    };
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      clearWatchdog();
      this.subtitle.active = false;
      this.isWebSpeechTalking = false;
      if (countedActive) {
        this.activePlaybackCount = Math.max(0, this.activePlaybackCount - 1);
        if (this.activePlaybackCount === 0) sharedSoundEngine.setTtsDucking(false);
      }
      req.onFinish();
    };
    // Covers the engine chain itself; replaced by a clip-length watchdog once audio starts
    armWatchdog(GAMEPLAY_LIMITS.TTS_WATCHDOG_MS);

    // 1) The main engine with the full personalized line
    const chain = this.resolveServerChain();
    let clip: TtsClip | null = null;
    let clipText = text;
    if (chain.length > 0) {
      clip = await this.getClip(chain[0], text, req.language, emotion, {
        timeoutMs: BARISTA_TTS_CLIENT.PRIMARY_TIMEOUT_MS,
      });
      if (epoch !== this.stopEpoch) return finishOnce();
    }
    // 2) Same voice from pre-rendered pieces (cache only: instant, never a network call to the vendor)
    const mainEngine = this.settings.primaryProviderId;
    if (!clip && req.composed?.segments.length && mainEngine !== LOCAL_PROVIDER) {
      clip = await this.getComposedClip(mainEngine, req.composed.segments, req.language, req.composed.emotion);
      if (epoch !== this.stopEpoch) return finishOnce();
      if (clip) clipText = req.composed.segments.join(' ');
    }
    // 3) The fallback engine with the full line
    for (let i = 1; i < chain.length && !clip; i += 1) {
      clip = await this.getClip(chain[i], text, req.language, emotion, {
        timeoutMs: BARISTA_TTS_CLIENT.FALLBACK_TIMEOUT_MS,
      });
      if (epoch !== this.stopEpoch) return finishOnce();
    }
    // Personalized line failed everywhere: a cached generic line keeps the same voice
    if (!clip && req.fallbackTexts?.length) {
      for (const fallback of req.fallbackTexts) {
        for (const providerId of chain) {
          clip = this.peekClip(providerId, fallback.trim(), req.language, emotion);
          if (clip) {
            clipText = fallback.trim();
            break;
          }
        }
        if (clip) break;
      }
    }

    if (clip) {
      if (req.allowIframeRelay && !sharedSoundEngine.isUnlocked() && req.onBlockedRelay?.()) {
        clearWatchdog();
        return;
      }
      const rate = this.resolvePlaybackRate(clip.providerId, req.rate);
      const decoded = clip.decoded ?? (await sharedSoundEngine.decodeVoiceAudio(clip.bytes));
      if (epoch !== this.stopEpoch) return finishOnce();
      if (decoded) {
        clip.decoded = decoded;
        const startedAt = await sharedSoundEngine.playVoiceClip(
          decoded,
          rate,
          finishOnce,
          GAMEPLAY_LIMITS.TTS_MAX_CONCURRENT_VOICES > 1
        );
        if (epoch !== this.stopEpoch) return finishOnce();
        if (startedAt !== null) {
          markStarted();
          this.beginClipSubtitle(clipText, clip.boundaries, decoded.duration, rate, startedAt);
          armWatchdog((decoded.duration / rate) * 1000 + BARISTA_TTS_CLIENT.CLIP_WATCHDOG_PAD_MS);
          this.report(clip.providerId, chain);
          return;
        }
      }
      // Web Audio unavailable inside the Live Preview iframe: let the Admin page speak it
      if (req.allowIframeRelay && req.onBlockedRelay?.()) {
        clearWatchdog();
        return;
      }
      if (await this.playViaHtmlAudio(clip, rate, req.volume ?? 0.85, finishOnce)) {
        markStarted();
        this.beginEstimatedSubtitle(clipText, clipText.length * BARISTA_TTS_CLIENT.WEB_SPEECH_MS_PER_CHAR);
        this.report(clip.providerId, chain);
        return;
      }
      if (!sharedSoundEngine.isUnlocked()) {
        // Autoplay policy: replay once the page is clicked / unlocked
        this.pendingSpeakOnUnlock = req;
        finishOnce();
        return;
      }
    }

    // 2) Last resort: the browser voice (offline, instant)
    if (req.allowIframeRelay && !sharedSoundEngine.isUnlocked() && req.onBlockedRelay?.()) {
      clearWatchdog();
      return;
    }
    if (!this.webSpeech.isAvailable(req.language)) {
      finishOnce();
      return;
    }
    const rate = req.rate ?? GAMEPLAY_LIMITS.TTS_RATE;
    this.webSpeech.speak({
      text,
      language: req.language,
      rate,
      pitch: req.pitch ?? GAMEPLAY_LIMITS.TTS_PITCH,
      volume: req.volume ?? 0.85,
      onStart: () => {
        if (epoch !== this.stopEpoch) return;
        markStarted();
        this.isWebSpeechTalking = true;
        this.beginEstimatedSubtitle(text, (text.length * BARISTA_TTS_CLIENT.WEB_SPEECH_MS_PER_CHAR) / rate);
        armWatchdog(
          (text.length * BARISTA_TTS_CLIENT.WEB_SPEECH_MS_PER_CHAR * 2) / rate + BARISTA_TTS_CLIENT.CLIP_WATCHDOG_PAD_MS
        );
        this.report(LOCAL_PROVIDER, chain);
      },
      onWord: (charIndex) => this.advanceWebSpeechWord(charIndex),
      onEnd: () => {
        if (epoch === this.stopEpoch) finishOnce();
      },
      onBlocked: () => {
        if (req.allowIframeRelay && req.onBlockedRelay?.()) {
          clearWatchdog();
          return;
        }
        finishOnce();
      },
    });
  }

  /** Server engines to try, in order, skipping ones that recently failed; web-speech is always the last resort. */
  private resolveServerChain(): string[] {
    const now = Date.now();
    const chain: string[] = [];
    for (const id of [this.settings.primaryProviderId, this.settings.fallbackProviderId]) {
      if (!id || id === LOCAL_PROVIDER || chain.includes(id)) continue;
      if ((this.unavailableUntil.get(id) ?? 0) > now) continue;
      chain.push(id);
    }
    return chain;
  }

  private resolvePlaybackRate(providerId: string, requested: number | undefined): number {
    if (BARISTA_TTS_CLIENT.NATIVE_RATE_PROVIDERS.includes(providerId)) return 1;
    return requested ?? GAMEPLAY_LIMITS.TTS_RATE;
  }

  private clipKey(providerId: string, text: string, language: Language, emotion: TtsEmotion): string {
    return `${providerId}|${language}|${emotion}|${text}`;
  }

  private peekClip(providerId: string, text: string, language: Language, emotion: TtsEmotion): TtsClip | null {
    return this.clipCache.get(this.clipKey(providerId, text, language, emotion)) ?? null;
  }

  /** All pieces from the server cache, decoded and joined into one clip (word timings shifted per piece). */
  private async getComposedClip(
    providerId: string,
    segments: readonly string[],
    language: Language,
    emotion: TtsEmotion
  ): Promise<TtsClip | null> {
    const pieces = await Promise.all(
      segments.map((segment) =>
        this.getClip(providerId, segment.trim(), language, emotion, {
          timeoutMs: BARISTA_TTS_CLIENT.FALLBACK_TIMEOUT_MS,
          cacheOnly: true,
        })
      )
    );
    if (pieces.some((piece) => !piece?.decoded)) return null;
    const decoded = pieces.map((piece) => piece!.decoded!);
    const joined = sharedSoundEngine.concatVoiceBuffers(decoded);
    if (!joined) return null;
    const boundaries: WordBoundary[] = [];
    let offsetMs = 0;
    pieces.forEach((piece, index) => {
      const pieceBoundaries = piece!.boundaries.length
        ? piece!.boundaries
        : splitWords(segments[index]).map((word, i, words) => ({
            word,
            offsetMs: (decoded[index].duration * 1000 * i) / Math.max(1, words.length),
            durationMs: 0,
          }));
      for (const boundary of pieceBoundaries) boundaries.push({ ...boundary, offsetMs: boundary.offsetMs + offsetMs });
      offsetMs += decoded[index].duration * 1000;
    });
    return { providerId, bytes: new ArrayBuffer(0), mimeType: 'audio/mpeg', decoded: joined, boundaries };
  }

  /** Fetch (or reuse) a decoded clip from one server engine; null on timeout / error / breaker / not cached. */
  private async getClip(
    providerId: string,
    text: string,
    language: Language,
    emotion: TtsEmotion,
    options: ClipRequestOptions
  ): Promise<TtsClip | null> {
    const key = this.clipKey(providerId, text, language, emotion);
    const cached = this.clipCache.get(key);
    if (cached) {
      this.clipCache.delete(key);
      this.clipCache.set(key, cached);
      return cached;
    }
    // Cache-only requests never share a slot with a real synthesis (and vice versa)
    const flightKey = options.cacheOnly ? `cache:${key}` : key;
    let pending = this.inFlight.get(flightKey);
    if (!pending) {
      pending = this.fetchClip(providerId, text, language, emotion, options).finally(() =>
        this.inFlight.delete(flightKey)
      );
      this.inFlight.set(flightKey, pending);
    }
    // The fetch keeps running past the wait budget: a late clip still lands in the cache for next time.
    // A slow engine is not a broken one, so a timeout never marks it unavailable.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), options.timeoutMs);
    });
    const clip = await Promise.race([pending, timedOut]);
    if (timer) clearTimeout(timer);
    return clip;
  }

  private async fetchClip(
    providerId: string,
    text: string,
    language: Language,
    emotion: TtsEmotion,
    options: ClipRequestOptions
  ): Promise<TtsClip | null> {
    if (typeof fetch === 'undefined') return null;
    if (providerId === BARISTA_TTS_CLIENT.GOOGLE_PROVIDER) {
      if (options.cacheOnly) return null;
      return this.fetchGoogleDirect(text, language, emotion);
    }
    const body: TtsSynthesizeRequest = {
      providerId,
      text,
      emotion,
      language,
      config: this.settings.providerConfigs[providerId] ?? {},
      ...(options.cacheOnly ? { cacheOnly: true } : {}),
      ...(options.background ? { background: true } : {}),
    };
    try {
      const res = await fetch(BARISTA_TTS_CLIENT.ROUTES.SYNTHESIZE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 503) {
        const retryAfterSec = Number(res.headers.get('Retry-After') ?? '0');
        this.markUnavailable(providerId, retryAfterSec * 1000, true);
        return null;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as TtsSynthesizeResponse;
      if (!json.audioBase64) return null;
      const bytes = base64ToArrayBuffer(json.audioBase64);
      const clip: TtsClip = {
        providerId,
        bytes,
        mimeType: json.mimeType ?? 'audio/mpeg',
        decoded: await sharedSoundEngine.decodeVoiceAudio(bytes),
        boundaries: Array.isArray(json.boundaries) ? json.boundaries : [],
      };
      this.rememberClip(this.clipKey(providerId, text, language, emotion), clip);
      return clip;
    } catch {
      // Network error (server down / unreachable): skip this engine briefly so lines do not wait on it
      this.markUnavailable(providerId, BARISTA_TTS_CLIENT.NETWORK_BACKOFF_MS, false);
      return null;
    }
  }

  /** Chị Google exactly as before: GET /api/tts?provider=google (served by the overlay's Vite plugin). */
  private async fetchGoogleDirect(text: string, language: Language, emotion: TtsEmotion): Promise<TtsClip | null> {
    const query = clampToWord(text, GAMEPLAY_LIMITS.TTS_SAFE_MAX_CHARS);
    const url =
      `${BARISTA_TTS_CLIENT.GOOGLE_DIRECT_ROUTE}?provider=google&tl=${getLocaleMeta(language).ttsLang}` +
      `&text=${encodeURIComponent(query)}`;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('audio') && !contentType.includes('octet-stream')) return null;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength < 128) return null;
      const clip: TtsClip = {
        providerId: BARISTA_TTS_CLIENT.GOOGLE_PROVIDER,
        bytes,
        mimeType: 'audio/mpeg',
        decoded: await sharedSoundEngine.decodeVoiceAudio(bytes),
        boundaries: [],
      };
      this.rememberClip(this.clipKey(BARISTA_TTS_CLIENT.GOOGLE_PROVIDER, text, language, emotion), clip);
      return clip;
    } catch {
      return null;
    }
  }

  private rememberClip(key: string, clip: TtsClip): void {
    if (this.clipCache.size >= BARISTA_TTS_CLIENT.MAX_CACHED_CLIPS) {
      const oldest = this.clipCache.keys().next().value;
      if (oldest !== undefined) this.clipCache.delete(oldest);
    }
    this.clipCache.set(key, clip);
  }

  private markUnavailable(providerId: string, durationMs: number, isBreaker: boolean): void {
    const capped = Math.min(
      BARISTA_TTS_CLIENT.UNAVAILABLE_BACKOFF_MAX_MS,
      Math.max(isBreaker ? 1000 : 0, durationMs)
    );
    if (capped <= 0) return;
    this.unavailableUntil.set(providerId, Date.now() + capped);
  }

  /** Word timings from the engine, or the words spread evenly over the clip when it has none. */
  private beginClipSubtitle(
    text: string,
    boundaries: readonly WordBoundary[],
    durationSec: number,
    rate: number,
    startedAtMs: number
  ): void {
    const durationMs = (durationSec * 1000) / rate;
    if (boundaries.length > 0) {
      this.startSubtitle(
        boundaries.map((b) => b.word),
        boundaries.map((b) => b.offsetMs / rate),
        startedAtMs,
        true,
        durationMs
      );
      return;
    }
    const words = splitWords(text);
    const step = durationMs / Math.max(1, words.length);
    this.startSubtitle(words, words.map((_, i) => i * step), startedAtMs, true, durationMs);
  }

  private beginEstimatedSubtitle(text: string, durationMs: number): void {
    const words = splitWords(text);
    const step = durationMs / Math.max(1, words.length);
    this.webSpeechCharStarts = [];
    let cursor = 0;
    for (const word of words) {
      const at = text.indexOf(word, cursor);
      this.webSpeechCharStarts.push(at);
      cursor = at + word.length;
    }
    this.startSubtitle(words, words.map((_, i) => i * step), performance.now(), false, durationMs);
  }

  private startSubtitle(
    words: string[],
    starts: number[],
    clockStartMs: number,
    usesAudioClock: boolean,
    durationMs: number
  ): void {
    this.subtitle.words = words;
    this.subtitle.lineId += 1;
    this.subtitle.activeIndex = -1;
    this.subtitle.active = words.length > 0;
    this.subtitleStarts = starts;
    this.subtitleClockStartMs = clockStartMs;
    this.subtitleUsesAudioClock = usesAudioClock;
    this.subtitleEndMs = durationMs;
    if (usesAudioClock) this.webSpeechCharStarts = [];
  }

  /** Browser voice reports real word boundaries (char offsets): follow them instead of the estimate. */
  private advanceWebSpeechWord(charIndex: number): void {
    let index = -1;
    for (let i = 0; i < this.webSpeechCharStarts.length; i += 1) {
      if (this.webSpeechCharStarts[i] <= charIndex) index = i;
      else break;
    }
    if (index >= 0) this.subtitle.activeIndex = index;
  }

  private report(providerId: string, chain: readonly string[]): void {
    const report: TtsPlaybackReport = { providerId, at: Date.now(), fellBack: providerId !== chain[0] };
    this.lastReport = report;
    for (const listener of this.reportListeners) listener(report);
  }

  private async playViaHtmlAudio(clip: TtsClip, rate: number, volume: number, onDone: () => void): Promise<boolean> {
    if (typeof Audio === 'undefined' || typeof URL === 'undefined') return false;
    try {
      this.stopHtmlAudio();
      const url = URL.createObjectURL(new Blob([clip.bytes.slice(0)], { type: clip.mimeType }));
      const audio = new Audio(url);
      audio.preservesPitch = true;
      audio.playbackRate = rate;
      audio.volume = Math.max(0.15, Math.min(1, volume));
      this.activeHtmlAudio = { audio, url };
      const done = () => {
        this.stopHtmlAudio();
        onDone();
      };
      audio.onended = done;
      audio.onerror = done;
      await audio.play();
      return true;
    } catch {
      this.stopHtmlAudio();
      return false;
    }
  }

  private stopHtmlAudio(): void {
    const handle = this.activeHtmlAudio;
    if (!handle) return;
    this.activeHtmlAudio = null;
    try {
      handle.audio.onended = null;
      handle.audio.onerror = null;
      handle.audio.pause();
      URL.revokeObjectURL(handle.url);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export const baristaTtsPlayer = new BaristaTtsPlayer();
