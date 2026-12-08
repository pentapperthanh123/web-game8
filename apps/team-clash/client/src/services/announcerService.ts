export type AnnouncerCue =
  | 'FIGHT'
  | 'ULTIMATE'
  | 'COMEBACK'
  | 'COUNTDOWN_10'
  | 'COUNTDOWN_5'
  | 'COUNTDOWN_4'
  | 'COUNTDOWN_3'
  | 'COUNTDOWN_2'
  | 'COUNTDOWN_1'
  | 'KO';

interface CueMeta {
  fileStem: string;
  phrase: string;
  rate: number;
  pitch: number;
  duckBgm: boolean;
}

const CUE_CATALOG: Record<AnnouncerCue, CueMeta> = {
  FIGHT: { fileStem: 'fight', phrase: '3, 2, 1, FIGHT!', rate: 1.18, pitch: 1.05, duckBgm: true },
  ULTIMATE: { fileStem: 'ultimate', phrase: 'ULTIMATE CLASH!', rate: 1.14, pitch: 1.12, duckBgm: true },
  COMEBACK: { fileStem: 'comeback', phrase: 'COMEBACK!', rate: 1.16, pitch: 1.15, duckBgm: true },
  COUNTDOWN_10: { fileStem: 'countdown_10', phrase: 'Ten!', rate: 1.15, pitch: 1.05, duckBgm: false },
  COUNTDOWN_5: { fileStem: 'countdown_5', phrase: 'Five!', rate: 1.18, pitch: 1.08, duckBgm: false },
  COUNTDOWN_4: { fileStem: 'countdown_4', phrase: 'Four!', rate: 1.2, pitch: 1.1, duckBgm: false },
  COUNTDOWN_3: { fileStem: 'countdown_3', phrase: 'Three!', rate: 1.22, pitch: 1.14, duckBgm: false },
  COUNTDOWN_2: { fileStem: 'countdown_2', phrase: 'Two!', rate: 1.24, pitch: 1.18, duckBgm: false },
  COUNTDOWN_1: { fileStem: 'countdown_1', phrase: 'One!', rate: 1.26, pitch: 1.24, duckBgm: false },
  KO: { fileStem: 'ko', phrase: 'K.O.! VICTORY!', rate: 1.08, pitch: 1.02, duckBgm: true },
};

const SFX_PUBLIC_DIR = '/sfx';
const MIN_CALLOUT_GAP_MS = 380;

/**
 * Arcade Hype Voice Announcer:
 * 1. Checks once for optional custom host voice clips at `/sfx/<cue>.mp3` or `.wav`.
 * 2. Falls back cleanly to high-energy Web SpeechSynthesis (and triggers a callback for BGM ducking + synth stinger).
 */
class AnnouncerService {
  private enabled = true;
  private volume = 0.85;
  private isMuted = false;
  private lastCalloutTime = 0;
  private preferredVoice: SpeechSynthesisVoice | null = null;

  /** Cache: resolved custom audio URL, or `null` if no custom file exists in public/sfx/. */
  private readonly customClipCache = new Map<AnnouncerCue, string | null>();
  private readonly activeProbes = new Set<AnnouncerCue>();
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private onSpeakCallback: ((cue: AnnouncerCue, shouldDuck: boolean) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.pickPreferredVoice();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.pickPreferredVoice();
      });
    }
  }

  public setOnSpeakCallback(cb: ((cue: AnnouncerCue, shouldDuck: boolean) => void) | null): void {
    this.onSpeakCallback = cb;
  }

  public configure(opts: { enabled?: boolean; volume?: number; isMuted?: boolean }): void {
    if (typeof opts.enabled === 'boolean') this.enabled = opts.enabled;
    if (typeof opts.volume === 'number') this.volume = Math.max(0, Math.min(1, opts.volume));
    if (typeof opts.isMuted === 'boolean') this.isMuted = opts.isMuted;

    if ((!this.enabled || this.isMuted) && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  private pickPreferredVoice(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    // Prefer crisp English arcade announcer voices if installed
    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const energetic =
      enVoices.find((v) => /google us english|david|mark|daniel|alex/i.test(v.name)) ||
      enVoices[0] ||
      voices[0];
    this.preferredVoice = energetic ?? null;
  }

  /**
   * Probes once whether `/sfx/<stem>.mp3` or `.wav` is provided by the Host.
   * Result is cached so missing files never generate repeated network requests.
   */
  private async probeCustomClip(cue: AnnouncerCue): Promise<string | null> {
    if (this.customClipCache.has(cue)) {
      return this.customClipCache.get(cue) ?? null;
    }
    if (this.activeProbes.has(cue) || typeof fetch === 'undefined') {
      return null;
    }

    this.activeProbes.add(cue);
    const stem = CUE_CATALOG[cue].fileStem;
    const candidates = [`${SFX_PUBLIC_DIR}/${stem}.mp3`, `${SFX_PUBLIC_DIR}/${stem}.wav`];

    for (const url of candidates) {
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('audio')) {
          this.customClipCache.set(cue, url);
          this.activeProbes.delete(cue);
          return url;
        }
      } catch {
        // Continue to next candidate
      }
    }

    this.customClipCache.set(cue, null);
    this.activeProbes.delete(cue);
    return null;
  }

  public announce(cue: AnnouncerCue, force = false): void {
    if (!this.enabled || this.isMuted || this.volume <= 0.01) return;
    if (typeof window === 'undefined') return;

    const now = performance.now();
    const isCountdown = cue.startsWith('COUNTDOWN_');
    if (!force && !isCountdown && now - this.lastCalloutTime < MIN_CALLOUT_GAP_MS) {
      return;
    }
    this.lastCalloutTime = now;

    const meta = CUE_CATALOG[cue];
    this.onSpeakCallback?.(cue, meta.duckBgm);

    const cachedUrl = this.customClipCache.get(cue);
    if (cachedUrl) {
      this.playCustomAudioClip(cachedUrl);
      return;
    }

    // Kick off background probe once so subsequent calls use custom clip if present
    if (!this.customClipCache.has(cue)) {
      void this.probeCustomClip(cue);
    }

    this.speakWithWebSpeech(meta);
  }

  private playCustomAudioClip(url: string): void {
    try {
      if (this.activeHtmlAudio) {
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.currentTime = 0;
      }
      const audio = new Audio(url);
      audio.volume = this.volume;
      this.activeHtmlAudio = audio;
      audio.play().catch(() => {
        // Autoplay restriction tolerance
      });
    } catch {
      // Fallback tolerance
    }
  }

  private speakWithWebSpeech(meta: CueMeta): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(meta.phrase);
      if (this.preferredVoice) {
        utterance.voice = this.preferredVoice;
      }
      utterance.lang = 'en-US';
      utterance.rate = meta.rate;
      utterance.pitch = meta.pitch;
      utterance.volume = this.volume;
      window.speechSynthesis.speak(utterance);
    } catch {
      // SpeechSynthesis tolerance
    }
  }
}

export const announcerService = new AnnouncerService();
