// Stereo offline synthesizer for drink-bar gift/donate stingers.
// Deterministic seeded noise, supersaw chord stacks, FM-kissed bells, harmonic sub drops,
// Schroeder stereo hall reverb, soft analog saturation, and two-pass -14 LUFS stereo MP3 export.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const MP3_BITRATE = '192k';
const TWO_PI = Math.PI * 2;
const TARGET_LUFS = -14;

/** Expanded note frequency table (Hz). */
const N = {
  C2: 65.41, F2: 87.31, G2: 98.0, A2: 110.0,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.0, Bb5: 932.33, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, F6: 1396.91, Fs6: 1479.98, G6: 1567.98, A6: 1760.0, B6: 1975.53,
  C7: 2093.0, D7: 2349.32, E7: 2637.02, G7: 3135.96,
};

const SUPERSAW_DETUNE_CENTS = [-14, -7, 0, 7, 14];
const SUPERSAW_PANS = [-0.75, -0.35, 0, 0.35, 0.75];
const SUPERSAW_GAINS = [0.55, 0.75, 1.0, 0.75, 0.55];
const COMB_DELAYS_L = [1557, 1617, 1491, 1422];
const COMB_DELAYS_R = [1580, 1640, 1514, 1445];
const ALLPASS_DELAYS_L = [225, 556];
const ALLPASS_DELAYS_R = [248, 579];

function createNoise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

function createStereoTrack(durationSec) {
  const len = Math.ceil(durationSec * SAMPLE_RATE);
  return { left: new Float32Array(len), right: new Float32Array(len) };
}

function panGains(pan) {
  const clamped = Math.max(-1, Math.min(1, pan));
  const theta = ((clamped + 1) * Math.PI) / 4;
  return { l: Math.cos(theta), r: Math.sin(theta) };
}

function env(t, attack, decay) {
  if (t < 0) return 0;
  if (t < attack) return t / attack;
  return Math.exp(-(t - attack) / decay);
}

/** Crystalline stereo bell/celesta with gentle detuned chorus & glassy overtones. */
function stereoBell(track, start, freq, gain, decay = 0.9, pan = 0, brightness = 1) {
  const startIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const len = Math.min(track.left.length, Math.ceil((start + decay * 5.5) * SAMPLE_RATE));
  const g = panGains(pan);
  const partials = [
    [1.0, 1.0, 1.0],
    [1.003, 0.35, 1.0],
    [2.001, 0.42 * brightness, 0.65],
    [3.004, 0.24 * brightness, 0.45],
    [4.18, 0.12 * brightness, 0.28],
  ];
  for (let i = startIdx; i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const attack = Math.min(1, t / 0.0035);
    let v = 0;
    for (const [ratio, amp, dScale] of partials) {
      v += Math.sin(TWO_PI * freq * ratio * t) * amp * Math.exp(-t / (decay * dScale));
    }
    const sample = v * gain * attack;
    track.left[i] += sample * g.l;
    track.right[i] += sample * g.r;
  }
}

/** Lush 5-voice stereo detuned supersaw chord with resonant low-pass envelope sweep. */
function stereoSupersawChord(track, start, freqs, gain, holdSec, releaseSec, filterStartHz = 450, filterPeakHz = 5200, filterEndHz = 1200) {
  const startIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const totalSec = holdSec + releaseSec;
  const len = Math.min(track.left.length, Math.ceil((start + totalSec) * SAMPLE_RATE));
  const voiceCount = freqs.length * SUPERSAW_DETUNE_CENTS.length;
  const norm = gain / Math.max(1, Math.sqrt(voiceCount * 0.45));
  const phases = new Float64Array(voiceCount);
  const voiceFreqs = new Float64Array(voiceCount);
  const voiceL = new Float64Array(voiceCount);
  const voiceR = new Float64Array(voiceCount);
  let idx = 0;
  for (const f of freqs) {
    for (let v = 0; v < SUPERSAW_DETUNE_CENTS.length; v += 1) {
      voiceFreqs[idx] = f * Math.pow(2, SUPERSAW_DETUNE_CENTS[v] / 1200);
      const pg = panGains(SUPERSAW_PANS[v]);
      voiceL[idx] = pg.l * SUPERSAW_GAINS[v];
      voiceR[idx] = pg.r * SUPERSAW_GAINS[v];
      phases[idx] = ((idx * 0.37) % 1);
      idx += 1;
    }
  }
  let lpL1 = 0, lpL2 = 0, lpR1 = 0, lpR2 = 0;
  for (let i = startIdx; i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const attack = Math.min(1, t / 0.018);
    const release = t > holdSec ? Math.max(0, Math.pow(1 - (t - holdSec) / releaseSec, 1.5)) : 1;
    const envVal = attack * release;
    const filterU = Math.min(1, t / 0.08);
    const decayU = t > 0.08 ? Math.min(1, (t - 0.08) / Math.max(0.15, totalSec * 0.7)) : 0;
    const cutoff = t < 0.08
      ? filterStartHz + (filterPeakHz - filterStartHz) * filterU
      : filterPeakHz + (filterEndHz - filterPeakHz) * Math.sqrt(decayU);
    const alpha = 1 - Math.exp((-TWO_PI * Math.min(14000, cutoff)) / SAMPLE_RATE);

    let sumL = 0;
    let sumR = 0;
    for (let v = 0; v < voiceCount; v += 1) {
      const p = phases[v];
      const saw = p * 2 - 1;
      sumL += saw * voiceL[v];
      sumR += saw * voiceR[v];
      let nextP = p + voiceFreqs[v] / SAMPLE_RATE;
      if (nextP >= 1) nextP -= 1;
      phases[v] = nextP;
    }
    lpL1 += (sumL - lpL1) * alpha;
    lpL2 += (lpL1 - lpL2) * alpha;
    lpR1 += (sumR - lpR1) * alpha;
    lpR2 += (lpR1 - lpR2) * alpha;
    track.left[i] += lpL2 * norm * envVal;
    track.right[i] += lpR2 * norm * envVal;
  }
}

/** Rich dual-detuned brass/horn voice with bright attack bite and subtle vibrato. */
function stereoBrass(track, start, freq, gain, holdSec, releaseSec = 0.35, pan = 0) {
  const startIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const len = Math.min(track.left.length, Math.ceil((start + holdSec + releaseSec) * SAMPLE_RATE));
  const g = panGains(pan);
  const detunes = [-5, 5];
  for (let i = startIdx; i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const vib = 1 + Math.sin(TWO_PI * 5.2 * t) * 0.004 * Math.min(1, t / 0.25);
    const brightEnv = Math.exp(-t / 0.14);
    let v = 0;
    for (const cents of detunes) {
      const f = freq * Math.pow(2, cents / 1200) * vib;
      for (let h = 1; h <= 8; h += 1) {
        const weight = h <= 3 ? 1 : (0.45 + 0.55 * brightEnv);
        v += (Math.sin(TWO_PI * f * h * t) / h) * weight;
      }
    }
    const attack = Math.min(1, t / 0.022);
    const release = t > holdSec ? Math.max(0, 1 - (t - holdSec) / releaseSec) : 1;
    const sample = v * 0.5 * gain * attack * release;
    track.left[i] += sample * g.l;
    track.right[i] += sample * g.r;
  }
}

/** Punchy harmonic sub-bass drop audible on both headphones and small phone speakers. */
function stereoSubImpact(track, start, gain, decay = 0.55, fromHz = 135, toHz = 38) {
  const startIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const len = Math.min(track.left.length, Math.ceil((start + decay * 5.5) * SAMPLE_RATE));
  let phase = 0;
  for (let i = startIdx; i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const f = toHz + (fromHz - toHz) * Math.exp(-t / 0.055);
    phase += (TWO_PI * f) / SAMPLE_RATE;
    const sub = Math.sin(phase);
    const punch = Math.sin(phase * 2) * 0.34 * Math.exp(-t / 0.11);
    const click = Math.sin(TWO_PI * 1900 * t) * 0.18 * Math.exp(-t / 0.008);
    const saturated = Math.tanh((sub + punch + click) * 1.45) * 0.85;
    const sample = saturated * gain * env(t, 0.002, decay);
    track.left[i] += sample;
    track.right[i] += sample;
  }
}

/** Wide multi-tap festival clap / snare burst. */
function stereoClap(track, start, gain, seed, spread = 0.65) {
  const noise = createNoise(seed);
  const taps = [0, 0.009, 0.017, 0.025];
  taps.forEach((offset, idx) => {
    const tapStart = start + offset;
    const isMain = idx === taps.length - 1;
    const decay = isMain ? 0.11 : 0.016;
    const tapGain = isMain ? gain : gain * 0.55;
    const pan = (idx % 2 === 0 ? -1 : 1) * spread * (isMain ? 0.25 : 1);
    const g = panGains(pan);
    const startIdx = Math.max(0, Math.floor(tapStart * SAMPLE_RATE));
    const len = Math.min(track.left.length, Math.ceil((tapStart + decay * 5.5) * SAMPLE_RATE));
    let prev = 0;
    let lp = 0;
    for (let i = startIdx; i < len; i += 1) {
      const t = i / SAMPLE_RATE - tapStart;
      const x = noise();
      const hp = x - prev * 0.72;
      prev = x;
      lp += (hp - lp) * 0.45;
      const sample = lp * tapGain * env(t, 0.001, decay);
      track.left[i] += sample * g.l;
      track.right[i] += sample * g.r;
    }
  });
}

/** Silky stereo high-passed cymbal crash / splash. */
function stereoCymbal(track, start, gain, decay, seed) {
  const noiseL = createNoise(seed);
  const noiseR = createNoise(seed + 101);
  const startIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const len = Math.min(track.left.length, Math.ceil((start + decay * 5.5) * SAMPLE_RATE));
  let prevL = 0;
  let prevR = 0;
  for (let i = startIdx; i < len; i += 1) {
    const t = i / SAMPLE_RATE - start;
    const e = env(t, 0.004, decay);
    const xl = noiseL();
    const xr = noiseR();
    const hpl = xl - prevL * 0.91;
    const hpr = xr - prevR * 0.91;
    prevL = xl;
    prevR = xr;
    track.left[i] += hpl * gain * e;
    track.right[i] += hpr * gain * e;
  }
}

/** Dual-layer riser: stereo filtered noise + pitch-sweeping harmonic swell. */
function stereoRiser(track, start, end, gain, seed, fromHz = 180, toHz = 1180) {
  const noiseL = createNoise(seed);
  const noiseR = createNoise(seed + 77);
  const startIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const endIdx = Math.min(track.left.length, Math.floor(end * SAMPLE_RATE));
  const span = Math.max(0.05, end - start);
  let lpL = 0, lpR = 0;
  let p1 = 0, p2 = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    const u = (i / SAMPLE_RATE - start) / span;
    const uSq = u * u;
    const cutoff = 280 + 11500 * uSq;
    const k = 1 - Math.exp((-TWO_PI * cutoff) / SAMPLE_RATE);
    lpL += (noiseL() - lpL) * k;
    lpR += (noiseR() - lpR) * k;

    const pitch = fromHz * Math.pow(toHz / fromHz, u);
    p1 += (TWO_PI * pitch) / SAMPLE_RATE;
    p2 += (TWO_PI * pitch * 1.503) / SAMPLE_RATE;
    const tone = (Math.sin(p1) + Math.sin(p2) * 0.45) * 0.3;

    const envVal = uSq * Math.min(1, (1 - u) * 24 + 0.25);
    track.left[i] += (lpL * 0.72 + tone) * gain * envVal;
    track.right[i] += (lpR * 0.72 + tone * 0.96) * gain * envVal;
  }
}

/** Alternating stereo timpani roll accelerating into `end`. */
function stereoTimpaniRoll(track, start, end, gain, freq = 98) {
  let t = start;
  let idx = 0;
  while (t < end) {
    const u = (t - start) / Math.max(0.05, end - start);
    const step = 0.082 - u * 0.04;
    const pan = idx % 2 === 0 ? -0.45 : 0.45;
    const g = panGains(pan);
    const hitGain = gain * (0.28 + 0.72 * u * u);
    const startIdx = Math.max(0, Math.floor(t * SAMPLE_RATE));
    const len = Math.min(track.left.length, Math.ceil((t + 0.25) * SAMPLE_RATE));
    let phase = 0;
    for (let i = startIdx; i < len; i += 1) {
      const dt = i / SAMPLE_RATE - t;
      const f = freq + freq * 0.35 * Math.exp(-dt / 0.03);
      phase += (TWO_PI * f) / SAMPLE_RATE;
      const s = Math.sin(phase) * hitGain * env(dt, 0.002, 0.11);
      track.left[i] += s * g.l;
      track.right[i] += s * g.r;
    }
    t += Math.max(0.034, step);
    idx += 1;
  }
}

/** Ping-pong panning harp/celesta sparkle run. */
function stereoShimmer(track, start, notes, step, gain, decay = 0.65, width = 0.8) {
  notes.forEach((f, idx) => {
    const ratio = notes.length > 1 ? idx / (notes.length - 1) : 0.5;
    const pan = (ratio * 2 - 1) * width;
    stereoBell(track, start + idx * step, f, gain, decay, pan, 1.15);
  });
}

function applyCombBank(input, delays, feedback, damp) {
  const out = new Float32Array(input.length);
  for (const delay of delays) {
    const buf = new Float32Array(delay);
    let idx = 0;
    let store = 0;
    for (let i = 0; i < input.length; i += 1) {
      const y = buf[idx];
      store = y * (1 - damp) + store * damp;
      buf[idx] = input[i] + store * feedback;
      out[i] += y;
      idx += 1;
      if (idx >= delay) idx = 0;
    }
  }
  const scale = 1 / delays.length;
  for (let i = 0; i < out.length; i += 1) out[i] *= scale;
  return out;
}

function applyAllpassChain(input, delays, feedback) {
  let cur = input;
  for (const delay of delays) {
    const next = new Float32Array(cur.length);
    const buf = new Float32Array(delay);
    let idx = 0;
    for (let i = 0; i < cur.length; i += 1) {
      const buffered = buf[idx];
      const y = -cur[i] + buffered;
      buf[idx] = cur[i] + buffered * feedback;
      next[i] = y;
      idx += 1;
      if (idx >= delay) idx = 0;
    }
    cur = next;
  }
  return cur;
}

/** Lush Schroeder/Freeverb-inspired stereo hall reverb for instant sparkle & space. */
function applyStereoHallReverb(track, wetMix = 0.28, feedback = 0.78, damp = 0.34) {
  const wetL = applyAllpassChain(applyCombBank(track.left, COMB_DELAYS_L, feedback, damp), ALLPASS_DELAYS_L, 0.5);
  const wetR = applyAllpassChain(applyCombBank(track.right, COMB_DELAYS_R, feedback, damp), ALLPASS_DELAYS_R, 0.5);
  const dry = 1 - wetMix * 0.35;
  for (let i = 0; i < track.left.length; i += 1) {
    track.left[i] = track.left[i] * dry + wetL[i] * wetMix;
    track.right[i] = track.right[i] * dry + wetR[i] * wetMix;
  }
}

/** Gentle analog glue saturation + clean fade-out so stingers never clip or click. */
function finalizeStereoTrack(track, fadeSec = 0.28) {
  const len = track.left.length;
  for (let i = 0; i < len; i += 1) {
    track.left[i] = Math.tanh(track.left[i] * 1.15);
    track.right[i] = Math.tanh(track.right[i] * 1.15);
  }
  const fadeLen = Math.min(len, Math.floor(fadeSec * SAMPLE_RATE));
  for (let i = 0; i < fadeLen; i += 1) {
    const k = i / fadeLen;
    track.left[len - 1 - i] *= k;
    track.right[len - 1 - i] *= k;
  }
}

function writeStereoWav(filePath, track) {
  const len = track.left.length;
  let peak = 0;
  for (let i = 0; i < len; i += 1) {
    const p = Math.max(Math.abs(track.left[i]), Math.abs(track.right[i]));
    if (p > peak) peak = p;
  }
  const scale = peak > 0 ? 0.92 / peak : 1;
  const data = Buffer.alloc(len * 4);
  for (let i = 0; i < len; i += 1) {
    const l = Math.max(-1, Math.min(1, track.left[i] * scale));
    const r = Math.max(-1, Math.min(1, track.right[i] * scale));
    data.writeInt16LE(Math.round(l * 32767), i * 4);
    data.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(filePath, Buffer.concat([header, data]));
}

function measureLoudnormArgs(wavPath) {
  const base = `I=${TARGET_LUFS}:TP=-1.2:LRA=18`;
  const result = spawnSync('ffmpeg', ['-hide_banner', '-i', wavPath, '-af', `loudnorm=${base}:print_format=json`, '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  const jsonStart = result.stderr.lastIndexOf('{');
  const jsonEnd = result.stderr.indexOf('}', jsonStart);
  const json = JSON.parse(result.stderr.slice(jsonStart, jsonEnd + 1));
  return `${base}:measured_I=${json.input_i}:measured_TP=${json.input_tp}:measured_LRA=${json.input_lra}:measured_thresh=${json.input_thresh}:offset=${json.target_offset}:linear=true`;
}

function exportStereoMp3(track, outputDir, fileName, workDir) {
  const wavPath = path.join(workDir, `${fileName}.wav`);
  writeStereoWav(wavPath, track);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', wavPath,
    '-af', `loudnorm=${measureLoudnormArgs(wavPath)}`,
    '-ar', String(SAMPLE_RATE), '-ac', '2', '-b:a', MP3_BITRATE, path.join(outputDir, fileName),
  ]);
}

/** Measures the first strong RMS-weighted onset (ms) to confirm hit timing without needing librosa. */
function measureHitMs(track) {
  const win = 512;
  const frameCount = Math.floor(track.left.length / win);
  const rms = new Float32Array(frameCount);
  let maxRms = 0;
  for (let f = 0; f < frameCount; f += 1) {
    let sum = 0;
    const base = f * win;
    for (let i = 0; i < win; i += 1) {
      const m = 0.5 * (track.left[base + i] + track.right[base + i]);
      sum += m * m;
    }
    rms[f] = Math.sqrt(sum / win);
    if (rms[f] > maxRms) maxRms = rms[f];
  }
  const threshold = maxRms * 0.62;
  for (let f = 1; f < frameCount; f += 1) {
    if (rms[f] >= threshold && rms[f] - rms[f - 1] > maxRms * 0.14) {
      return Math.round((f * win * 1000) / SAMPLE_RATE);
    }
  }
  let peakIdx = 0;
  for (let f = 1; f < frameCount; f += 1) {
    if (rms[f] > rms[peakIdx]) peakIdx = f;
  }
  return Math.round((peakIdx * win * 1000) / SAMPLE_RATE);
}

export const DRINK_BAR_AUDIO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../shared/audio');

export {
  N, createStereoTrack, stereoBell, stereoSupersawChord, stereoBrass, stereoSubImpact,
  stereoClap, stereoCymbal, stereoRiser, stereoTimpaniRoll, stereoShimmer,
  applyStereoHallReverb, finalizeStereoTrack, exportStereoMp3, measureHitMs,
};
