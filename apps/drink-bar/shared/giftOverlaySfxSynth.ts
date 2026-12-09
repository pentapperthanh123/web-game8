/** Light synthesized sounds of the gift overlay: card pop, rising combo "ting", confetti crackle at combo x10. */
export type GiftOverlaySfxKind = 'card_pop' | 'combo_ting' | 'combo_confetti';

/** Same sound never restarts faster than this (spam guard on top of the overlay's per-second budget). */
export const GIFT_OVERLAY_SFX_MIN_INTERVAL_MS: Readonly<Record<GiftOverlaySfxKind, number>> = {
  card_pop: 110,
  combo_ting: 70,
  combo_confetti: 900,
};

const TING = { BASE_HZ: 1318.5, OVERTONE_RATIO: 2.01, PEAK: 0.16, OVERTONE_PEAK: 0.05, DECAY_SEC: 0.38 } as const;
const POP = { FROM_HZ: 520, TO_HZ: 1040, SWEEP_SEC: 0.06, PEAK: 0.2, DECAY_SEC: 0.11 } as const;
const CONFETTI = {
  THUMP_PEAK: 0.22,
  THUMP_SEC: 0.09,
  THUMP_CUTOFF_HZ: 900,
  CRACKLE_GRAINS: 11,
  CRACKLE_SPAN_SEC: 0.62,
  CRACKLE_GRAIN_SEC: 0.018,
  CRACKLE_PEAK: 0.13,
  CRACKLE_BAND_HZ: 4600,
  WHISTLE_FROM_HZ: 880,
  WHISTLE_TO_HZ: 1960,
  WHISTLE_SEC: 0.24,
  WHISTLE_PEAK: 0.05,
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
  type: OscillatorType = 'sine'
): void {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, t);
  if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(toHz, t + sweepSec);
  gain.gain.setValueAtTime(SILENT_GAIN, t);
  gain.gain.linearRampToValueAtTime(peak, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, t + decaySec);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(t);
  osc.stop(t + decaySec + 0.02);
}

function playTing(ctx: AudioContext, dest: AudioNode, volume: number, pitchScale: number): void {
  const hz = TING.BASE_HZ * pitchScale;
  playSineBlip(ctx, dest, hz, hz, 0, TING.PEAK * volume, TING.DECAY_SEC);
  const overtone = hz * TING.OVERTONE_RATIO;
  playSineBlip(ctx, dest, overtone, overtone, 0, TING.OVERTONE_PEAK * volume, TING.DECAY_SEC * 0.6, 'triangle');
}

function playPop(ctx: AudioContext, dest: AudioNode, volume: number, pitchScale: number): void {
  playSineBlip(ctx, dest, POP.FROM_HZ * pitchScale, POP.TO_HZ * pitchScale, POP.SWEEP_SEC, POP.PEAK * volume, POP.DECAY_SEC);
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

  // Little rising whistle
  playSineBlip(
    ctx,
    dest,
    CONFETTI.WHISTLE_FROM_HZ,
    CONFETTI.WHISTLE_TO_HZ,
    CONFETTI.WHISTLE_SEC,
    CONFETTI.WHISTLE_PEAK * volume,
    CONFETTI.WHISTLE_SEC + 0.08
  );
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
