import {
  AUDIO_FX_CONFIG,
  DEFAULT_SOUND_CONFIG,
  SFX_SAMPLE_CONFIG,
} from '../../../shared/constants/clashConfig';
import type {
  PushSource,
  SfxAssetId,
  SfxAssetStatusMap,
  SoundConfig,
  TeamId,
} from '../../../shared/types/clash';
import { announcerService, type AnnouncerCue } from './announcerService';
import { sfxSampleBank } from './sfxSampleBank';
import { youtubeBgmService } from './youtubeBgmService';

const AUDIO_PARAMS = {
  SAMPLE_RATE_NOISE_DURATION: 1.5,
  COMPRESSOR_THRESHOLD_DB: -16,
  COMPRESSOR_KNEE: 6,
  COMPRESSOR_RATIO: 7,
  COMPRESSOR_ATTACK_SEC: 0.002,
  COMPRESSOR_RELEASE_SEC: 0.18,
  MIC_DUCKING_BGM_FACTOR: 0.15,
  STEREO_PAN_LEFT: -0.55,
  STEREO_PAN_RIGHT: 0.55,
} as const;

interface ActiveSmallVoice {
  endTime: number;
  steal: (now: number) => void;
}

/** A real-file SFX voice that was just started (see playSample). */
interface PlayingSample {
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** Wall length in seconds, playbackRate included. */
  durationSec: number;
}

function teamPan(team: TeamId | undefined): number {
  if (!team) return 0;
  return team === 'LEFT' ? AUDIO_PARAMS.STEREO_PAN_LEFT : AUDIO_PARAMS.STEREO_PAN_RIGHT;
}

// A-minor Cyberpunk Arcade Electro chord root notes (Hz): A1 -> F1 -> G1 -> E1
const BGM_BASS_ROOTS = [55.0, 43.65, 49.0, 41.2] as const;
// Driving Pentatonic Lead riff notes (Hz): A4, C5, D5, E5, G5, A5
const BGM_LEAD_NOTES = [440.0, 523.25, 587.33, 659.25, 783.99, 880.0] as const;
const LEAD_PATTERN_NORMAL = [0, -1, 3, -1, 2, -1, 1, -1, 0, -1, 4, -1, 3, -1, 2, 1] as const;
const LEAD_PATTERN_HYPE = [0, 3, 5, 3, 2, 4, 5, 4, 0, 3, 4, 5, 3, 2, 1, 3] as const;

/**
 * Generates a warm analog Soft Saturation transfer curve for WaveShaperNode
 * so synthesized oscillators sound thick, punchy and full instead of thin/beepy.
 */
function createSoftSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 4096;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const norm = Math.tanh(drive * 0.25);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive * 0.25) / norm;
  }
  return curve;
}

class AudioService {
  private audioCtx: AudioContext | null = null;
  private config: SoundConfig = { ...DEFAULT_SOUND_CONFIG };
  private isUnlocked = false;
  private noiseBuffer: AudioBuffer | null = null;

  // Master Saturation + Punchy Dynamics Chain:
  // SFX Bus -> WaveShaper (Soft Saturation) -> Master -> DynamicsCompressor -> Limiter -> Destination
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private limiterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxSaturator: WaveShaperNode | null = null;
  // Real-file SFX bus: skips the saturator (files are already mastered) but still hits the compressor
  private sampleGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;

  // Shared short feedback-delay reverb bus for Ultimate Clash tail
  private reverbInput: GainNode | null = null;

  // Continuous Clash Hum Loop (Filtered Noise + Detuned Low Sawtooth + LFO)
  private clashHumGain: GainNode | null = null;
  private clashHumFilter: BiquadFilterNode | null = null;
  private clashHumOscA: OscillatorNode | null = null;
  private clashHumOscB: OscillatorNode | null = null;
  private clashHumActive = false;
  private currentClashIntensity = 0;

  // Dynamic Arcade Electro Fallback Synth BGM (128 BPM normal -> 140 BPM hype/Danger Zone)
  private beatTimeout: number | null = null;
  private isBeatRunning = false;
  private beatStep = 0;
  private isBgmHypeMode = false;

  // Temporary BGM Ducking (20% for Ultimate Clash & Announcer)
  private tempDuckFactor = 1;
  private tempDuckTimer: number | null = null;

  private unlockListeners: Array<(unlocked: boolean) => void> = [];

  // Cooldown (40ms) + Voice Stealing for rapid CHAT/LIKE interaction storms
  private lastSmallSoundTime: Record<TeamId, number> = { LEFT: 0, RIGHT: 0 };
  private readonly activeSmallVoices: ActiveSmallVoice[] = [];

  // Musical Pentatonic Combo Pitch Escalation per team
  private comboCount: Record<TeamId, number> = { LEFT: 0, RIGHT: 0 };
  private lastComboTime: Record<TeamId, number> = { LEFT: 0, RIGHT: 0 };

  constructor() {
    // Files are fetched & decoded right away so they are ready before audio gets unlocked
    if (typeof window !== 'undefined') {
      sfxSampleBank.load();
    }

    youtubeBgmService.onPlaySuccess(() => {
      // YouTube/Local BGM is playing: stop fallback synth beat (keep Continuous Clash Hum running!)
      this.stopBattleGroove();
    });

    youtubeBgmService.onFallback(() => {
      if (this.isUnlocked) {
        this.startBattleGroove();
      }
    });

    announcerService.setOnSpeakCallback((cue, shouldDuck) => {
      if (shouldDuck) {
        this.duckBgmTemporarily(
          AUDIO_FX_CONFIG.ANNOUNCER_DUCK_FACTOR,
          AUDIO_FX_CONFIG.ANNOUNCER_DUCK_HOLD_MS,
          AUDIO_FX_CONFIG.ANNOUNCER_DUCK_FADE_IN_MS
        );
      }
      this.playAnnouncerStinger(cue);
    });
  }

  public getIsUnlocked(): boolean {
    return this.isUnlocked && this.audioCtx?.state === 'running';
  }

  public onUnlockChange(cb: (unlocked: boolean) => void): () => void {
    this.unlockListeners.push(cb);
    cb(this.getIsUnlocked());
    return () => {
      this.unlockListeners = this.unlockListeners.filter((listener) => listener !== cb);
    };
  }

  private notifyUnlock(status: boolean): void {
    this.isUnlocked = status;
    this.unlockListeners.forEach((cb) => cb(status));
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        const ctx = new AudioContextClass();
        this.audioCtx = ctx;
        this.noiseBuffer = this.generateNoiseBuffer(ctx, AUDIO_PARAMS.SAMPLE_RATE_NOISE_DURATION);
        this.setupAudioGraph(ctx);
        youtubeBgmService.init();
      }
    }

    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.notifyUnlock(true);
    }

    return this.audioCtx;
  }

  private setupAudioGraph(ctx: AudioContext): void {
    const now = ctx.currentTime;

    // 1. Limiter Ceiling Gain -> Destination
    const limiter = ctx.createGain();
    limiter.gain.setValueAtTime(AUDIO_FX_CONFIG.MASTER_LIMITER_GAIN, now);
    limiter.connect(ctx.destination);
    this.limiterGain = limiter;

    // 2. Punchy Broadcast DynamicsCompressor
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(AUDIO_PARAMS.COMPRESSOR_THRESHOLD_DB, now);
    comp.knee.setValueAtTime(AUDIO_PARAMS.COMPRESSOR_KNEE, now);
    comp.ratio.setValueAtTime(AUDIO_PARAMS.COMPRESSOR_RATIO, now);
    comp.attack.setValueAtTime(AUDIO_PARAMS.COMPRESSOR_ATTACK_SEC, now);
    comp.release.setValueAtTime(AUDIO_PARAMS.COMPRESSOR_RELEASE_SEC, now);
    comp.connect(limiter);
    this.compressor = comp;

    // 3. Master Gain
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.config.masterVolume, now);
    master.connect(comp);
    this.masterGain = master;

    // 4. SFX Bus -> WaveShaper (Soft Saturation) -> Master -> Compressor -> Limiter
    const saturator = ctx.createWaveShaper();
    saturator.curve = createSoftSaturationCurve(AUDIO_FX_CONFIG.SATURATION_DRIVE);
    saturator.oversample = '2x';
    saturator.connect(master);
    this.sfxSaturator = saturator;

    const sfx = ctx.createGain();
    sfx.gain.setValueAtTime(this.config.sfxVolume, now);
    sfx.connect(saturator);
    this.sfxGain = sfx;

    const sampleBus = ctx.createGain();
    sampleBus.gain.setValueAtTime(this.config.sfxVolume, now);
    sampleBus.connect(master);
    this.sampleGain = sampleBus;

    // 5. Short Feedback-Delay Pseudo-Reverb Bus (feeds into saturated SFX Bus)
    const reverbIn = ctx.createGain();
    reverbIn.gain.setValueAtTime(0.45, now);
    const delay = ctx.createDelay(0.25);
    delay.delayTime.setValueAtTime(AUDIO_FX_CONFIG.REVERB_DELAY_SECONDS, now);
    const dampFilter = ctx.createBiquadFilter();
    dampFilter.type = 'lowpass';
    dampFilter.frequency.setValueAtTime(AUDIO_FX_CONFIG.REVERB_DAMPING_HZ, now);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(AUDIO_FX_CONFIG.REVERB_FEEDBACK_GAIN, now);

    reverbIn.connect(delay);
    delay.connect(dampFilter);
    dampFilter.connect(feedback);
    feedback.connect(delay);
    dampFilter.connect(sfx);
    this.reverbInput = reverbIn;

    // 6. BGM Bus (with dynamic lowpass filter that opens up in Hype/Danger mode)
    const bgmFilter = ctx.createBiquadFilter();
    bgmFilter.type = 'lowpass';
    bgmFilter.frequency.setValueAtTime(2800, now);
    bgmFilter.Q.setValueAtTime(0.8, now);
    bgmFilter.connect(master);
    this.bgmFilter = bgmFilter;

    const bgm = ctx.createGain();
    bgm.connect(bgmFilter);
    this.bgmGain = bgm;

    this.updateAllBusVolumes();
  }

  private generateNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const bufferSize = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public async unlockAudio(): Promise<boolean> {
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state === 'running') {
      this.notifyUnlock(true);
      this.syncAnnouncerConfig();

      youtubeBgmService.unlock();
      if (youtubeBgmService.hasValidSource()) {
        youtubeBgmService.play();
      } else {
        this.startBattleGroove();
      }

      this.startClashHum();
      this.playChime(784, 0.2);
      return true;
    }

    return false;
  }

  private syncAnnouncerConfig(): void {
    announcerService.configure({
      enabled: this.config.announcerEnabled,
      volume: this.config.masterVolume * this.config.announcerVolume,
      isMuted: this.config.isMuted,
    });
  }

  public setConfig(nextConfig: Partial<SoundConfig>): void {
    this.config = { ...this.config, ...nextConfig };
    this.syncAnnouncerConfig();

    if (nextConfig.youtubeUrl !== undefined) {
      youtubeBgmService.setCustomUrl(nextConfig.youtubeUrl);
      if (this.isUnlocked) {
        if (youtubeBgmService.hasValidSource()) {
          youtubeBgmService.play();
          this.stopBattleGroove();
        } else {
          this.startBattleGroove();
        }
      }
    }

    const effectiveBgm = this.getEffectiveBgmVolume();
    youtubeBgmService.setVolume(effectiveBgm * 100);
    youtubeBgmService.setMuted(this.config.isMuted);

    this.updateAllBusVolumes();
  }

  private getEffectiveBgmVolume(): number {
    if (this.config.isMuted) return 0;
    const micFactor = this.config.micModeEnabled ? AUDIO_PARAMS.MIC_DUCKING_BGM_FACTOR : 1.0;
    return this.config.masterVolume * this.config.bgmVolume * micFactor;
  }

  private getEffectiveSfxVolume(): number {
    if (this.config.isMuted) return 0;
    const micFactor = this.config.micModeEnabled ? 0.55 : 1.0;
    return this.config.masterVolume * this.config.sfxVolume * micFactor;
  }

  private getEffectiveClashHumVolume(): number {
    if (this.config.isMuted || !this.clashHumActive) return 0;
    const micFactor = this.config.micModeEnabled ? 0.35 : 1.0;
    // Scales softly from quiet ambient rumble (0.2) up to roaring energy (1.0)
    const intensityScale = 0.2 + this.currentClashIntensity * 0.8;
    return this.config.clashHumVolume * micFactor * intensityScale * 0.36;
  }

  private updateAllBusVolumes(fadeSeconds = 0.06): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const bgmVol = this.getEffectiveBgmVolume() * this.tempDuckFactor;

    if (this.bgmGain) {
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(bgmVol * 0.72, now, Math.max(0.02, fadeSeconds));
    }
    if (this.clashHumGain) {
      this.clashHumGain.gain.setTargetAtTime(this.getEffectiveClashHumVolume(), now, 0.08);
    }
    const sfxVol = this.config.isMuted ? 0 : this.config.sfxVolume;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(sfxVol, now, 0.04);
    }
    if (this.sampleGain) {
      this.sampleGain.gain.setTargetAtTime(sfxVol, now, 0.04);
    }
    if (this.masterGain) {
      const masterVol = this.config.isMuted ? 0 : this.config.masterVolume;
      this.masterGain.gain.setTargetAtTime(masterVol, now, 0.04);
    }
    if (this.limiterGain) {
      this.limiterGain.gain.setValueAtTime(AUDIO_FX_CONFIG.MASTER_LIMITER_GAIN, now);
    }
  }

  /**
   * Smoothly duck YouTube/Local BGM and Fallback Synth BGM (e.g. down to 20% on Ultimate Clash or Announcer).
   */
  public duckBgmTemporarily(factor: number, holdMs: number, fadeInMs: number): void {
    youtubeBgmService.duckTemporarily(factor, holdMs, fadeInMs);

    if (this.tempDuckTimer !== null) {
      window.clearTimeout(this.tempDuckTimer);
      this.tempDuckTimer = null;
    }

    this.tempDuckFactor = Math.min(this.tempDuckFactor, factor);
    this.updateAllBusVolumes(0.03);

    this.tempDuckTimer = window.setTimeout(() => {
      this.tempDuckTimer = null;
      this.tempDuckFactor = 1;
      if (!this.audioCtx || !this.bgmGain) return;

      const now = this.audioCtx.currentTime;
      const targetVol = this.getEffectiveBgmVolume() * 0.72;
      const fadeSec = fadeInMs / 1000;

      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
      this.bgmGain.gain.linearRampToValueAtTime(targetVol, now + fadeSec);
    }, holdMs);
  }

  // ============================================================================
  // HYBRID SFX: real files from public/sfx/ first, synth fallback otherwise
  // ============================================================================

  /** FILE / SYNTH / LOADING per effect, mirrored to the Admin audio panel. */
  public getSfxAssetStatus(): SfxAssetStatusMap {
    return sfxSampleBank.getStatus();
  }

  /**
   * Plays the decoded file for `id` through StereoPanner → sample bus → compressor.
   * Returns null (nothing played) when that effect has no file, so the caller uses its synth.
   */
  private playSample(
    ctx: AudioContext,
    id: SfxAssetId,
    volume: number,
    now: number,
    pan = 0,
    playbackRate = 1
  ): PlayingSample | null {
    const buffer = sfxSampleBank.get(id);
    if (!buffer) return null;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(playbackRate, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    source.connect(gain);

    const bus: AudioNode = this.sampleGain || ctx.destination;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, now);
      gain.connect(panner);
      panner.connect(bus);
    } else {
      gain.connect(bus);
    }

    source.start(now);
    return { source, gain, durationSec: buffer.duration / playbackRate };
  }

  /** push.mp3 pitch: climbs with the team's chat combo, plus light random jitter. */
  private computePushSampleRate(team: TeamId): number {
    const maxComboIndex = AUDIO_FX_CONFIG.PENTATONIC_RATIOS.length - 1;
    const comboProgress = Math.min(1, this.comboCount[team] / maxComboIndex);
    const comboWeight = SFX_SAMPLE_CONFIG.PUSH_RATE_COMBO_WEIGHT;
    const mix = comboProgress * comboWeight + Math.random() * (1 - comboWeight);
    return (
      SFX_SAMPLE_CONFIG.PUSH_RATE_MIN +
      (SFX_SAMPLE_CONFIG.PUSH_RATE_MAX - SFX_SAMPLE_CONFIG.PUSH_RATE_MIN) * mix
    );
  }

  /** push.mp3 as a small voice: shares the cooldown + voice-stealing pool with the synth hits. */
  private playPushSample(ctx: AudioContext, volume: number, now: number, team: TeamId): boolean {
    if (!sfxSampleBank.get('push')) return false;
    this.reserveSmallVoiceSlot(now);
    const voice = this.playSample(
      ctx,
      'push',
      volume,
      now,
      teamPan(team),
      this.computePushSampleRate(team)
    );
    if (!voice) return false;

    this.activeSmallVoices.push({
      endTime: now + voice.durationSec,
      steal: (stealNow: number) => {
        try {
          voice.gain.gain.cancelScheduledValues(stealNow);
          voice.gain.gain.setValueAtTime(voice.gain.gain.value, stealNow);
          voice.gain.gain.linearRampToValueAtTime(0.0001, stealNow + 0.008);
          voice.source.stop(stealNow + 0.01);
        } catch {
          // Node already stopped
        }
      },
    });
    return true;
  }

  /** Synth path: a team-panned bus (or the plain SFX bus when there is no team / no panner). */
  private createTeamOutput(
    ctx: AudioContext,
    team: TeamId | undefined,
    targetBus: AudioNode,
    now: number
  ): AudioNode {
    if (!team || typeof ctx.createStereoPanner !== 'function') return targetBus;
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(teamPan(team), now);
    panner.connect(targetBus);
    return panner;
  }

  /** Admin "Test SFX" button: fires the effect exactly as gameplay does (file or synth). */
  public testSfx(id: SfxAssetId, team: TeamId = 'LEFT'): void {
    switch (id) {
      case 'push':
        this.playPushSound('SMALL', team, 'CHAT');
        break;
      case 'powerup':
        this.playPushSound('MEDIUM', team);
        break;
      case 'ultimate':
        this.playPushSound('LARGE');
        break;
      case 'shield-up':
        this.playShieldActivateSfx();
        break;
      case 'shield-break':
        this.playShieldBreakSfx();
        break;
      case 'countdown':
        this.playRoundCountdownBeep(1);
        break;
      case 'start':
        this.playRoundStartImpact();
        break;
      case 'victory':
        this.playPushSound('ROUND_END');
        break;
    }
  }

  // ============================================================================
  // CONTINUOUS CLASH HUM (Filtered Noise + Detuned Low Sawtooth + LFO)
  // ============================================================================

  public startClashHum(): void {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running' || !this.masterGain) return;
    this.clashHumActive = true;

    if (this.clashHumGain) {
      this.updateAllBusVolumes(0.1);
      return;
    }

    try {
      const now = ctx.currentTime;

      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.setValueAtTime(AUDIO_FX_CONFIG.CLASH_HUM_MIN_CUTOFF_HZ, now);
      humFilter.Q.setValueAtTime(2.6, now);

      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(this.getEffectiveClashHumVolume(), now);

      humFilter.connect(humGain);
      humGain.connect(this.masterGain);
      this.clashHumFilter = humFilter;
      this.clashHumGain = humGain;

      // 1. Detuned Low Plasma Sawtooth Pair (58Hz & 60.2Hz)
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const oscMix = ctx.createGain();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(58, now);
      oscB.frequency.setValueAtTime(60.2, now);
      oscMix.gain.setValueAtTime(0.42, now);
      oscA.connect(oscMix);
      oscB.connect(oscMix);
      oscMix.connect(humFilter);
      oscA.start(now);
      oscB.start(now);
      this.clashHumOscA = oscA;
      this.clashHumOscB = oscB;

      // 2. Filtered Plasma Crackle Noise Loop
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        noise.loop = true;
        const noiseBand = ctx.createBiquadFilter();
        noiseBand.type = 'bandpass';
        noiseBand.frequency.setValueAtTime(920, now);
        noiseBand.Q.setValueAtTime(1.4, now);
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.55, now);

        noise.connect(noiseBand);
        noiseBand.connect(noiseGain);
        noiseGain.connect(humFilter);
        noise.start(now);
      }

      // 3. LFO Vibrato on Filter Cutoff for living beam energy tremble
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(6.0, now);
      lfoGain.gain.setValueAtTime(95, now);
      lfo.connect(lfoGain);
      lfoGain.connect(humFilter.frequency);
      lfo.start(now);
    } catch {
      // Clash hum init tolerance
    }
  }

  public stopClashHum(): void {
    this.clashHumActive = false;
    if (this.audioCtx && this.clashHumGain) {
      this.clashHumGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.08);
    }
  }

  /**
   * Modulates the Continuous Clash Hum filter cutoff & pitch from live arena intensity (0..1).
   * Quiet rumble at rest -> roaring open filter when beams clash violently!
   */
  public setClashIntensity(intensity: number): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    this.currentClashIntensity = clamped;
    if (!this.audioCtx || this.audioCtx.state !== 'running') return;

    const now = this.audioCtx.currentTime;
    if (this.clashHumFilter) {
      const minHz = AUDIO_FX_CONFIG.CLASH_HUM_MIN_CUTOFF_HZ;
      const maxHz = AUDIO_FX_CONFIG.CLASH_HUM_MAX_CUTOFF_HZ;
      // Exponential cutoff sweep feels natural to human hearing
      const cutoff = minHz * Math.pow(maxHz / minHz, clamped);
      this.clashHumFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
    }
    if (this.clashHumOscA && this.clashHumOscB) {
      const pitchShift = 1 + clamped * 0.22;
      this.clashHumOscA.frequency.setTargetAtTime(58 * pitchShift, now, 0.09);
      this.clashHumOscB.frequency.setTargetAtTime(60.2 * pitchShift, now, 0.09);
    }
    if (this.clashHumGain) {
      this.clashHumGain.gain.setTargetAtTime(this.getEffectiveClashHumVolume(), now, 0.08);
    }
  }

  // ============================================================================
  // DYNAMIC ARCADE ELECTRO / CYBERPUNK FALLBACK BGM (128 BPM -> 140 BPM)
  // ============================================================================

  /** Switches BGM intensity when entering final 30s or Danger Zone (128 -> 140 BPM + brighter filter). */
  public setBgmHypeMode(isHype: boolean): void {
    if (this.isBgmHypeMode === isHype) return;
    this.isBgmHypeMode = isHype;

    if (this.audioCtx && this.bgmFilter) {
      const cutoff = isHype ? 7400 : 2800;
      this.bgmFilter.frequency.setTargetAtTime(cutoff, this.audioCtx.currentTime, 0.25);
    }
  }

  public onRoundStart(announceFight = false): void {
    this.ensureAudioContext();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    this.setBgmHypeMode(false);
    this.startClashHum();

    if (youtubeBgmService.hasValidSource()) {
      youtubeBgmService.play();
    } else {
      this.startBattleGroove();
    }

    if (announceFight) {
      announcerService.announce('FIGHT', true);
    }
  }

  public onRoundEnd(): void {
    this.stopClashHum();
    this.setBgmHypeMode(false);
    announcerService.announce('KO', true);
    this.playPushSound('ROUND_END');
  }

  public announce(cue: AnnouncerCue, force = false): void {
    announcerService.announce(cue, force);
  }

  public startBattleGroove(): void {
    if (this.isBeatRunning || !this.audioCtx || this.audioCtx.state !== 'running') {
      return;
    }

    if (!this.bgmGain) {
      this.setupAudioGraph(this.audioCtx);
    }
    this.updateAllBusVolumes();
    this.isBeatRunning = true;
    this.beatStep = 0;
    this.scheduleNextSequencerStep();
  }

  public stopBattleGroove(): void {
    this.isBeatRunning = false;
    if (this.beatTimeout !== null) {
      window.clearTimeout(this.beatTimeout);
      this.beatTimeout = null;
    }
  }

  private scheduleNextSequencerStep(): void {
    if (!this.isBeatRunning) return;
    this.tickSequencerStep();

    const bpm = this.isBgmHypeMode ? AUDIO_FX_CONFIG.BGM_HYPE_BPM : AUDIO_FX_CONFIG.BGM_BASE_BPM;
    const stepMs = (60 / bpm / 4) * 1000;
    this.beatTimeout = window.setTimeout(() => {
      this.scheduleNextSequencerStep();
    }, stepMs);
  }

  /**
   * 5-Layer Arcade Electro / Cyberpunk Sequencer:
   * 1. Punchy 4/4 Kick + transient click
   * 2. Crisp Snare / Clap on beats 4 & 12
   * 3. 16th Syncopated Hi-Hats (rapid double-time fills in Hype/Danger mode)
   * 4. Rolling Octave Cyberpunk Arpeggio Bassline
   * 5. Energetic Lead Synth Motif
   */
  private tickSequencerStep(): void {
    if (!this.audioCtx || this.audioCtx.state !== 'running' || !this.bgmGain) return;
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const step = this.beatStep % 16;
    const bar = Math.floor(this.beatStep / 16) % 4;
    this.beatStep++;

    if (this.getEffectiveBgmVolume() <= 0.001) return;

    const bus = this.bgmGain;
    const isHype = this.isBgmHypeMode;

    // 1. Punchy 4/4 Kick (steps 0, 4, 8, 12) + crisp beater click
    if (step % 4 === 0) {
      const kick = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(175, now);
      kick.frequency.exponentialRampToValueAtTime(38, now + 0.12);
      kickGain.gain.setValueAtTime(0.95, now);
      kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      kick.connect(kickGain);
      kickGain.connect(bus);
      kick.start(now);
      kick.stop(now + 0.16);

      // Kick transient click
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1100, now);
      click.frequency.exponentialRampToValueAtTime(180, now + 0.018);
      clickGain.gain.setValueAtTime(0.35, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
      click.connect(clickGain);
      clickGain.connect(bus);
      click.start(now);
      click.stop(now + 0.02);
    }

    // 2. Snare / Cyber Clap on steps 4 & 12
    if ((step === 4 || step === 12) && this.noiseBuffer) {
      const snareNoise = ctx.createBufferSource();
      snareNoise.buffer = this.noiseBuffer;
      const snareFilter = ctx.createBiquadFilter();
      snareFilter.type = 'bandpass';
      snareFilter.frequency.setValueAtTime(1950, now);
      snareFilter.Q.setValueAtTime(1.2, now);
      const snareGain = ctx.createGain();
      snareGain.gain.setValueAtTime(0.55, now);
      snareGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      snareNoise.connect(snareFilter);
      snareFilter.connect(snareGain);
      snareGain.connect(bus);
      snareNoise.start(now);
      snareNoise.stop(now + 0.13);

      // Snare tonal punch body
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(215, now);
      body.frequency.exponentialRampToValueAtTime(110, now + 0.07);
      bodyGain.gain.setValueAtTime(0.38, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      body.connect(bodyGain);
      bodyGain.connect(bus);
      body.start(now);
      body.stop(now + 0.08);
    }

    // 3. Syncopated 16th Hi-Hats (normal: offbeats + syncopation; hype: driving full 16th rolls!)
    const playHat = isHype ? true : step % 2 === 1 || step % 4 === 2;
    if (playHat && this.noiseBuffer) {
      const isOpenHat = step % 4 === 2;
      const hatDur = isOpenHat ? 0.075 : 0.032;
      let hatVol = isHype ? 0.24 : 0.16;
      if (isOpenHat) {
        hatVol = 0.34;
      }

      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'highpass';
      hFilter.frequency.setValueAtTime(isOpenHat ? 6800 : 9200, now);
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(hatVol, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + hatDur);
      hat.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(bus);
      hat.start(now);
      hat.stop(now + hatDur);
    }

    // 4. Rolling Octave Cyberpunk Arpeggio Bassline
    const rootFreq = BGM_BASS_ROOTS[bar] ?? 55;
    const isOctaveUp = step % 4 === 2 || step % 4 === 3;
    const bassFreq = isOctaveUp ? rootFreq * 2 : rootFreq;
    const bass = ctx.createOscillator();
    const bFilter = ctx.createBiquadFilter();
    const bGain = ctx.createGain();

    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(bassFreq, now);
    bFilter.type = 'lowpass';
    bFilter.frequency.setValueAtTime(isHype ? 960 : 620, now);
    bFilter.frequency.exponentialRampToValueAtTime(170, now + 0.1);
    bGain.gain.setValueAtTime(step % 4 === 0 ? 0.25 : 0.44, now); // sidechain duck on kick beat
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    bass.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(bus);
    bass.start(now);
    bass.stop(now + 0.11);

    // 5. Energetic Lead Synth Motif
    const pattern = isHype ? LEAD_PATTERN_HYPE : LEAD_PATTERN_NORMAL;
    const noteIdx = pattern[step];
    if (noteIdx >= 0) {
      const leadFreq = BGM_LEAD_NOTES[noteIdx] ?? 440;
      const lead = ctx.createOscillator();
      const leadGain = ctx.createGain();
      lead.type = isHype ? 'sawtooth' : 'square';
      lead.frequency.setValueAtTime(leadFreq, now);

      leadGain.gain.setValueAtTime(isHype ? 0.18 : 0.13, now);
      leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      lead.connect(leadGain);
      leadGain.connect(bus);
      lead.start(now);
      lead.stop(now + 0.11);
    }
  }

  private playChime(freq: number, duration: number): void {
    if (!this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain || this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** Subtle energetic synth stinger reinforcing Announcer callouts. */
  private playAnnouncerStinger(cue: AnnouncerCue): void {
    if (this.config.isMuted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    if (cue.startsWith('COUNTDOWN_')) return;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const vol = this.getEffectiveSfxVolume() * 0.45;
    if (vol <= 0.001) return;

    const target = this.sfxGain || ctx.destination;
    const chord = cue === 'COMEBACK' ? [523.25, 659.25, 783.99] : [440, 659.25, 880];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.03);
      gain.gain.setValueAtTime(vol * 0.35, now + idx * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + idx * 0.03);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now + idx * 0.03);
      osc.stop(now + 0.3 + idx * 0.03);
    });
  }

  /**
   * Final 10-second urgent Heartbeat + Electronic Countdown Tick-Tock + Announcer voice (10, 5..1).
   */
  public playCountdownTick(secondsRemaining: number): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;

    const effectiveVolume = this.getEffectiveSfxVolume();
    if (effectiveVolume <= 0.001) return;

    const clampedSec = Math.max(1, Math.min(10, Math.round(secondsRemaining)));
    const urgency = (11 - clampedSec) / 10;
    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    // 1. Heartbeat "Lub-Dub" Sub Thump
    const beatOffsets = [0, 0.14];
    beatOffsets.forEach((offset, idx) => {
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(idx === 0 ? 78 : 64, now + offset);
      thump.frequency.exponentialRampToValueAtTime(32, now + offset + 0.11);
      const level = effectiveVolume * (idx === 0 ? 0.65 : 0.45) * (0.45 + urgency * 0.65);
      tGain.gain.setValueAtTime(level, now + offset);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      thump.connect(tGain);
      tGain.connect(targetBus);
      thump.start(now + offset);
      thump.stop(now + offset + 0.12);
    });

    // 2. Crisp Metallic Electronic Tick-Tock
    const isTick = clampedSec % 2 === 0;
    let pingFreq = isTick ? 920 : 760;
    if (clampedSec <= 3) {
      pingFreq = 1380;
    }
    const pingDuration = clampedSec <= 3 ? 0.14 : 0.07;
    const pingOsc = ctx.createOscillator();
    const pingGain = ctx.createGain();
    pingOsc.type = 'triangle';
    pingOsc.frequency.setValueAtTime(pingFreq, now);
    pingGain.gain.setValueAtTime(effectiveVolume * (0.18 + urgency * 0.36), now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + pingDuration);
    pingOsc.connect(pingGain);
    pingGain.connect(targetBus);
    pingOsc.start(now);
    pingOsc.stop(now + pingDuration);

    // 3. Announcer callout for 10 and 5..1
    const countdownCues: Record<number, AnnouncerCue | undefined> = {
      10: 'COUNTDOWN_10',
      5: 'COUNTDOWN_5',
      4: 'COUNTDOWN_4',
      3: 'COUNTDOWN_3',
      2: 'COUNTDOWN_2',
      1: 'COUNTDOWN_1',
    };
    const cue = countdownCues[clampedSec];
    if (cue) {
      announcerService.announce(cue, true);
    }
  }

  /**
   * Musical Pentatonic Scale Combo Pitch Escalation (C-D-E-G-A-C2-D2-E2) within 1.5s.
   * Sounds exhilarating and harmonic instead of screeching during rapid comment/like storms!
   */
  private advancePentatonicComboPitch(team: TeamId, nowMs: number): number {
    if (nowMs - this.lastComboTime[team] <= AUDIO_FX_CONFIG.COMBO_WINDOW_MS) {
      this.comboCount[team] += 1;
    } else {
      this.comboCount[team] = 0;
    }
    this.lastComboTime[team] = nowMs;

    const ratios = AUDIO_FX_CONFIG.PENTATONIC_RATIOS;
    const idx = Math.min(ratios.length - 1, this.comboCount[team]);
    return ratios[idx] ?? 1.0;
  }

  private reserveSmallVoiceSlot(now: number): void {
    for (let i = this.activeSmallVoices.length - 1; i >= 0; i--) {
      if (this.activeSmallVoices[i].endTime <= now) {
        this.activeSmallVoices.splice(i, 1);
      }
    }

    while (this.activeSmallVoices.length >= AUDIO_FX_CONFIG.MAX_CONCURRENT_SMALL_VOICES) {
      const oldest = this.activeSmallVoices.shift();
      oldest?.steal(now);
    }
  }

  public playPushSound(
    type: 'SMALL' | 'MEDIUM' | 'LARGE' | 'ROUND_END',
    team?: TeamId,
    source?: PushSource
  ): void {
    if (this.config.isMuted) return;

    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;

    const effectiveVolume = this.getEffectiveSfxVolume();
    if (effectiveVolume <= 0.001) return;

    const isSmallInteraction = source === 'CHAT' || source === 'LIKE' || type === 'SMALL';
    const nowMs = performance.now();
    const activeTeam: TeamId = team ?? 'LEFT';

    if (isSmallInteraction) {
      if (nowMs - this.lastSmallSoundTime[activeTeam] < AUDIO_FX_CONFIG.SMALL_COOLDOWN_MS) {
        return;
      }
      this.lastSmallSoundTime[activeTeam] = nowMs;
    }

    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    if (isSmallInteraction) {
      const pentatonicMult = this.advancePentatonicComboPitch(activeTeam, nowMs);
      const volume = effectiveVolume * (source === 'CHAT' ? 1.05 : 0.88);
      if (this.playPushSample(ctx, volume, now, activeTeam)) return;
      this.playSmallLayeredSfx(
        ctx,
        this.createTeamOutput(ctx, team, targetBus, now),
        volume,
        now,
        team,
        pentatonicMult
      );
      return;
    }

    if (type === 'MEDIUM') {
      if (this.playSample(ctx, 'powerup', effectiveVolume, now, teamPan(team))) return;
      this.playSuperBeamSfx(
        ctx,
        this.createTeamOutput(ctx, team, targetBus, now),
        effectiveVolume,
        now
      );
      return;
    }

    if (type === 'LARGE') {
      announcerService.announce('ULTIMATE', true);
      const ultimate = this.playSample(ctx, 'ultimate', effectiveVolume, now);
      if (ultimate) {
        this.duckBgmTemporarily(
          AUDIO_FX_CONFIG.ULTIMATE_DUCK_FACTOR,
          Math.max(AUDIO_FX_CONFIG.ULTIMATE_DUCK_HOLD_MS, ultimate.durationSec * 1000),
          AUDIO_FX_CONFIG.ULTIMATE_DUCK_FADE_IN_MS
        );
        return;
      }
      this.playUltimateClashSfx(ctx, targetBus, effectiveVolume, now);
      return;
    }

    if (type === 'ROUND_END') {
      const victory = this.playSample(ctx, 'victory', effectiveVolume, now);
      if (victory) {
        this.duckBgmTemporarily(
          SFX_SAMPLE_CONFIG.VICTORY_DUCK_FACTOR,
          victory.durationSec * 1000,
          SFX_SAMPLE_CONFIG.VICTORY_DUCK_FADE_IN_MS
        );
        return;
      }
      this.playRoundEndSfx(ctx, targetBus, effectiveVolume, now);
    }
  }

  /**
   * 1. SMALL / CHAT / LIKE SFX (3-Layer Thick Arcade Impact + Pentatonic Combo Scale):
   * - Layer 1 (Transient 22ms): High-pass noise snap for razor clarity
   * - Layer 2 (Body 120ms): Fast Pitch-Envelope (400Hz -> 90Hz scaled by Pentatonic ratio) + FM grit
   * - Layer 3 (Low Punch 85ms): Warm triangle thump (145Hz -> 46Hz) so hits never sound thin/beepy
   */
  private playSmallLayeredSfx(
    ctx: AudioContext,
    outputNode: AudioNode,
    volume: number,
    now: number,
    team?: TeamId,
    pentatonicMult = 1
  ): void {
    this.reserveSmallVoiceSlot(now);

    const voiceBus = ctx.createGain();
    voiceBus.gain.setValueAtTime(1, now);
    voiceBus.connect(outputNode);

    const stoppableNodes: AudioScheduledSourceNode[] = [];
    const bodyDuration = 0.125;

    // Layer 1: Crisp Transient Snap (22ms high-filtered noise)
    if (this.noiseBuffer) {
      const snap = ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const snapFilter = ctx.createBiquadFilter();
      snapFilter.type = 'highpass';
      snapFilter.frequency.setValueAtTime(2600, now);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(volume * 0.55, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

      snap.connect(snapFilter);
      snapFilter.connect(snapGain);
      snapGain.connect(voiceBus);
      snap.start(now);
      snap.stop(now + 0.025);
      stoppableNodes.push(snap);
    }

    // Layer 2: Punchy Pitch-Drop Body (400Hz -> 90Hz * Pentatonic) + Light FM Bite
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const bodyGain = ctx.createGain();

    const startHz = (team === 'LEFT' ? 420 : 380) * pentatonicMult;
    const endHz = Math.max(85, 92 * Math.sqrt(pentatonicMult));

    carrier.type = team === 'LEFT' ? 'sawtooth' : 'triangle';
    carrier.frequency.setValueAtTime(startHz, now);
    carrier.frequency.exponentialRampToValueAtTime(endHz, now + bodyDuration);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(160 * pentatonicMult, now);
    modGain.gain.setValueAtTime(team === 'LEFT' ? 180 : 280, now);
    modGain.gain.exponentialRampToValueAtTime(12, now + bodyDuration);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    bodyGain.gain.setValueAtTime(volume * 0.68, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + bodyDuration);

    carrier.connect(bodyGain);
    bodyGain.connect(voiceBus);
    carrier.start(now);
    mod.start(now);
    carrier.stop(now + bodyDuration);
    mod.stop(now + bodyDuration);
    stoppableNodes.push(carrier, mod);

    // Layer 3: Low Chest Punch (145Hz -> 46Hz warm sine/triangle thump)
    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(145, now);
    punch.frequency.exponentialRampToValueAtTime(46, now + 0.085);
    punchGain.gain.setValueAtTime(volume * 0.52, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    punch.connect(punchGain);
    punchGain.connect(voiceBus);
    punch.start(now);
    punch.stop(now + 0.09);
    stoppableNodes.push(punch);

    this.activeSmallVoices.push({
      endTime: now + bodyDuration,
      steal: (stealNow: number) => {
        try {
          voiceBus.gain.cancelScheduledValues(stealNow);
          voiceBus.gain.setValueAtTime(voiceBus.gain.value, stealNow);
          voiceBus.gain.linearRampToValueAtTime(0.0001, stealNow + 0.008);
          for (let i = 0; i < stoppableNodes.length; i++) {
            stoppableNodes[i].stop(stealNow + 0.01);
          }
        } catch {
          // Node already stopped
        }
      },
    });
  }

  /**
   * 2. MEDIUM SFX (Super Beam 5–29 coins):
   * Riser (150ms) -> Layer 1 Transient Crack + Layer 2 Thick FM/Detuned Plasma Body + Layer 3 Sub-Bass (55Hz -> 28Hz)
   */
  private playSuperBeamSfx(
    ctx: AudioContext,
    outputNode: AudioNode,
    volume: number,
    now: number
  ): void {
    const riserSec = AUDIO_FX_CONFIG.SUPER_BEAM_RISER_SECONDS;
    const burstTime = now + riserSec;

    // Pre-Impact Charge Riser (0 -> 150ms)
    const riser = ctx.createOscillator();
    const riserFilter = ctx.createBiquadFilter();
    const riserGain = ctx.createGain();
    riser.type = 'sawtooth';
    riser.frequency.setValueAtTime(140, now);
    riser.frequency.exponentialRampToValueAtTime(980, burstTime);
    riserFilter.type = 'bandpass';
    riserFilter.frequency.setValueAtTime(320, now);
    riserFilter.frequency.exponentialRampToValueAtTime(2400, burstTime);
    riserGain.gain.setValueAtTime(volume * 0.2, now);
    riserGain.gain.linearRampToValueAtTime(volume * 0.62, burstTime - 0.015);
    riserGain.gain.exponentialRampToValueAtTime(0.001, burstTime + 0.02);

    riser.connect(riserFilter);
    riserFilter.connect(riserGain);
    riserGain.connect(outputNode);
    riser.start(now);
    riser.stop(burstTime + 0.02);

    // Layer 1: Razor Transient Crack (28ms high-pass noise slam)
    if (this.noiseBuffer) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'highpass';
      crackFilter.frequency.setValueAtTime(2200, burstTime);
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(volume * 0.95, burstTime);
      crackGain.gain.exponentialRampToValueAtTime(0.001, burstTime + 0.03);
      crack.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(outputNode);
      crack.start(burstTime);
      crack.stop(burstTime + 0.032);
    }

    // Layer 2: Thick Dual Detuned Plasma Body (400Hz -> 90Hz punch + roar)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const blastFilter = ctx.createBiquadFilter();
    const blastGain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(410, burstTime);
    osc1.frequency.exponentialRampToValueAtTime(88, burstTime + 0.16);
    osc1.frequency.exponentialRampToValueAtTime(64, burstTime + 0.44);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(422, burstTime);
    osc2.frequency.exponentialRampToValueAtTime(92, burstTime + 0.16);
    osc2.frequency.exponentialRampToValueAtTime(67, burstTime + 0.44);

    blastFilter.type = 'lowpass';
    blastFilter.frequency.setValueAtTime(2600, burstTime);
    blastFilter.frequency.exponentialRampToValueAtTime(360, burstTime + 0.44);
    blastFilter.Q.setValueAtTime(2.2, burstTime);

    blastGain.gain.setValueAtTime(volume * 0.95, burstTime);
    blastGain.gain.exponentialRampToValueAtTime(0.001, burstTime + 0.46);

    osc1.connect(blastFilter);
    osc2.connect(blastFilter);
    blastFilter.connect(blastGain);
    blastGain.connect(outputNode);
    osc1.start(burstTime);
    osc2.start(burstTime);
    osc1.stop(burstTime + 0.46);
    osc2.stop(burstTime + 0.46);

    // Layer 3: Speaker-Shaking Sub-Bass Slam (55Hz -> 28Hz)
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(AUDIO_FX_CONFIG.SUB_BASS_START_HZ, burstTime);
    sub.frequency.exponentialRampToValueAtTime(AUDIO_FX_CONFIG.SUB_BASS_END_HZ, burstTime + 0.42);
    subGain.gain.setValueAtTime(volume * 1.25, burstTime);
    subGain.gain.exponentialRampToValueAtTime(0.001, burstTime + 0.45);
    sub.connect(subGain);
    subGain.connect(outputNode);
    sub.start(burstTime);
    sub.stop(burstTime + 0.45);
  }

  /**
   * 3. LARGE SFX (Ultimate Clash 30+ coins):
   * - Automatic BGM Ducking (20% for 1.5s, smooth 320ms fade-in)
   * - Layer 1: Explosive High-Voltage Transient Crack (30ms)
   * - Layer 2: Electromagnetic Thunder + FM Roar routed through Feedback-Delay Reverb Bus
   * - Layer 3: Seismic Sub-Bass Drop (55Hz -> 28Hz + 150Hz -> 30Hz chest slam)
   */
  private playUltimateClashSfx(
    ctx: AudioContext,
    targetBus: AudioNode,
    volume: number,
    now: number
  ): void {
    this.duckBgmTemporarily(
      AUDIO_FX_CONFIG.ULTIMATE_DUCK_FACTOR,
      AUDIO_FX_CONFIG.ULTIMATE_DUCK_HOLD_MS,
      AUDIO_FX_CONFIG.ULTIMATE_DUCK_FADE_IN_MS
    );

    // Layer 1: Sharp High-Voltage Transient Impact (30ms)
    if (this.noiseBuffer) {
      const transient = ctx.createBufferSource();
      transient.buffer = this.noiseBuffer;
      const tFilter = ctx.createBiquadFilter();
      tFilter.type = 'highpass';
      tFilter.frequency.setValueAtTime(3000, now);
      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(volume * 1.15, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      transient.connect(tFilter);
      tFilter.connect(tGain);
      tGain.connect(targetBus);
      transient.start(now);
      transient.stop(now + 0.035);
    }

    // Layer 2A: Electromagnetic Thunder Explosion (Bandpass White Noise -> Reverb)
    if (this.noiseBuffer) {
      const explosion = ctx.createBufferSource();
      explosion.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.95);
      filter.Q.setValueAtTime(2.6, now);

      const expGain = ctx.createGain();
      expGain.gain.setValueAtTime(volume * 1.12, now);
      expGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

      explosion.connect(filter);
      filter.connect(expGain);
      expGain.connect(targetBus);
      if (this.reverbInput) expGain.connect(this.reverbInput);
      explosion.start(now);
      explosion.stop(now + 0.96);
    }

    // Layer 2B: Metallic Electromagnetic FM Burst -> Reverb
    const fmCarrier = ctx.createOscillator();
    const fmMod = ctx.createOscillator();
    const fmModGain = ctx.createGain();
    const fmOutGain = ctx.createGain();

    fmCarrier.type = 'sawtooth';
    fmCarrier.frequency.setValueAtTime(780, now);
    fmCarrier.frequency.exponentialRampToValueAtTime(64, now + 0.72);

    fmMod.type = 'square';
    fmMod.frequency.setValueAtTime(310, now);
    fmMod.frequency.exponentialRampToValueAtTime(42, now + 0.72);

    fmModGain.gain.setValueAtTime(1050, now);
    fmModGain.gain.exponentialRampToValueAtTime(25, now + 0.72);

    fmOutGain.gain.setValueAtTime(volume * 0.76, now);
    fmOutGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    fmMod.connect(fmModGain);
    fmModGain.connect(fmCarrier.frequency);
    fmCarrier.connect(fmOutGain);
    fmOutGain.connect(targetBus);
    if (this.reverbInput) fmOutGain.connect(this.reverbInput);

    fmCarrier.start(now);
    fmMod.start(now);
    fmCarrier.stop(now + 0.76);
    fmMod.stop(now + 0.76);

    // Layer 3: Dual Seismic Sub-Bass Drop (55Hz -> 28Hz + Punch Body 150Hz -> 32Hz)
    const subDeep = ctx.createOscillator();
    const subDeepGain = ctx.createGain();
    subDeep.type = 'sine';
    subDeep.frequency.setValueAtTime(AUDIO_FX_CONFIG.SUB_BASS_START_HZ, now);
    subDeep.frequency.exponentialRampToValueAtTime(AUDIO_FX_CONFIG.SUB_BASS_END_HZ, now + 1.05);
    subDeepGain.gain.setValueAtTime(volume * 1.35, now);
    subDeepGain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    subDeep.connect(subDeepGain);
    subDeepGain.connect(targetBus);
    subDeep.start(now);
    subDeep.stop(now + 1.12);

    const subPunch = ctx.createOscillator();
    const subPunchGain = ctx.createGain();
    subPunch.type = 'triangle';
    subPunch.frequency.setValueAtTime(160, now);
    subPunch.frequency.exponentialRampToValueAtTime(34, now + 0.45);
    subPunchGain.gain.setValueAtTime(volume * 0.85, now);
    subPunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    subPunch.connect(subPunchGain);
    subPunchGain.connect(targetBus);
    subPunch.start(now);
    subPunch.stop(now + 0.5);

    // Cosmic Shimmer Ring fed into Reverb Tail
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(1320, now + 0.04);
    ping.frequency.exponentialRampToValueAtTime(980, now + 1.2);
    pingGain.gain.setValueAtTime(volume * 0.4, now + 0.04);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 1.22);
    ping.connect(pingGain);
    pingGain.connect(targetBus);
    if (this.reverbInput) pingGain.connect(this.reverbInput);
    ping.start(now + 0.04);
    ping.stop(now + 1.24);
  }

  /**
   * 4. ROUND_END SFX: Stadium Anime Victory Fanfare
   * - Layer 1: K.O. Sub Slam + Crash Cymbal Wash
   * - Layer 2: Rapid Snare Drum Roll Build-Up
   * - Layer 3: Dual-Detuned Heroic Brass Fanfare (G4-C5-E5-G5 -> C6 Major 9th + Sub Bass)
   * - Layer 4: Sparkling Crystal Trophy Arpeggio (Stereo Sweep)
   * - Layer 5: Stadium Crowd Cheer Swell + Staggered Stereo Fireworks
   */
  private playRoundEndSfx(
    ctx: AudioContext,
    targetBus: AudioNode,
    volume: number,
    now: number
  ): void {
    youtubeBgmService.pause();
    this.stopBattleGroove();

    // 1. K.O. Sub-Bass Impact + Crash Cymbal
    const koSub = ctx.createOscillator();
    const koSubGain = ctx.createGain();
    koSub.type = 'sine';
    koSub.frequency.setValueAtTime(125, now);
    koSub.frequency.exponentialRampToValueAtTime(30, now + 0.55);
    koSubGain.gain.setValueAtTime(volume * 1.25, now);
    koSubGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    koSub.connect(koSubGain);
    koSubGain.connect(targetBus);
    koSub.start(now);
    koSub.stop(now + 0.6);

    if (this.noiseBuffer) {
      const crash = ctx.createBufferSource();
      crash.buffer = this.noiseBuffer;
      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'highpass';
      cFilter.frequency.setValueAtTime(3200, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(volume * 0.65, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      crash.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(targetBus);
      if (this.reverbInput) cGain.connect(this.reverbInput);
      crash.start(now);
      crash.stop(now + 0.96);

      // 2. Rapid Snare Roll Build-Up into Main Fanfare (0.12s -> 0.38s)
      const rollTimes = [0.12, 0.19, 0.25, 0.31, 0.36];
      rollTimes.forEach((offset, idx) => {
        const snare = ctx.createBufferSource();
        snare.buffer = this.noiseBuffer!;
        const sFilter = ctx.createBiquadFilter();
        sFilter.type = 'bandpass';
        sFilter.frequency.setValueAtTime(1800, now + offset);
        sFilter.Q.setValueAtTime(1.1, now + offset);
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(volume * (0.28 + idx * 0.08), now + offset);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.065);
        snare.connect(sFilter);
        sFilter.connect(sGain);
        sGain.connect(targetBus);
        snare.start(now + offset);
        snare.stop(now + offset + 0.07);
      });
    }

    // 3. Heroic Dual-Detuned Brass Fanfare (G4 -> C5 -> E5 -> G5 -> Big C Major 9th Finale)
    const fanfareNotes = [
      { freq: 392.0, offset: 0.4, dur: 0.14, level: 0.55 }, // G4 pickup
      { freq: 523.25, offset: 0.52, dur: 0.14, level: 0.62 }, // C5
      { freq: 659.25, offset: 0.64, dur: 0.16, level: 0.68 }, // E5
      { freq: 783.99, offset: 0.78, dur: 0.22, level: 0.75 }, // G5
      // Final Grand Victory Chord (C5 + E5 + G5 + C6 + D6)
      { freq: 523.25, offset: 1.0, dur: 1.25, level: 0.58 },
      { freq: 659.25, offset: 1.0, dur: 1.25, level: 0.55 },
      { freq: 783.99, offset: 1.0, dur: 1.25, level: 0.55 },
      { freq: 1046.5, offset: 1.0, dur: 1.35, level: 0.72 },
      { freq: 1174.66, offset: 1.04, dur: 1.2, level: 0.42 }, // D6 9th sparkle
    ];

    fanfareNotes.forEach((note) => {
      this.playBrassNote(ctx, targetBus, now + note.offset, note.freq, note.dur, volume * note.level);
    });

    // Bass foundation under final victory chord (C3 = 130.81Hz -> C2 = 65.41Hz)
    const bassHit = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassHit.type = 'triangle';
    bassHit.frequency.setValueAtTime(130.81, now + 1.0);
    bassHit.frequency.exponentialRampToValueAtTime(65.41, now + 1.45);
    bassGain.gain.setValueAtTime(volume * 0.9, now + 1.0);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    bassHit.connect(bassGain);
    bassGain.connect(targetBus);
    bassHit.start(now + 1.0);
    bassHit.stop(now + 2.22);

    // 4. Sparkling Crystal Trophy Arpeggio (C6 -> E6 -> G6 -> B6 -> C7 -> E7)
    const sparkleNotes = [1046.5, 1318.51, 1567.98, 1975.53, 2093.0, 2637.02];
    sparkleNotes.forEach((freq, idx) => {
      const start = now + 1.04 + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume * 0.36, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(start);
      osc.stop(start + 0.48);
    });

    // 5. Stadium Crowd Cheer Swell + Staggered Stereo Fireworks
    if (this.noiseBuffer) {
      const cheer = ctx.createBufferSource();
      cheer.buffer = this.noiseBuffer;
      cheer.loop = true;
      const cheerFilter = ctx.createBiquadFilter();
      cheerFilter.type = 'bandpass';
      cheerFilter.frequency.setValueAtTime(950, now + 0.4);
      cheerFilter.frequency.linearRampToValueAtTime(1750, now + 1.25);
      cheerFilter.Q.setValueAtTime(0.85, now + 0.4);

      const cheerGain = ctx.createGain();
      cheerGain.gain.setValueAtTime(0.001, now + 0.4);
      cheerGain.gain.linearRampToValueAtTime(volume * 0.48, now + 1.05);
      cheerGain.gain.exponentialRampToValueAtTime(0.001, now + 2.35);

      cheer.connect(cheerFilter);
      cheerFilter.connect(cheerGain);
      cheerGain.connect(targetBus);
      cheer.start(now + 0.4);
      cheer.stop(now + 2.38);

      const fireworks = [
        { offset: 0.62, pan: -0.65 },
        { offset: 0.96, pan: 0.65 },
        { offset: 1.32, pan: -0.45 },
        { offset: 1.68, pan: 0.5 },
      ];
      fireworks.forEach((fw) => {
        this.playFireworkBurst(ctx, targetBus, now + fw.offset, fw.pan, volume * 0.55);
      });
    }
  }

  private playBrassNote(
    ctx: AudioContext,
    targetBus: AudioNode,
    startTime: number,
    freq: number,
    duration: number,
    level: number
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(freq, startTime);
    oscB.frequency.setValueAtTime(freq * 1.0045, startTime); // rich dual-oscillator chorus

    // Brass swell: filter opens fast from warm to bright
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, startTime);
    filter.frequency.exponentialRampToValueAtTime(3800, startTime + 0.045);
    filter.frequency.exponentialRampToValueAtTime(1900, startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + 0.022);
    gain.gain.setValueAtTime(level * 0.85, startTime + duration * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(targetBus);
    if (this.reverbInput) gain.connect(this.reverbInput);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + duration + 0.02);
    oscB.stop(startTime + duration + 0.02);
  }

  private playFireworkBurst(
    ctx: AudioContext,
    targetBus: AudioNode,
    startTime: number,
    pan: number,
    level: number
  ): void {
    if (!this.noiseBuffer) return;

    let outNode: AudioNode = targetBus;
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, startTime);
      panner.connect(targetBus);
      outNode = panner;
    }

    // Crisp crackle pop
    const burst = ctx.createBufferSource();
    burst.buffer = this.noiseBuffer;
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.setValueAtTime(2800, startTime);
    bFilter.frequency.exponentialRampToValueAtTime(900, startTime + 0.24);
    bFilter.Q.setValueAtTime(1.4, startTime);

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(level, startTime);
    bGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.26);

    burst.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(outNode);
    if (this.reverbInput) bGain.connect(this.reverbInput);

    burst.start(startTime);
    burst.stop(startTime + 0.28);
  }

  /**
   * Pre-round countdown beep: short square "blip"; the last 3 seconds jump up in pitch and add a
   * fifth on top so 3-2-1 feels tenser than 5-4.
   */
  public playRoundCountdownBeep(secondsRemaining: number): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const isFinalStretch = secondsRemaining <= 3;
    // countdown.mp3: 5/4 at normal pitch, then 3 → 2 → 1 climb a semitone each
    const sampleRate = isFinalStretch
      ? Math.pow(
          2,
          (SFX_SAMPLE_CONFIG.COUNTDOWN_FINAL_BASE_SEMITONES + 3 - secondsRemaining) / 12
        )
      : 1;
    if (this.playSample(ctx, 'countdown', volume, now, 0, sampleRate)) return;

    const targetBus = this.sfxGain || ctx.destination;
    // 3 → 2 → 1 climb a semitone each (880 → 932 → 988 Hz); 5 and 4 stay on a lower 660 Hz.
    const baseFreq = isFinalStretch ? 880 * Math.pow(2, (3 - secondsRemaining) / 12) : 660;
    const duration = isFinalStretch ? 0.16 : 0.11;
    const freqs = isFinalStretch ? [baseFreq, baseFreq * 1.5] : [baseFreq];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      const peak = volume * (isFinalStretch ? 0.32 : 0.24) * (idx === 0 ? 1 : 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(targetBus);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    });
  }

  /**
   * "FIGHT!" round-start impact: sub-bass boom + noise crack + bright two-tone whistle blast.
   */
  public playRoundStartImpact(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    if (this.playSample(ctx, 'start', volume, now)) return;
    const targetBus = this.sfxGain || ctx.destination;

    // 1. Sub boom (120 Hz → 38 Hz)
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(120, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.5);
    boomGain.gain.setValueAtTime(volume * 0.95, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    boom.connect(boomGain);
    boomGain.connect(targetBus);
    boom.start(now);
    boom.stop(now + 0.62);

    // 2. Impact crack (low-passed noise burst)
    if (this.noiseBuffer) {
      const crack = ctx.createBufferSource();
      const crackFilter = ctx.createBiquadFilter();
      const crackGain = ctx.createGain();
      crack.buffer = this.noiseBuffer;
      crackFilter.type = 'lowpass';
      crackFilter.frequency.setValueAtTime(5200, now);
      crackFilter.frequency.exponentialRampToValueAtTime(420, now + 0.3);
      crackGain.gain.setValueAtTime(volume * 0.6, now);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      crack.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(targetBus);
      if (this.reverbInput) crackGain.connect(this.reverbInput);
      crack.start(now);
      crack.stop(now + 0.34);
    }

    // 3. Referee-style whistle blast (two detuned square tones with a quick trill)
    [2093, 2349].forEach((freq) => {
      const osc = ctx.createOscillator();
      const trill = ctx.createOscillator();
      const trillDepth = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      trill.type = 'sine';
      trill.frequency.setValueAtTime(28, now);
      trillDepth.gain.setValueAtTime(freq * 0.025, now);
      trill.connect(trillDepth);
      trillDepth.connect(osc.frequency);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume * 0.12, now + 0.015);
      gain.gain.setValueAtTime(volume * 0.12, now + 0.34);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(now);
      trill.start(now);
      osc.stop(now + 0.52);
      trill.stop(now + 0.52);
    });
  }

  /**
   * Fever Time activation SFX: arcade hype horn/siren riser + power-up chord.
   */
  public playFeverActivateSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    // 1. Upward hype siren riser (280Hz -> 1240Hz)
    const siren = ctx.createOscillator();
    const sirenFilter = ctx.createBiquadFilter();
    const sirenGain = ctx.createGain();
    siren.type = 'sawtooth';
    siren.frequency.setValueAtTime(280, now);
    siren.frequency.exponentialRampToValueAtTime(1240, now + 0.36);
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.setValueAtTime(900, now);
    sirenFilter.frequency.exponentialRampToValueAtTime(3200, now + 0.36);

    sirenGain.gain.setValueAtTime(volume * 0.25, now);
    sirenGain.gain.linearRampToValueAtTime(volume * 0.78, now + 0.28);
    sirenGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    siren.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(targetBus);
    if (this.reverbInput) sirenGain.connect(this.reverbInput);
    siren.start(now);
    siren.stop(now + 0.46);

    // 2. Crisp dual-stab "X2!" power chord at peak (t = 0.3s)
    [659.25, 987.77, 1318.51].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.3);
      gain.gain.setValueAtTime(volume * 0.48, now + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(now + 0.3);
      osc.stop(now + 0.74);
    });
  }

  /**
   * Live Captain takeover SFX: bright crystalline ding/chime arpeggio (E6 -> B6 -> E7).
   */
  public playCaptainChangeSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    [1318.51, 1975.53, 2637.02].forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume * 0.55, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      osc.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }

  /**
   * Streak Broken SFX: crisp glass shatter bursts + heavy low impact drop.
   */
  public playStreakBrokenSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    // 1. Heavy impact drop (130Hz -> 32Hz)
    const slam = ctx.createOscillator();
    const slamGain = ctx.createGain();
    slam.type = 'sawtooth';
    slam.frequency.setValueAtTime(130, now);
    slam.frequency.exponentialRampToValueAtTime(32, now + 0.38);
    slamGain.gain.setValueAtTime(volume * 0.85, now);
    slamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    slam.connect(slamGain);
    slamGain.connect(targetBus);
    slam.start(now);
    slam.stop(now + 0.42);

    // 2. Glass shatter high-frequency noise bursts
    if (this.noiseBuffer) {
      [0, 0.04, 0.09].forEach((offset, idx) => {
        const shard = ctx.createBufferSource();
        shard.buffer = this.noiseBuffer!;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(3800 + idx * 900, now + offset);
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(volume * (0.7 - idx * 0.14), now + offset);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
        shard.connect(filter);
        filter.connect(sGain);
        sGain.connect(targetBus);
        if (this.reverbInput) sGain.connect(this.reverbInput);
        shard.start(now + offset);
        shard.stop(now + offset + 0.2);
      });
    }

    // 3. Metallic crystalline tinkle shards descending
    [2960, 2349, 1864, 1480].forEach((freq, idx) => {
      const t = now + 0.02 + idx * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.14);
      gain.gain.setValueAtTime(volume * 0.36, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /**
   * Follow Buff SFX: cheerful uplifting chime + power-up arpeggio (G5 -> B5 -> D6 -> G6).
   */
  public playFollowBuffSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    [783.99, 987.77, 1174.66, 1567.98].forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume * 0.45, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  /**
   * Share Buff SFX: reinforcement horn + rising energy surge + heroic brass chord.
   */
  public playShareBuffSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const targetBus = this.sfxGain || ctx.destination;

    // 1. Rising reinforcement energy swell (220Hz -> 660Hz)
    const swell = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swell.type = 'sawtooth';
    swell.frequency.setValueAtTime(220, now);
    swell.frequency.exponentialRampToValueAtTime(660, now + 0.24);
    swellGain.gain.setValueAtTime(volume * 0.16, now);
    swellGain.gain.linearRampToValueAtTime(volume * 0.52, now + 0.2);
    swellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    swell.connect(swellGain);
    swellGain.connect(targetBus);
    swell.start(now);
    swell.stop(now + 0.3);

    // 2. Heroic dual-horn callout (D5 -> A5 -> D6)
    [
      { freq: 587.33, offset: 0.06, dur: 0.14 },
      { freq: 880.0, offset: 0.18, dur: 0.36 },
      { freq: 1174.66, offset: 0.18, dur: 0.36 },
    ].forEach((note) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note.freq, now + note.offset);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, now + note.offset);
      gain.gain.setValueAtTime(volume * 0.42, now + note.offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.offset + note.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(targetBus);
      if (this.reverbInput) gain.connect(this.reverbInput);
      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.dur + 0.02);
    });
  }

  /** Plays a short enveloped tone on the SFX bus (helper for the small arcade jingles below). */
  private playToneBlip(
    ctx: AudioContext,
    type: OscillatorType,
    freq: number,
    start: number,
    duration: number,
    peak: number,
    endFreq?: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain || ctx.destination);
    if (this.reverbInput) gain.connect(this.reverbInput);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /** Like Barrage: sparkly rising heart arpeggio (the volley orbs add their own hits). */
  public playLikeBarrageSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    // E5 → G#5 → B5 → E6 bright major arpeggio
    [659.25, 830.61, 987.77, 1318.51].forEach((freq, idx) => {
      this.playToneBlip(ctx, 'triangle', freq, now + idx * 0.055, 0.16, volume * 0.3);
    });
    this.playToneBlip(ctx, 'sine', 2637, now + 0.22, 0.3, volume * 0.14);
  }

  /** Flash Keyword box drops in: magic two-note chime with a shimmer tail. */
  public playKeywordSpawnSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    this.playToneBlip(ctx, 'sine', 1046.5, now, 0.22, volume * 0.32);
    this.playToneBlip(ctx, 'sine', 1567.98, now + 0.1, 0.34, volume * 0.28);
    this.playToneBlip(ctx, 'triangle', 3135.96, now + 0.18, 0.4, volume * 0.1, 2093);
  }

  /** Flash Keyword claimed: punchy pop + triumphant major fanfare. */
  public playKeywordClaimSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    this.playToneBlip(ctx, 'sine', 160, now, 0.28, volume * 0.8, 48);
    // C5 → E5 → G5 → C6 fanfare
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playToneBlip(ctx, 'square', freq, now + 0.04 + idx * 0.07, 0.2, volume * 0.16);
    });
    this.playToneBlip(ctx, 'triangle', 2093, now + 0.32, 0.45, volume * 0.2);
  }

  /**
   * Last-Stand Energy Shield activation SFX: rising barrier hum + harmonic fifth shimmer.
   */
  public playShieldActivateSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    if (this.playSample(ctx, 'shield-up', volume, now)) return;
    const targetBus = this.sfxGain || ctx.destination;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.36);
    filter.Q.setValueAtTime(1.6, now);
    filter.connect(targetBus);
    if (this.reverbInput) filter.connect(this.reverbInput);

    // Dual rising harmonic oscillators (power-up hum)
    [
      { type: 'sine' as const, startHz: 210, endHz: 660, level: 0.55 },
      { type: 'triangle' as const, startHz: 315, endHz: 990, level: 0.32 },
    ].forEach((layer) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = layer.type;
      osc.frequency.setValueAtTime(layer.startHz, now);
      osc.frequency.exponentialRampToValueAtTime(layer.endHz, now + 0.34);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume * layer.level, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 0.46);
    });

    // Crisp lock-in chime at barrier peak
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(1318.51, now + 0.24);
    chimeGain.gain.setValueAtTime(volume * 0.42, now + 0.24);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    chime.connect(chimeGain);
    chimeGain.connect(targetBus);
    chime.start(now + 0.24);
    chime.stop(now + 0.54);
  }

  /**
   * Energy Shield shatter SFX: punchy barrier collapse + high-frequency crystal shards.
   */
  public playShieldBreakSfx(): void {
    if (this.config.isMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.getEffectiveSfxVolume();
    if (volume <= 0.001) return;

    const now = ctx.currentTime;
    const shieldBreak = this.playSample(ctx, 'shield-break', volume, now);
    this.duckBgmTemporarily(
      SFX_SAMPLE_CONFIG.SHIELD_BREAK_DUCK_FACTOR,
      Math.max(SFX_SAMPLE_CONFIG.SHIELD_BREAK_DUCK_HOLD_MS, (shieldBreak?.durationSec ?? 0) * 1000),
      SFX_SAMPLE_CONFIG.SHIELD_BREAK_DUCK_FADE_IN_MS
    );
    if (shieldBreak) return;
    const targetBus = this.sfxGain || ctx.destination;

    // 1. Barrier collapse impact (190Hz -> 44Hz)
    const impact = ctx.createOscillator();
    const impactGain = ctx.createGain();
    impact.type = 'sawtooth';
    impact.frequency.setValueAtTime(190, now);
    impact.frequency.exponentialRampToValueAtTime(44, now + 0.28);
    impactGain.gain.setValueAtTime(volume * 0.78, now);
    impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    impact.connect(impactGain);
    impactGain.connect(targetBus);
    impact.start(now);
    impact.stop(now + 0.32);

    // 2. High-pass glass shatter noise bursts
    if (this.noiseBuffer) {
      [0, 0.035, 0.08].forEach((offset, idx) => {
        const shard = ctx.createBufferSource();
        shard.buffer = this.noiseBuffer!;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(3200 + idx * 950, now + offset);
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(volume * (0.72 - idx * 0.15), now + offset);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.17);
        shard.connect(filter);
        filter.connect(sGain);
        sGain.connect(targetBus);
        if (this.reverbInput) sGain.connect(this.reverbInput);
        shard.start(now + offset);
        shard.stop(now + offset + 0.19);
      });
    }

    // 3. Descending crystalline ping fragments
    [2640, 2100, 1580].forEach((freq, idx) => {
      const start = now + idx * 0.03;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, start + 0.12);
      gain.gain.setValueAtTime(volume * 0.34, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(targetBus);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }
}

export const audioService = new AudioService();
