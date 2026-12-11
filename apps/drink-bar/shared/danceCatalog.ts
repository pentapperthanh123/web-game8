import { GAMEPLAY_LIMITS } from './config';
import type { DanceStyle, GiftTier } from './types';

/**
 * The barista's dance repertoire. Every dance is tied to one cheap real TikTok gift (1, 5 or 10 coins) so
 * viewers know exactly which gift starts which dance; an unknown gift picks a dance from its price group.
 * Active dances follow a real TikTok trend so viewers recognize the moves: Bắn Tim = "Cupid" challenge,
 * Hây Hây = "Pikki Pikki" cheer, Làng Lá = Làng Lá hand signs, Chồng Tay APT = hand-stack game,
 * Cưỡi Ngựa = horse dance, Vũ Đạo Idol = star wink + wotagei light sticks.
 * Music uses royalty-free CC0 / CC BY 4.0 cuts in `shared/audio/dance-<style>.mp3` (see
 * `admin/public/audio/CREDITS.md`) with the built-in synth track as fallback. Never point `musicFile`
 * at a copyrighted / Content ID registered song.
 */
export interface DanceCatalogEntry {
  style: DanceStyle;
  /** TikTok gift name(s) that start this dance (compared lowercase, without accents or "(...)" notes). */
  giftNames: readonly string[];
  /** Price group of that gift; unknown gifts fall back to a dance of the same group. */
  giftCoins: 1 | 5 | 10;
  /** Shown on the stage board / Admin and picked for gifts. Inactive dances are parked (code kept) for later. */
  isActive: boolean;
  /** Tier used when the Admin starts this dance by hand (gift dances use the gift's own coin tier). */
  manualTier: GiftTier;
  /** Tempo shared by the music track and the choreography. */
  bpm: number;
  /**
   * Beats in one full routine; the dance lasts exactly this long so it always ends on its last move
   * (the newer dances: 8 moves x 2 beats; the original four: whole choreography cycles).
   */
  routineBeats: number;
  /** Arch light / particle accent colors on stage. */
  accentColors: readonly string[];
  /**
   * Custom music URL: either a bundled track in `shared/audio/` or an mp3 dropped into
   * `admin/public/audio/dance-<style>.mp3`. Missing file = built-in synth track.
   */
  musicFile?: string;
  /**
   * Optional start offset (sec) into the audio file: a beat of the file (measured with
   * scripts/analyze-audio.py) so beat 0 of the choreography lands on a beat of the music.
   */
  musicStartSec?: number;
  /**
   * Optional loop region (sec) used when the file is shorter than the dance. It must span a whole number of
   * bars, otherwise the second pass is off-beat. Defaults: from `musicStartSec` to the end of the file.
   */
  loopStartSec?: number;
  loopEndSec?: number;
  /** Optional gain multiplier to balance volume across different MP3 files (defaults to 1). */
  musicGain?: number;
}

function resolveBundledDanceAudio(resolveUrl: () => string, publicFallback: string): string {
  try {
    return resolveUrl() || publicFallback;
  } catch {
    return publicFallback;
  }
}

export const DANCE_CATALOG: readonly DanceCatalogEntry[] = [
  {
    style: 'heart_sway',
    isActive: true,
    giftNames: ['rose', 'hoa hong'],
    giftCoins: 1,
    manualTier: 'SMALL',
    bpm: 140,
    routineBeats: 16,
    accentColors: ['#F0788C', '#FF5E7E', '#FF8FA3'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-heart_sway.mp3', import.meta.url).href, '/audio/dance-heart_sway.mp3'),
    musicStartSec: 0.018,
    loopStartSec: 0.018,
    loopEndSec: 13.732,
    musicGain: 1,
  },
  {
    style: 'hay_hay',
    isActive: true,
    giftNames: ['tiktok'],
    giftCoins: 1,
    manualTier: 'SMALL',
    bpm: 128,
    routineBeats: 16,
    accentColors: ['#FF5C8A', '#5CE1E6', '#FFD166'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-hay_hay.mp3', import.meta.url).href, '/audio/dance-hay_hay.mp3'),
    musicStartSec: 0.012,
    loopStartSec: 0.012,
    loopEndSec: 15.012,
    musicGain: 1,
  },
  {
    style: 'lang_la',
    isActive: true,
    giftNames: ['gg'],
    giftCoins: 1,
    manualTier: 'SMALL',
    bpm: 138,
    routineBeats: 40,
    accentColors: ['#7BD389', '#A8E06C', '#FFE27A'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-lang_la.mp3', import.meta.url).href, '/audio/dance-lang_la.mp3'),
    musicStartSec: 0.014,
    loopStartSec: 0.014,
    loopEndSec: 17.406,
    musicGain: 1,
  },
  {
    style: 'apt',
    isActive: true,
    giftNames: ['ice cream cone', 'kem oc que'],
    giftCoins: 1,
    manualTier: 'SMALL',
    bpm: 140,
    routineBeats: 48,
    accentColors: ['#FF4F8B', '#FFD23F', '#3DDBD9'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-apt.mp3', import.meta.url).href, '/audio/dance-apt.mp3'),
    musicStartSec: 0.011,
    loopStartSec: 0.011,
    loopEndSec: 20.582,
    musicGain: 1,
  },
  {
    style: 'cuoi_ngua',
    isActive: true,
    giftNames: ['finger heart', 'ban tim'],
    giftCoins: 5,
    manualTier: 'MEDIUM',
    // 32 counts (64 beats = 27.43 s)
    bpm: 140,
    routineBeats: 64,
    accentColors: ['#FFB547', '#FF6B6B', '#5CC8FF'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-cuoi_ngua.mp3', import.meta.url).href, '/audio/dance-cuoi_ngua.mp3'),
    musicStartSec: 0.014,
    loopStartSec: 0.014,
    loopEndSec: 27.443,
    musicGain: 1,
  },
  { style: 'meo_meo', isActive: false, giftNames: [], giftCoins: 1, manualTier: 'SMALL', bpm: 116, routineBeats: 16, accentColors: ['#FFB3C7', '#FFE0EC', '#C9A7F5'], musicFile: '/audio/dance-meo_meo.mp3' },
  { style: 'rua_tay', isActive: false, giftNames: ['thumbs up', 'like'], giftCoins: 1, manualTier: 'SMALL', bpm: 124, routineBeats: 16, accentColors: ['#8FD3FF', '#C6F1FF', '#FFFFFF'], musicFile: '/audio/dance-rua_tay.mp3' },
  { style: 'groove_wave', isActive: false, giftNames: [], giftCoins: 5, manualTier: 'MEDIUM', bpm: 114, routineBeats: 16, accentColors: ['#7FC8D9', '#A8E6CF', '#F4A6BE'], musicFile: '/audio/dance-groove_wave.mp3' },
  { style: 'chat_thit', isActive: false, giftNames: ['okay', 'ok'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 132, routineBeats: 16, accentColors: ['#FF8A5B', '#FFD166', '#F4A6BE'], musicFile: '/audio/dance-chat_thit.mp3' },
  { style: 'tinh_tang', isActive: false, giftNames: ['peach', 'qua dao'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 110, routineBeats: 16, accentColors: ['#FFA3B5', '#FFCBA4', '#FF6F91'], musicFile: '/audio/dance-tinh_tang.mp3' },
  { style: 'party_hype', isActive: false, giftNames: ['rosa'], giftCoins: 10, manualTier: 'LARGE', bpm: 138, routineBeats: 24, accentColors: ['#F7C95B', '#7FC8D9', '#F0788C'], musicFile: '/audio/dance-party_hype.mp3' },
  {
    style: 'super_spin',
    isActive: true,
    giftNames: ['drip brewing', 'ca phe phin'],
    giftCoins: 10,
    manualTier: 'SUPER',
    // 40 counts (80 beats = 30.00 s)
    bpm: 160,
    routineBeats: 80,
    accentColors: ['#FFD166', '#FF7EB6', '#70D6FF'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-super_spin.mp3', import.meta.url).href, '/audio/dance-super_spin.mp3'),
    musicStartSec: 0,
    loopStartSec: 0,
    loopEndSec: 30.0,
    musicGain: 1,
  },
];

/** Every key-pose routine counts in pairs of beats ("1-2, 3-4"). */
export const DANCE_BEATS_PER_COUNT = 2;

/**
 * Signature moments of each routine as count indexes (2 beats each, 0-based). The choreography, the stage
 * effects and the synth music all sync to these, so a move, its effect and its sound land on the same beat.
 */
export const DANCE_CUES = {
  CUPID: {
    HEART_COUNTS: [0, 1],
    BREAK_COUNT: 2,
    HUG_COUNT: 3,
    DRAW_COUNT: 4,
    RELEASE_COUNT: 5,
    /** Share of the release count when the arrow flies. */
    RELEASE_AT: 0.5,
    FINGER_HEART_COUNTS: [6, 7],
    CAMERA_HEART_COUNT: 7,
  },
  HAY: { SHOUT_COUNTS: [0, 1, 6], PIKKI_COUNTS: [2, 3], WIPER_COUNT: 4, BACK_CLAP_COUNT: 5 },
  /**
   * Act 1 (counts 0-11): star wink, point, cheeks, wotagei light sticks, spin, heart crown.
   * Act 2 (counts 12-23): aegyo set with bunny hops, cat paws, shy peekaboo, blown kiss.
   * Act 3 (counts 24-39): concert encore with lightstick crosses, dual crowd points, star arch & finale (40 counts = 30.00 s).
   */
  IDOL: {
    V_WINK_COUNTS: [0, 1, 24],
    POINT_COUNTS: [2, 30, 31],
    CHEEK_COUNTS: [3, 14, 16, 22, 34],
    WOTA_COUNTS: [4, 5, 6, 26, 27],
    SPIN_COUNTS: [8, 29],
    FINALE_COUNTS: [10, 38],
    /** Bunny-ear hop and side hop kick. */
    HOP_COUNTS: [12, 18, 32],
    /** "Nyan nyan" cat paws. */
    CAT_PAW_COUNT: 13,
    /** Hands over the face, then peekaboo. */
    SHY_COUNT: 15,
    /** Blown kisses: hearts fly from the hand. */
    KISS_COUNTS: [17, 23, 37, 39],
    /** Alternating double finger hearts. */
    HEART_FLICK_COUNTS: [21, 25],
  },
  HORSE: {
    GALLOP_COUNTS: [0, 1, 3, 5, 10, 14, 17, 20, 27, 29],
    LASSO_COUNTS: [2, 6, 15, 18, 21, 22],
    SHADES_COUNTS: [4, 16, 23, 30],
    SPIN_COUNTS: [13, 28],
    HEY_COUNTS: [7, 19, 31],
  },
  APT: {
    STACK_COUNTS: [0, 1, 12, 13],
    SHOUT_COUNTS: [2, 14, 20],
    HEAD_SHAKE_COUNTS: [3, 21],
    CROSS_COUNTS: [4, 16, 22],
    POINT_COUNTS: [5, 17],
    FINALE_COUNT: 23,
  },
} as const;

export const DANCE_CATALOG_MAP: Readonly<Record<DanceStyle, DanceCatalogEntry>> = Object.fromEntries(
  DANCE_CATALOG.map((entry) => [entry.style, entry])
) as Record<DanceStyle, DanceCatalogEntry>;

/** Length of one full choreography routine of a dance (ms), capped for safety. */
export function getDanceRoutineMs(style: DanceStyle): number {
  const entry = DANCE_CATALOG_MAP[style];
  return Math.min(GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS, Math.round((entry.routineBeats * 60000) / entry.bpm));
}

/** Dances currently on the board, in board order (cheapest gift first). */
export const ACTIVE_DANCE_CATALOG: readonly DanceCatalogEntry[] = DANCE_CATALOG.filter((entry) => entry.isActive);

function normalizeGiftName(name: string): string {
  return name
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Small stable hash: the same gift event picks the same fallback dance on every stage instance. */
function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolvePriceGroup(coins: number): 1 | 5 | 10 {
  if (coins >= 10) return 10;
  if (coins >= 5) return 5;
  return 1;
}

/** Active dances for a gift price: same price group first, else the nearest cheaper group, else any. */
function resolveFallbackCandidates(coins: number): readonly DanceCatalogEntry[] {
  const group = resolvePriceGroup(coins);
  const sameGroup = ACTIVE_DANCE_CATALOG.filter((entry) => entry.giftCoins === group);
  if (sameGroup.length > 0) return sameGroup;
  const cheaper = ACTIVE_DANCE_CATALOG.filter((entry) => entry.giftCoins < group);
  if (cheaper.length > 0) {
    const nearest = Math.max(...cheaper.map((entry) => entry.giftCoins));
    return cheaper.filter((entry) => entry.giftCoins === nearest);
  }
  return ACTIVE_DANCE_CATALOG;
}

/**
 * Dance for a gift: its own dance when the gift is on the board, otherwise an active dance of the same
 * price group (or the nearest cheaper one), picked deterministically from `seed` (gift event id / donor id).
 */
export function resolveDanceStyleForGift(giftName: string | undefined, coins: number, seed: string): DanceStyle {
  if (giftName) {
    const normalized = normalizeGiftName(giftName);
    const match = ACTIVE_DANCE_CATALOG.find((entry) => entry.giftNames.includes(normalized));
    if (match) return match.style;
  }
  const candidates = resolveFallbackCandidates(coins);
  return candidates[hashSeed(seed) % candidates.length].style;
}
