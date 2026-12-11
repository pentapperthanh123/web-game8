/**
 * Time of day outside the bar window, from the local clock (the same clock as the on-screen HH:mm:ss and the
 * TTS {time}): dawn 05:00–07:59, day 08:00–15:59, sunset 16:00–18:29, night 18:30–04:59.
 *
 * `getWindowTimePhase` returns the phase plus everything the window needs to draw it: sky / hill colours, where
 * the sun is, whether the moon, stars, clouds and (Noel) snow show, and how bright the bar's lamps should be.
 * Colours glide into the next phase over the last BLEND_MINUTES of a phase, so the window never jumps.
 * Pure (no DOM): the overlay, the Admin preview and tests can all call it.
 */

export type WindowTimePhase = 'dawn' | 'day' | 'sunset' | 'night';
/** `auto` follows the clock; a phase forces that scene (Admin / `?windowTime=` test). */
export type WindowTimeMode = 'auto' | WindowTimePhase;

export const WINDOW_TIME_PHASES: readonly WindowTimePhase[] = ['dawn', 'day', 'sunset', 'night'];
export const WINDOW_TIME_MODES: readonly WindowTimeMode[] = ['auto', ...WINDOW_TIME_PHASES];

export function isWindowTimeMode(value: unknown): value is WindowTimeMode {
  return typeof value === 'string' && (WINDOW_TIME_MODES as readonly string[]).includes(value);
}

const MINUTES_PER_DAY = 24 * 60;

function hhmm(hours: number, minutes: number): number {
  return hours * 60 + minutes;
}

export const WINDOW_TIME_RULES = {
  /** The overlay re-reads the clock this often (the window is redrawn only when the scene changes). */
  REFRESH_MS: 60_000,
  /** Colours blend into the next phase over this many minutes before it starts. */
  BLEND_MINUTES: 20,
  /** Phase start times, minutes after midnight. */
  DAWN_START: hhmm(5, 0),
  DAY_START: hhmm(8, 0),
  SUNSET_START: hhmm(16, 0),
  NIGHT_START: hhmm(18, 30),
  /** At sunset the first faint stars show from this time. */
  SUNSET_STARS_FROM: hhmm(17, 45),
  /** Stars that may show at sunset (the night shows all of them), and how bright they get by nightfall. */
  SUNSET_STAR_COUNT: 2,
  SUNSET_STAR_MAX_ALPHA: 0.55,
  /** Clock time drawn for a forced (test) phase. */
  FORCED_MINUTE: {
    dawn: hhmm(6, 20),
    day: hhmm(11, 0),
    sunset: hhmm(17, 9),
    night: hhmm(22, 0),
  } as Readonly<Record<WindowTimePhase, number>>,
} as const;

/** All `#rrggbb` so phases can be blended. */
export interface WindowSkyPalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  hillFar: string;
  hillNear: string;
  pine: string;
  meadowFar: string;
  meadowNear: string;
  treeCanopy: string;
  blossom: string;
  cloud: string;
  sunCore: string;
  sunGlow: string;
}

interface PhaseLook {
  palette: WindowSkyPalette;
  /** 0..1 opacity of each sky element. */
  sun: number;
  moon: number;
  clouds: number;
  /** Pendant-lamp halo strength (dimmed in daylight) and how much warm amber the bar lights add. */
  lampLevel: number;
  lampWarmth: number;
}

const PHASE_LOOKS: Readonly<Record<WindowTimePhase, Readonly<PhaseLook>>> = {
  dawn: {
    palette: {
      skyTop: '#9EC6EC',
      skyMid: '#F6C9C6',
      skyBottom: '#FFD7A6',
      hillFar: '#F2E2EC',
      hillNear: '#FFF3F1',
      pine: '#7A86A8',
      meadowFar: '#BFD6B8',
      meadowNear: '#D9E8CD',
      treeCanopy: '#8BB390',
      blossom: '#F6B8C8',
      cloud: '#FFF6F2',
      sunCore: '#FFE2A0',
      sunGlow: '#FFC28C',
    },
    sun: 1,
    moon: 0,
    clouds: 0.7,
    lampLevel: 0.75,
    lampWarmth: 0.3,
  },
  day: {
    palette: {
      skyTop: '#5EAEEC',
      skyMid: '#8ECBF5',
      skyBottom: '#CFEBFB',
      hillFar: '#E2F0FA',
      hillNear: '#F7FBFE',
      pine: '#5C8A78',
      meadowFar: '#A9DCB8',
      meadowNear: '#C8EDD1',
      treeCanopy: '#73B88C',
      blossom: '#FFA9C2',
      cloud: '#FFFFFF',
      sunCore: '#FFF4B2',
      sunGlow: '#FFE98C',
    },
    sun: 1,
    moon: 0,
    clouds: 0.95,
    lampLevel: 0.45,
    lampWarmth: 0,
  },
  sunset: {
    palette: {
      skyTop: '#9D8DD2',
      skyMid: '#F2A8B6',
      skyBottom: '#FFC27A',
      hillFar: '#E6D3E8',
      hillNear: '#F9E8EC',
      pine: '#5E4F80',
      meadowFar: '#B89FBC',
      meadowNear: '#D8B3BF',
      treeCanopy: '#7A6C90',
      blossom: '#F8A0AE',
      cloud: '#FFD2C0',
      sunCore: '#FFB963',
      sunGlow: '#FF975C',
    },
    sun: 1,
    moon: 0,
    clouds: 0.85,
    lampLevel: 1,
    lampWarmth: 0.8,
  },
  night: {
    // Cozy starry midnight-blue sky (kept rich while the window's warm center halo keeps the Barista crisp)
    palette: {
      skyTop: '#243558',
      skyMid: '#3C5482',
      skyBottom: '#6D88B3',
      hillFar: '#B8CFE6',
      hillNear: '#DCEAF8',
      pine: '#324B64',
      meadowFar: '#466173',
      meadowNear: '#5C7C8A',
      treeCanopy: '#365464',
      blossom: '#D28CA8',
      cloud: '#9FB3CC',
      sunCore: '#FFF4B8',
      sunGlow: '#FFF4B8',
    },
    sun: 0,
    moon: 1,
    clouds: 0,
    lampLevel: 1,
    lampWarmth: 1,
  },
};

const NEXT_PHASE: Readonly<Record<WindowTimePhase, WindowTimePhase>> = {
  dawn: 'day',
  day: 'sunset',
  sunset: 'night',
  night: 'dawn',
};

export interface WindowTimeScene {
  phase: WindowTimePhase;
  /** Minutes after midnight the scene was computed for. */
  minuteOfDay: number;
  /** Changes whenever the drawn window would change (cache key for the baked backdrop). */
  key: string;
  palette: WindowSkyPalette;
  /** Sun centre as a share of the window's width / height (0,0 = top-left); `sunAlpha` 0 hides it. */
  sunX: number;
  sunY: number;
  sunAlpha: number;
  moonAlpha: number;
  cloudAlpha: number;
  /** How many of the window's stars show, and how bright. */
  starCount: number;
  starAlpha: number;
  /** Noel snowfall belongs to the night sky. */
  isSnowing: boolean;
  lampLevel: number;
  lampWarmth: number;
}

function phaseAt(minute: number): WindowTimePhase {
  if (minute >= WINDOW_TIME_RULES.NIGHT_START || minute < WINDOW_TIME_RULES.DAWN_START) return 'night';
  if (minute >= WINDOW_TIME_RULES.SUNSET_START) return 'sunset';
  if (minute >= WINDOW_TIME_RULES.DAY_START) return 'day';
  return 'dawn';
}

function phaseEnd(phase: WindowTimePhase): number {
  switch (phase) {
    case 'dawn':
      return WINDOW_TIME_RULES.DAY_START;
    case 'day':
      return WINDOW_TIME_RULES.SUNSET_START;
    case 'sunset':
      return WINDOW_TIME_RULES.NIGHT_START;
    case 'night':
      return WINDOW_TIME_RULES.DAWN_START;
  }
}

/** Minutes left until the phase ends (night wraps past midnight). */
function minutesUntilEnd(phase: WindowTimePhase, minute: number): number {
  return (phaseEnd(phase) - minute + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function hexChannel(hex: string, index: number): number {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

/** Blend two `#rrggbb` colours. */
export function mixHexColor(from: string, to: string, t: number): string {
  if (t <= 0) return from;
  if (t >= 1) return to;
  let out = '#';
  for (let i = 0; i < 3; i += 1) {
    out += Math.round(mix(hexChannel(from, i), hexChannel(to, i), t)).toString(16).padStart(2, '0');
  }
  return out;
}

function mixPalette(from: WindowSkyPalette, to: WindowSkyPalette, t: number): WindowSkyPalette {
  return {
    skyTop: mixHexColor(from.skyTop, to.skyTop, t),
    skyMid: mixHexColor(from.skyMid, to.skyMid, t),
    skyBottom: mixHexColor(from.skyBottom, to.skyBottom, t),
    hillFar: mixHexColor(from.hillFar, to.hillFar, t),
    hillNear: mixHexColor(from.hillNear, to.hillNear, t),
    pine: mixHexColor(from.pine, to.pine, t),
    meadowFar: mixHexColor(from.meadowFar, to.meadowFar, t),
    meadowNear: mixHexColor(from.meadowNear, to.meadowNear, t),
    treeCanopy: mixHexColor(from.treeCanopy, to.treeCanopy, t),
    blossom: mixHexColor(from.blossom, to.blossom, t),
    cloud: mixHexColor(from.cloud, to.cloud, t),
    sunCore: mixHexColor(from.sunCore, to.sunCore, t),
    sunGlow: mixHexColor(from.sunGlow, to.sunGlow, t),
  };
}

/**
 * Sun path, kept in the right-hand pane so it never hides behind the barista's head (window centre):
 * rises from the hills at dawn, rides high through the day, sinks back behind the hills at sunset.
 */
function sunPosition(minute: number): { x: number; y: number } {
  const { DAWN_START, DAY_START, SUNSET_START, NIGHT_START } = WINDOW_TIME_RULES;
  if (minute < DAY_START) {
    const t = clamp01((minute - DAWN_START) / (DAY_START - DAWN_START));
    return { x: 0.8, y: mix(0.76, 0.4, t) };
  }
  if (minute < SUNSET_START) {
    const t = (minute - DAY_START) / (SUNSET_START - DAY_START);
    return { x: mix(0.78, 0.86, t), y: 0.2 + 0.2 * Math.abs(t - 0.5) * 2 };
  }
  const t = clamp01((minute - SUNSET_START) / (NIGHT_START - SUNSET_START));
  return { x: mix(0.86, 0.82, t), y: mix(0.4, 0.8, t) };
}

function starsAt(phase: WindowTimePhase, minute: number): { count: number; alpha: number } {
  if (phase === 'night') return { count: Number.POSITIVE_INFINITY, alpha: 1 };
  if (phase !== 'sunset' || minute < WINDOW_TIME_RULES.SUNSET_STARS_FROM) return { count: 0, alpha: 0 };
  const t = clamp01(
    (minute - WINDOW_TIME_RULES.SUNSET_STARS_FROM) / (WINDOW_TIME_RULES.NIGHT_START - WINDOW_TIME_RULES.SUNSET_STARS_FROM)
  );
  return { count: WINDOW_TIME_RULES.SUNSET_STAR_COUNT, alpha: mix(0.2, WINDOW_TIME_RULES.SUNSET_STAR_MAX_ALPHA, t) };
}

/** The window scene for a clock time (local time of `date`), or for a forced test phase. */
export function getWindowTimePhase(date: Date = new Date(), mode: WindowTimeMode = 'auto'): WindowTimeScene {
  const isForced = mode !== 'auto';
  const minute = isForced ? WINDOW_TIME_RULES.FORCED_MINUTE[mode] : date.getHours() * 60 + date.getMinutes();
  const phase = phaseAt(minute);
  const look = PHASE_LOOKS[phase];
  const next = PHASE_LOOKS[NEXT_PHASE[phase]];
  const blend = isForced
    ? 0
    : clamp01((WINDOW_TIME_RULES.BLEND_MINUTES - minutesUntilEnd(phase, minute)) / WINDOW_TIME_RULES.BLEND_MINUTES);
  const sun = sunPosition(minute);
  const stars = starsAt(phase, minute);
  return {
    phase,
    minuteOfDay: minute,
    key: `${phase}:${minute}`,
    palette: mixPalette(look.palette, next.palette, blend),
    sunX: sun.x,
    sunY: sun.y,
    sunAlpha: mix(look.sun, next.sun, blend),
    moonAlpha: mix(look.moon, next.moon, blend),
    cloudAlpha: mix(look.clouds, next.clouds, blend),
    starCount: stars.count,
    // Night stars fade out as dawn comes up
    starAlpha: phase === 'night' ? stars.alpha * (1 - blend) : stars.alpha,
    isSnowing: phase === 'night',
    lampLevel: mix(look.lampLevel, next.lampLevel, blend),
    lampWarmth: mix(look.lampWarmth, next.lampWarmth, blend),
  };
}
