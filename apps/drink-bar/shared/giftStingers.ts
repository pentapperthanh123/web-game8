import { FROG_MASCOT, GIFT_REWARD_LADDER, type GiftRewardRung } from './config';
import { DANCE_CATALOG_MAP } from './danceCatalog';
import type { DanceStyle, GiftSpectacleKind, GiftStingerId } from './types';

/** One audio sting of the gift reward ladder. */
export interface GiftStingerSpec {
  /** Bundled mp3 (rendered by scripts/render-stingers.mjs). Missing file = synth fanfare. */
  file: string;
  /** File length; the show's announcement waits for it. */
  durationMs: number;
  /** The impact moment: the show banner pops here. */
  hitMs: number;
  /** Ladder rank of the sting: a sting never interrupts one of a higher rank. */
  rank: number;
  gain: number;
}

function resolveBundledAudio(resolveUrl: () => string, publicFallback: string): string {
  try {
    return resolveUrl() || publicFallback;
  } catch {
    return publicFallback;
  }
}

/** `durationMs` / `hitMs` measured with `scripts/analyze-audio.py --stingers`; re-measure after re-rendering. */
export const GIFT_STINGERS: Readonly<Record<GiftStingerId, GiftStingerSpec>> = {
  sparkle: {
    file: resolveBundledAudio(() => new URL('./audio/stinger-sparkle.mp3', import.meta.url).href, '/audio/stinger-sparkle.mp3'),
    durationMs: 1962,
    hitMs: 186,
    rank: 4,
    gain: 0.9,
  },
  golden: {
    file: resolveBundledAudio(() => new URL('./audio/stinger-golden.mp3', import.meta.url).href, '/audio/stinger-golden.mp3'),
    durationMs: 3000,
    hitMs: 46,
    rank: 5,
    gain: 1,
  },
  party: {
    file: resolveBundledAudio(() => new URL('./audio/stinger-party.mp3', import.meta.url).href, '/audio/stinger-party.mp3'),
    durationMs: 4015,
    hitMs: 58,
    rank: 6,
    gain: 1,
  },
  crown: {
    file: resolveBundledAudio(() => new URL('./audio/stinger-crown.mp3', import.meta.url).href, '/audio/stinger-crown.mp3'),
    durationMs: 4731,
    hitMs: 720,
    rank: 7,
    gain: 1,
  },
  galaxy: {
    file: resolveBundledAudio(() => new URL('./audio/stinger-galaxy.mp3', import.meta.url).href, '/audio/stinger-galaxy.mp3'),
    durationMs: 7123,
    hitMs: 46,
    rank: 8,
    gain: 1,
  },
  legend: {
    file: resolveBundledAudio(() => new URL('./audio/stinger-legend.mp3', import.meta.url).href, '/audio/stinger-legend.mp3'),
    durationMs: 8332,
    hitMs: 186,
    rank: 9,
    gain: 1,
  },
};

export const GIFT_STINGER_IDS = Object.keys(GIFT_STINGERS) as GiftStingerId[];

/** Highest reward rung reached by `coins` (rank 1 for any gift). */
export function resolveGiftRewardRung(coins: number): GiftRewardRung {
  let rung = GIFT_REWARD_LADDER[0];
  for (const candidate of GIFT_REWARD_LADDER) {
    if (coins >= candidate.minCoins) rung = candidate;
  }
  return rung;
}

/**
 * Frog gift cheer length: the rung's beats at the tempo of the dance music playing now (`activeDanceStyle`),
 * or FROG_MASCOT.CHEER.REFERENCE_BPM when no dance plays.
 */
export function resolveGiftCheerDurationMs(coins: number, activeDanceStyle: DanceStyle | null): number {
  const bpm = activeDanceStyle ? DANCE_CATALOG_MAP[activeDanceStyle].bpm : FROG_MASCOT.CHEER.REFERENCE_BPM;
  return Math.round((resolveGiftRewardRung(coins).cheerBeats * 60_000) / bpm);
}

/** Delay from a show's start to its sting's hit: the banner pops and the light comes in on the impact. */
export function resolveSpectacleHitMs(kind: GiftSpectacleKind): number {
  const rung = GIFT_REWARD_LADDER.find((candidate) => candidate.spectacle?.kind === kind);
  return rung?.stingerId ? GIFT_STINGERS[rung.stingerId].hitMs : 0;
}
