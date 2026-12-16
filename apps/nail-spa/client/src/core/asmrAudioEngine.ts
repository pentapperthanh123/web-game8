import { LofiLoop } from './lofiMusic';
import type { ServiceStepId } from '@shared/core/types';

/**
 * ASMR sound engine synthesised with the Web Audio API (no audio files, no licensing).
 * - one-shot cues when a step starts (bell, chime, UV beep…)
 * - a looping "bed" per step that cross-fades when the step changes: halo water, shower,
 *   foam rub, blow-dryer, nail file, spa mist
 * - a crystal "ting" each time a nail is finished, rising in pitch from nail 1 to nail 5
 */

const NOISE_BUFFER_SECONDS = 2;
const BED_FADE_S = 0.6;
const RAIN_GAIN = 0.16;
const RAIN_FADE_S = 1.2;
const NAIL_COUNT = 5;
/** Pentatonic run C6 → A6: each finished nail sounds a step higher. */
const NAIL_TING_HZ = [1047, 1175, 1319, 1568, 1760];
const LOG_PREFIX = '[nail-spa/asmr]';
/**
 * Noise-based sounds (looping step beds, rain, footsteps, towel swish) read as a constant
 * hiss on stream, so they are off; tonal cues (bell, chime, UV beep, nail tings) stay.
 */
const IS_NOISE_SOUND_ENABLED = false;

type CueId = 'bell' | 'chime' | 'uvBeep' | 'pop' | 'sparkle' | 'towel';
type BedId = 'haloWater' | 'shower' | 'foamRub' | 'dryer' | 'nailFile' | 'spaMist' | 'brush';

interface ToneSpec {
  frequency: number;
  durationS: number;
  gain: number;
  type: OscillatorType;
  delayS?: number;
  glideTo?: number;
}

interface NoiseShotSpec {
  durationS: number;
  gain: number;
  filterType: BiquadFilterType;
  frequency: number;
  q: number;
  sweepTo?: number;
}

/** Looping filtered noise, optionally pulsed by an LFO (rubbing / filing rhythm) and a hum. */
interface BedSpec {
  gain: number;
  filterType: BiquadFilterType;
  frequency: number;
  q: number;
  /** Amplitude pulse rate (Hz) and depth (0..1). */
  pulseHz?: number;
  pulseDepth?: number;
  /** Slow filter wander for flowing water (Hz, ± Hz). */
  wanderHz?: number;
  wanderRange?: number;
  humHz?: number;
  humGain?: number;
}

const CUE_TONES: Partial<Record<CueId, ToneSpec[]>> = {
  bell: [
    { frequency: 1318, durationS: 0.9, gain: 0.18, type: 'sine' },
    { frequency: 1975, durationS: 0.7, gain: 0.08, type: 'sine', delayS: 0.02 },
  ],
  chime: [
    { frequency: 784, durationS: 0.8, gain: 0.16, type: 'sine' },
    { frequency: 988, durationS: 0.8, gain: 0.14, type: 'sine', delayS: 0.12 },
    { frequency: 1319, durationS: 1.1, gain: 0.12, type: 'sine', delayS: 0.24 },
  ],
  uvBeep: [
    { frequency: 1760, durationS: 0.12, gain: 0.07, type: 'triangle' },
    { frequency: 1760, durationS: 0.12, gain: 0.07, type: 'triangle', delayS: 0.2 },
  ],
  pop: [{ frequency: 520, durationS: 0.09, gain: 0.08, type: 'sine', glideTo: 980 }],
  sparkle: [
    { frequency: 2093, durationS: 0.35, gain: 0.06, type: 'sine' },
    { frequency: 2637, durationS: 0.35, gain: 0.05, type: 'sine', delayS: 0.08 },
    { frequency: 3136, durationS: 0.5, gain: 0.04, type: 'sine', delayS: 0.16 },
  ],
};

const CUE_NOISES: Partial<Record<CueId, NoiseShotSpec[]>> = {
  towel: [{ durationS: 0.6, gain: 0.1, filterType: 'bandpass', frequency: 900, q: 0.8, sweepTo: 500 }],
};

const BEDS: Record<BedId, BedSpec> = {
  haloWater: { gain: 0.16, filterType: 'bandpass', frequency: 1100, q: 0.5, wanderHz: 0.35, wanderRange: 260 },
  shower: { gain: 0.15, filterType: 'bandpass', frequency: 2400, q: 0.45, wanderHz: 0.8, wanderRange: 400 },
  foamRub: { gain: 0.11, filterType: 'bandpass', frequency: 1700, q: 1.1, pulseHz: 3.2, pulseDepth: 0.75 },
  dryer: { gain: 0.1, filterType: 'lowpass', frequency: 1300, q: 0.7, humHz: 118, humGain: 0.025 },
  // Matches the 0.8 s nail_file clip: one stroke out, one back
  nailFile: { gain: 0.09, filterType: 'bandpass', frequency: 4200, q: 1.6, pulseHz: 2.5, pulseDepth: 0.95 },
  brush: { gain: 0.05, filterType: 'bandpass', frequency: 3000, q: 1.2, pulseHz: 1.25, pulseDepth: 0.8 },
  spaMist: { gain: 0.07, filterType: 'highpass', frequency: 4600, q: 0.5, wanderHz: 0.25, wanderRange: 600 },
};

interface StepSound {
  /** 0..1 of the step where this bed takes over. */
  from: number;
  bed: BedId | null;
}

/** Looping bed per step (phases inside one step, e.g. herbal "rinse then dry"). */
const STEP_BEDS: Partial<Record<ServiceStepId, StepSound[]>> = {
  nailFile: [{ from: 0, bed: 'nailFile' }],
  nailPaint: [{ from: 0, bed: 'brush' }],
  nailCharm: [{ from: 0, bed: 'brush' }],
  hairWet: [{ from: 0, bed: 'shower' }],
  hairFoam: [{ from: 0, bed: 'foamRub' }],
  hairRinse: [{ from: 0, bed: 'shower' }],
  hairDry: [{ from: 0, bed: 'dryer' }],
  herbalHalo: [{ from: 0, bed: 'haloWater' }],
  herbalAcupressure: [{ from: 0, bed: 'foamRub' }],
  herbalTowel: [{ from: 0, bed: 'spaMist' }],
  herbalFinish: [
    { from: 0, bed: 'haloWater' },
    { from: 0.45, bed: 'dryer' },
  ],
  faceSteam: [{ from: 0, bed: 'spaMist' }],
  faceMassage: [{ from: 0, bed: 'foamRub' }],
  pediSoak: [{ from: 0, bed: 'haloWater' }],
  pediScrub: [{ from: 0, bed: 'foamRub' }],
  pediMassage: [{ from: 0, bed: 'foamRub' }],
};

/** One-shot cue when a step starts. */
const STEP_CUES: Partial<Record<ServiceStepId, CueId>> = {
  nailPrep: 'pop',
  nailCharm: 'sparkle',
  nailCure: 'uvBeep',
  nailShowcase: 'chime',
  herbalOpen: 'pop',
  herbalTowel: 'towel',
  faceMask: 'pop',
  faceGlow: 'sparkle',
  pediSoak: 'pop',
  pediPaint: 'sparkle',
  pediMassage: 'towel',
};

interface ActiveBed {
  id: BedId;
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
}

class AsmrAudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private bed: ActiveBed | null = null;
  private lastStepId: ServiceStepId | null = null;
  private nailsTinged = 0;
  private lastFootstepAt = 0;
  private isEnabled = true;
  private volume = 0.7;
  private isServiceAsmrEnabled = true;
  private isLofiEnabled = false;
  private lofi: LofiLoop | null = null;

  /** Call from a user gesture (any admin click) so the browser lets audio start. */
  public unlock(): void {
    const context = this.ensureContext();
    if (context?.state === 'suspended') {
      context
        .resume()
        .then(() => this.syncLofi())
        .catch((error: unknown) => console.warn(`${LOG_PREFIX} resume failed`, error));
      return;
    }
    this.syncLofi();
  }

  public configure(isEnabled: boolean, volume: number): void {
    this.isEnabled = isEnabled;
    this.volume = volume;
    if (this.master) this.master.gain.value = isEnabled ? volume : 0;
    this.syncLofi();
  }

  /** "Âm Thanh ASMR" tab: per-service step cues / nail tings, and the lo-fi background loop. */
  public configureExtras(isServiceAsmrEnabled: boolean, isLofiEnabled: boolean): void {
    this.isServiceAsmrEnabled = isServiceAsmrEnabled;
    this.isLofiEnabled = isLofiEnabled;
    this.syncLofi();
  }

  /**
   * Called on every engine tick with the active step (null when the chair is empty).
   * Starts the step's cue once, keeps the right bed looping, and tings each finished nail.
   */
  public updateStep(stepId: ServiceStepId | null, stepProgress: number): void {
    const context = this.runningContext();
    if (stepId !== this.lastStepId) {
      this.lastStepId = stepId;
      this.nailsTinged = 0;
      const cue = stepId ? STEP_CUES[stepId] : undefined;
      if (cue && context && this.isServiceAsmrEnabled) this.playCue(context, cue);
    }
    if (!context || !this.isServiceAsmrEnabled) return;
    if (IS_NOISE_SOUND_ENABLED) this.setBed(context, stepId ? this.resolveBed(stepId, stepProgress) : null);
    if (stepId === 'nailPaint') this.tingFinishedNails(context, stepProgress);
  }

  public playNewCustomer(): void {
    const context = this.runningContext();
    if (context) this.playCue(context, 'bell');
  }

  public playComplete(): void {
    const context = this.runningContext();
    if (context) this.playCue(context, 'chime');
  }

  /** Soft wooden floor tap triggered on Chibi heel strike (rate-limited for gentle multi-guest walking). */
  public playFootstep(): void {
    if (!IS_NOISE_SOUND_ENABLED) return;
    const context = this.runningContext();
    if (!context) return;
    const now = performance.now();
    if (now - this.lastFootstepAt < 160) return;
    this.lastFootstepAt = now;
    this.playNoiseShot(context, {
      durationS: 0.055,
      gain: 0.035,
      filterType: 'lowpass',
      frequency: 420,
      q: 0.9,
      sweepTo: 240,
    });
  }

  public setRainLoop(isRaining: boolean): void {
    const context = this.runningContext();
    if (!context || !this.master) return;
    if (!IS_NOISE_SOUND_ENABLED) {
      if (this.rainSource) this.stopRain(context);
      return;
    }
    if (isRaining && !this.rainSource) {
      this.startRain(context, this.master);
      return;
    }
    if (!isRaining && this.rainSource) this.stopRain(context);
  }

  /** Silences the looping bed (engine stopped or session cleared). */
  public stopAll(): void {
    const context = this.context;
    if (context) this.setBed(context, null);
    this.lastStepId = null;
  }

  // ---- internals ------------------------------------------------------------

  /** Plays the lo-fi loop only while sound is on, the toggle is on and the context is running. */
  private syncLofi(): void {
    const context = this.runningContext();
    const shouldPlay = Boolean(context) && this.isLofiEnabled;
    if (shouldPlay && context && this.master) {
      this.lofi ??= new LofiLoop(context, this.master);
      this.lofi.start();
      return;
    }
    this.lofi?.stop();
  }

  /** Never creates the AudioContext: only unlock() may, from a user gesture. */
  private runningContext(): AudioContext | null {
    if (!this.isEnabled || !this.context || this.context.state !== 'running') return null;
    return this.context;
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.isEnabled ? this.volume : 0;
    this.master.connect(this.context.destination);
    this.noiseBuffer = this.createNoiseBuffer(this.context);
    return this.context;
  }

  private createNoiseBuffer(context: AudioContext): AudioBuffer {
    const length = context.sampleRate * NOISE_BUFFER_SECONDS;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    return buffer;
  }

  private resolveBed(stepId: ServiceStepId, stepProgress: number): BedId | null {
    const phases = STEP_BEDS[stepId];
    if (!phases) return null;
    let bed: BedId | null = null;
    for (const phase of phases) {
      if (stepProgress >= phase.from) bed = phase.bed;
    }
    return bed;
  }

  private tingFinishedNails(context: AudioContext, stepProgress: number): void {
    const finished = Math.min(NAIL_COUNT, Math.floor(stepProgress * NAIL_COUNT + 0.001));
    while (this.nailsTinged < finished) {
      const frequency = NAIL_TING_HZ[this.nailsTinged];
      this.playTone(context, { frequency, durationS: 0.7, gain: 0.12, type: 'sine' });
      this.playTone(context, { frequency: frequency * 2, durationS: 0.45, gain: 0.04, type: 'sine', delayS: 0.01 });
      this.nailsTinged += 1;
    }
  }

  private setBed(context: AudioContext, id: BedId | null): void {
    if (this.bed?.id === id) return;
    if (this.bed) this.fadeOutBed(context, this.bed);
    this.bed = id ? this.startBed(context, id) : null;
  }

  private startBed(context: AudioContext, id: BedId): ActiveBed | null {
    if (!this.master || !this.noiseBuffer) return null;
    const spec = BEDS[id];
    const now = context.currentTime;
    const output = context.createGain();
    output.gain.setValueAtTime(0.0001, now);
    output.gain.linearRampToValueAtTime(spec.gain, now + BED_FADE_S);
    output.connect(this.master);

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.value = spec.frequency;
    filter.Q.value = spec.q;
    const pulse = context.createGain();
    noise.connect(filter).connect(pulse).connect(output);
    const sources: AudioScheduledSourceNode[] = [noise];

    if (spec.pulseHz && spec.pulseDepth) {
      // LFO around (1 - depth/2) so the gain swings between 1 - depth and 1
      pulse.gain.value = 1 - spec.pulseDepth / 2;
      sources.push(this.startLfo(context, spec.pulseHz, spec.pulseDepth / 2, pulse.gain));
    }
    if (spec.wanderHz && spec.wanderRange) sources.push(this.startLfo(context, spec.wanderHz, spec.wanderRange, filter.frequency));
    if (spec.humHz && spec.humGain) {
      const hum = context.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = spec.humHz;
      const humGain = context.createGain();
      humGain.gain.value = spec.humGain / spec.gain;
      hum.connect(humGain).connect(output);
      hum.start(now);
      sources.push(hum);
    }
    noise.start(now);
    return { id, gain: output, sources };
  }

  private startLfo(context: AudioContext, frequency: number, depth: number, target: AudioParam): OscillatorNode {
    const lfo = context.createOscillator();
    lfo.frequency.value = frequency;
    const depthGain = context.createGain();
    depthGain.gain.value = depth;
    lfo.connect(depthGain).connect(target);
    lfo.start();
    return lfo;
  }

  private fadeOutBed(context: AudioContext, bed: ActiveBed): void {
    const now = context.currentTime;
    bed.gain.gain.cancelScheduledValues(now);
    bed.gain.gain.setValueAtTime(bed.gain.gain.value, now);
    bed.gain.gain.linearRampToValueAtTime(0.0001, now + BED_FADE_S);
    for (const source of bed.sources) source.stop(now + BED_FADE_S + 0.05);
  }

  private playCue(context: AudioContext, cue: CueId): void {
    CUE_TONES[cue]?.forEach((tone) => this.playTone(context, tone));
    if (IS_NOISE_SOUND_ENABLED) CUE_NOISES[cue]?.forEach((noise) => this.playNoiseShot(context, noise));
  }

  private playTone(context: AudioContext, tone: ToneSpec): void {
    if (!this.master) return;
    const startAt = context.currentTime + (tone.delayS ?? 0);
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, startAt);
    if (tone.glideTo) oscillator.frequency.exponentialRampToValueAtTime(tone.glideTo, startAt + tone.durationS);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(tone.gain, startAt + 0.015);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + tone.durationS);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(startAt);
    oscillator.stop(startAt + tone.durationS + 0.05);
  }

  private playNoiseShot(context: AudioContext, noise: NoiseShotSpec): void {
    if (!this.master || !this.noiseBuffer) return;
    const startAt = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = noise.filterType;
    filter.frequency.setValueAtTime(noise.frequency, startAt);
    filter.Q.value = noise.q;
    if (noise.sweepTo) filter.frequency.linearRampToValueAtTime(noise.sweepTo, startAt + noise.durationS);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.linearRampToValueAtTime(noise.gain, startAt + noise.durationS * 0.25);
    envelope.gain.linearRampToValueAtTime(0.0001, startAt + noise.durationS);
    source.connect(filter).connect(envelope).connect(this.master);
    source.start(startAt);
    source.stop(startAt + noise.durationS + 0.05);
  }

  private startRain(context: AudioContext, destination: AudioNode): void {
    if (!this.noiseBuffer) return;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.linearRampToValueAtTime(RAIN_GAIN, context.currentTime + RAIN_FADE_S);
    source.connect(filter).connect(gain).connect(destination);
    source.start();
    this.rainSource = source;
    this.rainGain = gain;
  }

  private stopRain(context: AudioContext): void {
    const source = this.rainSource;
    const gain = this.rainGain;
    this.rainSource = null;
    this.rainGain = null;
    if (!source || !gain) return;
    gain.gain.linearRampToValueAtTime(0.0001, context.currentTime + RAIN_FADE_S);
    source.stop(context.currentTime + RAIN_FADE_S + 0.05);
  }
}

export const asmrAudio = new AsmrAudioEngine();
