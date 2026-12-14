import { BARISTA_LIP_SYNC } from './baristaVoice';
import { BgmShuffleBag } from './bgmShuffle';
import { GAMEPLAY_LIMITS, GIFT_STINGER_RULES, LANG_LA_DANCE, SFX_LEVELS, SFX_SAMPLES } from './config';
import { GIFT_STINGER_IDS, GIFT_STINGERS } from './giftStingers';
import {
  DANCE_BEATS_PER_COUNT,
  DANCE_CATALOG,
  DANCE_CATALOG_MAP,
  DANCE_CUES,
  getDanceRoutineMs,
  isBeatInRanges,
} from './danceCatalog';
import { resolveDanceVariant, type DanceVariant } from './danceVariant';
import { isDanceSfxKind, playDanceSfx } from './danceSfxSynth';
import { GIFT_OVERLAY_SFX_MIN_INTERVAL_MS, playGiftOverlaySfx, type GiftOverlaySfxKind } from './giftOverlaySfxSynth';
import {
  DEFAULT_DRINK_BAR_THEME_ID,
  getDrinkBarTheme,
  type DrinkBarThemeId,
  type ThemeBgmProfile,
} from './themes';
import type { DanceStyle, GiftStingerId, GiftTier, SfxKind } from './types';

const MIC_DUCK_FACTOR = 0.25;
const CHAT_THROTTLE_MS = 140;
const LIKE_THROTTLE_MS = 180;
const GIFT_CHIME_THROTTLE_MS = 320;
const DANCE_SFX_THROTTLE_MS = 70;
const AMBIENT_THROTTLE_MS = 650;
const SHAKER_THROTTLE_MS = 460;
const GIFT_CHIME_NOTES: readonly number[] = [783.99, 987.77, 1174.66, 1567.98, 1975.53];
const SIGNATURE_FANFARE_NOTES: readonly number[] = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];

type UnlockListener = (unlocked: boolean) => void;

/**
 * Bắn Tim (120 BPM, D major disco-pop, original melody): 8th-note pluck hook over D - Bm - G - A, one bar each.
 */
const CUPID_MELODY: readonly number[] = [
  587.33, 0, 659.25, 739.99, 880.0, 0, 739.99, 659.25,
  587.33, 0, 493.88, 587.33, 739.99, 659.25, 587.33, 0,
  493.88, 587.33, 659.25, 0, 783.99, 739.99, 659.25, 587.33,
  659.25, 0, 739.99, 0, 880.0, 987.77, 880.0, 0,
];
const CUPID_BASS_ROOTS: readonly number[] = [73.42, 61.74, 49.0, 55.0];
const CUPID_SPARKLE_ARP: readonly number[] = [1567.98, 2093.0, 2637.02];

// Noel Theme — Style 2: We Wish You a Merry Christmas Groove/Chill (105 BPM)
const DANCE_GROOVE_CHORDS: readonly (readonly number[])[] = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [349.23, 440.0, 523.25, 659.25], // Fmaj7
  [293.66, 349.23, 440.0, 523.25], // Dm7
  [392.0, 493.88, 587.33, 698.46], // G7
];
const DANCE_GROOVE_BASS: readonly number[] = [
  130.81, 130.81, 174.61, 146.83, 196.0, 196.0, 164.81, 130.81,
];
const DANCE_GROOVE_LEAD: readonly number[] = [
  392.0, 523.25, 523.25, 587.33, 523.25, 493.88, 440.0, 440.0,
  440.0, 587.33, 587.33, 659.25, 587.33, 523.25, 493.88, 392.0,
];

// Noel Theme — Style 3: Carol of the Bells EDM / Phonk Remix (130 BPM)
const DANCE_PHONK_COWBELL: readonly number[] = [
  987.77, 880.0, 987.77, 783.99, 987.77, 880.0, 987.77, 783.99,
  659.25, 739.99, 783.99, 880.0, 987.77, 880.0, 783.99, 739.99,
];
const DANCE_PHONK_BASS: readonly number[] = [82.41, 82.41, 73.42, 65.41, 61.74, 61.74, 65.41, 73.42];

// Vũ Đạo Idol — 160 BPM J-pop idol anthem (original melody)
const DANCE_IDOL_MELODY: readonly number[] = [
  523.25, 659.25, 783.99, 880.0, 1046.5, 987.77, 880.0, 783.99,
  659.25, 783.99, 880.0, 987.77, 1046.5, 880.0, 783.99, 659.25,
];
const DANCE_IDOL_BASS: readonly number[] = [130.81, 130.81, 110.0, 110.0, 87.31, 87.31, 98.0, 98.0];


/** Accent sound layered on a pattern track. */
type PatternAccent = 'clap_hey' | 'woodblock' | 'meow' | 'bubble' | 'chop' | 'pluck';

/**
 * Data-driven synth track for the newer dances (all original melodies): an 8th-note lead line, one bass
 * note per beat, kick / snare steps inside each 8-step bar, offbeat hats and a style accent.
 */
interface PatternTrackSpec {
  melody: readonly number[];
  leadWave: OscillatorType;
  leadGain: number;
  /** Lead note length as a share of an 8th note (short = plucky). */
  leadLength: number;
  octaveShimmer: number;
  bass: readonly number[];
  kickSteps: readonly number[];
  snareSteps: readonly number[];
  hatGain: number;
  accent: PatternAccent;
  accentSteps: readonly number[];
}

/** Hây Hây cheer track: bass per beat (C C F G per bar) and the brass stab chords for beats 3 / 4. */
/** Pikki Pikki squeak: a high "pi" and a lower "kki" on every beat. */
/** Cổ Động Vui: "boing" squeak of each hip shake (up on one side, down on the other), riser of a spin. */
const HEY_HEY_SHAKE_SQUEAK = { HIGH_FROM: 900, HIGH_TO: 1500, LOW_FROM: 1300, LOW_TO: 750 } as const;
const HEY_HEY_SPIN_RISER = { FROM: 600, TO: 2400 } as const;
const HAY_HAY_BASS: readonly number[] = [65.41, 65.41, 87.31, 98.0];
const HAY_HAY_STABS: readonly (readonly number[])[] = [
  [261.63, 329.63, 392.0],
  [349.23, 440.0, 523.25],
];

/**
 * Làng Lá music, A minor pentatonic (A C D E G), arranged in the dance's 3 phases (LANG_LA_DANCE):
 * koto-like arpeggio intro (seals) -> driving run with a riser -> drop with a catchy lead hook (clones).
 */
const LANG_LA_KOTO_ARP: readonly number[] = [440.0, 523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25];
/** Drop hook on 8th notes (2 bars), 0 = rest. */
const LANG_LA_HOOK: readonly number[] = [
  880.0, 0, 1046.5, 1174.66, 1318.51, 0, 1174.66, 1046.5,
  880.0, 0, 783.99, 880.0, 1046.5, 0, 880.0, 0,
  880.0, 0, 1046.5, 1174.66, 1567.98, 0, 1318.51, 1174.66,
  1046.5, 0, 1174.66, 1046.5, 880.0, 0, 0, 0,
];
/** Bass root per bar (Am - F - G - Am). */
const LANG_LA_BASS_ROOTS: readonly number[] = [110.0, 87.31, 98.0, 110.0];

/** Cưỡi Ngựa (132 BPM electro-house, original riff): Am - F - C - G triads for the stab riff, one bar each. */
const HORSE_CHORDS: readonly (readonly number[])[] = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66],
];
const HORSE_BASS_ROOTS: readonly number[] = [110.0, 87.31, 130.81, 98.0];
/** Stab rhythm over the 8 eighths of a bar (1 = hit). */
const HORSE_STAB_PATTERN: readonly number[] = [1, 0, 1, 1, 0, 1, 0, 1];
/** Clip-clop woodblock: three gallop hits per beat (share of the beat, pitch). */
const HORSE_GALLOP_HITS: readonly (readonly [number, number])[] = [[0, 1180], [0.25, 980], [0.5, 1320]];

/** Chồng Tay APT (148 BPM pop-punk, original): C - G - Am - F power chords, one bar each. */
const APT_ROOTS: readonly number[] = [130.81, 98.0, 110.0, 87.31];
/** Chime per stacked fist, rising one step per floor (floors 1..4). */
const APT_FLOOR_CHIMES: readonly number[] = [523.25, 659.25, 783.99, 1046.5];

const PATTERN_TRACKS: Partial<Record<DanceStyle, PatternTrackSpec>> = {
  // "Mèo Meo": bouncy staccato sine melody with a gliding "meow" on every bar end
  meo_meo: {
    melody: [698.46, 0, 880.0, 0, 1046.5, 880.0, 698.46, 0, 783.99, 0, 932.33, 0, 880.0, 698.46, 587.33, 0],
    leadWave: 'sine',
    leadGain: 0.16,
    leadLength: 0.55,
    octaveShimmer: 0.06,
    bass: [174.61, 174.61, 233.08, 261.63],
    kickSteps: [0, 4],
    snareSteps: [2, 6],
    hatGain: 0.06,
    accent: 'meow',
    accentSteps: [7],
  },
  // "Rửa Tay": bubbly triangle tune with rising soap-bubble pops on offbeats
  rua_tay: {
    melody: [659.25, 783.99, 659.25, 523.25, 587.33, 0, 587.33, 0, 659.25, 783.99, 880.0, 783.99, 659.25, 0, 0, 0],
    leadWave: 'triangle',
    leadGain: 0.15,
    leadLength: 0.8,
    octaveShimmer: 0.05,
    bass: [130.81, 164.81, 146.83, 196.0],
    kickSteps: [0, 2, 4, 6],
    snareSteps: [2, 6],
    hatGain: 0.07,
    accent: 'bubble',
    accentSteps: [1, 3, 5, 7],
  },
  // "Chặt Thịt": driving 4-on-the-floor with a sharp chopping-board hit on every beat
  chat_thit: {
    melody: [392.0, 0, 0, 392.0, 0, 466.16, 0, 392.0, 349.23, 0, 0, 349.23, 0, 311.13, 0, 349.23],
    leadWave: 'square',
    leadGain: 0.08,
    leadLength: 0.6,
    octaveShimmer: 0.035,
    bass: [98.0, 98.0, 87.31, 77.78],
    kickSteps: [0, 2, 4, 6],
    snareSteps: [2, 6],
    hatGain: 0.1,
    accent: 'chop',
    accentSteps: [0, 2, 4, 6],
  },
  // "Tình Tang": folk-pop pentatonic plucks (zither-like) with a soft rim shuffle
  tinh_tang: {
    melody: [783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 0, 659.25, 783.99, 659.25, 587.33, 523.25, 0, 587.33, 0],
    leadWave: 'triangle',
    leadGain: 0.17,
    leadLength: 0.5,
    octaveShimmer: 0.07,
    bass: [130.81, 146.83, 164.81, 130.81],
    kickSteps: [0, 5],
    snareSteps: [4],
    hatGain: 0.05,
    accent: 'pluck',
    accentSteps: [3, 7],
  },
};

export class WebAudioSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  /** Taps the voice for lip-sync (pass-through: voiceGain -> analyser -> compressor). */
  private voiceAnalyser: AnalyserNode | null = null;
  private readonly analyserSamples = new Uint8Array(BARISTA_LIP_SYNC.ANALYSER_FFT_SIZE);
  private mouthLevel = 0;
  private activeTrackGain: GainNode | null = null;
  private readonly activeVoiceSources = new Set<AudioBufferSourceNode>();
  private voiceStopEpoch = 0;
  private bgmAudioEl: HTMLAudioElement | null = null;
  private bgmMediaSource: MediaElementAudioSourceNode | null = null;
  private bgmConsecutiveFailures = 0;
  private readonly bgmProfiles: Record<ThemeBgmProfile, { playlist: readonly string[]; shuffle: BgmShuffleBag }> = {
    cafe: { playlist: GAMEPLAY_LIMITS.CAFE_BGM_PLAYLIST, shuffle: new BgmShuffleBag() },
    noel: { playlist: GAMEPLAY_LIMITS.NOEL_BGM_PLAYLIST, shuffle: new BgmShuffleBag() },
    tet: { playlist: GAMEPLAY_LIMITS.CAFE_BGM_PLAYLIST, shuffle: new BgmShuffleBag() },
  };
  private activeThemeId: DrinkBarThemeId = DEFAULT_DRINK_BAR_THEME_ID;
  private bgmSessionSeq = 0;
  private bgmDesired = false;
  private bgmLoading = false;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainAsmrDesired = false;
  private windGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windAsmrDesired = false;
  private isDanceMusicPlaying = false;
  private isExternalDanceActive = false;
  private danceDuckEndTimer: ReturnType<typeof setTimeout> | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private bgmEnabled = true;
  private hostAudioSuspended = false;
  private masterVolume = 0.85;
  private isMicMode = false;
  private isTtsDucking = false;
  private lastPlayedAt: Partial<Record<SfxKind, number>> = {};
  private readonly lastOverlaySfxAt: Record<GiftOverlaySfxKind, number> = { card_pop: 0, combo_ting: 0, combo_confetti: 0 };
  /** Decoded SFX files, filled once per audio context by preloadSamples(). */
  private readonly sampleBuffers = new Map<SfxKind, AudioBuffer>();
  /** Exclusive samples currently playing (frother), so they are not stacked and can be faded out. */
  private readonly activeSamples = new Map<SfxKind, { source: AudioBufferSourceNode; gain: GainNode }>();
  private samplesPreloadStarted = false;
  /** Optional dance tracks dropped in as admin/public/audio/dance-<style>.mp3 (decoded once; missing = synth track). */
  private readonly danceTrackBuffers = new Map<DanceStyle, AudioBuffer>();
  /** Gift reward stings (shared/audio/stinger-<id>.mp3), decoded once; missing = synth fanfare. */
  private readonly stingerBuffers = new Map<GiftStingerId, AudioBuffer>();
  private activeStinger: { rank: number; endsAtCtxSec: number; gain: GainNode } | null = null;
  private lastSparkleStingerAtMs = 0;
  private activeDanceMusicStyle: DanceStyle | null = null;
  private danceMusicStartCtxSec = 0;
  /** Playback speed of the dance music now playing (1 = normal; test mode can run a dance faster). */
  private activeDanceTempoScale = 1;
  /** Test mode: speed of the next dance jingle of this style (used once), see setNextDanceTestTempo. */
  private pendingDanceTestTempo: { style: DanceStyle; scale: number } | null = null;
  /** Pitch factor applied by the tonal synth helpers while a dance track is being scheduled (variant key change). */
  private danceKeyScale = 1;
  private activeMusicNodes: AudioNode[] = [];
  private activeSfxNodes: AudioNode[] = [];
  private unlockBound = false;
  private hasGestureActivation = false;
  private lastAutoResumeAttemptMs = 0;
  private readonly unlockListeners = new Set<UnlockListener>();
  private pendingPlayAfterUnlock: {
    kind: SfxKind;
    tier: GiftTier;
    danceStyle?: DanceStyle;
    pitchScale: number;
    danceDurationMs?: number;
    danceStartedAt?: number;
  } | null = null;

  constructor() {
    this.bindUserUnlock();
  }

  private bindUserUnlock(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const handleGesture = () => {
      this.hasGestureActivation = true;
      void this.unlock(false);
    };
    const handleResumeCheck = () => {
      if (this.hasGestureActivation && this.ctx && this.ctx.state !== 'running') {
        void this.unlock(false);
      }
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true, capture: true });
    window.addEventListener('mousedown', handleGesture, { passive: true, capture: true });
    window.addEventListener('touchstart', handleGesture, { passive: true, capture: true });
    window.addEventListener('click', handleGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleGesture, { passive: true, capture: true });
    window.addEventListener('focus', handleResumeCheck, { passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResumeCheck, { passive: true });
    }
  }

  public subscribeUnlocked(listener: UnlockListener): () => void {
    this.unlockListeners.add(listener);
    listener(this.isUnlocked());
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  private notifyUnlockListeners(): void {
    const unlocked = this.isUnlocked();
    this.unlockListeners.forEach((cb) => cb(unlocked));
  }

  public isUnlocked(): boolean {
    return this.ctx?.state === 'running';
  }

  public async unlock(playConfirmTone = false): Promise<boolean> {
    if (this.hostAudioSuspended) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Browser blocked resume outside user gesture
      }
    }
    this.notifyUnlockListeners();
    const ok = ctx.state === 'running';
    if (ok) {
      this.hasGestureActivation = true;
      this.bgmConsecutiveFailures = 0;
      this.flushPendingPlay();
      this.ensureCafeBgmStarted();
      if (playConfirmTone) {
        this.play('chime');
      }
    }
    return ok;
  }

  public setHostAudioSuspended(suspended: boolean): void {
    this.hostAudioSuspended = suspended;
    if (suspended) {
      this.pendingPlayAfterUnlock = null;
      this.stopCafeBgm();
      this.stopActiveDanceMusic();
      this.stopBrewingSfx();
      this.stopVoiceAudio();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
      return;
    }
    this.bgmConsecutiveFailures = 0;
    void this.unlock(false);
  }

  private flushPendingPlay(): void {
    const pending = this.pendingPlayAfterUnlock;
    if (!pending) return;
    this.pendingPlayAfterUnlock = null;
    this.play(pending.kind, pending.tier, pending.danceStyle, pending.pitchScale, pending.danceDurationMs, pending.danceStartedAt);
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopActiveDanceMusic();
    }
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.stopCafeBgm();
      return;
    }
    this.bgmConsecutiveFailures = 0;
    if (this.bgmDesired && this.isUnlocked()) {
      this.ensureCafeBgmStarted();
    }
  }

  public setTheme(themeId: DrinkBarThemeId): void {
    const prevProfile = getDrinkBarTheme(this.activeThemeId).slots.bgmProfile;
    const nextProfile = getDrinkBarTheme(themeId).slots.bgmProfile;
    this.activeThemeId = themeId;
    if (prevProfile === nextProfile) return;
    this.bgmConsecutiveFailures = 0;
    if (this.bgmAudioEl || this.bgmLoading) {
      this.stopCafeBgm();
      if (this.bgmDesired && this.bgmEnabled && !this.hostAudioSuspended) {
        this.ensureCafeBgmStarted();
      }
    }
  }

  private resolveActiveBgmPlaylist(): readonly string[] {
    const profile = getDrinkBarTheme(this.activeThemeId).slots.bgmProfile;
    return this.bgmProfiles[profile].playlist;
  }

  private resolveActiveBgmShuffle(): BgmShuffleBag {
    const profile = getDrinkBarTheme(this.activeThemeId).slots.bgmProfile;
    return this.bgmProfiles[profile].shuffle;
  }

  public enableAutoCafeBgm(desired = true): void {
    this.bgmDesired = desired;
    if (!desired) {
      this.stopCafeBgm();
      return;
    }
    this.bgmConsecutiveFailures = 0;
    this.ensureCafeBgmStarted();
  }

  private isBgmSuppressedByDance(): boolean {
    return this.isDanceMusicPlaying || this.isExternalDanceActive;
  }

  /** Allows external state mirrors (e.g. Admin snapshot sync / stage loop) to mute BGM whenever a dance is active. */
  public setExternalDanceActive(active: boolean): void {
    if (this.isExternalDanceActive === active) return;
    this.isExternalDanceActive = active;
    this.syncBgmGain();
    if (!active && this.bgmDesired && this.bgmEnabled && !this.hostAudioSuspended && this.isUnlocked()) {
      this.ensureCafeBgmStarted();
    }
  }

  private syncBgmGain(): void {
    const suppressBgm = this.isBgmSuppressedByDance();
    if (this.bgmAudioEl) {
      if (suppressBgm) {
        if (!this.bgmAudioEl.paused) {
          this.bgmAudioEl.pause();
        }
        this.bgmAudioEl.volume = 0;
      } else {
        this.bgmAudioEl.volume = 1;
        if (this.bgmDesired && this.bgmEnabled && !this.hostAudioSuspended && this.bgmAudioEl.paused) {
          void this.bgmAudioEl.play().catch(() => {});
        }
      }
    }
    if (!this.ctx || !this.bgmGain) return;
    if (suppressBgm) {
      this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.bgmGain.gain.setValueAtTime(GAMEPLAY_LIMITS.CAFE_BGM_DANCE_DUCK_GAIN, this.ctx.currentTime);
      return;
    }
    this.bgmGain.gain.setTargetAtTime(GAMEPLAY_LIMITS.CAFE_BGM_BASE_GAIN, this.ctx.currentTime, 0.35);
  }

  private ensureCafeBgmStarted(): void {
    if (
      this.hostAudioSuspended ||
      !this.bgmDesired ||
      !this.bgmEnabled ||
      this.isBgmSuppressedByDance() ||
      this.bgmAudioEl ||
      this.bgmLoading
    ) {
      return;
    }
    if (typeof Audio === 'undefined') return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.notifyUnlockListeners();
          if (ctx.state === 'running') {
            this.flushPendingPlay();
            this.ensureCafeBgmStarted();
          }
        })
        .catch(() => {});
      return;
    }
    if (!ctx || ctx.state !== 'running' || !this.bgmGain) return;

    const playlist = this.resolveActiveBgmPlaylist();
    if (!playlist.length || this.bgmConsecutiveFailures >= playlist.length) return;

    const shuffle = this.resolveActiveBgmShuffle();
    const trackUrl = playlist[shuffle.current(playlist.length)];
    const sessionSeq = ++this.bgmSessionSeq;
    const audio = new Audio(trackUrl);
    audio.preload = 'metadata';
    audio.loop = false;

    let mediaSource: MediaElementAudioSourceNode | null = null;
    try {
      mediaSource = ctx.createMediaElementSource(audio);
      mediaSource.connect(this.bgmGain);
    } catch {
      audio.src = '';
      return;
    }

    this.bgmAudioEl = audio;
    this.bgmMediaSource = mediaSource;
    this.bgmLoading = true;
    this.syncBgmGain();

    const cleanupAudioRef = () => {
      if (this.bgmAudioEl === audio) {
        this.bgmAudioEl = null;
      }
      if (this.bgmMediaSource === mediaSource) {
        try {
          mediaSource?.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        this.bgmMediaSource = null;
      }
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.src = '';
    };

    audio.onplaying = () => {
      this.bgmLoading = false;
      this.bgmConsecutiveFailures = 0;
      if (this.isBgmSuppressedByDance()) {
        if (!audio.paused) audio.pause();
        audio.volume = 0;
      }
    };

    audio.onended = () => {
      this.bgmLoading = false;
      cleanupAudioRef();
      if (sessionSeq === this.bgmSessionSeq && this.bgmDesired && this.bgmEnabled) {
        this.advanceToNextBgmTrack(playlist.length);
      }
    };

    audio.onerror = () => {
      this.bgmLoading = false;
      cleanupAudioRef();
      this.bgmConsecutiveFailures += 1;
      if (
        sessionSeq === this.bgmSessionSeq &&
        this.bgmDesired &&
        this.bgmEnabled &&
        this.bgmConsecutiveFailures < playlist.length
      ) {
        this.advanceToNextBgmTrack(playlist.length);
      }
    };

    if (this.isBgmSuppressedByDance()) {
      this.bgmLoading = false;
      return;
    }

    void audio.play().catch((err: unknown) => {
      this.bgmLoading = false;
      if (sessionSeq !== this.bgmSessionSeq) return;
      cleanupAudioRef();
      const isAutoplayBlocked =
        err instanceof Error && err.name === 'NotAllowedError';
      if (isAutoplayBlocked) {
        return;
      }
      this.bgmConsecutiveFailures += 1;
      if (this.bgmDesired && this.bgmEnabled && this.bgmConsecutiveFailures < playlist.length) {
        this.advanceToNextBgmTrack(playlist.length);
      }
    });
  }

  private advanceToNextBgmTrack(playlistLength: number): void {
    if (playlistLength <= 0 || this.bgmConsecutiveFailures >= playlistLength) return;
    this.resolveActiveBgmShuffle().advance();
    this.ensureCafeBgmStarted();
  }

  private stopCafeBgm(): void {
    this.bgmSessionSeq += 1;
    this.bgmLoading = false;
    const audio = this.bgmAudioEl;
    const mediaSource = this.bgmMediaSource;
    this.bgmAudioEl = null;
    this.bgmMediaSource = null;
    if (audio) {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.src = '';
      } catch {
        // Ignore already stopped bgm audio element
      }
    }
    if (mediaSource) {
      try {
        mediaSource.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.syncMasterGain();
  }

  public setMicMode(micMode: boolean): void {
    this.isMicMode = micMode;
    this.syncMasterGain();
  }

  public setRainAsmrActive(active: boolean): void {
    if (this.rainAsmrDesired === active) return;
    this.rainAsmrDesired = active;
    this.syncRainAsmr();
  }

  public setWindowWindActive(active: boolean): void {
    if (this.windAsmrDesired === active) return;
    this.windAsmrDesired = active;
    this.syncWindAsmr();
  }

  public playWindowBirdChirp(): void {
    if (!this.sfxEnabled || this.hostAudioSuspended || !this.isUnlocked()) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running' || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const chirpNotes: readonly [number, number, number, number][] = [
        [0, 0.085, 2150, 2950],
        [0.12, 0.075, 2400, 3150],
        [0.24, 0.11, 2250, 2750],
      ];
      for (let i = 0; i < chirpNotes.length; i += 1) {
        const [offsetSec, durSec, startHz, peakHz] = chirpNotes[i];
        const t0 = now + offsetSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startHz, t0);
        osc.frequency.exponentialRampToValueAtTime(peakHz, t0 + durSec * 0.45);
        osc.frequency.exponentialRampToValueAtTime(startHz * 0.92, t0 + durSec);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.042, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + durSec + 0.01);
      }
    } catch {
      // Ignore Web Audio errors on locked contexts
    }
  }

  private createAmbientNoiseLoop(
    bandpassHz: number,
    q: number,
    brownFactor: number,
    amp: number,
    swirlLfo?: { rateHz: number; depthHz: number }
  ): { source: AudioBufferSourceNode; gain: GainNode } | null {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running' || !this.masterGain) return null;
    try {
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 2.5);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + brownFactor * white) / (1 + brownFactor);
        data[i] = lastOut * amp;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = bandpassHz;
      filter.Q.value = q;

      if (swirlLfo) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = swirlLfo.rateHz;
        lfoGain.gain.value = swirlLfo.depthHz;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      source.start();
      return { source, gain };
    } catch {
      return null;
    }
  }

  private syncRainAsmr(): void {
    const shouldPlay =
      this.rainAsmrDesired &&
      this.sfxEnabled &&
      !this.hostAudioSuspended &&
      this.isUnlocked();
    if (shouldPlay && !this.rainSource) {
      const loop = this.createAmbientNoiseLoop(920, 0.55, 0.04, 2.4);
      if (loop) {
        this.rainSource = loop.source;
        this.rainGain = loop.gain;
      }
    }
    if (!this.ctx || !this.rainGain) return;
    const targetGain = shouldPlay ? 0.068 : 0;
    this.rainGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.65);
  }

  private syncWindAsmr(): void {
    const shouldPlay =
      this.windAsmrDesired &&
      this.sfxEnabled &&
      !this.hostAudioSuspended &&
      this.isUnlocked();
    if (shouldPlay && !this.windSource) {
      const loop = this.createAmbientNoiseLoop(520, 0.9, 0.025, 3.0, {
        rateHz: 0.42,
        depthHz: 180,
      });
      if (loop) {
        this.windSource = loop.source;
        this.windGain = loop.gain;
      }
    }
    if (!this.ctx || !this.windGain) return;
    const targetGain = shouldPlay ? 0.068 : 0;
    this.windGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.45);
  }

  public setTtsDucking(ducking: boolean): void {
    if (this.isTtsDucking === ducking) return;
    this.isTtsDucking = ducking;
    this.syncMasterGain();
    if (!this.ctx || !this.musicGain) return;
    const targetMusicDuck = ducking
      ? Math.min(1, GAMEPLAY_LIMITS.TTS_DUCK_FACTOR / GAMEPLAY_LIMITS.TTS_SFX_DUCK_FACTOR)
      : 1;
    const tau = ducking ? 0.06 : 0.2;
    this.musicGain.gain.setTargetAtTime(targetMusicDuck, this.ctx.currentTime, tau);
  }

  private computeTargetGain(): number {
    const micDuck = this.isMicMode ? MIC_DUCK_FACTOR : 1;
    const ttsDuck = this.isTtsDucking ? GAMEPLAY_LIMITS.TTS_SFX_DUCK_FACTOR : 1;
    return Math.max(0, Math.min(1, this.masterVolume * micDuck * ttsDuck));
  }

  private computeVoiceGain(): number {
    const micDuck = this.isMicMode ? MIC_DUCK_FACTOR : 1;
    return Math.max(0, Math.min(1, this.masterVolume * micDuck));
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const tau = this.isTtsDucking ? 0.05 : 0.14;
    this.masterGain.gain.setTargetAtTime(
      this.computeTargetGain(),
      this.ctx.currentTime,
      tau
    );
    if (this.voiceGain) {
      this.voiceGain.gain.setTargetAtTime(
        this.computeVoiceGain(),
        this.ctx.currentTime,
        0.04
      );
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.computeTargetGain(),
          this.ctx.currentTime
        );
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.setValueAtTime(
          this.isTtsDucking
            ? Math.min(1, GAMEPLAY_LIMITS.TTS_DUCK_FACTOR / GAMEPLAY_LIMITS.TTS_SFX_DUCK_FACTOR)
            : 1,
          this.ctx.currentTime
        );
        this.musicGain.connect(this.masterGain);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(
          this.isBgmSuppressedByDance()
            ? GAMEPLAY_LIMITS.CAFE_BGM_DANCE_DUCK_GAIN
            : GAMEPLAY_LIMITS.CAFE_BGM_BASE_GAIN,
          this.ctx.currentTime
        );
        this.bgmGain.connect(this.musicGain);

        this.voiceGain = this.ctx.createGain();
        this.voiceGain.gain.setValueAtTime(
          this.computeVoiceGain(),
          this.ctx.currentTime
        );

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
        this.masterGain.connect(this.compressor);
        this.voiceAnalyser = this.ctx.createAnalyser();
        this.voiceAnalyser.fftSize = BARISTA_LIP_SYNC.ANALYSER_FFT_SIZE;
        this.voiceGain.connect(this.voiceAnalyser);
        this.voiceAnalyser.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
        this.preloadSamples(this.ctx);
        this.ctx.onstatechange = () => {
          this.notifyUnlockListeners();
          if (this.ctx?.state === 'running') {
            this.flushPendingPlay();
            this.ensureCafeBgmStarted();
          } else if (this.ctx?.state === 'suspended' && this.hasGestureActivation) {
            const nowMs = Date.now();
            if (nowMs - this.lastAutoResumeAttemptMs >= 1000) {
              this.lastAutoResumeAttemptMs = nowMs;
              void this.unlock(false);
            }
          }
        };
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private ensureRunningContext(): AudioContext | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.notifyUnlockListeners();
          if (ctx.state === 'running') {
            this.flushPendingPlay();
            this.ensureCafeBgmStarted();
          }
        })
        .catch(() => {});
      return null;
    }
    return ctx.state === 'running' ? ctx : null;
  }

  private stopSingleVoiceSource(source: AudioBufferSourceNode): void {
    this.activeVoiceSources.delete(source);
    try {
      source.onended = null;
      source.stop();
      source.disconnect();
    } catch {
      // Ignore already stopped voice source
    }
  }

  public stopVoiceAudio(): void {
    this.voiceStopEpoch += 1;
    if (this.activeVoiceSources.size === 0) return;
    for (const source of Array.from(this.activeVoiceSources)) {
      this.stopSingleVoiceSource(source);
    }
  }

  private async ensureRunningContextAsync(): Promise<AudioContext | null> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    if (ctx.state === 'running') return ctx;
    try {
      await ctx.resume();
    } catch {
      return null;
    }
    this.notifyUnlockListeners();
    if ((ctx.state as AudioContextState) === 'running') {
      this.hasGestureActivation = true;
      this.flushPendingPlay();
      this.ensureCafeBgmStarted();
      return ctx;
    }
    return null;
  }

  /** Decode a voice clip without playing it (look-ahead for the next line). */
  public async decodeVoiceAudio(arrayBuffer: ArrayBuffer): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      return await ctx.decodeAudioData(arrayBuffer.slice(0));
    } catch {
      return null;
    }
  }

  /** Join decoded voice pieces end to end into one clip (composed lines play as a single gapless buffer). */
  public concatVoiceBuffers(buffers: readonly AudioBuffer[]): AudioBuffer | null {
    const ctx = this.ensureContext();
    if (!ctx || buffers.length === 0) return null;
    const channels = Math.max(...buffers.map((b) => b.numberOfChannels));
    const sampleRate = buffers[0].sampleRate;
    const length = buffers.reduce((sum, b) => sum + b.length, 0);
    try {
      const joined = ctx.createBuffer(channels, length, sampleRate);
      let offset = 0;
      for (const buffer of buffers) {
        for (let channel = 0; channel < channels; channel += 1) {
          const source = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1));
          joined.getChannelData(channel).set(source, offset);
        }
        offset += buffer.length;
      }
      return joined;
    } catch {
      return null;
    }
  }

  /** Audio clock in ms (the clock voice playback is scheduled on). */
  public getVoiceClockMs(): number {
    return this.ctx ? this.ctx.currentTime * 1000 : 0;
  }

  /**
   * Barista lip-sync: loudness of the voice now playing, 0 (closed) .. 1 (wide open).
   * Called every frame: reads into a preallocated buffer, no allocations.
   */
  public getMouthOpenness(): number {
    let target = 0;
    if (this.voiceAnalyser && this.activeVoiceSources.size > 0) {
      this.voiceAnalyser.getByteTimeDomainData(this.analyserSamples);
      let sumSquares = 0;
      for (let i = 0; i < this.analyserSamples.length; i += 1) {
        const v = (this.analyserSamples[i] - 128) / 128;
        sumSquares += v * v;
      }
      const rms = Math.sqrt(sumSquares / this.analyserSamples.length);
      target = Math.min(
        1,
        Math.max(0, (rms - BARISTA_LIP_SYNC.RMS_FLOOR) / (BARISTA_LIP_SYNC.RMS_FULL - BARISTA_LIP_SYNC.RMS_FLOOR))
      );
    }
    this.mouthLevel += (target - this.mouthLevel) * BARISTA_LIP_SYNC.SMOOTHING;
    if (this.mouthLevel < 0.01) this.mouthLevel = 0;
    return this.mouthLevel;
  }

  public async playVoiceAudioBuffer(
    arrayBuffer: ArrayBuffer,
    playbackRate: number = GAMEPLAY_LIMITS.TTS_RATE,
    onEnded?: () => void,
    allowConcurrent = false
  ): Promise<boolean> {
    const started = await this.playVoiceClip(arrayBuffer, playbackRate, onEnded, allowConcurrent);
    return started !== null;
  }

  /**
   * Play an encoded or already-decoded voice clip. Resolves with the audio-clock time (ms) the clip started at,
   * or null when it could not play (locked / suspended audio).
   */
  public async playVoiceClip(
    clip: ArrayBuffer | AudioBuffer,
    playbackRate: number = GAMEPLAY_LIMITS.TTS_RATE,
    onEnded?: () => void,
    allowConcurrent = false
  ): Promise<number | null> {
    if (this.hostAudioSuspended) return null;
    const epoch = this.voiceStopEpoch;
    const ctx = await this.ensureRunningContextAsync();
    if (!ctx || !this.voiceGain || epoch !== this.voiceStopEpoch || this.hostAudioSuspended) {
      return null;
    }
    try {
      const decoded = clip instanceof ArrayBuffer ? await ctx.decodeAudioData(clip.slice(0)) : clip;
      if (
        ctx.state !== 'running' ||
        !this.voiceGain ||
        epoch !== this.voiceStopEpoch ||
        this.hostAudioSuspended
      ) {
        return null;
      }
      if (!allowConcurrent) {
        for (const existing of Array.from(this.activeVoiceSources)) {
          this.stopSingleVoiceSource(existing);
        }
      } else {
        while (this.activeVoiceSources.size >= GAMEPLAY_LIMITS.TTS_MAX_CONCURRENT_VOICES) {
          const oldest = this.activeVoiceSources.values().next().value;
          if (!oldest) break;
          this.stopSingleVoiceSource(oldest);
        }
      }
      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = playbackRate;
      source.connect(this.voiceGain);
      this.activeVoiceSources.add(source);
      source.onended = () => {
        this.activeVoiceSources.delete(source);
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect error
        }
        onEnded?.();
      };
      source.start(0);
      return ctx.currentTime * 1000;
    } catch {
      return null;
    }
  }

  /** Fetch + decode every SFX file once (decoding works while the context is still suspended). */
  private preloadSamples(ctx: AudioContext): void {
    if (this.samplesPreloadStarted || typeof fetch === 'undefined') return;
    this.samplesPreloadStarted = true;
    for (const entry of DANCE_CATALOG) {
      if (!entry.isActive || !entry.musicFile) continue;
      void fetch(entry.musicFile)
        .then((res) => {
          const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
          const isAudio =
            res.ok &&
            (contentType.startsWith('audio') || contentType.includes('octet-stream'));
          return isAudio ? res.arrayBuffer() : Promise.reject(new Error('no dance file'));
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.danceTrackBuffers.set(entry.style, buffer);
        })
        .catch(() => {
          // No custom file: this dance keeps its built-in synth track
        });
    }
    for (const id of GIFT_STINGER_IDS) {
      void fetch(GIFT_STINGERS[id].file)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.stingerBuffers.set(id, buffer);
        })
        .catch(() => {
          // Missing file: this sting falls back to the synth fanfare
        });
    }
    for (const [kind, sample] of Object.entries(SFX_SAMPLES) as [SfxKind, { url: string }][]) {
      if (!sample.url) continue;
      void fetch(sample.url)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.sampleBuffers.set(kind, buffer);
        })
        .catch(() => {
          // Missing file: this kind keeps its synth fallback
        });
    }
  }

  /**
   * Plays a gift reward sting on the music bus, ducking the dance music and BGM under it. A sting never cuts
   * one of a higher (or the same) rank that is still playing; a lower one playing is faded out. The lowest
   * sting (sparkle) repeats at most every GIFT_STINGER_RULES.SAME_RANK_THROTTLE_MS. Muted with the music.
   */
  public playGiftStinger(id: GiftStingerId): boolean {
    if (this.hostAudioSuspended || !this.musicEnabled) return true;
    const ctx = this.ensureRunningContext();
    if (!ctx || !this.musicGain) return false;
    const spec = GIFT_STINGERS[id];
    const now = ctx.currentTime;
    const playing = this.activeStinger && now < this.activeStinger.endsAtCtxSec ? this.activeStinger : null;
    if (playing && spec.rank <= playing.rank) return true;
    if (id === 'sparkle') {
      const nowMs = Date.now();
      if (nowMs - this.lastSparkleStingerAtMs < GIFT_STINGER_RULES.SAME_RANK_THROTTLE_MS) return true;
      this.lastSparkleStingerAtMs = nowMs;
    }
    if (playing) {
      playing.gain.gain.cancelScheduledValues(now);
      playing.gain.gain.setTargetAtTime(0.0001, now, GIFT_STINGER_RULES.DUCK_RAMP_SEC);
    }

    const buffer = this.stingerBuffers.get(id);
    if (!buffer) {
      this.playSignatureFanfare(ctx);
      return true;
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(spec.gain, now);
    source.connect(gain);
    gain.connect(this.musicGain);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(now);
    const endsAtCtxSec = now + buffer.duration;
    this.activeStinger = { rank: spec.rank, endsAtCtxSec, gain };
    this.duckMusicUnderStinger(now, endsAtCtxSec);
    return true;
  }

  /** Dance track and BGM dip to MUSIC_DUCK_GAIN for the sting and come back as it ends. */
  private duckMusicUnderStinger(startSec: number, endSec: number): void {
    const { MUSIC_DUCK_GAIN, DUCK_RAMP_SEC } = GIFT_STINGER_RULES;
    const restoreAt = Math.max(startSec, endSec - DUCK_RAMP_SEC * 4);
    const track = this.activeTrackGain;
    if (track) {
      track.gain.cancelScheduledValues(startSec);
      track.gain.setTargetAtTime(MUSIC_DUCK_GAIN, startSec, DUCK_RAMP_SEC);
      track.gain.setTargetAtTime(1, restoreAt, DUCK_RAMP_SEC * 2);
    }
    if (this.bgmGain && !this.isBgmSuppressedByDance()) {
      const base = GAMEPLAY_LIMITS.CAFE_BGM_BASE_GAIN;
      this.bgmGain.gain.cancelScheduledValues(startSec);
      this.bgmGain.gain.setTargetAtTime(base * MUSIC_DUCK_GAIN, startSec, DUCK_RAMP_SEC);
      this.bgmGain.gain.setTargetAtTime(base, restoreAt, DUCK_RAMP_SEC * 3);
    }
  }

  /** Plays a preloaded SFX file; false when it isn't loaded (caller falls back to synth). */
  private playSample(
    ctx: AudioContext,
    kind: SfxKind,
    bypassDucking = false,
    pitchScale = 1
  ): boolean {
    const buffer = this.sampleBuffers.get(kind);
    const sample = SFX_SAMPLES[kind];
    const targetBus = bypassDucking ? (this.voiceGain ?? this.masterGain) : this.masterGain;
    if (!buffer || !sample || !targetBus) return false;
    if (sample.exclusive && this.activeSamples.has(kind)) return true;
    if (sample.minIntervalMs > 0 && this.shouldThrottle(kind, sample.minIntervalMs)) return true;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    if (Number.isFinite(pitchScale) && pitchScale > 0 && pitchScale !== 1) {
      source.playbackRate.value = Math.max(0.75, Math.min(1.35, pitchScale));
    }
    gain.gain.value = sample.gain;
    source.connect(gain);
    gain.connect(targetBus);
    if (sample.exclusive) this.activeSamples.set(kind, { source, gain });
    source.onended = () => {
      if (this.activeSamples.get(kind)?.source === source) this.activeSamples.delete(kind);
      source.disconnect();
      gain.disconnect();
    };
    source.start();
    return true;
  }

  /** Fade out and stop a long sample of this kind if it is playing (e.g. the frother when its step ends). */
  public stopSample(kind: SfxKind): void {
    const active = this.activeSamples.get(kind);
    if (!active || !this.ctx) return;
    this.activeSamples.delete(kind);
    const now = this.ctx.currentTime;
    try {
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(active.gain.gain.value, now);
      active.gain.gain.linearRampToValueAtTime(0, now + SFX_LEVELS.SAMPLE_STOP_FADE_SEC);
      active.source.stop(now + SFX_LEVELS.SAMPLE_STOP_FADE_SEC + 0.02);
    } catch {
      // Already stopped
    }
  }

  /**
   * Gift overlay sound (card pop / combo ting / x10 confetti) at `volume` (0-1) on top of the master volume.
   * Silently skipped when SFX are off, audio is locked, or the same sound played too recently.
   */
  public playGiftOverlaySfx(kind: GiftOverlaySfxKind, volume: number, pitchScale = 1): void {
    if (this.hostAudioSuspended || !this.sfxEnabled || volume <= 0) return;
    const nowMs = performance.now();
    if (nowMs - this.lastOverlaySfxAt[kind] < GIFT_OVERLAY_SFX_MIN_INTERVAL_MS[kind]) return;
    const ctx = this.ensureRunningContext();
    if (!ctx || !this.masterGain) return;
    this.lastOverlaySfxAt[kind] = nowMs;
    playGiftOverlaySfx(ctx, this.masterGain, kind, Math.min(1, volume), pitchScale);
  }

  private shouldThrottle(kind: SfxKind, minIntervalMs: number): boolean {
    const nowMs = performance.now();
    const prev = this.lastPlayedAt[kind] ?? 0;
    if (nowMs - prev < minIntervalMs) {
      return true;
    }
    this.lastPlayedAt[kind] = nowMs;
    return false;
  }

  /**
   * Returns true if AudioContext was running (played locally), false if blocked/suspended.
   * `danceDurationMs` (dance_jingle only): the dance's planned length; the music plays whole routines for it.
   * `danceStartedAt` (dance_jingle only): the dance's start time, which picks its music variant (key, drum fills).
   */
  public play(
    kind: SfxKind,
    tier: GiftTier = 'MEDIUM',
    danceStyle?: DanceStyle,
    pitchScale = 1,
    danceDurationMs?: number,
    danceStartedAt?: number
  ): boolean {
    if (this.hostAudioSuspended) return true;
    if (kind === 'dance_jingle') {
      this.stopBrewingSfx();
      if (!this.musicEnabled) return true;
      const styleMap: Record<GiftTier, DanceStyle> = {
        SMALL: 'heart_sway',
        MEDIUM: 'hay_hay',
        LARGE: 'lang_la',
        SUPER: 'super_spin',
      };
      const resolvedStyle = danceStyle ?? styleMap[tier];
      const variant = resolveDanceVariant(resolvedStyle, danceStartedAt ?? 0);
      const played = this.playDanceJingle(resolvedStyle, variant, danceDurationMs);
      if (!played) {
        this.pendingPlayAfterUnlock = { kind, tier, danceStyle: resolvedStyle, pitchScale, danceDurationMs, danceStartedAt };
      }
      return played;
    }
    const isCompletionBell = kind === 'chime' || kind === 'signature';
    if (!this.sfxEnabled && !isCompletionBell) return true;

    const ctx = this.ensureRunningContext();
    if (!ctx) {
      this.pendingPlayAfterUnlock = { kind, tier, danceStyle, pitchScale };
      return false;
    }

    if (isDanceSfxKind(kind)) {
      if (this.playSample(ctx, kind, false, pitchScale)) return true;
      if (this.masterGain && !this.shouldThrottle(kind, DANCE_SFX_THROTTLE_MS)) {
        playDanceSfx(ctx, this.masterGain, kind, pitchScale);
      }
      return true;
    }

    switch (kind) {
      case 'cup_place':
        this.playCupPlace(ctx);
        break;
      case 'sugar_click':
        this.playSugarClick(ctx);
        break;
      case 'ice_clink':
        this.playIceClink(ctx);
        break;
      case 'matcha_scoop':
        if (!this.shouldThrottle(kind, 340)) this.playMatchaScoop(ctx);
        break;
      case 'chasen':
        if (!this.shouldThrottle(kind, AMBIENT_THROTTLE_MS)) this.playChasen(ctx);
        break;
      case 'whip_froth':
        // Recorded frother first; the synth buzz only when the file is not available
        if (!this.playSample(ctx, kind) && !this.shouldThrottle(kind, AMBIENT_THROTTLE_MS)) this.playWhipFroth(ctx);
        break;
      case 'shaker':
        if (!this.shouldThrottle(kind, SHAKER_THROTTLE_MS)) this.playShaker(ctx);
        break;
      case 'cafe_drip':
        if (!this.shouldThrottle(kind, AMBIENT_THROTTLE_MS)) this.playCafeDrip(ctx);
        break;
      case 'soda_fizz':
        if (!this.shouldThrottle(kind, AMBIENT_THROTTLE_MS)) this.playSodaFizz(ctx);
        break;
      case 'juicer':
        if (!this.shouldThrottle(kind, AMBIENT_THROTTLE_MS)) this.playJuicer(ctx);
        break;
      case 'pour':
        this.playPour(ctx, pitchScale);
        break;
      case 'topping':
        this.playToppingPlop(ctx);
        break;
      case 'lid_snap':
        this.playLidSnap(ctx);
        break;
      case 'straw_insert':
        this.playStrawInsert(ctx);
        break;
      case 'chime':
        if (!this.playSample(ctx, kind, true)) this.playCompletionChime(ctx);
        break;
      case 'yawn':
      case 'startled':
        // File-only character sounds: silent until their file has loaded
        this.playSample(ctx, kind);
        break;
      case 'signature':
        if (!this.playSample(ctx, 'chime', true)) this.playCompletionChime(ctx);
        this.playSignatureFanfare(ctx);
        break;
      case 'gift_chime':
        if (!this.shouldThrottle(kind, GIFT_CHIME_THROTTLE_MS)) this.playGiftChime(ctx);
        break;
      case 'chat_pop':
        if (!this.shouldThrottle(kind, CHAT_THROTTLE_MS)) this.playChatPop(ctx);
        break;
      case 'like_pop':
        if (!this.shouldThrottle(kind, LIKE_THROTTLE_MS)) this.playLikePop(ctx);
        break;
      case 'wake_pop':
        this.playWakePop(ctx);
        break;
      case 'smoke_poof':
        this.playSmokePoof(ctx);
        break;
    }
    return true;
  }

  private playCupPlace(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Crisp hollow takeaway cup tap on wooden coaster + subtle rim click
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.06);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
    this.trackSfxNode(osc);
    this.playFilteredNoiseBurst(ctx, now, 0.025, 2200, 2.0, 0.14);
  }

  private playSugarClick(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Tactile dispenser button click + delicate sugar granule scoop shimmer
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1040, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.036);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.34, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
    this.trackSfxNode(osc);

    // Subtle sugar granules rustle
    this.playFilteredNoiseBurst(ctx, now + 0.02, 0.09, 3800, 2.1, 0.22);
  }

  private trackSfxNode(node: AudioScheduledSourceNode): void {
    this.activeSfxNodes.push(node);
    node.onended = () => {
      const idx = this.activeSfxNodes.indexOf(node);
      if (idx !== -1) {
        this.activeSfxNodes.splice(idx, 1);
      }
    };
  }

  private playIceClink(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // ASMR crystalline ice cubes tumbling & ringing inside chilled takeaway cup
    const cubePitches = [2780, 3420, 3040];

    cubePitches.forEach((baseFreq, idx) => {
      const t = now + idx * 0.052 + Math.random() * 0.012;
      const jitter = 0.96 + Math.random() * 0.08;

      // Primary crystalline ping
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * jitter, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.32, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.13);
      this.trackSfxNode(osc);

      // Glass harmonic shimmer overtone
      const overtone = ctx.createOscillator();
      const overGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(baseFreq * jitter * 1.52, t);
      overGain.gain.setValueAtTime(0.001, t);
      overGain.gain.linearRampToValueAtTime(0.13, t + 0.003);
      overGain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      overtone.connect(overGain);
      overGain.connect(this.masterGain!);
      overtone.start(t);
      overtone.stop(t + 0.08);
      this.trackSfxNode(overtone);
    });
  }

  private playMatchaScoop(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // 1. Delicate bamboo chashaku scoop rustling through fine dry matcha powder
    this.playFilteredNoiseBurst(ctx, now, 0.09, 3100, 1.9, 0.26);

    // 2. Crisp gentle tap of bamboo spoon against ceramic chawan rim
    const tap = ctx.createOscillator();
    const tapGain = ctx.createGain();
    tap.type = 'sine';
    tap.frequency.setValueAtTime(1420, now + 0.06);
    tap.frequency.exponentialRampToValueAtTime(920, now + 0.11);

    tapGain.gain.setValueAtTime(0.001, now + 0.06);
    tapGain.gain.linearRampToValueAtTime(0.22, now + 0.065);
    tapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);

    tap.connect(tapGain);
    tapGain.connect(this.masterGain);
    tap.start(now + 0.06);
    tap.stop(now + 0.135);
    this.trackSfxNode(tap);
  }

  private playChasen(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Authentic brisk bamboo Chasen W/M strokes whisking matcha inside ceramic chawan
    this.playFilteredNoiseBurst(ctx, now, 0.12, 2050, 1.9, 0.34);
    this.playFilteredNoiseBurst(ctx, now + 0.095, 0.12, 2480, 2.1, 0.31);
    this.playFilteredNoiseBurst(ctx, now + 0.19, 0.11, 2220, 2.0, 0.27);

    // Subtle warm ceramic chawan resonance tap from bamboo bristles
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.14);
    gain.gain.setValueAtTime(0.001, now + 0.04);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now + 0.04);
    osc.stop(now + 0.16);
    this.trackSfxNode(osc);
  }

  private playWhipFroth(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Realistic handheld electric milk-frother motor buzz + creamy foam whirr
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, now);
    filter.Q.setValueAtTime(1.4, now);

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.001, now);
    motorGain.gain.linearRampToValueAtTime(0.24, now + 0.03);
    motorGain.gain.setValueAtTime(0.22, now + 0.24);
    motorGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    const oscFundamental = ctx.createOscillator();
    oscFundamental.type = 'sawtooth';
    oscFundamental.frequency.setValueAtTime(192, now);
    oscFundamental.frequency.linearRampToValueAtTime(226, now + 0.14);
    oscFundamental.frequency.linearRampToValueAtTime(208, now + 0.32);

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'triangle';
    oscHarmonic.frequency.setValueAtTime(384, now);
    oscHarmonic.frequency.linearRampToValueAtTime(452, now + 0.14);
    oscHarmonic.frequency.linearRampToValueAtTime(416, now + 0.32);

    oscFundamental.connect(filter);
    oscHarmonic.connect(filter);
    filter.connect(motorGain);
    motorGain.connect(this.masterGain);

    oscFundamental.start(now);
    oscHarmonic.start(now);
    oscFundamental.stop(now + 0.35);
    oscHarmonic.stop(now + 0.35);
    this.trackSfxNode(oscFundamental);
    this.trackSfxNode(oscHarmonic);

    // Creamy foam aeration hiss
    this.playFilteredNoiseBurst(ctx, now + 0.01, 0.30, 2400, 1.7, 0.28);
  }

  private playShaker(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Crisp metallic cocktail-shaker ice rattle (forward + back slosh + tin ice ping)
    this.playFilteredNoiseBurst(ctx, now, 0.10, 3150, 2.7, 0.36);
    this.playFilteredNoiseBurst(ctx, now + 0.115, 0.10, 3580, 2.9, 0.33);

    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(3780 + Math.random() * 260, now + 0.015);
    pingGain.gain.setValueAtTime(0.001, now + 0.015);
    pingGain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    ping.connect(pingGain);
    pingGain.connect(this.masterGain);
    ping.start(now + 0.015);
    ping.stop(now + 0.08);
    this.trackSfxNode(ping);
  }

  private playCafeDrip(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    // Warm espresso extraction pressure hiss + rich rhythmic coffee drops
    this.playFilteredNoiseBurst(ctx, now, 0.28, 960, 1.15, 0.26);

    [0.06, 0.18].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const startF = idx === 0 ? 520 : 620;
      osc.frequency.setValueAtTime(startF, t);
      osc.frequency.exponentialRampToValueAtTime(startF * 1.45, t + 0.06);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.09);
      this.trackSfxNode(osc);
    });
  }

  private playSodaFizz(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Crisp carbonated effervescence + delicate sparkling micro-bubble pops
    this.playFilteredNoiseBurst(ctx, now, 0.36, 4850, 1.05, 0.32);

    for (let i = 0; i < 4; i += 1) {
      const t = now + 0.03 + i * 0.072 + Math.random() * 0.025;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3400 + Math.random() * 1900, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.032);
      this.trackSfxNode(osc);
    }
  }

  private playJuicer(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    // Crisp citrus rotary reamer hum + juicy fresh orange squeeze splash
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(280, now + 0.14);
    osc.frequency.linearRampToValueAtTime(240, now + 0.28);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
    this.trackSfxNode(osc);

    // Fresh juice squeeze hiss + juicy splash droplet
    this.playFilteredNoiseBurst(ctx, now + 0.02, 0.24, 1950, 1.4, 0.24);
    const drop = ctx.createOscillator();
    const dropGain = ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(480, now + 0.1);
    drop.frequency.exponentialRampToValueAtTime(860, now + 0.17);
    dropGain.gain.setValueAtTime(0.001, now + 0.1);
    dropGain.gain.linearRampToValueAtTime(0.18, now + 0.11);
    dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.185);
    drop.connect(dropGain);
    dropGain.connect(this.masterGain);
    drop.start(now + 0.1);
    drop.stop(now + 0.195);
    this.trackSfxNode(drop);
  }

  private playPour(ctx: AudioContext, pitchScale = 1): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    // ASMR fluid stream resonance with rising cavity pitch synced to actual cup liquid level
    const safePitch = Math.max(0.75, Math.min(1.55, pitchScale));
    this.playFilteredNoiseBurst(ctx, now, 0.28, 1340 * safePitch, 1.45, 0.31);

    // Dual organic water-glug resonance blips
    [0, 0.12].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseF = (idx === 0 ? 350 : 430) * safePitch;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.72, t + 0.12);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.25 : 0.2, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.15);
      this.trackSfxNode(osc);
    });
  }

  private playToppingPlop(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    // Soft chewy boba / topping water-plop sweeps
    [320, 440].forEach((baseFreq, idx) => {
      const start = now + idx * 0.062;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.95, start + 0.065);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.30, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.095);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.105);
      this.trackSfxNode(osc);
    });
  }

  private playLidSnap(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    // Stage 1: Crisp plastic dome-lid rim click
    this.playFilteredNoiseBurst(ctx, now, 0.032, 2900, 2.2, 0.34);

    // Stage 2: Warm hollow cup seal pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(410, now + 0.012);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.072);

    gain.gain.setValueAtTime(0.001, now + 0.012);
    gain.gain.linearRampToValueAtTime(0.38, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.088);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now + 0.012);
    osc.stop(now + 0.095);
    this.trackSfxNode(osc);
  }

  private playStrawInsert(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    // Stage 1: Light straw puncture/click into dome aperture
    this.playFilteredNoiseBurst(ctx, now, 0.022, 3800, 3.0, 0.28);

    // Stage 2: Smooth fluid slide pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(940, now + 0.006);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.06);

    gain.gain.setValueAtTime(0.001, now + 0.006);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now + 0.006);
    osc.stop(now + 0.082);
    this.trackSfxNode(osc);
  }

  private playCompletionChime(ctx: AudioContext): void {
    const now = ctx.currentTime;
    // Rewarding sparkling completion ting-ting chime (un-ducked over TTS)
    const notes = [659.25, 830.61, 987.77, 1318.5];
    this.playArpeggioNotes(ctx, now, notes, 0.065, SFX_LEVELS.COMPLETION_CHIME_PEAK, 0.45, true);
  }

  private playSignatureFanfare(ctx: AudioContext): void {
    const now = ctx.currentTime;
    // Grand VIP Signature sparkle bell fanfare (fallback when bundled MP3 isn't loaded)
    this.playSparkleBellArpeggio(ctx, now, SIGNATURE_FANFARE_NOTES, 0.06, 0.32, 0.68, true);
  }

  /** Bright crystalline coin chime played immediately when a small gift lands (without overlapping stingers). */
  private playGiftChime(ctx: AudioContext): void {
    const now = ctx.currentTime;
    this.playSparkleBellArpeggio(ctx, now, GIFT_CHIME_NOTES, 0.048, 0.24, 0.48, true);
  }

  private playChatPop(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private playLikePop(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private playWakePop(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    // Crisp bubble pop + bouncy cartoon boing
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /** Cartoon "BÙM!" smoke poof: low thump + a burst of filtered noise sweeping down. */
  private playSmokePoof(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.42, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.onended = () => {
      thump.disconnect();
      thumpGain.disconnect();
    };
    thump.start(now);
    thump.stop(now + 0.32);

    const len = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) ch[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + 0.42);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.3, now + 0.015);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    noise.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.onended = () => {
      noise.disconnect();
      lp.disconnect();
      noiseGain.disconnect();
    };
    noise.start(now);
  }

  public stopBrewingSfx(): void {
    this.stopNodeList(this.activeSfxNodes);
    this.activeSfxNodes = [];
    for (const kind of Array.from(this.activeSamples.keys())) this.stopSample(kind);
  }

  public stopDanceMusic(): void {
    this.stopActiveDanceMusic();
  }

  /**
   * Test mode: the next dance jingle of `style` plays at `scale` x speed (music, beat clock and length), so a
   * routine can be checked against its music faster than normal. Used once; 1 clears it.
   */
  public setNextDanceTestTempo(style: DanceStyle, scale: number): void {
    this.pendingDanceTestTempo = scale === 1 ? null : { style, scale };
  }

  /**
   * Elapsed playback time (seconds of music) anchored directly to AudioContext.currentTime so dance
   * beat phases stay sample-locked to the real music track instead of drifting with wall-clock jitter.
   */
  public getDanceAudioCurrentTimeSec(style?: DanceStyle): number | null {
    if (!this.ctx || !this.isDanceMusicPlaying || this.danceMusicStartCtxSec <= 0) return null;
    if (style && this.activeDanceMusicStyle !== style) return null;
    return Math.max(0, (this.ctx.currentTime - this.danceMusicStartCtxSec) * this.activeDanceTempoScale);
  }

  private playDanceJingle(style: DanceStyle, variant: DanceVariant, danceDurationMs?: number): boolean {
    const ctx = this.ensureRunningContext();
    if (!ctx || !this.masterGain || !this.musicGain) return false;

    // Immediately silence any running dance track so switching styles never overlaps
    this.stopActiveDanceMusic();

    const trackGain = ctx.createGain();
    trackGain.gain.setValueAtTime(1, ctx.currentTime);
    trackGain.connect(this.musicGain);
    this.activeTrackGain = trackGain;

    // Test mode may speed this one dance up (music, beat clock and length together)
    const tempoScale = this.pendingDanceTestTempo?.style === style ? this.pendingDanceTestTempo.scale : 1;
    if (tempoScale !== 1) this.pendingDanceTestTempo = null;

    // Cut & fade out audio right when the single dance choreography routine ends (no looping to fill long MP3s)
    const entry = DANCE_CATALOG_MAP[style];
    const customTrack = this.danceTrackBuffers.get(style);
    const startOffsetSec = entry.musicStartSec ?? 0;
    const routineMs = getDanceRoutineMs(style);
    // Whole routines only (a big gift dances twice), so the music always stops on the routine's last bar
    const routineCount = danceDurationMs ? Math.max(1, Math.round((danceDurationMs * tempoScale) / routineMs)) : 1;
    /** Music seconds; at a test tempo they play in `totalSec / tempoScale` real seconds. */
    const totalSec = (routineMs * routineCount) / 1000;
    const realTotalSec = totalSec / tempoScale;
    const now = ctx.currentTime + 0.015;
    const beatSec = 60 / entry.bpm;

    this.isDanceMusicPlaying = true;
    this.activeDanceMusicStyle = style;
    this.danceMusicStartCtxSec = now;
    this.activeDanceTempoScale = tempoScale;
    this.syncBgmGain();
    if (this.danceDuckEndTimer) {
      clearTimeout(this.danceDuckEndTimer);
    }
    this.danceDuckEndTimer = setTimeout(() => {
      this.danceDuckEndTimer = null;
      this.isDanceMusicPlaying = false;
      this.activeDanceMusicStyle = null;
      this.danceMusicStartCtxSec = 0;
      this.activeDanceTempoScale = 1;
      this.syncBgmGain();
    }, Math.ceil((realTotalSec + 0.1) * 1000));

    // A bundled or dropped-in mp3 for this dance wins over the built-in synth track
    if (customTrack) {
      this.scheduleCustomDanceTrack(ctx, customTrack, now, totalSec, beatSec, {
        startOffsetSec,
        loopStartSec: entry.loopStartSec,
        loopEndSec: entry.loopEndSec,
        gainLevel: entry.musicGain ?? 1,
        playbackRate: tempoScale,
      });
      return true;
    }

    // Built-in synth track in this dance's variant key, plus the variant's own drum fills / shaker
    this.danceKeyScale = Math.pow(2, variant.keyShiftSemitones / 12);
    try {
      this.scheduleSynthDanceTrack(ctx, style, now, realTotalSec, beatSec / tempoScale);
    } finally {
      this.danceKeyScale = 1;
    }
    this.scheduleDanceVariantLayer(ctx, variant, now, realTotalSec, beatSec / tempoScale);
    return true;
  }

  private scheduleSynthDanceTrack(
    ctx: AudioContext,
    style: DanceStyle,
    now: number,
    totalSec: number,
    beatSec: number
  ): void {
    if (style === 'hay_hay') {
      this.scheduleHayHayTrack(ctx, now, totalSec, beatSec);
      return;
    }
    if (style === 'lang_la') {
      this.scheduleLangLaTrack(ctx, now, totalSec, beatSec);
      return;
    }

    const patternSpec = PATTERN_TRACKS[style];
    if (patternSpec) {
      this.schedulePatternTrack(ctx, now, totalSec, beatSec, patternSpec);
      return;
    }

    if (style === 'heart_sway') {
      this.scheduleCupidTrack(ctx, now, totalSec, beatSec);
      return;
    }

    if (style === 'cuoi_ngua') {
      this.scheduleHorseRideTrack(ctx, now, totalSec, beatSec);
      return;
    }

    if (style === 'apt') {
      this.scheduleAptTrack(ctx, now, totalSec, beatSec);
      return;
    }

    if (style === 'groove_wave') {
      this.scheduleGrooveChillTrack(ctx, now, totalSec, beatSec);
      return;
    }

    if (style === 'super_spin') {
      this.scheduleIdolTrack(ctx, now, totalSec, beatSec);
      return;
    }

    this.scheduleEdmPhonkTrack(ctx, now, totalSec, beatSec);
  }

  /**
   * Variant layer on top of a synth dance track: a drum fill on the last beat of every `fillEveryBars` bars
   * (not the final bar) and an optional quiet 16th shaker, so the same dance sounds different each time.
   */
  private scheduleDanceVariantLayer(
    ctx: AudioContext,
    variant: DanceVariant,
    now: number,
    totalSec: number,
    beatSec: number
  ): void {
    const sixteenthSec = beatSec / 4;
    const totalBeats = Math.floor(totalSec / beatSec);
    if (variant.hasShakerLayer) {
      const totalSixteenths = totalBeats * 4;
      for (let i = 1; i < totalSixteenths; i += 2) {
        this.scheduleMusicPercussion(ctx, now + i * sixteenthSec, 8200, 0.035, 0.025);
      }
    }
    if (variant.drumFill === 'none') return;
    const beatsPerFill = variant.fillEveryBars * 4;
    for (let fillBeat = beatsPerFill - 1; fillBeat < totalBeats - 4; fillBeat += beatsPerFill) {
      const t = now + fillBeat * beatSec;
      if (variant.drumFill === 'snare_roll') {
        for (let k = 0; k < 4; k += 1) {
          this.scheduleMusicPercussion(ctx, t + k * sixteenthSec, 2300 + k * 250, 0.08 + k * 0.03, 0.05);
        }
      } else if (variant.drumFill === 'tom_run') {
        for (let k = 0; k < 4; k += 1) {
          this.scheduleKickDrum(ctx, t + k * sixteenthSec, 330 - k * 55, 110 - k * 15, 0.15, 0.1);
        }
      } else {
        for (let k = 0; k < 3; k += 1) {
          this.scheduleMusicPercussion(ctx, t + (k * beatSec) / 3, 1700, 0.13, 0.06);
        }
      }
    }
  }

  /**
   * Plays a custom dance mp3 for the dance's length, starting on a beat (`startOffsetSec`) and looping a
   * bar-aligned region when the file is shorter. Fades out over the last beat so it ends with the last move.
   * `totalSec` / `beatSec` are music seconds; `playbackRate` (test tempo) plays them faster in real time.
   */
  private scheduleCustomDanceTrack(
    ctx: AudioContext,
    buffer: AudioBuffer,
    now: number,
    totalSec: number,
    beatSec: number,
    options: {
      startOffsetSec?: number;
      loopStartSec?: number;
      loopEndSec?: number;
      gainLevel?: number;
      playbackRate?: number;
    }
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    const { startOffsetSec = 0, gainLevel = 1, playbackRate = 1 } = options;
    const source = ctx.createBufferSource();
    const fade = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    const safeOffset =
      startOffsetSec > 0 && startOffsetSec < Math.max(0, buffer.duration - 0.5)
        ? startOffsetSec
        : 0;
    const loopEnd = Math.min(buffer.duration, options.loopEndSec ?? buffer.duration);
    const loopStart = Math.max(0, Math.min(loopEnd - 0.1, options.loopStartSec ?? safeOffset));
    source.loop = loopEnd - safeOffset < totalSec;
    if (source.loop) {
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
    }
    const realTotalSec = totalSec / playbackRate;
    const fadeSec = Math.min(beatSec, totalSec) / playbackRate;
    fade.gain.setValueAtTime(gainLevel, now);
    fade.gain.setValueAtTime(gainLevel, now + Math.max(0, realTotalSec - fadeSec));
    fade.gain.linearRampToValueAtTime(0.0001, now + realTotalSec);
    source.connect(fade);
    fade.connect(dest);
    source.start(now, safeOffset);
    source.stop(now + realTotalSec + 0.05);
    this.trackMusicNode(source);
  }

  /**
   * "Cổ Động Vui" cheer track (DANCE_CUES.HAY routine beats): four-on-the-floor kick, claps on 2 & 4, a voiced
   * "HÂY!" on the shout beats, offbeat brass stabs, a clap on each fist bump, a "boing" per hip shake, a riser
   * under each spin.
   */
  private scheduleHayHayTrack(ctx: AudioContext, now: number, totalSec: number, beatSec: number): void {
    const Q = DANCE_CUES.HAY;
    const totalBeats = Math.max(4, Math.floor(totalSec / beatSec));
    const routineBeats = DANCE_CATALOG_MAP.hay_hay.routineBeats;
    for (let b = 0; b < totalBeats; b += 1) {
      const t = now + b * beatSec;
      const barBeat = b % 4;
      const routineBeat = b % routineBeats;
      this.scheduleKickDrum(ctx, t, 150, 45, 0.3, 0.14);
      this.scheduleWarmSubBass(ctx, t + 0.01, HAY_HAY_BASS[barBeat], 0.26, beatSec * 0.85);
      if (barBeat === 1 || barBeat === 3) {
        this.scheduleMusicPercussion(ctx, t, 2300, 0.2, 0.07);
        this.scheduleMusicPercussion(ctx, t + 0.012, 1200, 0.14, 0.06);
      }
      if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
        this.scheduleVocalHey(ctx, t + 0.005, barBeat % 2 === 0 ? 220.0 : 246.94);
      } else {
        const chord = HAY_HAY_STABS[Math.floor(b / 4) % HAY_HAY_STABS.length];
        this.scheduleBrassStab(ctx, t + beatSec * 0.5, chord, beatSec * 0.32);
      }
      if (isBeatInRanges(Q.PUMP_BEATS, routineBeat)) {
        // Clap where the fists bump together on the "and"
        this.scheduleMusicPercussion(ctx, t + beatSec * 0.5, 2000, 0.16, 0.05);
      }
      if (isBeatInRanges(Q.HEAD_SHAKE_BEATS, routineBeat) || isBeatInRanges(Q.BACK_SHAKE_BEATS, routineBeat)) {
        const isUp = routineBeat % 2 === 0;
        this.schedulePopChirp(
          ctx,
          t,
          isUp ? HEY_HEY_SHAKE_SQUEAK.HIGH_FROM : HEY_HEY_SHAKE_SQUEAK.LOW_FROM,
          isUp ? HEY_HEY_SHAKE_SQUEAK.HIGH_TO : HEY_HEY_SHAKE_SQUEAK.LOW_TO,
          0.1,
          beatSec * 0.3
        );
      }
      if ((Q.SPIN_START_BEATS as readonly number[]).includes(routineBeat)) {
        this.schedulePopChirp(ctx, t + beatSec * 0.5, HEY_HEY_SPIN_RISER.FROM, HEY_HEY_SPIN_RISER.TO, 0.08, beatSec * 1.5);
      }
      this.scheduleMusicPercussion(ctx, t + beatSec * 0.5, 6800, 0.08, 0.03);
    }
  }

  /**
   * "Vũ Điệu Làng Lá" track, following the dance phases (LANG_LA_DANCE.SEAL_END / RUN_END):
   * 1. seals: koto-like pentatonic arpeggio, soft taiko, shaker - a mysterious build;
   * 2. run: four-on-the-floor, 16th hats, rolling 8th bass, riser + snare roll into the drop;
   * 3. poof / clones: the drop - punchy kick, claps on 2 & 4, pumping bass, lead hook, taiko accents.
   */
  private scheduleLangLaTrack(ctx: AudioContext, now: number, totalSec: number, beatSec: number): void {
    const totalBeats = Math.max(4, Math.floor(totalSec / beatSec));
    const eighthSec = beatSec * 0.5;
    const sixteenthSec = beatSec * 0.25;
    const sealEndBeat = Math.round(totalBeats * LANG_LA_DANCE.SEAL_END);
    const cloneSealBeat = Math.round(totalBeats * LANG_LA_DANCE.CLONE_SEAL_START);
    const dropBeat = Math.round(totalBeats * LANG_LA_DANCE.RUN_END);
    const riserBeats = Math.min(4, dropBeat - sealEndBeat);

    this.scheduleTaiko(ctx, now, 0.3);
    for (let b = 0; b < totalBeats; b += 1) {
      const t = now + b * beatSec;
      const barBeat = b % 4;
      const root = LANG_LA_BASS_ROOTS[Math.floor(b / 4) % LANG_LA_BASS_ROOTS.length];

      if (b < sealEndBeat) {
        // Phase 1: mysterious build
        if (barBeat === 0 || barBeat === 2) this.scheduleTaiko(ctx, t, barBeat === 0 ? 0.24 : 0.16);
        if (barBeat === 0) this.scheduleWarmSubBass(ctx, t, root, 0.16, beatSec * 3.6);
        for (let e = 0; e < 2; e += 1) {
          const note = LANG_LA_KOTO_ARP[(b * 2 + e) % LANG_LA_KOTO_ARP.length];
          this.scheduleKotoPluck(ctx, t + e * eighthSec, note, 0.085, eighthSec * 1.6);
        }
        this.scheduleMusicPercussion(ctx, t + eighthSec, 6200, 0.05, 0.03);
        continue;
      }

      if (b < dropBeat) {
        const beatsToDrop = dropBeat - b;
        if (beatsToDrop === riserBeats) this.scheduleRiser(ctx, t, riserBeats * beatSec);
        if (b >= cloneSealBeat) {
          // Clone seal: drums stop, a chakra swell rises under the riser and snare roll
          if (b === cloneSealBeat) this.schedulePopChirp(ctx, t, 220, 880, 0.07, (dropBeat - b) * beatSec);
          const hits = beatsToDrop === 1 ? 4 : 2;
          for (let h = 0; h < hits; h += 1) {
            this.scheduleMusicPercussion(ctx, t + (h * beatSec) / hits, 2600, 0.1 + h * 0.03, 0.05);
          }
          continue;
        }
        // Phase 2: driving run
        this.scheduleKickDrum(ctx, t, 145, 46, 0.26, 0.12);
        for (let e = 0; e < 2; e += 1) {
          this.scheduleWarmSubBass(ctx, t + e * eighthSec + 0.01, root * (e === 1 ? 2 : 1), 0.2, eighthSec * 0.9);
          const note = LANG_LA_KOTO_ARP[(b * 2 + e) % LANG_LA_KOTO_ARP.length];
          this.scheduleKotoPluck(ctx, t + e * eighthSec, note * 2, 0.05, eighthSec);
        }
        for (let s16 = 1; s16 < 4; s16 += 1) {
          this.scheduleMusicPercussion(ctx, t + s16 * sixteenthSec, 7000, s16 === 2 ? 0.08 : 0.05, 0.025);
        }
        if (barBeat === 1 || barBeat === 3) this.scheduleMusicPercussion(ctx, t, 2400, 0.14, 0.06);
        continue;
      }

      // Phase 3: the drop (starts with the smoke poof)
      const dropBar = Math.floor((b - dropBeat) / 4);
      if (b === dropBeat) {
        this.scheduleMusicPercussion(ctx, t, 3800, 0.2, 0.25);
        this.scheduleTaiko(ctx, t, 0.36);
      } else if (barBeat === 0) {
        this.scheduleTaiko(ctx, t, 0.22);
      }
      this.scheduleKickDrum(ctx, t, 155, 42, 0.32, 0.14);
      if (barBeat === 1 || barBeat === 3) {
        this.scheduleMusicPercussion(ctx, t, 2300, 0.2, 0.07);
        this.scheduleMusicPercussion(ctx, t + 0.012, 1200, 0.12, 0.06);
      }
      // Pumping offbeat bass + offbeat open hat
      this.scheduleWarmSubBass(ctx, t + eighthSec, root, 0.28, eighthSec * 0.95);
      this.scheduleMusicPercussion(ctx, t + eighthSec, 7400, 0.09, 0.06);
      for (let e = 0; e < 2; e += 1) {
        const hookIdx = ((b - dropBeat) * 2 + e) % LANG_LA_HOOK.length;
        const note = LANG_LA_HOOK[hookIdx];
        if (note > 0) this.scheduleLeadPluck(ctx, t + e * eighthSec, note, eighthSec * 0.95);
      }
      if (dropBar % 2 === 1 && barBeat === 3) this.scheduleMusicPercussion(ctx, t + eighthSec, 2600, 0.12, 0.05);
    }
  }

  /** Koto-like pluck: bright triangle + soft octave, fast decay with a tiny pitch drop. */
  private scheduleKotoPluck(ctx: AudioContext, t: number, freq: number, peakGain: number, durationSec: number): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    freq *= this.danceKeyScale;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peakGain, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);
    gain.connect(dest);
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(freq * 1.01, t);
    body.frequency.exponentialRampToValueAtTime(freq, t + 0.04);
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(freq * 2, t);
    ringGain.gain.value = 0.35;
    body.connect(gain);
    ring.connect(ringGain);
    ringGain.connect(gain);
    body.start(t);
    ring.start(t);
    body.stop(t + durationSec + 0.02);
    ring.stop(t + durationSec + 0.02);
    this.trackMusicNode(body);
    this.trackMusicNode(ring);
  }

  /** Lead hook voice: square + detuned saw through a closing low-pass (soft "anime synth" pluck). */
  private scheduleLeadPluck(ctx: AudioContext, t: number, freq: number, durationSec: number): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    freq *= this.danceKeyScale;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3600, t);
    filter.frequency.exponentialRampToValueAtTime(1300, t + durationSec);
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.085, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.02, t + durationSec * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);
    filter.connect(gain);
    gain.connect(dest);
    const types: readonly OscillatorType[] = ['square', 'sawtooth'];
    for (let i = 0; i < types.length; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.setValueAtTime(freq * (i === 0 ? 1 : 1.006), t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + durationSec + 0.02);
      this.trackMusicNode(osc);
    }
  }

  /** White-noise riser sweeping up into a drop. */
  private scheduleRiser(ctx: AudioContext, t: number, durationSec: number): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) ch[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(500, t);
    bp.frequency.exponentialRampToValueAtTime(7000, t + durationSec);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + durationSec * 0.95);
    gain.gain.linearRampToValueAtTime(0.001, t + durationSec);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(t);
    this.trackMusicNode(noise);
  }

  /**
   * Voiced chant ("HÂY!"): two detuned sawtooth voices through gliding vowel formants (ah -> ay), with a
   * breathy "h" onset; reads as a short crowd shout.
   */
  private scheduleVocalHey(ctx: AudioContext, t: number, pitchHz: number): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    pitchHz *= this.danceKeyScale;
    const durationSec = 0.26;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.001, t);
    out.gain.linearRampToValueAtTime(0.32, t + 0.03);
    out.gain.setValueAtTime(0.32, t + 0.12);
    out.gain.exponentialRampToValueAtTime(0.001, t + durationSec);
    out.connect(dest);

    const formants: readonly [number, number, number][] = [
      [760, 420, 7],
      [1250, 2150, 9],
    ];
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 0.5;
    for (const [from, to, q] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(from, t);
      bp.frequency.linearRampToValueAtTime(to, t + durationSec * 0.8);
      voiceBus.connect(bp);
      bp.connect(out);
    }
    for (const detune of [1, 1.012]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitchHz * 1.08 * detune, t);
      osc.frequency.exponentialRampToValueAtTime(pitchHz * 0.86 * detune, t + durationSec);
      osc.connect(voiceBus);
      osc.start(t);
      osc.stop(t + durationSec + 0.02);
      this.trackMusicNode(osc);
    }
    this.scheduleMusicPercussion(ctx, t, 1800, 0.07, 0.045);
  }

  private scheduleBrassStab(ctx: AudioContext, t: number, freqs: readonly number[], durationSec: number): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, t);
    filter.frequency.exponentialRampToValueAtTime(900, t + durationSec);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);
    filter.connect(gain);
    gain.connect(dest);
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * this.danceKeyScale, t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + durationSec + 0.02);
      this.trackMusicNode(osc);
    }
  }

  /** Big low drum with a pitch drop and a skin-slap noise layer. */
  private scheduleTaiko(ctx: AudioContext, t: number, peakGain: number): void {
    this.scheduleKickDrum(ctx, t, 135, 52, peakGain, 0.42);
    this.scheduleMusicPercussion(ctx, t, 420, peakGain * 0.5, 0.12);
  }

  /** Data-driven track for the newer dances (see PATTERN_TRACKS). */
  private schedulePatternTrack(
    ctx: AudioContext,
    now: number,
    totalSec: number,
    beatSec: number,
    spec: PatternTrackSpec
  ): void {
    const eighthSec = beatSec * 0.5;
    const totalEighths = Math.max(8, Math.floor(totalSec / eighthSec));

    // Short opening hit so the dance starts on a clear downbeat
    this.scheduleKickDrum(ctx, now, 165, 42, 0.28, 0.18);
    this.scheduleMusicPercussion(ctx, now, 3600, 0.14, 0.12);

    for (let i = 0; i < totalEighths; i += 1) {
      const t = now + i * eighthSec;
      const step = i % 8;

      const melFreq = spec.melody[i % spec.melody.length];
      if (melFreq > 0) {
        this.scheduleMusicTone(ctx, t, melFreq, spec.leadWave, spec.leadGain, eighthSec * spec.leadLength);
        this.scheduleMusicTone(ctx, t, melFreq * 2, 'sine', spec.octaveShimmer, eighthSec * 0.45);
      }

      if (step % 2 === 0) {
        const beatIdx = Math.floor(i / 2);
        const bassFreq = spec.bass[beatIdx % spec.bass.length];
        this.scheduleWarmSubBass(ctx, t + 0.012, bassFreq, 0.25, beatSec * 0.8);
      }
      if (spec.kickSteps.includes(step)) {
        this.scheduleKickDrum(ctx, t, 150, 44, 0.26, 0.12);
      }
      if (spec.snareSteps.includes(step)) {
        this.scheduleMusicPercussion(ctx, t, 2500, 0.17, 0.07);
      }
      if (step % 2 === 1) {
        this.scheduleMusicPercussion(ctx, t, 6600, spec.hatGain, 0.035);
      }
      if (spec.accentSteps.includes(step)) {
        this.schedulePatternAccent(ctx, t, spec.accent, eighthSec);
      }
    }
  }

  private schedulePatternAccent(ctx: AudioContext, t: number, accent: PatternAccent, eighthSec: number): void {
    switch (accent) {
      case 'clap_hey':
        this.scheduleMusicPercussion(ctx, t, 2300, 0.2, 0.07);
        this.schedulePopChirp(ctx, t + 0.01, 330, 620, 0.1, 0.11);
        break;
      case 'woodblock':
        this.schedulePhonkCowbell(ctx, t, 1180, 0.08, 0.06);
        break;
      case 'meow':
        this.schedulePopChirp(ctx, t, 980, 620, 0.11, eighthSec * 0.9);
        break;
      case 'bubble':
        this.schedulePopChirp(ctx, t, 600, 1500, 0.07, 0.07);
        break;
      case 'chop':
        this.scheduleMusicPercussion(ctx, t, 1350, 0.2, 0.05);
        break;
      case 'pluck':
        this.scheduleMusicTone(ctx, t, 1567.98, 'triangle', 0.08, eighthSec * 0.4);
        break;
      default:
        break;
    }
  }

  private getMusicDestination(): AudioNode | null {
    return this.activeTrackGain ?? this.musicGain ?? this.masterGain;
  }

  /**
   * "Bắn Tim" (Cupid challenge) — 120 BPM disco-pop: four-on-the-floor, claps on 2 & 4, open offbeat hats,
   * octave-bouncing bass and a pluck hook. Sound cues follow DANCE_CUES.CUPID: a sad "womp" when the heart
   * breaks, the bow string stretching, a "twang + whoosh" on the arrow release, heart pops on the finger hearts
   * and a sparkle arpeggio when the last heart flies to the camera.
   */
  private scheduleCupidTrack(ctx: AudioContext, now: number, totalSec: number, beatSec: number): void {
    const Q = DANCE_CUES.CUPID;
    const B = DANCE_BEATS_PER_COUNT;
    const eighthSec = beatSec * 0.5;
    const totalBeats = Math.max(4, Math.floor(totalSec / beatSec));
    const releaseBeat = Q.RELEASE_COUNT * B + Math.round(Q.RELEASE_AT * B);

    this.schedulePopChirp(ctx, now, 660, 1320, 0.1, 0.16);
    for (let b = 0; b < totalBeats; b += 1) {
      const t = now + b * beatSec;
      const count = Math.floor(b / B);
      const isCountStart = b % B === 0;
      const root = CUPID_BASS_ROOTS[Math.floor(b / 4) % CUPID_BASS_ROOTS.length];

      this.scheduleKickDrum(ctx, t, 140, 46, 0.27, 0.13);
      if (b % 2 === 1) {
        this.scheduleMusicPercussion(ctx, t, 2400, 0.17, 0.07);
        this.scheduleMusicPercussion(ctx, t + 0.014, 1300, 0.1, 0.05);
      }
      this.scheduleMusicPercussion(ctx, t + eighthSec, 7400, 0.08, 0.09);
      for (let e = 0; e < 2; e += 1) {
        this.scheduleWarmSubBass(ctx, t + e * eighthSec + 0.01, root * (e === 1 ? 2 : 1), 0.24, eighthSec * 0.85);
        const note = CUPID_MELODY[(b * 2 + e) % CUPID_MELODY.length];
        if (note > 0 && count !== Q.BREAK_COUNT) {
          this.scheduleKotoPluck(ctx, t + e * eighthSec, note, 0.11, eighthSec * 1.4);
          this.scheduleMusicTone(ctx, t + e * eighthSec, note * 2, 'sine', 0.035, eighthSec * 0.5);
        }
      }

      if (count === Q.BREAK_COUNT && isCountStart) {
        this.schedulePopChirp(ctx, t, 880, 220, 0.13, beatSec * 1.6);
      }
      if (count === Q.DRAW_COUNT && isCountStart) {
        this.schedulePopChirp(ctx, t, 260, 520, 0.05, beatSec * B * 0.95);
      }
      if (b === releaseBeat) {
        this.scheduleKotoPluck(ctx, t, 196.0, 0.22, 0.5);
        this.schedulePopChirp(ctx, t + 0.02, 1400, 380, 0.12, 0.35);
        this.scheduleMusicPercussion(ctx, t + 0.02, 3200, 0.14, 0.22);
      }
      if ((Q.FINGER_HEART_COUNTS as readonly number[]).includes(count)) {
        this.schedulePopChirp(ctx, t, 700, 1500, 0.1, 0.08);
      }
      if (count === Q.CAMERA_HEART_COUNT && isCountStart) {
        for (let i = 0; i < CUPID_SPARKLE_ARP.length; i += 1) {
          this.scheduleMusicTone(ctx, t + i * 0.06, CUPID_SPARKLE_ARP[i], 'sine', 0.09, 0.3);
        }
      }
    }
  }

  /**
   * Style 2 ("Nhảy 2: Sóng Tay") — Smooth Groove / Chill (~105 BPM)
   * Warm Rhodes-style electric piano chords, silky low-pass gliding bass, rimshot snare, and chill shuffle hats.
   */
  private scheduleGrooveChillTrack(
    ctx: AudioContext,
    now: number,
    totalSec: number,
    beatSec: number
  ): void {
    const eighthSec = beatSec * 0.5;
    const totalEighths = Math.max(8, Math.floor(totalSec / eighthSec));

    for (let i = 0; i < totalEighths; i += 1) {
      const t = now + i * eighthSec;

      // Lush warm Rhodes chord pad every 2 beats (every 4 eighth notes)
      if (i % 4 === 0) {
        const chord = DANCE_GROOVE_CHORDS[Math.floor(i / 4) % DANCE_GROOVE_CHORDS.length];
        for (let n = 0; n < chord.length; n += 1) {
          this.scheduleMusicTone(ctx, t + n * 0.012, chord[n], 'sine', 0.065, beatSec * 1.85);
        }
      }

      // Smooth melodic Noel groove motif + bright bell shimmer
      const leadFreq = DANCE_GROOVE_LEAD[i % DANCE_GROOVE_LEAD.length];
      if (leadFreq > 0) {
        this.scheduleMusicTone(ctx, t, leadFreq, 'triangle', 0.14, eighthSec * 0.92);
        this.scheduleMusicTone(ctx, t, leadFreq * 2, 'sine', 0.045, eighthSec * 0.5);
      }

      // Silky low-pass filtered groove bass
      if (i % 2 === 0 || i % 8 === 5) {
        const bassFreq = DANCE_GROOVE_BASS[i % DANCE_GROOVE_BASS.length];
        this.scheduleWarmSubBass(ctx, t, bassFreq, 0.27, eighthSec * 1.45);
      }

      // Lively pocket drums: punchy kick on 1 & 3-and, crisp rimshot on 2 & 4, sleigh-shaker hats
      if (i % 8 === 0 || i % 8 === 4 || i % 8 === 5) {
        this.scheduleKickDrum(ctx, t, 115, 44, 0.23, 0.13);
      }
      if (i % 4 === 2) {
        this.scheduleMusicPercussion(ctx, t, 2150, 0.16, 0.065);
      }
      if (i % 2 === 1) {
        this.scheduleMusicPercussion(ctx, t + 0.015, 5900, 0.09, 0.042);
      }
    }
  }

  /**
   * Style 3 ("Nhảy 3: Quẩy Nhiệt") — High-Energy Dance / EDM / Phonk (~130 BPM)
   * Punchy 4-on-the-floor kick, driving 808 bass, balanced metallic Phonk cowbell hook, and crisp snare/hats.
   */
  private scheduleEdmPhonkTrack(
    ctx: AudioContext,
    now: number,
    totalSec: number,
    beatSec: number
  ): void {
    const eighthSec = beatSec * 0.5;
    const totalEighths = Math.max(12, Math.floor(totalSec / eighthSec));

    // Crisp opening drop crash + sub impact
    this.scheduleMusicPercussion(ctx, now, 3400, 0.16, 0.14);
    this.scheduleKickDrum(ctx, now, 165, 38, 0.28, 0.22);

    for (let i = 0; i < totalEighths; i += 1) {
      const t = now + i * eighthSec;

      // Iconic energetic Carol of the Bells Phonk cowbell + bright synth octave lead
      const hookFreq = DANCE_PHONK_COWBELL[i % DANCE_PHONK_COWBELL.length];
      if (hookFreq > 0) {
        this.schedulePhonkCowbell(ctx, t, hookFreq, 0.135, eighthSec * 0.72);
        this.scheduleMusicTone(ctx, t, hookFreq * 2, 'sine', 0.055, eighthSec * 0.45);
      }

      // Punchy 4-on-the-floor EDM kick + driving 808 sub-bass
      if (i % 2 === 0) {
        const beatIdx = Math.floor(i / 2);
        this.scheduleKickDrum(ctx, t, 155, 40, 0.29, 0.13);
        const bassFreq = DANCE_PHONK_BASS[beatIdx % DANCE_PHONK_BASS.length];
        this.scheduleWarmSubBass(ctx, t + 0.018, bassFreq, 0.26, beatSec * 0.85);
        if (beatIdx % 2 === 1) {
          // Snappy EDM clap/snare on beats 2 & 4
          this.scheduleMusicPercussion(ctx, t, 2950, 0.2, 0.08);
        }
      } else {
        // Fast driving offbeat EDM sleigh hi-hat
        this.scheduleMusicPercussion(ctx, t, 6600, 0.11, 0.045);
      }
    }
  }

  /**
   * "Vũ Đạo Idol" (YOASOBI "Idol" style) — 160 BPM J-pop idol anthem: saw lead, bouncing bass, four-on-the-floor.
   * Cues follow DANCE_CUES.IDOL: sparkle chimes on the star wink, a "pew" on the point, fan calls ("hey!") on every
   * beat of the wotagei light-stick section, a riser into the spin and brass hits on the heart-crown finale.
   */
  private scheduleIdolTrack(ctx: AudioContext, now: number, totalSec: number, beatSec: number): void {
    const Q = DANCE_CUES.IDOL;
    const B = DANCE_BEATS_PER_COUNT;
    const sixteenthSec = beatSec * 0.25;
    const totalBeats = Math.max(4, Math.floor(totalSec / beatSec));

    this.schedulePopChirp(ctx, now, 440, 1760, 0.18, 0.22);
    this.scheduleMusicPercussion(ctx, now, 4200, 0.22, 0.18);
    for (let b = 0; b < totalBeats; b += 1) {
      const t = now + b * beatSec;
      const count = Math.floor(b / B);
      const isCountStart = b % B === 0;

      // Lead on 8ths, sparkling 16th hats in between
      for (let s16 = 0; s16 < 4; s16 += 1) {
        const ts = t + s16 * sixteenthSec;
        if (s16 % 2 === 0) {
          const melFreq = DANCE_IDOL_MELODY[(b * 2 + s16 / 2) % DANCE_IDOL_MELODY.length];
          this.scheduleMusicTone(ctx, ts, melFreq, 'sawtooth', 0.11, sixteenthSec * 1.8);
          this.scheduleMusicTone(ctx, ts, melFreq * 2, 'sine', 0.05, sixteenthSec * 1.2);
        } else {
          this.scheduleMusicPercussion(ctx, ts, 7200, 0.08, 0.035);
        }
      }
      this.scheduleKickDrum(ctx, t, 160, 42, 0.3, 0.12);
      this.scheduleWarmSubBass(ctx, t + 0.015, DANCE_IDOL_BASS[b % DANCE_IDOL_BASS.length], 0.27, beatSec * 0.78);
      if (b % 2 === 1) {
        this.scheduleMusicPercussion(ctx, t, 3100, 0.2, 0.075);
        this.schedulePopChirp(ctx, t + 0.03, 620, 1380, 0.1, 0.05);
      }

      if ((Q.V_WINK_COUNTS as readonly number[]).includes(count) && isCountStart) {
        this.scheduleMusicTone(ctx, t, 2093.0, 'sine', 0.1, 0.25);
        this.scheduleMusicTone(ctx, t + 0.07, 2637.02, 'sine', 0.09, 0.3);
      }
      if ((Q.POINT_COUNTS as readonly number[]).includes(count)) {
        this.schedulePopChirp(ctx, t, 1800, 900, 0.09, 0.12);
      }
      if ((Q.WOTA_COUNTS as readonly number[]).includes(count)) {
        this.scheduleVocalHey(ctx, t + 0.005, b % 2 === 0 ? 293.66 : 329.63);
      }
      if ((Q.SPIN_COUNTS as readonly number[]).includes(count) && isCountStart) {
        this.scheduleRiser(ctx, t, beatSec * B);
      }
      if ((Q.FINALE_COUNTS as readonly number[]).includes(count)) {
        if (count === Q.FINALE_COUNTS[0] && isCountStart) this.scheduleMusicPercussion(ctx, t, 3800, 0.22, 0.3);
        this.scheduleBrassStab(ctx, t, HAY_HAY_STABS[b % HAY_HAY_STABS.length], beatSec * 0.45);
      }
    }
  }

  /**
   * "Vũ Điệu Cao Bồi" (Gangnam-style horse dance) — 132 BPM electro-house: four-on-the-floor, pumping offbeat bass
   * and a saw stab riff (fallback when the bundled mp3 is missing). Cues follow DANCE_CUES.HORSE: clip-clop gallop
   * woodblocks while trotting, a swish per lasso turn, a glint chime on the sunglasses and "HEY!" on the fist, the
   * side kicks and the final pose.
   */
  private scheduleHorseRideTrack(ctx: AudioContext, now: number, totalSec: number, beatSec: number): void {
    const Q = DANCE_CUES.HORSE;
    const B = DANCE_BEATS_PER_COUNT;
    const eighthSec = beatSec * 0.5;
    const totalBeats = Math.max(4, Math.floor(totalSec / beatSec));

    const routineBeats = DANCE_CATALOG_MAP.cuoi_ngua.routineBeats;

    this.scheduleMusicPercussion(ctx, now, 3400, 0.16, 0.14);
    for (let b = 0; b < totalBeats; b += 1) {
      const t = now + b * beatSec;
      const routineBeat = b % routineBeats;
      const count = Math.floor(routineBeat / B);
      const bar = Math.floor(b / 4);
      const chord = HORSE_CHORDS[bar % HORSE_CHORDS.length];
      const root = HORSE_BASS_ROOTS[bar % HORSE_BASS_ROOTS.length];

      this.scheduleKickDrum(ctx, t, 155, 42, 0.3, 0.13);
      if (b % 2 === 1) this.scheduleMusicPercussion(ctx, t, 2700, 0.19, 0.08);
      this.scheduleWarmSubBass(ctx, t + eighthSec, root, 0.28, eighthSec * 0.9);
      this.scheduleMusicPercussion(ctx, t + eighthSec, 7000, 0.09, 0.05);
      for (let e = 0; e < 2; e += 1) {
        if (HORSE_STAB_PATTERN[((b % 4) * 2 + e) % HORSE_STAB_PATTERN.length] === 1) {
          this.scheduleBrassStab(ctx, t + e * eighthSec, chord, eighthSec * 0.7);
        }
      }

      const isLasso = isBeatInRanges(Q.LASSO_BEATS, routineBeat);
      if (isLasso || isBeatInRanges(Q.GALLOP_BEATS, routineBeat)) {
        for (const [share, pitch] of HORSE_GALLOP_HITS) {
          this.schedulePhonkCowbell(ctx, t + share * beatSec, pitch, 0.07, 0.05);
        }
      }
      if (isLasso) {
        this.schedulePopChirp(ctx, t, 400, 900, 0.05, beatSec * 0.8);
      }
      if ((Q.SHADES_COUNTS as readonly number[]).includes(count) && b % B === 0) {
        this.scheduleMusicTone(ctx, t + beatSec * 0.4, 2637.02, 'sine', 0.1, 0.3);
        this.scheduleMusicTone(ctx, t + beatSec * 0.4 + 0.06, 3135.96, 'sine', 0.08, 0.35);
      }
      const isHeyBeat =
        ((Q.HEY_COUNTS as readonly number[]).includes(count) && b % B === 0) ||
        ((Q.KICK_COUNTS as readonly number[]).includes(count) && b % B === 1) ||
        (count === Q.FINALE_COUNT && b % B === 1);
      if (isHeyBeat) {
        this.scheduleMusicPercussion(ctx, t, 3800, 0.2, 0.25);
        this.scheduleVocalHey(ctx, t + 0.005, b % B === 0 ? 220.0 : 246.94);
      }
    }
  }

  /**
   * "Tháp Tay Funky" (APT. hand-stack dance) — 148 BPM pop-punk: palm-muted power chords on 8ths, driving 8th bass,
   * kick on 1 & 3, snare on 2 & 4. Cues follow DANCE_CUES.APT routine beats: a rising chime per floor of the fist
   * tower, "HEY!" shouts with a crash, a tom fill every two beats of the hair whip, a "pew" on the point and on the
   * kisses, and a ringing final chord.
   */
  private scheduleAptTrack(ctx: AudioContext, now: number, totalSec: number, beatSec: number): void {
    const Q = DANCE_CUES.APT;
    const eighthSec = beatSec * 0.5;
    const sixteenthSec = beatSec * 0.25;
    const totalBeats = Math.max(4, Math.floor(totalSec / beatSec));
    const routineBeats = DANCE_CATALOG_MAP.apt.routineBeats;

    this.scheduleMusicPercussion(ctx, now, 3800, 0.18, 0.2);
    for (let b = 0; b < totalBeats; b += 1) {
      const t = now + b * beatSec;
      const routineBeat = b % routineBeats;
      const root = APT_ROOTS[Math.floor(b / 4) % APT_ROOTS.length];
      const powerChord = [root * 2, root * 3, root * 4];

      if (b % 2 === 0) this.scheduleKickDrum(ctx, t, 150, 44, 0.3, 0.13);
      else this.scheduleMusicPercussion(ctx, t, 2300, 0.21, 0.09);
      for (let e = 0; e < 2; e += 1) {
        const te = t + e * eighthSec;
        this.scheduleWarmSubBass(ctx, te + 0.01, root, 0.24, eighthSec * 0.9);
        this.scheduleBrassStab(ctx, te, powerChord, eighthSec * 0.55);
        this.scheduleMusicPercussion(ctx, te, 6800, 0.07, 0.03);
      }

      if (isBeatInRanges(Q.STACK_BEATS, routineBeat)) {
        this.scheduleKotoPluck(ctx, t, APT_FLOOR_CHIMES[routineBeat % APT_FLOOR_CHIMES.length], 0.16, beatSec * 0.8);
        this.scheduleMusicPercussion(ctx, t, 2000, 0.14, 0.06);
      }
      if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
        this.scheduleMusicPercussion(ctx, t, 3800, 0.2, 0.28);
        this.scheduleVocalHey(ctx, t + 0.005, 233.08);
      }
      if (isBeatInRanges(Q.WHIP_BEATS, routineBeat) && routineBeat % 2 === 1) {
        for (let s16 = 0; s16 < 4; s16 += 1) {
          this.scheduleKickDrum(ctx, t + s16 * sixteenthSec, 260 - s16 * 30, 120, 0.12, 0.09);
        }
      }
      if (isBeatInRanges(Q.KISS_BEATS, routineBeat) || routineBeat === Q.POINT_BEATS[0][0]) {
        this.schedulePopChirp(ctx, t, 1800, 900, 0.09, 0.12);
      }
      if (routineBeat === Q.FOLD_BEATS[0][0] || routineBeat === Q.FLEX_BEATS[0][0]) {
        this.scheduleBrassStab(ctx, t, powerChord, beatSec * 0.9);
      }
      if (routineBeat === Q.FINALE_BEAT) {
        this.scheduleMusicPercussion(ctx, t, 3800, 0.22, 0.35);
        this.scheduleBrassStab(ctx, t, powerChord, beatSec * 2 * 0.9);
      }
    }
  }

  private schedulePopChirp(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    durationSec: number
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    startFreq *= this.danceKeyScale;
    endFreq *= this.danceKeyScale;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec * 0.75);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
    this.trackMusicNode(osc);
  }

  private scheduleWarmSubBass(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    peakGain: number,
    durationSec: number
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    freq *= this.danceKeyScale;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, startTime);
    filter.Q.setValueAtTime(1.1, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
    this.trackMusicNode(osc);
  }

  private scheduleKickDrum(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    durationSec: number
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec * 0.65);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
    this.trackMusicNode(osc);
  }

  private schedulePhonkCowbell(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    peakGain: number,
    durationSec: number
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    freq *= this.danceKeyScale;
    // Dual detuned metallic oscillators through a warm bandpass for classic live-friendly Phonk cowbell
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'square';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, startTime);
    oscB.frequency.setValueAtTime(freq * 1.48, startTime);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 1.35, startTime);
    filter.Q.setValueAtTime(2.0, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + durationSec + 0.015);
    oscB.stop(startTime + durationSec + 0.015);
    this.trackMusicNode(oscA);
    this.trackMusicNode(oscB);
  }

  private trackMusicNode(node: AudioScheduledSourceNode): void {
    this.activeMusicNodes.push(node);
    node.onended = () => {
      const idx = this.activeMusicNodes.indexOf(node);
      if (idx !== -1) {
        this.activeMusicNodes.splice(idx, 1);
      }
    };
  }

  private scheduleMusicTone(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    type: OscillatorType,
    peakGain: number,
    durationSec: number
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    freq *= this.danceKeyScale;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
    this.trackMusicNode(osc);
  }

  private scheduleMusicPercussion(
    ctx: AudioContext,
    startTime: number,
    centerFreq: number,
    peakGain: number,
    durationSec = 0.065
  ): void {
    const dest = this.getMusicDestination();
    if (!dest) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.7;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    this.trackMusicNode(src);
  }

  private stopActiveDanceMusic(): void {
    if (this.danceDuckEndTimer) {
      clearTimeout(this.danceDuckEndTimer);
      this.danceDuckEndTimer = null;
    }
    this.isDanceMusicPlaying = false;
    this.activeDanceMusicStyle = null;
    this.danceMusicStartCtxSec = 0;
    this.activeDanceTempoScale = 1;
    this.syncBgmGain();
    if (this.activeTrackGain && this.ctx) {
      try {
        this.activeTrackGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.activeTrackGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        this.activeTrackGain.disconnect();
      } catch {
        // Ignore already disconnected gain
      }
      this.activeTrackGain = null;
    }
    this.stopNodeList(this.activeMusicNodes);
    this.activeMusicNodes = [];
  }

  private stopNodeList(nodes: AudioNode[]): void {
    for (const node of nodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
  }

  /**
   * Crystalline bell arpeggio with octave sparkle, metallic chime partial and subtle echo tail
   * so gift chimes and fanfare fallbacks sound rich and celebratory instead of flat sines.
   */
  private playSparkleBellArpeggio(
    ctx: AudioContext,
    now: number,
    notes: readonly number[],
    stepSec: number,
    peakGain: number,
    tailSec: number,
    bypassDucking = false
  ): void {
    const targetBus = bypassDucking ? (this.voiceGain ?? this.masterGain) : this.masterGain;
    if (!targetBus) return;
    const layers: readonly { ratio: number; gainMult: number; tailMult: number; type: OscillatorType; delaySec: number }[] = [
      { ratio: 1, gainMult: 1, tailMult: 1, type: 'sine', delaySec: 0 },
      { ratio: 2.002, gainMult: 0.42, tailMult: 0.62, type: 'triangle', delaySec: 0 },
      { ratio: 3.01, gainMult: 0.16, tailMult: 0.35, type: 'sine', delaySec: 0 },
      { ratio: 2.002, gainMult: 0.18, tailMult: 0.55, type: 'sine', delaySec: 0.09 },
    ];
    notes.forEach((freq, idx) => {
      const noteStart = now + idx * stepSec;
      for (const layer of layers) {
        const start = noteStart + layer.delaySec;
        const dur = tailSec * layer.tailMult;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = layer.type;
        osc.frequency.setValueAtTime(freq * layer.ratio, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(peakGain * layer.gainMult, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(targetBus);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      }
    });
  }

  private playArpeggioNotes(
    ctx: AudioContext,
    now: number,
    notes: readonly number[],
    stepSec: number,
    peakGain: number,
    tailSec: number,
    bypassDucking = false
  ): void {
    const targetBus = bypassDucking ? (this.voiceGain ?? this.masterGain) : this.masterGain;
    if (!targetBus) return;
    notes.forEach((freq, idx) => {
      const start = now + idx * stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + tailSec);

      osc.connect(gain);
      gain.connect(targetBus);
      osc.start(start);
      osc.stop(start + tailSec + 0.02);
    });
  }

  private playFilteredNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    centerFreq: number,
    qValue: number,
    peakGain: number
  ): void {
    if (!this.masterGain) return;
    const bufferLength = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, bufferLength, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < bufferLength; i += 1) {
      const env = Math.sin((i / bufferLength) * Math.PI);
      channel[i] = (Math.random() * 2 - 1) * env * 0.55;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(qValue, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    if (this.activeSfxNodes.length > 32) {
      this.activeSfxNodes = this.activeSfxNodes.slice(-16);
    }
    this.activeSfxNodes.push(src);
  }
}

export const sharedSoundEngine = new WebAudioSoundEngine();
