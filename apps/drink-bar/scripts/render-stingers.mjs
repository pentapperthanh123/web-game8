// Renders the 6 gift reward stings (GIFT_REWARD_LADDER R4..R9) into lush stereo shared/audio/stinger-<id>.mp3.
// Usage: node apps/drink-bar/scripts/render-stingers.mjs   (needs ffmpeg on PATH)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DRINK_BAR_AUDIO_DIR, N, applyStereoHallReverb, createStereoTrack, exportStereoMp3, finalizeStereoTrack,
  measureHitMs, stereoBell, stereoBrass, stereoClap, stereoCymbal, stereoRiser, stereoShimmer,
  stereoSubImpact, stereoSupersawChord, stereoTimpaniRoll,
} from './stingerStereoSynth.mjs';

const STINGERS = {
  // R4 Sparkle (2.0s, hit 0.28s): quick crystalline coin run -> bright crystal chord pop -> shimmering cascade
  sparkle: {
    durationSec: 2.0,
    hitSec: 0.28,
    reverb: [0.28, 0.72, 0.3],
    render(track, hit) {
      stereoShimmer(track, 0.0, [N.C6, N.E6, N.G6, N.B6], 0.058, 0.22, 0.32, 0.65);
      stereoSubImpact(track, hit, 0.42, 0.24, 150, 58);
      stereoClap(track, hit, 0.16, 11, 0.55);
      stereoSupersawChord(track, hit, [N.C5, N.E5, N.G5, N.B5], 0.22, 0.25, 0.85, 900, 6500, 1800);
      stereoBell(track, hit, N.C7, 0.34, 0.9, -0.15, 1.3);
      stereoBell(track, hit, N.G6, 0.22, 0.95, 0.2, 1.1);
      stereoShimmer(track, hit + 0.16, [N.E6, N.G6, N.B6, N.C7, N.E7], 0.085, 0.12, 0.52, 0.8);
    },
  },
  // R5 Golden (3.0s, hit 0.80s): warm harmonic sweep -> brief breath -> golden Cmaj9 bloom + celesta echo
  golden: {
    durationSec: 3.0,
    hitSec: 0.8,
    reverb: [0.32, 0.78, 0.32],
    render(track, hit) {
      stereoRiser(track, 0.0, hit - 0.04, 0.32, 21, 220, 1046.5);
      stereoShimmer(track, 0.18, [N.G5, N.A5, N.B5, N.D6, N.E6], 0.11, 0.1, 0.38, 0.7);
      stereoSubImpact(track, hit, 0.68, 0.48, 130, 44);
      stereoCymbal(track, hit, 0.22, 0.85, 22);
      stereoClap(track, hit, 0.22, 23, 0.6);
      stereoSupersawChord(track, hit, [N.C4, N.E4, N.G4, N.B4, N.D5], 0.34, 0.75, 1.25, 500, 5800, 1500);
      stereoBell(track, hit, N.E6, 0.25, 1.15, -0.35, 1.25);
      stereoBell(track, hit + 0.1, N.G6, 0.22, 1.1, 0.35, 1.25);
      stereoBell(track, hit + 0.22, N.B6, 0.18, 1.05, -0.2, 1.25);
      stereoShimmer(track, hit + 0.42, [N.D7, N.B6, N.G6, N.E6], 0.1, 0.1, 0.6, 0.85);
    },
  },
  // R6 Party (4.0s, hit 1.00s): accelerating snare build -> huge 3-stab festival future-bass fanfare (120 BPM)
  party: {
    durationSec: 4.0,
    hitSec: 1.0,
    reverb: [0.3, 0.76, 0.3],
    render(track, hit) {
      stereoRiser(track, 0.0, hit - 0.05, 0.34, 30, 180, 1280);
      for (let i = 0; i < 8; i += 1) {
        const at = 0.42 + i * 0.064;
        stereoClap(track, at, 0.06 + i * 0.025, 31 + i, 0.7);
      }
      const stabs = [
        { offset: 0, chord: [N.C4, N.E4, N.G4, N.B4, N.D5], bass: N.C3, hold: 0.24, rel: 0.2, sub: 0.78 },
        { offset: 0.5, chord: [N.D4, N.G4, N.B4, N.D5, N.G5], bass: N.G3, hold: 0.24, rel: 0.2, sub: 0.58 },
        { offset: 1.0, chord: [N.C4, N.E4, N.G4, N.C5, N.E5], bass: N.C3, hold: 0.85, rel: 1.05, sub: 0.82 },
      ];
      stabs.forEach((s, idx) => {
        const t = hit + s.offset;
        stereoSubImpact(track, t, s.sub, idx === 2 ? 0.62 : 0.28, 140, 42);
        stereoClap(track, t, idx === 0 ? 0.32 : 0.24, 40 + idx, 0.7);
        stereoSupersawChord(track, t, [s.bass, ...s.chord], idx === 2 ? 0.42 : 0.36, s.hold, s.rel, 650, 7200, 1900);
        stereoBrass(track, t, s.chord[s.chord.length - 1], 0.14, s.hold, s.rel * 0.6, idx % 2 === 0 ? -0.3 : 0.3);
      });
      stereoCymbal(track, hit, 0.26, 0.95, 45);
      stereoCymbal(track, hit + 1.0, 0.22, 1.15, 46);
      stereoShimmer(track, hit + 1.08, [N.C6, N.E6, N.G6, N.B6, N.C7, N.E7], 0.08, 0.14, 0.62, 0.88);
    },
  },
  // R7 Crown (5.0s, hit 1.20s): royal timpani roll + brass fanfare + regal final bloom
  crown: {
    durationSec: 5.0,
    hitSec: 1.2,
    reverb: [0.36, 0.82, 0.34],
    render(track, hit) {
      stereoTimpaniRoll(track, 0.0, hit - 0.06, 0.36, 98);
      stereoRiser(track, 0.3, hit - 0.04, 0.28, 51, 160, 987.77);
      stereoSubImpact(track, hit, 0.82, 0.62, 125, 40);
      stereoCymbal(track, hit, 0.28, 1.35, 52);
      stereoSupersawChord(track, hit, [N.C3, N.G3, N.C4, N.E4, N.G4], 0.28, 0.4, 0.6, 550, 5200, 1600);
      stereoBrass(track, hit, N.G4, 0.16, 0.24, 0.14, -0.35);
      stereoBrass(track, hit, N.C5, 0.18, 0.26, 0.15, 0.25);
      stereoBrass(track, hit + 0.35, N.E5, 0.18, 0.16, 0.12, -0.2);
      stereoBrass(track, hit + 0.56, N.G5, 0.2, 0.38, 0.22, 0.2);
      stereoBell(track, hit, N.C6, 0.2, 0.9, -0.45);
      const finalAt = hit + 1.05;
      stereoSubImpact(track, finalAt, 0.78, 0.85, 118, 36);
      stereoCymbal(track, finalAt, 0.24, 1.65, 53);
      stereoClap(track, finalAt, 0.2, 54, 0.5);
      stereoSupersawChord(track, finalAt, [N.C3, N.G3, N.C4, N.E4, N.G4, N.B4, N.D5], 0.38, 1.4, 1.3, 450, 6200, 1400);
      [N.C4, N.G4, N.C5, N.E5, N.G5].forEach((f, idx) => {
        stereoBrass(track, finalAt, f, 0.12, 1.25, 0.9, (idx - 2) * 0.28);
      });
      stereoShimmer(track, finalAt + 0.15, [N.C6, N.E6, N.G6, N.B6, N.C7, N.E7], 0.1, 0.15, 0.82, 0.9);
    },
  },
  // R8 Galaxy (6.0s, hit 1.80s): cosmic ascending harp + soaring sweep -> breath gap -> massive star-night chord + waterfall
  galaxy: {
    durationSec: 6.0,
    hitSec: 1.8,
    reverb: [0.42, 0.85, 0.3],
    render(track, hit) {
      stereoRiser(track, 0.0, hit - 0.08, 0.38, 61, 140, 1567.98);
      stereoShimmer(track, 0.12, [N.C5, N.D5, N.E5, N.G5, N.A5, N.B5, N.C6, N.D6, N.E6, N.G6, N.C7], 0.135, 0.14, 0.65, 0.9);
      stereoSubImpact(track, hit, 0.9, 0.92, 118, 34);
      stereoCymbal(track, hit, 0.28, 1.9, 62);
      stereoSupersawChord(track, hit, [N.C3, N.G3, N.D4, N.E4, N.Fs4, N.B4, N.D5, N.G5], 0.42, 1.9, 2.0, 380, 6800, 1300);
      stereoBrass(track, hit, N.C4, 0.12, 1.4, 1.2, -0.4);
      stereoBrass(track, hit, N.G4, 0.12, 1.4, 1.2, 0.4);
      stereoBrass(track, hit, N.E5, 0.13, 1.35, 1.1, 0);
      stereoBell(track, hit, N.G6, 0.26, 1.5, -0.35, 1.3);
      stereoBell(track, hit + 0.08, N.B6, 0.24, 1.5, 0.35, 1.3);
      stereoShimmer(track, hit + 0.28, [N.E7, N.D7, N.B6, N.G6, N.Fs6, N.E6, N.D6, N.B5, N.G5], 0.12, 0.15, 0.95, 0.95);
    },
  },
  // R9 Legend (8.0s, hit 2.20s): epic timpani + dual riser -> breath -> colossal hit -> heroic brass call -> climactic chord
  legend: {
    durationSec: 8.0,
    hitSec: 2.2,
    reverb: [0.42, 0.86, 0.32],
    render(track, hit) {
      stereoTimpaniRoll(track, 0.0, hit - 0.12, 0.4, 87);
      stereoRiser(track, 0.45, hit - 0.07, 0.38, 71, 130, 1396.91);
      stereoShimmer(track, 0.9, [N.F5, N.A5, N.C6, N.F6, N.A6], 0.21, 0.12, 0.45, 0.85);
      stereoSubImpact(track, hit, 0.95, 0.85, 115, 32);
      stereoCymbal(track, hit, 0.32, 1.5, 72);
      stereoSupersawChord(track, hit, [N.F2, N.C3, N.F3, N.A3, N.C4, N.F4, N.A4], 0.38, 0.65, 0.55, 420, 6200, 1500);
      [N.F3, N.C4, N.F4, N.A4, N.C5].forEach((f, idx) => {
        stereoBrass(track, hit, f, 0.13, 0.48, 0.3, (idx - 2) * 0.28);
      });
      stereoBell(track, hit, N.F6, 0.24, 1.1, 0, 1.3);
      // Heroic triumph motif
      const motif = [
        [N.C5, 0.2], [N.C5, 0.12], [N.F5, 0.34], [N.A5, 0.22], [N.C6, 0.62],
      ];
      let cursor = hit + 0.78;
      motif.forEach(([f, dur], idx) => {
        stereoBrass(track, cursor, f, 0.16, dur * 0.82, 0.12, idx % 2 === 0 ? -0.25 : 0.25);
        stereoBell(track, cursor, f * 2, 0.1, 0.45, idx % 2 === 0 ? 0.3 : -0.3);
        cursor += dur;
      });
      // Massive final chord
      const finalAt = hit + 2.4;
      stereoSubImpact(track, finalAt, 0.95, 1.25, 112, 30);
      stereoCymbal(track, finalAt, 0.3, 2.3, 73);
      stereoClap(track, finalAt, 0.24, 74, 0.7);
      stereoSupersawChord(track, finalAt, [N.F2, N.C3, N.F3, N.A3, N.C4, N.E4, N.G4, N.A4, N.C5, N.F5], 0.48, 1.85, 1.55, 360, 7400, 1250);
      [N.F3, N.C4, N.F4, N.A4, N.C5, N.F5].forEach((f, idx) => {
        stereoBrass(track, finalAt, f, 0.11, 1.65, 1.25, (idx - 2.5) * 0.26);
      });
      stereoShimmer(track, finalAt + 0.2, [N.C7, N.A6, N.F6, N.E6, N.C6, N.A5, N.F5, N.C7], 0.11, 0.16, 1.05, 0.95);
    },
  },
};

const workDir = mkdtempSync(path.join(tmpdir(), 'drink-bar-stingers-'));
try {
  for (const [id, spec] of Object.entries(STINGERS)) {
    const track = createStereoTrack(spec.durationSec);
    spec.render(track, spec.hitSec);
    const [wet, fb, damp] = spec.reverb;
    applyStereoHallReverb(track, wet, fb, damp);
    finalizeStereoTrack(track);
    const measuredHitMs = measureHitMs(track);
    exportStereoMp3(track, DRINK_BAR_AUDIO_DIR, `stinger-${id}.mp3`, workDir);
    console.log(`stinger-${id}.mp3  ${spec.durationSec}s  targetHit=${Math.round(spec.hitSec * 1000)}ms  measuredHit=${measuredHitMs}ms`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
