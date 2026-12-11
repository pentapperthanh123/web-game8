import type {
  ThemeAmbientParticleVariant,
  ThemeCharacterHatVariant,
  ThemeCharacterNeckVariant,
  ThemeCornerPropVariant,
  ThemeCounterFrontVariant,
  ThemeForegroundLightsVariant,
  ThemePlaqueFrameVariant,
  ThemeShelfAccentVariant,
  ThemeSurfaceCapVariant,
  ThemeWallRightVariant,
  ThemeWallTopVariant,
  ThemeWindowSceneVariant,
} from '@shared/themes';
import type { WindowTimeScene } from '@shared/windowTimePhase';
import {
  ambientSnowPool,
  drawNoelCounterFrontDecor,
  drawNoelFairyLights,
  drawNoelMiniTree,
  drawNoelPlaqueFrame,
  drawNoelPoinsettiaPlant,
  drawNoelScarf,
  drawNoelWallGarland,
  drawNoelWallWreath,
  drawNoelWindowSkyLife,
  drawNoelWinterWindow,
  drawPastelCafeWindow,
  drawPastelCafeWindowSkyLife,
  drawSantaHat,
  drawSnowCap,
} from './drawThemeDecor';
import {
  ambientTetPetalsPool,
  drawTetApricotPot,
  drawTetBlossomCap,
  drawTetCoinWreath,
  drawTetCounterFrontDecor,
  drawTetFireworksWindow,
  drawTetForegroundLanterns,
  drawTetHeadpiece,
  drawTetPeachBlossomTree,
  drawTetPlaqueFrame,
  drawTetSilkScarf,
  drawTetWallLanterns,
} from './drawTetDecor';

/**
 * Slot-based theme decoration, character accessory, and ambient particle registry.
 * Stage/character renderers invoke these slot dispatchers rather than importing
 * seasonal draw routines directly.
 */

// -----------------------------------------------------------------------------
// 1. Scene & Surface Decor Slot Maps
// -----------------------------------------------------------------------------

/** Window scenes get the time of day; the Tết fireworks window is a fixed festive night and ignores it. */
const WINDOW_SCENE_HANDLERS: Partial<
  Record<ThemeWindowSceneVariant, (ctx: CanvasRenderingContext2D, scene: Readonly<WindowTimeScene>) => void>
> = {
  pastel_cafe: drawPastelCafeWindow,
  winter_snow: drawNoelWinterWindow,
  tet_fireworks: drawTetFireworksWindow,
};

/** Per-frame motion in a window's sky (clouds, twinkling stars, birds, wind, showers), drawn over the baked window. */
const WINDOW_SKY_LIFE_HANDLERS: Partial<
  Record<
    ThemeWindowSceneVariant,
    (
      ctx: CanvasRenderingContext2D,
      scene: Readonly<WindowTimeScene>,
      elapsedSec: number,
      dtSec?: number,
      isWeatherRaining?: boolean
    ) => void
  >
> = {
  pastel_cafe: drawPastelCafeWindowSkyLife,
  winter_snow: drawNoelWindowSkyLife,
};

const CORNER_PROP_HANDLERS: Partial<
  Record<ThemeCornerPropVariant, (ctx: CanvasRenderingContext2D, cx: number, baseY: number) => void>
> = {
  mini_tree: drawNoelMiniTree,
  peach_blossom_tree: drawTetPeachBlossomTree,
};

const WALL_RIGHT_HANDLERS: Partial<
  Record<ThemeWallRightVariant, (ctx: CanvasRenderingContext2D, cx: number, cy: number) => void>
> = {
  pine_wreath: drawNoelWallWreath,
  tet_coin_wreath: drawTetCoinWreath,
};

const WALL_TOP_HANDLERS: Partial<
  Record<ThemeWallTopVariant, (ctx: CanvasRenderingContext2D, shelfX: number, shelfY: number, shelfW: number) => void>
> = {
  pine_garland: drawNoelWallGarland,
  tet_lanterns: drawTetWallLanterns,
};

const PLAQUE_FRAME_HANDLERS: Partial<
  Record<
    ThemePlaqueFrameVariant,
    (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, innerBg: string) => void
  >
> = {
  holly_wreath: drawNoelPlaqueFrame,
  tet_scroll: drawTetPlaqueFrame,
};

const SHELF_ACCENT_HANDLERS: Partial<
  Record<ThemeShelfAccentVariant, (ctx: CanvasRenderingContext2D, x: number, shelfY: number) => void>
> = {
  poinsettia: drawNoelPoinsettiaPlant,
  apricot_pot: drawTetApricotPot,
};

const COUNTER_FRONT_HANDLERS: Partial<
  Record<ThemeCounterFrontVariant, (ctx: CanvasRenderingContext2D, bodyY: number, trimY: number, kickY: number) => void>
> = {
  noel_swag: drawNoelCounterFrontDecor,
  tet_envelopes: drawTetCounterFrontDecor,
};

const SURFACE_CAP_HANDLERS: Partial<
  Record<ThemeSurfaceCapVariant, (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, depth: number) => void>
> = {
  snow: drawSnowCap,
  tet_blossom: drawTetBlossomCap,
};

const FOREGROUND_LIGHTS_HANDLERS: Partial<
  Record<ThemeForegroundLightsVariant, (ctx: CanvasRenderingContext2D, elapsedSec: number, lampWarmth: number) => void>
> = {
  fairy_lights: drawNoelFairyLights,
  tet_lantern_string: drawTetForegroundLanterns,
};

export function drawThemeWindowScene(
  ctx: CanvasRenderingContext2D,
  variant: ThemeWindowSceneVariant,
  scene: Readonly<WindowTimeScene>
): void {
  WINDOW_SCENE_HANDLERS[variant]?.(ctx, scene);
}

export function drawThemeWindowSkyLife(
  ctx: CanvasRenderingContext2D,
  variant: ThemeWindowSceneVariant,
  scene: Readonly<WindowTimeScene>,
  elapsedSec: number,
  dtSec = 1 / 30,
  isWeatherRaining = false
): void {
  WINDOW_SKY_LIFE_HANDLERS[variant]?.(ctx, scene, elapsedSec, dtSec, isWeatherRaining);
}

export function drawThemeCornerProp(
  ctx: CanvasRenderingContext2D,
  variant: ThemeCornerPropVariant,
  cx: number,
  baseY: number
): void {
  CORNER_PROP_HANDLERS[variant]?.(ctx, cx, baseY);
}

export function drawThemeWallRight(
  ctx: CanvasRenderingContext2D,
  variant: ThemeWallRightVariant,
  cx: number,
  cy: number
): void {
  WALL_RIGHT_HANDLERS[variant]?.(ctx, cx, cy);
}

export function drawThemeWallTop(
  ctx: CanvasRenderingContext2D,
  variant: ThemeWallTopVariant,
  shelfX: number,
  shelfY: number,
  shelfW: number
): void {
  WALL_TOP_HANDLERS[variant]?.(ctx, shelfX, shelfY, shelfW);
}

export function drawThemePlaqueFrame(
  ctx: CanvasRenderingContext2D,
  variant: ThemePlaqueFrameVariant,
  x: number,
  y: number,
  w: number,
  h: number,
  innerBg: string
): boolean {
  const handler = PLAQUE_FRAME_HANDLERS[variant];
  if (!handler) return false;
  handler(ctx, x, y, w, h, innerBg);
  return true;
}

export function drawThemeShelfAccent(
  ctx: CanvasRenderingContext2D,
  variant: ThemeShelfAccentVariant,
  x: number,
  shelfY: number
): boolean {
  const handler = SHELF_ACCENT_HANDLERS[variant];
  if (!handler) return false;
  handler(ctx, x, shelfY);
  return true;
}

export function drawThemeCounterFront(
  ctx: CanvasRenderingContext2D,
  variant: ThemeCounterFrontVariant,
  bodyY: number,
  trimY: number,
  kickY: number
): void {
  COUNTER_FRONT_HANDLERS[variant]?.(ctx, bodyY, trimY, kickY);
}

export function drawThemeSurfaceCap(
  ctx: CanvasRenderingContext2D,
  variant: ThemeSurfaceCapVariant,
  x: number,
  y: number,
  w: number,
  depth: number
): void {
  SURFACE_CAP_HANDLERS[variant]?.(ctx, x, y, w, depth);
}

export function drawThemeForegroundLights(
  ctx: CanvasRenderingContext2D,
  variant: ThemeForegroundLightsVariant,
  elapsedSec: number,
  lampWarmth = 1
): void {
  FOREGROUND_LIGHTS_HANDLERS[variant]?.(ctx, elapsedSec, lampWarmth);
}

// -----------------------------------------------------------------------------
// 2. Character Accessory Slot Maps (per-variant, per-character offsets)
// -----------------------------------------------------------------------------

export type CharacterHatTarget = 'barista_dance' | 'barista_pose' | 'maneki' | 'frog_standing' | 'frog_swoon';
export type CharacterNeckTarget = 'maneki' | 'frog_standing' | 'frog_swoon';

interface HatOffsetSpec {
  dx: number;
  dy: number;
  scale: number;
  baseTilt: number;
}

interface HatRegistryEntry {
  offsets: Record<CharacterHatTarget, HatOffsetSpec>;
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, tiltRad: number, swayPhase: number) => void;
}

const CHARACTER_HAT_REGISTRY: Partial<Record<ThemeCharacterHatVariant, HatRegistryEntry>> = {
  santa: {
    offsets: {
      barista_dance: { dx: 0, dy: -11, scale: 1.32, baseTilt: -0.04 },
      barista_pose: { dx: 0, dy: -11, scale: 1.32, baseTilt: 0.04 },
      maneki: { dx: 0.5, dy: -41.5, scale: 0.44, baseTilt: 0.08 },
      frog_standing: { dx: -1, dy: -19, scale: 0.52, baseTilt: -0.08 },
      frog_swoon: { dx: -2, dy: -19, scale: 0.52, baseTilt: -0.1 },
    },
    draw: drawSantaHat,
  },
  tet_headpiece: {
    offsets: {
      barista_dance: { dx: 0, dy: -11, scale: 1.28, baseTilt: -0.02 },
      barista_pose: { dx: 0, dy: -11, scale: 1.28, baseTilt: 0.02 },
      maneki: { dx: 0, dy: -41.5, scale: 0.44, baseTilt: 0.04 },
      frog_standing: { dx: 0, dy: -19, scale: 0.5, baseTilt: -0.04 },
      frog_swoon: { dx: -1, dy: -19, scale: 0.5, baseTilt: -0.08 },
    },
    draw: drawTetHeadpiece,
  },
};

interface NeckOffsetSpec {
  dx: number;
  dy: number;
  scale: number;
}

interface NeckRegistryEntry {
  offsets: Record<CharacterNeckTarget, NeckOffsetSpec>;
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, swayPhase: number) => void;
}

const CHARACTER_NECK_REGISTRY: Partial<Record<ThemeCharacterNeckVariant, NeckRegistryEntry>> = {
  noel_scarf: {
    offsets: {
      maneki: { dx: 0, dy: -21, scale: 0.56 },
      frog_standing: { dx: 0, dy: 6, scale: 0.6 },
      frog_swoon: { dx: 0, dy: 6, scale: 0.6 },
    },
    draw: drawNoelScarf,
  },
  tet_silk_scarf: {
    offsets: {
      maneki: { dx: 0, dy: -21, scale: 0.56 },
      frog_standing: { dx: 0, dy: 6, scale: 0.6 },
      frog_swoon: { dx: 0, dy: 6, scale: 0.6 },
    },
    draw: drawTetSilkScarf,
  },
};

/**
 * Draws the theme's character hat using per-variant offsets tailored to the target character.
 * Returns `true` if a hat was drawn, `false` when the theme uses the default headgear.
 */
export function drawThemeCharacterHat(
  ctx: CanvasRenderingContext2D,
  variant: ThemeCharacterHatVariant,
  target: CharacterHatTarget,
  anchorX: number,
  anchorY: number,
  swayPhase: number,
  tiltOverrideRad: number | null = null,
  extraTiltRad = 0
): boolean {
  const entry = CHARACTER_HAT_REGISTRY[variant];
  if (!entry) return false;
  const spec = entry.offsets[target];
  const tilt = (tiltOverrideRad !== null ? tiltOverrideRad : spec.baseTilt) + extraTiltRad;
  entry.draw(ctx, anchorX + spec.dx, anchorY + spec.dy, spec.scale, tilt, swayPhase);
  return true;
}

/**
 * Draws the theme's neck accessory using per-variant offsets tailored to the target character.
 * Returns `true` if an accessory was drawn, `false` when the theme uses the default collar/neck.
 */
export function drawThemeCharacterNeck(
  ctx: CanvasRenderingContext2D,
  variant: ThemeCharacterNeckVariant,
  target: CharacterNeckTarget,
  anchorX: number,
  anchorY: number,
  swayPhase: number
): boolean {
  const entry = CHARACTER_NECK_REGISTRY[variant];
  if (!entry) return false;
  const spec = entry.offsets[target];
  entry.draw(ctx, anchorX + spec.dx, anchorY + spec.dy, spec.scale, swayPhase);
  return true;
}

// -----------------------------------------------------------------------------
// 3. Dynamic Ambient Particle Registry
// -----------------------------------------------------------------------------

export interface AmbientParticleEffect {
  stepAndDraw(ctx: CanvasRenderingContext2D, dtSec: number, elapsedSec: number): void;
  reset(): void;
}

const AMBIENT_PARTICLE_HANDLERS: Partial<Record<ThemeAmbientParticleVariant, AmbientParticleEffect>> = {
  snow: ambientSnowPool,
  tet_petals: ambientTetPetalsPool,
};

let activeParticleVariant: ThemeAmbientParticleVariant = 'none';

/**
 * Steps and draws ambient particles for the active theme, automatically resetting
 * any previously active pool when the theme switches variants.
 */
export function stepThemeAmbientParticles(
  ctx: CanvasRenderingContext2D,
  variant: ThemeAmbientParticleVariant,
  dtSec: number,
  elapsedSec: number
): void {
  if (variant !== activeParticleVariant) {
    AMBIENT_PARTICLE_HANDLERS[activeParticleVariant]?.reset();
    activeParticleVariant = variant;
  }
  AMBIENT_PARTICLE_HANDLERS[variant]?.stepAndDraw(ctx, dtSec, elapsedSec);
}
