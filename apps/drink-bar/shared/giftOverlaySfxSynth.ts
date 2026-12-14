/** Light synthesized sounds of the gift overlay: card pop, rising combo "ting", confetti crackle at combo x10. */
export type GiftOverlaySfxKind = 'card_pop' | 'combo_ting' | 'combo_confetti';

/** Same sound never restarts faster than this (spam guard on top of the overlay's per-second budget). */
export const GIFT_OVERLAY_SFX_MIN_INTERVAL_MS: Readonly<Record<GiftOverlaySfxKind, number>> = {
  card_pop: 110,
  combo_ting: 70,
  combo_confetti: 900,
};

const TING = {
  BASE_HZ: 1318.5,
  OCTAVE_RATIO: 2.002,
  SHIMMER_RATIO: 3.01,
  PEAK: 0.19,
  OCTAVE_PEAK: 0.08,
  SHIMMER_PEAK: 0.045,
  ECHO_DELAY_SEC: 0.078,
  ECHO_GAIN: 0.38,
  DECAY_SEC: 0.46,
} as const;
const POP = {
  FROM_HZ: 480,
  TO_HZ: 1120,
  SWEEP_SEC: 0.055,
  PEAK: 0.24,
  DECAY_SEC: 0.12,
  SPARKLE_HZ: 1567.98,
  SPARKLE_PEAK: 0.075,
  SPARKLE_DECAY_SEC: 0.22,
} as const;
const CONFETTI = {
  THUMP_PEAK: 0.32,
  THUMP_SEC: 0.14,
  THUMP_CUTOFF_HZ: 760,
  CRACKLE_GRAINS: 15,
  CRACKLE_SPAN_SEC: 0.72,
  CRACKLE_GRAIN_SEC: 0.02,
  CRACKLE_PEAK: 0.15,
  CRACKLE_BAND_HZ: 5000,
  CHORD_NOTES: [1046.5, 1318.51, 1567.98, 1975.53, 2093.0] as const,
  CHORD_STEP_SEC: 0.04,
  CHORD_PEAK: 0.11,
  CHORD_DECAY_SEC: 0.48,
  WHISTLE_FROM_HZ: 920,
  WHISTLE_TO_HZ: 2240,
  WHISTLE_SEC: 0.26,
  WHISTLE_PEAK: 0.06,
} as const;
const SILENT_GAIN = 0.0001;
const NOISE_BUFFER_SEC = 0.8;

const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = noiseBufferCache.get(ctx);
  if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * NOISE_BUFFER_SEC);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

function playSineBlip(
  ctx: AudioContext,
  dest: AudioNode,
  fromHz: number,
  toHz: number,
  sweepSec: number,
  peak: number,
  decaySec: number,
  type: OscillatorType = 'sine',
  delaySec = 0
): void {
  const t = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, t);
  if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(toHz, t + sweepSec);
  gain.gain.setValueAtTime(SILENT_GAIN, t);
  gain.gain.linearRampToValueAtTime(peak, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, t + decaySec);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(t);
  osc.stop(t + decaySec + 0.02);
}

function playTing(ctx: AudioContext, dest: AudioNode, volume: number, pitchScale: number): void {
  const hz = TING.BASE_HZ * pitchScale;
  playSineBlip(ctx, dest, hz, hz, 0, TING.PEAK * volume, TING.DECAY_SEC);
  playSineBlip(ctx, dest, hz * TING.OCTAVE_RATIO, hz * TING.OCTAVE_RATIO, 0, TING.OCTAVE_PEAK * volume, TING.DECAY_SEC * 0.65, 'triangle');
  playSineBlip(ctx, dest, hz * TING.SHIMMER_RATIO, hz * TING.SHIMMER_RATIO, 0, TING.SHIMMER_PEAK * volume, TING.DECAY_SEC * 0.38, 'sine');
  // Subtle coin-sparkle echo tail for a richer jackpot feel
  playSineBlip(ctx, dest, hz * TING.OCTAVE_RATIO, hz * TING.OCTAVE_RATIO, 0, TING.OCTAVE_PEAK * TING.ECHO_GAIN * volume, TING.DECAY_SEC * 0.72, 'sine', TING.ECHO_DELAY_SEC);
}

function playPop(ctx: AudioContext, dest: AudioNode, volume: number, pitchScale: number): void {
  playSineBlip(ctx, dest, POP.FROM_HZ * pitchScale, POP.TO_HZ * pitchScale, POP.SWEEP_SEC, POP.PEAK * volume, POP.DECAY_SEC, 'triangle');
  const chimeHz = POP.SPARKLE_HZ * pitchScale;
  playSineBlip(ctx, dest, chimeHz, chimeHz, 0, POP.SPARKLE_PEAK * volume, POP.SPARKLE_DECAY_SEC, 'sine', 0.02);
}

function playConfetti(ctx: AudioContext, dest: AudioNode, volume: number): void {
  const t = ctx.currentTime;
  const noise = getNoiseBuffer(ctx);

  // Party-popper thump
  const thump = ctx.createBufferSource();
  thump.buffer = noise;
  const thumpFilter = ctx.createBiquadFilter();
  thumpFilter.type = 'lowpass';
  thumpFilter.frequency.value = CONFETTI.THUMP_CUTOFF_HZ;
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(CONFETTI.THUMP_PEAK * volume, t);
  thumpGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, t + CONFETTI.THUMP_SEC);
  thump.connect(thumpFilter);
  thumpFilter.connect(thumpGain);
  thumpGain.connect(dest);
  thump.start(t);
  thump.stop(t + CONFETTI.THUMP_SEC + 0.02);

  // Paper crackle: one noise source gated into short random grains
  const crackle = ctx.createBufferSource();
  crackle.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = CONFETTI.CRACKLE_BAND_HZ;
  band.Q.value = 1.4;
  const gate = ctx.createGain();
  gate.gain.setValueAtTime(0, t);
  for (let i = 0; i < CONFETTI.CRACKLE_GRAINS; i += 1) {
    const at = t + 0.05 + Math.random() * CONFETTI.CRACKLE_SPAN_SEC;
    const peak = CONFETTI.CRACKLE_PEAK * volume * (0.45 + Math.random() * 0.55);
    gate.gain.setValueAtTime(peak, at);
    gate.gain.setValueAtTime(0, at + CONFETTI.CRACKLE_GRAIN_SEC);
  }
  crackle.connect(band);
  band.connect(gate);
  gate.connect(dest);
  crackle.start(t);
  crackle.stop(t + CONFETTI.CRACKLE_SPAN_SEC + 0.12);

  // Little rising whistle + sparkling major-9 celebratory bell flourish
  playSineBlip(
    ctx,
    dest,
    CONFETTI.WHISTLE_FROM_HZ,
    CONFETTI.WHISTLE_TO_HZ,
    CONFETTI.WHISTLE_SEC,
    CONFETTI.WHISTLE_PEAK * volume,
    CONFETTI.WHISTLE_SEC + 0.1
  );
  CONFETTI.CHORD_NOTES.forEach((hz, idx) => {
    const delay = 0.02 + idx * CONFETTI.CHORD_STEP_SEC;
    playSineBlip(ctx, dest, hz, hz, 0, CONFETTI.CHORD_PEAK * volume, CONFETTI.CHORD_DECAY_SEC, 'sine', delay);
    playSineBlip(ctx, dest, hz * 2.002, hz * 2.002, 0, CONFETTI.CHORD_PEAK * 0.35 * volume, CONFETTI.CHORD_DECAY_SEC * 0.55, 'triangle', delay);
  });
}

export function playGiftOverlaySfx(
  ctx: AudioContext,
  dest: AudioNode,
  kind: GiftOverlaySfxKind,
  volume: number,
  pitchScale: number
): void {
  switch (kind) {
    case 'card_pop':
      playPop(ctx, dest, volume, pitchScale);
      return;
    case 'combo_ting':
      playTing(ctx, dest, volume, pitchScale);
      return;
    case 'combo_confetti':
      playConfetti(ctx, dest, volume);
      return;
  }
}
