import { DANCE_CATALOG } from './danceCatalog';
import type { DanceStyle } from './types';

/**
 * Per-dance variation, so a gift never replays the exact same show: the routine may be mirrored left/right, the
 * stage lights take one of several palettes, and the synth music changes key and adds its own drum fills.
 * Seeded by the dance's start time (`danceStartedAt`), so every stage instance (OBS and the admin preview) shows
 * the same variant without syncing extra state. Beat timing, cue counts and the choreography stay the same.
 */

export type DanceDrumFill = 'none' | 'snare_roll' | 'tom_run' | 'clap_stutter';

export interface DanceVariant {
  readonly style: DanceStyle;
  readonly startedAt: number;
  /** Whole routine mirrored left/right (never for Bắn Tim: its bow already turns toward the target). */
  readonly isMirrored: boolean;
  /** Stage accent colors (beams, floor ring, particles, arch rim) for this dance. */
  readonly accentColors: readonly string[];
  /** Synth music key change in semitones (custom mp3 tracks are never shifted). */
  readonly keyShiftSemitones: number;
  /** Drum fill played on the last beat of every `fillEveryBars` bars. */
  readonly drumFill: DanceDrumFill;
  readonly fillEveryBars: number;
  /** Quiet 16th-note shaker over the whole track. */
  readonly hasShakerLayer: boolean;
  /** Speed of the sweeping stage beams (1 = default). */
  readonly fxSpeedScale: number;
}

const VARIANT_TUNING = {
  /** Hue shifts (degrees) for the palette variants; 0 keeps the catalog colors. */
  PALETTE_HUE_SHIFTS: [0, 32, -32, 64] as const,
  KEY_SHIFTS: [0, 2, -2, 3, -3] as const,
  DRUM_FILLS: ['none', 'snare_roll', 'tom_run', 'clap_stutter'] as const,
  FILL_EVERY_BARS: [2, 4] as const,
  FX_SPEED_SCALES: [0.8, 1, 1.25] as const,
  MIRROR_CHANCE: 0.5,
  SHAKER_CHANCE: 0.5,
} as const;

/** Styles whose routine must keep its authored side. */
const NEVER_MIRRORED_STYLES: ReadonlySet<DanceStyle> = new Set<DanceStyle>(['heart_sway']);

function parseHexColor(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function toHexByte(value: number): string {
  return Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0');
}

/** Rotates a #RRGGBB color's hue by `degrees` (saturation and lightness kept). Other formats are returned as is. */
export function shiftHexHue(hex: string, degrees: number): string {
  const rgb = parseHexColor(hex);
  if (!rgb || degrees === 0) return hex;
  const [r, g, b] = rgb.map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return hex;
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  hue = (((hue * 60 + degrees) % 360) + 360) % 360;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const sector = Math.floor(hue / 60);
  const [rr, gg, bb] =
    sector === 0 ? [chroma, x, 0]
    : sector === 1 ? [x, chroma, 0]
    : sector === 2 ? [0, chroma, x]
    : sector === 3 ? [0, x, chroma]
    : sector === 4 ? [x, 0, chroma]
    : [chroma, 0, x];
  return `#${toHexByte((rr + m) * 255)}${toHexByte((gg + m) * 255)}${toHexByte((bb + m) * 255)}`;
}

/** Built once: per style, every hue shift x every color order (no string work while drawing). */
const PALETTES_BY_STYLE: ReadonlyMap<DanceStyle, readonly (readonly string[])[]> = new Map(
  DANCE_CATALOG.map((entry) => {
    const palettes: string[][] = [];
    for (const degrees of VARIANT_TUNING.PALETTE_HUE_SHIFTS) {
      const shifted = entry.accentColors.map((color) => shiftHexHue(color, degrees));
      for (let rotation = 0; rotation < shifted.length; rotation += 1) {
        palettes.push([...shifted.slice(rotation), ...shifted.slice(0, rotation)]);
      }
    }
    return [entry.style, palettes] as const;
  })
);

const STYLE_SALT: ReadonlyMap<DanceStyle, number> = new Map(
  DANCE_CATALOG.map((entry, index) => [entry.style, (index + 1) * 0x9e3779b1] as const)
);

/** 32-bit mix of the start time (ms epoch) and the style. */
function seedFor(style: DanceStyle, startedAt: number): number {
  const lo = startedAt >>> 0;
  const hi = Math.floor(startedAt / 4294967296) >>> 0;
  let h = (lo ^ Math.imul(hi, 0x85ebca6b) ^ (STYLE_SALT.get(style) ?? 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Small deterministic generator (mulberry32) over the seed. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

function buildVariant(style: DanceStyle, startedAt: number): DanceVariant {
  const palettes = PALETTES_BY_STYLE.get(style) ?? [];
  if (startedAt <= 0 || palettes.length === 0) {
    return {
      style,
      startedAt,
      isMirrored: false,
      accentColors: palettes[0] ?? [],
      keyShiftSemitones: 0,
      drumFill: 'none',
      fillEveryBars: 4,
      hasShakerLayer: false,
      fxSpeedScale: 1,
    };
  }
  const random = createSeededRandom(seedFor(style, startedAt));
  return {
    style,
    startedAt,
    isMirrored: !NEVER_MIRRORED_STYLES.has(style) && random() < VARIANT_TUNING.MIRROR_CHANCE,
    accentColors: pickFrom(palettes, random),
    keyShiftSemitones: pickFrom(VARIANT_TUNING.KEY_SHIFTS, random),
    drumFill: pickFrom(VARIANT_TUNING.DRUM_FILLS, random),
    fillEveryBars: pickFrom(VARIANT_TUNING.FILL_EVERY_BARS, random),
    hasShakerLayer: random() < VARIANT_TUNING.SHAKER_CHANCE,
    fxSpeedScale: pickFrom(VARIANT_TUNING.FX_SPEED_SCALES, random),
  };
}

let lastVariant: DanceVariant | null = null;

/**
 * The variant of the dance `style` that started at `startedAt` (ms epoch; 0 = the plain catalog look).
 * Cached for the running dance, so calling it every frame allocates nothing.
 */
export function resolveDanceVariant(style: DanceStyle, startedAt: number): DanceVariant {
  if (lastVariant && lastVariant.style === style && lastVariant.startedAt === startedAt) return lastVariant;
  lastVariant = buildVariant(style, startedAt);
  return lastVariant;
}
