import { createHash } from 'node:crypto';
import { existsSync, promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { TTS_ENV, TTS_MODULE } from './ttsConfig.js';
import type { TtsRegistry } from './ttsRegistry.js';
import {
  TtsNotCachedError,
  TtsProviderError,
  TtsUnavailableError,
  type TtsAudioResult,
  type TtsEmotion,
  type TtsLanguage,
  type TtsSynthesizeRequest,
} from './types.js';

const LOG_PREFIX = '[TTS]';
const LANGS: readonly TtsLanguage[] = ['VI', 'EN'];
const EMOTIONS: readonly TtsEmotion[] = ['normal', 'mishap', 'idle'];

export interface StaticPhrase {
  language: TtsLanguage;
  emotion: TtsEmotion;
  text: string;
}

interface PhraseFile {
  groupEmotions: Record<string, TtsEmotion>;
  phrases: Record<TtsLanguage, Record<string, string[]>>;
}

export type PrewarmState = 'idle' | 'running' | 'done' | 'skipped';

export interface ProviderTtsStatus {
  id: string;
  label: string;
  breakerOpenUntil: number | null;
  breakerReason: string | null;
  staticTotal: number;
  staticReady: number;
  staticFromDisk: number;
  staticGenerated: number;
  staticFailed: number;
  prewarm: PrewarmState;
  diskLoadMs: number | null;
  lastError: string | null;
}

export interface TtsStatus {
  providers: ProviderTtsStatus[];
  dynamicCached: number;
  lastServed: { providerId: string; at: number; cached: boolean } | null;
}

/** One-at-a-time access to a provider; live lines jump ahead of the static pre-render. */
class PriorityLock {
  private busy = false;
  private readonly waiters: { priority: number; resolve: () => void }[] = [];

  async acquire(priority: number): Promise<() => void> {
    if (this.busy) {
      await new Promise<void>((resolve) => {
        const index = this.waiters.findIndex((waiter) => waiter.priority < priority);
        const waiter = { priority, resolve };
        if (index === -1) this.waiters.push(waiter);
        else this.waiters.splice(index, 0, waiter);
      });
    } else {
      this.busy = true;
    }
    return () => {
      const next = this.waiters.shift();
      if (next) next.resolve();
      else this.busy = false;
    };
  }
}

const PRIORITY = { LIVE: 2, PREWARM: 1 } as const;

/** Per-provider runtime: queue lock, breaker, static cache and pre-render bookkeeping. */
class ProviderRuntime {
  readonly lock = new PriorityLock();
  breakerOpenUntil = 0;
  breakerReason: string | null = null;
  liveFailureStreak = 0;
  lastError: string | null = null;
  readonly staticClips = new Map<string, TtsAudioResult>();
  prewarm: PrewarmState = 'idle';
  prewarmPromise: Promise<void> | null = null;
  /** New static phrases arrived during a run: run again once it ends. */
  prewarmRerun = false;
  prewarmConfig: Record<string, string> = {};
  staticFromDisk = 0;
  staticGenerated = 0;
  staticFailed = 0;
  diskLoadMs: number | null = null;

  isBreakerOpen(): boolean {
    return Date.now() < this.breakerOpenUntil;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Stable hash of a provider config (keys sorted), so a changed voice / endpoint gets its own cache files. */
function hashConfig(config: Record<string, string>): string {
  const sorted = Object.keys(config)
    .sort()
    .map((key) => `${key}=${config[key]}`)
    .join('&');
  return createHash('sha256').update(sorted).digest('hex').slice(0, 16);
}

/** Static clip file name: SHA-256(providerId + emotion + text + configHash), plus the language. */
function staticClipHash(providerId: string, phrase: StaticPhrase, configHash: string): string {
  return createHash('sha256')
    .update(`${providerId}|${phrase.emotion}|${phrase.language}|${phrase.text}|${configHash}`)
    .digest('hex');
}

function extensionFor(mimeType: string): string {
  if (mimeType.includes('wav')) return '.wav';
  if (mimeType.includes('ogg')) return '.ogg';
  return '.mp3';
}

export function loadStaticPhrases(serverRoot: string, env: NodeJS.ProcessEnv): StaticPhrase[] {
  const configuredPath = env[TTS_ENV.PHRASES_FILE]?.trim() || TTS_MODULE.PHRASES_FILE;
  if (!configuredPath) {
    return [];
  }
  const file = path.resolve(serverRoot, configuredPath);
  let parsed: PhraseFile;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8')) as PhraseFile;
  } catch (err) {
    console.warn(`${LOG_PREFIX} Static phrases not readable at ${file}: ${errorMessage(err)}`);
    return [];
  }
  const list: StaticPhrase[] = [];
  const seen = new Set<string>();
  for (const language of LANGS) {
    for (const [group, lines] of Object.entries(parsed.phrases?.[language] ?? {})) {
      const emotion = parsed.groupEmotions?.[group];
      if (!EMOTIONS.includes(emotion)) continue;
      for (const text of lines) {
        const key = `${language}|${text}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ language, emotion, text });
      }
    }
  }
  return list;
}

/**
 * Wraps the registry with a two-tier cache (static lines on disk + RAM, dynamic lines in a RAM LRU),
 * a one-at-a-time queue and a circuit breaker per provider.
 */
export class TtsOrchestrator {
  private readonly runtimes = new Map<string, ProviderRuntime>();
  private readonly dynamicClips = new Map<string, TtsAudioResult>();
  private lastServed: TtsStatus['lastServed'] = null;
  private readonly staticPhrases: StaticPhrase[];
  private readonly staticKeys = new Set<string>();
  /** Phrases registered at runtime by the overlay (menu pieces), persisted for the next start. */
  private readonly registeredPhrases: StaticPhrase[] = [];

  constructor(
    private readonly registry: TtsRegistry,
    basePhrases: readonly StaticPhrase[],
    private readonly cacheRoot: string,
    /** Providers whose static cache is kept warm automatically (startup + newly registered phrases). */
    private readonly autoPrewarmProviders: readonly string[] = []
  ) {
    this.staticPhrases = [];
    for (const phrase of [...basePhrases, ...readRegisteredPhrases(cacheRoot)]) this.addStaticPhrase(phrase);
    this.registeredPhrases.push(...readRegisteredPhrases(cacheRoot));
  }

  /**
   * The overlay registers its menu pieces (one per drink / topping) for composed lines. New ones are persisted and
   * rendered in the background for every auto-prewarmed provider. Returns how many were new.
   */
  registerStaticPhrases(phrases: readonly StaticPhrase[]): number {
    let added = 0;
    for (const phrase of phrases) {
      if (this.registeredPhrases.length >= TTS_MODULE.MAX_REGISTERED_PHRASES) break;
      if (!this.addStaticPhrase(phrase)) continue;
      this.registeredPhrases.push(phrase);
      added += 1;
    }
    if (added > 0) {
      void writeRegisteredPhrases(this.cacheRoot, this.registeredPhrases);
      for (const providerId of this.autoPrewarmProviders) {
        void this.prewarmStaticCache(providerId, this.runtime(providerId).prewarmConfig);
      }
    }
    return added;
  }

  private addStaticPhrase(phrase: StaticPhrase): boolean {
    const key = `${phrase.language}|${phrase.emotion}|${phrase.text}`;
    if (this.staticKeys.has(key)) return false;
    this.staticKeys.add(key);
    this.staticPhrases.push(phrase);
    return true;
  }

  /** A line for the overlay: static cache, dynamic LRU, then the provider (live priority). */
  async synthesize(request: TtsSynthesizeRequest): Promise<{ clip: TtsAudioResult; cached: boolean }> {
    const provider = this.registry.get(request.providerId);
    if (!provider) throw new TtsProviderError(`unknown provider ${request.providerId}`, 404);
    const runtime = this.runtime(request.providerId);
    const language: TtsLanguage = request.language === 'EN' ? 'EN' : 'VI';
    const config = request.config ?? {};
    const configHash = hashConfig(config);
    const phrase: StaticPhrase = { language, emotion: request.emotion, text: request.text.trim() };

    const staticClip = runtime.staticClips.get(staticClipHash(request.providerId, phrase, configHash));
    if (staticClip) return this.served(request.providerId, staticClip, true);

    const dynamicKey = `${request.providerId}:${phrase.emotion}:${language}:${configHash}:${phrase.text}`;
    const cached = this.dynamicClips.get(dynamicKey);
    if (cached) {
      this.dynamicClips.delete(dynamicKey);
      this.dynamicClips.set(dynamicKey, cached);
      return this.served(request.providerId, cached, true);
    }
    if (request.cacheOnly) throw new TtsNotCachedError(`not cached: ${phrase.text.slice(0, 40)}`);
    this.throwIfBreakerOpen(runtime);

    const maxAttempts = request.background ? TTS_MODULE.BACKGROUND_MAX_ATTEMPTS : TTS_MODULE.LIVE_MAX_ATTEMPTS;
    let lastErr: unknown = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const clip = await this.callProvider(request.providerId, phrase, config, PRIORITY.LIVE);
        runtime.liveFailureStreak = 0;
        this.rememberDynamic(dynamicKey, clip);
        return this.served(request.providerId, clip, false);
      } catch (err) {
        lastErr = err;
        if (err instanceof TtsUnavailableError || runtime.isBreakerOpen()) break;
        if (request.background && attempt < maxAttempts) await sleep(TTS_MODULE.BACKGROUND_RETRY_PAUSE_MS);
      }
    }
    // Look-ahead failures are not live failures: they never trip the breaker on their own
    if (!(lastErr instanceof TtsUnavailableError) && !request.background) {
      runtime.liveFailureStreak += 1;
      if (runtime.liveFailureStreak >= TTS_MODULE.LIVE_FAILURE_STREAK_LIMIT) {
        runtime.liveFailureStreak = 0;
        this.openBreaker(
          request.providerId,
          runtime,
          TTS_MODULE.LIVE_FAILURE_BREAKER_MS,
          `${TTS_MODULE.LIVE_FAILURE_STREAK_LIMIT} live lines failed in a row`
        );
      }
    }
    this.throwIfBreakerOpen(runtime);
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  /**
   * Static lines for one provider: load what is on disk into RAM, then render the missing ones one by one
   * (PREWARM_GAP_MS apart, retried, missing ones again in later passes) and keep them on disk.
   * Concurrent calls for the same provider share one run.
   */
  prewarmStaticCache(providerId: string, config: Record<string, string> = {}): Promise<void> {
    const runtime = this.runtime(providerId);
    runtime.prewarmConfig = config;
    if (runtime.prewarmPromise) {
      runtime.prewarmRerun = true;
      return runtime.prewarmPromise;
    }
    const run = async (): Promise<void> => {
      do {
        runtime.prewarmRerun = false;
        await this.runPrewarm(providerId, runtime, runtime.prewarmConfig);
      } while (runtime.prewarmRerun);
    };
    runtime.prewarmPromise = run().finally(() => {
      runtime.prewarmPromise = null;
    });
    return runtime.prewarmPromise;
  }

  getStatus(): TtsStatus {
    return {
      providers: this.registry.list().map((meta) => {
        const runtime = this.runtime(meta.id);
        const open = runtime.isBreakerOpen();
        return {
          id: meta.id,
          label: meta.label,
          breakerOpenUntil: open ? runtime.breakerOpenUntil : null,
          breakerReason: open ? runtime.breakerReason : null,
          staticTotal: this.staticPhrases.length,
          staticReady: runtime.staticClips.size,
          staticFromDisk: runtime.staticFromDisk,
          staticGenerated: runtime.staticGenerated,
          staticFailed: runtime.staticFailed,
          prewarm: runtime.prewarm,
          diskLoadMs: runtime.diskLoadMs,
          lastError: runtime.lastError,
        };
      }),
      dynamicCached: this.dynamicClips.size,
      lastServed: this.lastServed,
    };
  }

  private async runPrewarm(providerId: string, runtime: ProviderRuntime, config: Record<string, string>): Promise<void> {
    const provider = this.registry.get(providerId);
    if (!provider || provider.meta.runtime !== 'server' || this.staticPhrases.length === 0) {
      runtime.prewarm = 'skipped';
      return;
    }
    runtime.prewarm = 'running';
    // Clips already in RAM keep serving while the run checks the disk / renders what is missing
    runtime.staticFromDisk = 0;
    runtime.staticGenerated = 0;
    runtime.staticFailed = 0;
    const configHash = hashConfig(config);
    const dir = path.join(this.cacheRoot, providerId);
    await fs.mkdir(dir, { recursive: true });

    const loadStart = performance.now();
    let missing: StaticPhrase[] = [];
    await Promise.all(
      this.staticPhrases.map(async (phrase) => {
        const hash = staticClipHash(providerId, phrase, configHash);
        if (runtime.staticClips.has(hash)) {
          runtime.staticFromDisk += 1;
          return;
        }
        const clip = await readClip(dir, hash);
        if (clip) {
          runtime.staticClips.set(hash, clip);
          runtime.staticFromDisk += 1;
        } else {
          missing.push(phrase);
        }
      })
    );
    runtime.diskLoadMs = Math.round(performance.now() - loadStart);
    console.log(
      `${LOG_PREFIX} ${providerId}: ${runtime.staticFromDisk}/${this.staticPhrases.length} static lines loaded from disk in ` +
        `${runtime.diskLoadMs}ms${missing.length ? `, rendering ${missing.length}...` : ' (no network calls)'}`
    );

    for (let pass = 1; pass <= TTS_MODULE.PREWARM_PASSES && missing.length > 0; pass += 1) {
      if (pass > 1) await sleep(TTS_MODULE.PREWARM_PASS_PAUSE_MS);
      const stillMissing: StaticPhrase[] = [];
      for (const phrase of missing) {
        const hash = staticClipHash(providerId, phrase, configHash);
        let clip: TtsAudioResult | null = null;
        for (let attempt = 1; attempt <= TTS_MODULE.PREWARM_ATTEMPTS_PER_LINE && !clip; attempt += 1) {
          if (runtime.isBreakerOpen()) await sleep(runtime.breakerOpenUntil - Date.now());
          try {
            clip = await this.callProvider(providerId, phrase, config, PRIORITY.PREWARM);
          } catch {
            await sleep(TTS_MODULE.PREWARM_RETRY_BACKOFF_MS * attempt);
          }
        }
        if (clip) {
          runtime.staticClips.set(hash, clip);
          await writeClip(dir, hash, phrase, clip);
          runtime.staticGenerated += 1;
        } else {
          stillMissing.push(phrase);
        }
        await sleep(TTS_MODULE.PREWARM_GAP_MS);
      }
      missing = stillMissing;
    }
    runtime.staticFailed = missing.length;
    runtime.prewarm = 'done';
    console.log(
      `${LOG_PREFIX} ${providerId}: static lines ready ${runtime.staticClips.size}/${this.staticPhrases.length}` +
        ` (${runtime.staticGenerated} rendered, ${runtime.staticFailed} still missing)`
    );
  }

  /** One provider call under its queue lock; 403 / 429 open that provider's breaker. */
  private async callProvider(
    providerId: string,
    phrase: StaticPhrase,
    config: Record<string, string>,
    priority: number
  ): Promise<TtsAudioResult> {
    const provider = this.registry.get(providerId);
    if (!provider) throw new TtsProviderError(`unknown provider ${providerId}`, 404);
    const runtime = this.runtime(providerId);
    const release = await runtime.lock.acquire(priority);
    try {
      this.throwIfBreakerOpen(runtime);
      return await provider.synthesize({ text: phrase.text, emotion: phrase.emotion, language: phrase.language, config });
    } catch (err) {
      if (!(err instanceof TtsUnavailableError)) {
        runtime.lastError = errorMessage(err).slice(0, 160);
        const status = err instanceof TtsProviderError ? err.status : undefined;
        if (status === 403 || status === 429) {
          this.openBreaker(providerId, runtime, TTS_MODULE.BLOCKED_BREAKER_MS, `${providerId} answered ${status}`);
        }
      }
      throw err;
    } finally {
      release();
    }
  }

  private throwIfBreakerOpen(runtime: ProviderRuntime): void {
    if (runtime.isBreakerOpen()) {
      throw new TtsUnavailableError(runtime.breakerReason ?? 'breaker open', runtime.breakerOpenUntil - Date.now());
    }
  }

  private openBreaker(providerId: string, runtime: ProviderRuntime, durationMs: number, reason: string): void {
    runtime.breakerOpenUntil = Date.now() + durationMs;
    runtime.breakerReason = reason;
    console.warn(`${LOG_PREFIX} ${providerId}: circuit breaker open for ${Math.round(durationMs / 1000)}s (${reason})`);
  }

  private served(providerId: string, clip: TtsAudioResult, cached: boolean): { clip: TtsAudioResult; cached: boolean } {
    this.lastServed = { providerId, at: Date.now(), cached };
    return { clip, cached };
  }

  private rememberDynamic(key: string, clip: TtsAudioResult): void {
    if (this.dynamicClips.size >= TTS_MODULE.DYNAMIC_LRU_MAX) {
      const oldest = this.dynamicClips.keys().next().value;
      if (oldest !== undefined) this.dynamicClips.delete(oldest);
    }
    this.dynamicClips.set(key, clip);
  }

  private runtime(providerId: string): ProviderRuntime {
    let runtime = this.runtimes.get(providerId);
    if (!runtime) {
      runtime = new ProviderRuntime();
      this.runtimes.set(providerId, runtime);
    }
    return runtime;
  }
}

function readRegisteredPhrases(cacheRoot: string): StaticPhrase[] {
  const file = path.join(cacheRoot, TTS_MODULE.REGISTERED_PHRASES_FILE);
  if (!existsSync(file)) return [];
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isStaticPhrase) : [];
  } catch {
    return [];
  }
}

async function writeRegisteredPhrases(cacheRoot: string, phrases: readonly StaticPhrase[]): Promise<void> {
  try {
    await fs.mkdir(cacheRoot, { recursive: true });
    await fs.writeFile(path.join(cacheRoot, TTS_MODULE.REGISTERED_PHRASES_FILE), JSON.stringify(phrases, null, 1));
  } catch (err) {
    console.warn(`${LOG_PREFIX} Could not save registered phrases: ${errorMessage(err)}`);
  }
}

export function isStaticPhrase(value: unknown): value is StaticPhrase {
  if (!value || typeof value !== 'object') return false;
  const phrase = value as Partial<StaticPhrase>;
  return (
    (phrase.language === 'VI' || phrase.language === 'EN') &&
    EMOTIONS.includes(phrase.emotion as TtsEmotion) &&
    typeof phrase.text === 'string' &&
    phrase.text.trim().length > 0 &&
    phrase.text.length <= TTS_MODULE.MAX_REGISTERED_PHRASE_CHARS
  );
}

async function readClip(dir: string, hash: string): Promise<TtsAudioResult | null> {
  const metaPath = path.join(dir, `${hash}.json`);
  if (!existsSync(metaPath)) return null;
  try {
    const meta = JSON.parse(await fs.readFile(metaPath, 'utf8')) as {
      mimeType?: string;
      boundaries?: TtsAudioResult['boundaries'];
    };
    const mimeType = meta.mimeType || 'audio/mpeg';
    const audio = await fs.readFile(path.join(dir, hash + extensionFor(mimeType)));
    if (audio.length < TTS_MODULE.MIN_AUDIO_BYTES) return null;
    return { audio, mimeType, boundaries: Array.isArray(meta.boundaries) ? meta.boundaries : [] };
  } catch {
    return null;
  }
}

async function writeClip(dir: string, hash: string, phrase: StaticPhrase, clip: TtsAudioResult): Promise<void> {
  await fs.writeFile(path.join(dir, hash + extensionFor(clip.mimeType)), clip.audio);
  await fs.writeFile(
    path.join(dir, `${hash}.json`),
    JSON.stringify({ ...phrase, mimeType: clip.mimeType, boundaries: clip.boundaries }, null, 1)
  );
}
