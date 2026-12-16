/**
 * Soft lo-fi background loop synthesised with Web Audio (no audio files, no licensing, no noise hiss):
 * a warm low-passed electric-piano pad on a jazzy four-chord loop, a round sine bass and a sparse
 * pentatonic pluck melody. Notes are scheduled a little ahead of time from a light timer.
 */

const BPM = 72;
const BEATS_PER_BAR = 4;
const BEAT_S = 60 / BPM;
const BAR_S = BEAT_S * BEATS_PER_BAR;
const LOOKAHEAD_S = 1.2;
const SCHEDULER_MS = 250;
const START_DELAY_S = 0.1;
const FADE_S = 1.5;
const LOOP_GAIN = 0.3;
const PAD_GAIN = 0.05;
const BASS_GAIN = 0.11;
const PLUCK_GAIN = 0.045;
const PAD_LOWPASS_HZ = 1100;
const PAD_ATTACK_S = 0.5;
const DETUNE_CENTS = 7;
const PLUCK_CHANCE = 0.42;
const EIGHTHS_PER_BAR = 8;

/** Fmaj7 → Em7 → Dm7 → Cmaj7 (Hz). */
const CHORDS: number[][] = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 174.61, 220.0, 261.63],
  [130.81, 164.81, 196.0, 246.94],
];
const BASS_HZ = [87.31, 82.41, 73.42, 65.41];
/** C major pentatonic, 5th octave. */
const PLUCK_HZ = [523.25, 587.33, 659.25, 783.99, 880.0];

export class LofiLoop {
  private readonly context: AudioContext;
  private readonly output: GainNode;
  private readonly padFilter: BiquadFilterNode;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBarAt = 0;
  private barIndex = 0;

  constructor(context: AudioContext, destination: AudioNode) {
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = 0;
    this.output.connect(destination);
    this.padFilter = context.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = PAD_LOWPASS_HZ;
    this.padFilter.connect(this.output);
  }

  public get isPlaying(): boolean {
    return this.timer !== null;
  }

  public start(): void {
    if (this.timer) return;
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setValueAtTime(this.output.gain.value, now);
    this.output.gain.linearRampToValueAtTime(LOOP_GAIN, now + FADE_S);
    this.nextBarAt = now + START_DELAY_S;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), SCHEDULER_MS);
  }

  public stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setValueAtTime(this.output.gain.value, now);
    this.output.gain.linearRampToValueAtTime(0, now + FADE_S);
  }

  private schedule(): void {
    while (this.nextBarAt < this.context.currentTime + LOOKAHEAD_S) {
      const chord = this.barIndex % CHORDS.length;
      this.playPad(CHORDS[chord], this.nextBarAt);
      this.playBass(BASS_HZ[chord], this.nextBarAt);
      this.playBass(BASS_HZ[chord], this.nextBarAt + BEAT_S * 2);
      this.playMelody(this.nextBarAt);
      this.nextBarAt += BAR_S;
      this.barIndex += 1;
    }
  }

  private playPad(notes: number[], at: number): void {
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(PAD_GAIN, at + PAD_ATTACK_S);
    gain.gain.setTargetAtTime(PAD_GAIN * 0.55, at + PAD_ATTACK_S, BAR_S * 0.4);
    gain.gain.linearRampToValueAtTime(0, at + BAR_S + 0.05);
    gain.connect(this.padFilter);
    notes.forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      oscillator.type = index % 2 === 0 ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index % 2 === 0 ? -DETUNE_CENTS : DETUNE_CENTS;
      oscillator.connect(gain);
      oscillator.start(at);
      oscillator.stop(at + BAR_S + 0.1);
    });
  }

  private playBass(frequency: number, at: number): void {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(BASS_GAIN, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + BEAT_S * 1.8);
    oscillator.connect(gain);
    gain.connect(this.output);
    oscillator.start(at);
    oscillator.stop(at + BEAT_S * 2);
  }

  private playMelody(barAt: number): void {
    const eighth = BEAT_S / 2;
    for (let step = 0; step < EIGHTHS_PER_BAR; step += 1) {
      if (Math.random() > PLUCK_CHANCE) continue;
      // Lazy swing on the off-beats
      const at = barAt + step * eighth + (step % 2 === 1 ? eighth * 0.18 : 0);
      const frequency = PLUCK_HZ[Math.floor(Math.random() * PLUCK_HZ.length)];
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(PLUCK_GAIN, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      oscillator.connect(gain);
      gain.connect(this.padFilter);
      oscillator.start(at);
      oscillator.stop(at + 1);
    }
  }
}
