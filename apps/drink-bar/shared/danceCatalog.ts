import { GAMEPLAY_LIMITS } from './config';
import { isGiftPriceMatch, normalizeGiftName } from './giftMatch';
import type { DanceStyle, GiftTier } from './types';

/**
 * The barista's dance repertoire. Every dance is tied to one cheap real TikTok gift (1, 1, 5, 10, 20 coins on the
 * board) so viewers know exactly which gift starts which dance; an unknown gift picks a dance from its price group.
 * Active dances follow a real TikTok trend and are named after it (see i18n danceName*): Cupid (Heart Me, 1),
 * Hey Hey Hey (TikTok, 1), Làng Lá ("Nhất Tiếu Giang Hồ" remix, free chat keyword), APT (Finger Heart, 5),
 * Gangnam Style (Whistle, 10), Idol (YOASOBI star wink + wotagei light sticks; Perfume, 20).
 * None of these gifts is used by the shop treats / Honorary Owner tiers (SHOP_TREAT_RULES, owner board slide),
 * so every gift icon on the stage boards is unique.
 */
/** Price groups of the dance gifts (TikTok coins). */
export type DanceGiftCoins = 1 | 5 | 10 | 20;

export interface DanceCatalogEntry {
  style: DanceStyle;
  /** TikTok gift name(s) that start this dance (compared lowercase, without accents or "(...)" notes). */
  giftNames: readonly string[];
  /** Price group of that gift; unknown gifts fall back to a dance of the same group. */
  giftCoins: DanceGiftCoins;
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
    giftNames: ['heart me'],
    giftCoins: 1,
    manualTier: 'SMALL',
    // Measured tempo of dance-heart_sway.mp3 (was 120, which put the moves off-beat)
    bpm: 144,
    routineBeats: 16,
    accentColors: ['#F0788C', '#FF5E7E', '#FF8FA3'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-heart_sway.mp3', import.meta.url).href, '/audio/dance-heart_sway.mp3'),
    musicStartSec: 0.265,
    musicGain: 1,
  },
  {
    style: 'hay_hay',
    isActive: true,
    giftNames: ['tiktok'],
    giftCoins: 1,
    manualTier: 'SMALL',
    // Measured via scripts/analyze-audio.py: 140.02 BPM, firstBeat=0.187s, duration=14.002s (32 beats = 13.71s)
    bpm: 140,
    routineBeats: 32,
    accentColors: ['#FF5C8A', '#5CE1E6', '#FFD166'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-hay_hay.mp3', import.meta.url).href, '/audio/dance-hay_hay.mp3'),
    musicStartSec: 0.187,
    musicGain: 1,
  },
  {
    // Shown as "Ảo thuật Ninja" / "Ninja Mirage" (see i18n danceNameLangLa). Also starts free from chat
    // keywords (CHAT_DANCE_TRIGGER in config.ts), so the board shows the keyword instead of a gift icon.
    style: 'lang_la',
    isActive: true,
    giftNames: ['gg'],
    giftCoins: 1,
    manualTier: 'SMALL',
    // Measured on dance-lang_la.mp3: 130.00 BPM (86 kicks, 0.7 ms residual). 32 counts = 64 beats = 29.54 s,
    // the whole reference choreography from the drop (no loop needed: the file runs to 57.47 s)
    bpm: 130,
    routineBeats: 64,
    accentColors: ['#7BD389', '#A8E06C', '#FFE27A'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-lang_la.mp3', import.meta.url).href, '/audio/dance-lang_la.mp3'),
    // The drop's first kick (= 8.09 s in the reference video), where the choreography's count 0 starts
    musicStartSec: 13.871,
    musicGain: 1,
  },
  {
    style: 'apt',
    isActive: true,
    giftNames: ['finger heart', 'ban tim'],
    giftCoins: 5,
    manualTier: 'MEDIUM',
    bpm: 149,
    // Beats 0-75 of the reference video (30.6 s); DANCE_CUES.APT follows it
    routineBeats: 76,
    accentColors: ['#FF4F8B', '#FFD23F', '#3DDBD9'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-apt.mp3', import.meta.url).href, '/audio/dance-apt.mp3'),
    // = beat 0 of the reference video (0.350 s there), measured by matching the video's audio to this file
    musicStartSec: 13.995,
    musicGain: 0.78,
  },
  {
    style: 'cuoi_ngua',
    isActive: true,
    giftNames: ['whistle', 'coi'],
    giftCoins: 10,
    manualTier: 'LARGE',
    // Moves follow shared/videos/YTSave.to_Shorts_Media_52fgfXjW2rA_...Gangnam-Style...720p.mp4 (same audio as
    // the mp3): 132.00 BPM, beats at 0.0857 s + n x 0.4545 s. The routine starts on beat 1 (0.540 s) and runs
    // 74 beats (37 counts = 33.64 s) to the final pose, held until the music fades.
    bpm: 132,
    routineBeats: 74,
    accentColors: ['#FFB547', '#FF6B6B', '#5CC8FF'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-cuoi_ngua.mp3', import.meta.url).href, '/audio/dance-cuoi_ngua.mp3'),
    musicStartSec: 0.54,
    musicGain: 1.25,
  },
  { style: 'meo_meo', isActive: false, giftNames: [], giftCoins: 1, manualTier: 'SMALL', bpm: 116, routineBeats: 16, accentColors: ['#FFB3C7', '#FFE0EC', '#C9A7F5'], musicFile: '/audio/dance-meo_meo.mp3' },
  { style: 'rua_tay', isActive: false, giftNames: ['thumbs up', 'like'], giftCoins: 1, manualTier: 'SMALL', bpm: 124, routineBeats: 16, accentColors: ['#8FD3FF', '#C6F1FF', '#FFFFFF'], musicFile: '/audio/dance-rua_tay.mp3' },
  { style: 'groove_wave', isActive: false, giftNames: [], giftCoins: 5, manualTier: 'MEDIUM', bpm: 114, routineBeats: 16, accentColors: ['#7FC8D9', '#A8E6CF', '#F4A6BE'], musicFile: '/audio/dance-groove_wave.mp3' },
  { style: 'chat_thit', isActive: false, giftNames: ['okay', 'ok'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 132, routineBeats: 16, accentColors: ['#FF8A5B', '#FFD166', '#F4A6BE'], musicFile: '/audio/dance-chat_thit.mp3' },
  { style: 'tinh_tang', isActive: false, giftNames: ['peach', 'qua dao'], giftCoins: 5, manualTier: 'MEDIUM', bpm: 110, routineBeats: 16, accentColors: ['#FFA3B5', '#FFCBA4', '#FF6F91'], musicFile: '/audio/dance-tinh_tang.mp3' },
  { style: 'party_hype', isActive: false, giftNames: [], giftCoins: 10, manualTier: 'LARGE', bpm: 138, routineBeats: 24, accentColors: ['#F7C95B', '#7FC8D9', '#F0788C'], musicFile: '/audio/dance-party_hype.mp3' },
  {
    style: 'super_spin',
    isActive: true,
    giftNames: ['perfume', 'nuoc hoa'],
    giftCoins: 20,
    manualTier: 'SUPER',
    // 40 counts (80 beats = 30.00 s) across full 220.96 s track without looping
    bpm: 160,
    routineBeats: 80,
    accentColors: ['#FFD166', '#FF7EB6', '#70D6FF'],
    musicFile: resolveBundledDanceAudio(() => new URL('./audio/dance-super_spin.mp3', import.meta.url).href, '/audio/dance-super_spin.mp3'),
    // Full 220.96 s track (beat 1 starts at 0.389 s after brief silence) plays continuously without looping
    musicStartSec: 0.389,
    musicGain: 0.78,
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
  /**
   * "Cổ Động Vui" (client/src/engine/danceHeyHey.ts). Routine beat r = beat r of the reference video. `_BEATS` are
   * [first, last] routine beat ranges (see isBeatInRanges).
   */
  HAY: {
    /** Jazz hands at the waist. */
    JAZZ_BEATS: [[0, 1]],
    /** "Hey!" fist up beside the head, palm back to the cheek on the "and". */
    HEY_FIST_BEATS: [[3, 5]],
    POINT_BEAT: 6,
    /** "Đánh tay": a fist pumps up on every beat, the fists bump together on the "and", the hips swing along. */
    PUMP_BEATS: [[7, 13]],
    /** Beats a spin starts on. */
    SPIN_START_BEATS: [14, 18],
    /** "YEAH!" bursts (and the synth's "hey" shouts). */
    SHOUT_BEATS: [[3, 3], [7, 7], [9, 9], [11, 11], [13, 13], [17, 17], [21, 21], [31, 31]],
    /** Hands on the head, hips shaking one side per beat: facing the camera, then turned around. */
    HEAD_SHAKE_BEATS: [[23, 26]],
    BACK_SHAKE_BEATS: [[27, 30]],
    FINALE_BEAT: 31,
  },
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
  /**
   * "Vũ Điệu Cao Bồi" (client/src/engine/danceCowboy.ts). Routine beat r = beat r + 1 of the reference video,
   * count k = routine beats 2k and 2k + 1. `_BEATS` are [first, last] routine beat ranges (see isBeatInRanges).
   */
  HORSE: {
    /** Reins trot, one hop per beat (hoof clops). */
    GALLOP_BEATS: [[2, 9], [17, 25], [42, 48]],
    /** Lasso circling overhead while trotting. */
    LASSO_BEATS: [[10, 16], [26, 30]],
    /** Sideways low ride (and the two front squats in it). */
    RIDE_BEATS: [[50, 60]],
    /** Sunglasses glint: intro point, hands on the hips, final pose. */
    SHADES_COUNTS: [0, 17, 36],
    /** "Hey!" fist thrown up on the first beat. */
    HEY_COUNTS: [16],
    /** Arm up, then the jump spin from this share of the count (second beat, 0.45 into it). */
    SPIN_COUNT: 24,
    SPIN_AT: 0.72,
    /** High side kick on the second beat. */
    KICK_COUNTS: [33, 34],
    /** Jump on the first beat, lands in the final pose on the second. */
    FINALE_COUNT: 35,
  },
  /**
   * "Tháp Tay Funky" (client/src/engine/danceApt.ts). Routine beat r = beat r of the reference video. `_BEATS` are
   * [first, last] routine beat ranges (see isBeatInRanges).
   */
  APT: {
    /** Hand-over-hand fist tower: a new floor every beat, STACK_FLOORS floors per tower (floor numbers 1-4). */
    STACK_BEATS: [[0, 7], [16, 19], [24, 27], [32, 35], [40, 43]],
    /** Arms folded, sassy sway. */
    FOLD_BEATS: [[8, 12]],
    /** Whip/squat section replaced by recurring APT. hand stacks & chorus pumps (kept empty for cue compatibility). */
    WHIP_BEATS: [],
    /** "FUNK!" bursts: double V-pump burst, the first flex. */
    SHOUT_BEATS: [[29, 29], [65, 65]],
    /** Chorus groove section between towers (side push, cross-to-V burst, double point). */
    HIPS_BEATS: [[30, 31], [36, 39], [44, 44]],
    /** Stepping in place. */
    STEP_BEATS: [[45, 60]],
    /** Kiss face beats (finale finger hearts only; mid-routine uses sparkle/wink/giggle). */
    KISS_BEATS: [[75, 75]],
    /** Palms under the chin, then pillowed on a cheek. */
    CHEEK_BEATS: [[61, 64]],
    /** Double flex, fists by the head. */
    FLEX_BEATS: [[65, 68]],
    SHRUG_BEATS: [[69, 71]],
    /** Pointing far out to the side. */
    POINT_BEATS: [[72, 74]],
    /** Finger hearts under the chin (held to the end). */
    FINALE_BEAT: 75,
  },
  /**
   * "Ảo thuật Ninja", counted from the drop of the reference video (count 0 = 8.09 s there). A cue on the
   * second beat of its count is marked with `_BEAT` = 1.
   */
  LANGLA: {
    /** Arms swing low into the "X" guard (count 6, beat 2), held with hip pops through count 9. */
    X_CROSS_COUNT: 6,
    X_CROSS_BEAT: 1,
    /** Double point straight at the camera, then the arms open to a T. */
    POINT_COUNT: 10,
    /** Flower hands under the chin. */
    FLOWER_COUNT: 12,
    /** Hands meet in the seal in front of the face (count 20, beat 2): chakra charge until the poof. */
    PRAYER_SEAL_COUNT: 20,
    PRAYER_SEAL_BEAT: 1,
    /** Seal thrust at the camera. */
    THRUST_COUNT: 22,
    /** Wide T release -> smoke poof + 2 shadow clones (the barista keeps her own outfit). */
    POOF_COUNT: 23,
    /** Palm strikes with the other fist pulled back. */
    PALM_STRIKE_COUNTS: [24, 25],
    /** Hand by the head with a pout. */
    SALUTE_COUNT: 27,
    /** Deep crouch, then one-leg crane with the arms wide. */
    FINALE_COUNT: 30,
  },
} as const;

export const DANCE_CATALOG_MAP: Readonly<Record<DanceStyle, DanceCatalogEntry>> = Object.fromEntries(
  DANCE_CATALOG.map((entry) => [entry.style, entry])
) as Record<DanceStyle, DanceCatalogEntry>;

/** True when a routine beat lies in one of the [first, last] beat ranges of a cue. */
export function isBeatInRanges(ranges: readonly (readonly [number, number])[], beat: number): boolean {
  for (let i = 0; i < ranges.length; i += 1) {
    if (beat >= ranges[i][0] && beat <= ranges[i][1]) return true;
  }
  return false;
}

/** Length of one full choreography routine of a dance (ms), capped for safety. */
export function getDanceRoutineMs(style: DanceStyle): number {
  const entry = DANCE_CATALOG_MAP[style];
  return Math.min(GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS, Math.round((entry.routineBeats * 60000) / entry.bpm));
}

/** Dances currently on the board, in board order (cheapest gift first). */
export const ACTIVE_DANCE_CATALOG: readonly DanceCatalogEntry[] = DANCE_CATALOG.filter((entry) => entry.isActive);

/** Small stable hash: the same gift event picks the same fallback dance on every stage instance. */
function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolvePriceGroup(coins: number): DanceGiftCoins {
  if (coins >= 20) return 20;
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

function findActiveDanceByGiftName(giftName: string | undefined): DanceCatalogEntry | undefined {
  if (!giftName) return undefined;
  const normalized = normalizeGiftName(giftName);
  return ACTIVE_DANCE_CATALOG.find((entry) => entry.giftNames.includes(normalized));
}

/**
 * Dance started by a gift: only a gift on the board, at exactly its board price (`giftCoins`), starts its dance.
 * Any other gift, or the right gift at another price, returns null and gets a thank-you without a dance.
 */
export function findDanceStyleForGift(
  giftName: string | undefined,
  coins: number,
  repeatCount = 1
): DanceStyle | null {
  const entry = findActiveDanceByGiftName(giftName);
  return entry && isGiftPriceMatch(coins, entry.giftCoins, repeatCount) ? entry.style : null;
}

/**
 * Visual style of a gift (alert card accent, particle scene): its own dance when the gift is on the board,
 * otherwise an active dance of the same price group (or the nearest cheaper one), picked deterministically
 * from `seed`. Does not start a dance: use findDanceStyleForGift for that.
 */
export function resolveDanceStyleForGift(giftName: string | undefined, coins: number, seed: string): DanceStyle {
  const match = findActiveDanceByGiftName(giftName);
  if (match) return match.style;
  const candidates = resolveFallbackCandidates(coins);
  return candidates[hashSeed(seed) % candidates.length].style;
}
