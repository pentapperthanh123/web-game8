import { DRINK_BAR_PALETTE } from '@shared/config';
import type { HonoraryOwnerTier } from '@shared/types';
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
  drawNoelFramedWindowMullions,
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
  drawPastelFramedWindowMullions,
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
  drawTetWindowMullions,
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

const WINDOW_MULLIONS_HANDLERS: Partial<Record<ThemeWindowSceneVariant, (ctx: CanvasRenderingContext2D) => void>> = {
  pastel_cafe: drawPastelFramedWindowMullions,
  winter_snow: drawNoelFramedWindowMullions,
  tet_fireworks: drawTetWindowMullions,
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

/** Redraws window frames & crossbars over outdoor sky/weather/passersby so view stays inside-out. */
export function drawThemeWindowMullions(
  ctx: CanvasRenderingContext2D,
  variant: ThemeWindowSceneVariant
): void {
  WINDOW_MULLIONS_HANDLERS[variant]?.(ctx);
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

// -----------------------------------------------------------------------------
// 4. Shared "Hoàng Gia Pastel" Royal Owner Crown & Palette Spec
// -----------------------------------------------------------------------------

export type RoyalOwnerSkinTier = 'NONE' | HonoraryOwnerTier;

export interface RoyalOwnerPaletteSpec {
  capeFill: string;
  capeShade: string;
  capeTrim: string;
  capeGold: string;
  apronFill: string;
  apronLace: string;
  apronTrim: string;
  apronBow: string;
  beretFill: string;
  beretHighlight: string;
  beretBand: string;
  crownFill: string;
  crownHighlight: string;
  crownGem: string;
  crownSideGem: string;
  crownPoints: 3 | 5;
  crownWidth: number;
  crownHeight: number;
  hasSparkles: boolean;
}

export const ROYAL_OWNER_PALETTES: Record<HonoraryOwnerTier, RoyalOwnerPaletteSpec> = {
  HONORARY: {
    capeFill: '#E87A96',
    capeShade: '#C95A78',
    capeTrim: '#FFF6E8',
    capeGold: '#F4C857',
    apronFill: '#FFF8EC',
    apronLace: '#FFE7B3',
    apronTrim: '#E6B03C',
    apronBow: '#E85D75',
    beretFill: '#E87A96',
    beretHighlight: 'rgba(255, 232, 240, 0.42)',
    beretBand: '#F8D57E',
    crownFill: '#FFD64F',
    crownHighlight: '#FFF3B0',
    crownGem: '#FF6B9E',
    crownSideGem: '#7FD8FF',
    crownPoints: 3,
    crownWidth: 30,
    crownHeight: 15,
    hasSparkles: false,
  },
  OWNER: {
    capeFill: '#B83354',
    capeShade: '#8F223E',
    capeTrim: '#FFF9F0',
    capeGold: '#FFD24A',
    apronFill: '#FFF6E3',
    apronLace: '#FFD97D',
    apronTrim: '#D99B26',
    apronBow: '#C93B5B',
    beretFill: '#B83354',
    beretHighlight: 'rgba(255, 200, 214, 0.36)',
    beretBand: '#FFD24A',
    crownFill: '#FFD24A',
    crownHighlight: '#FFF6BD',
    crownGem: '#FF3E6C',
    crownSideGem: '#8EE3FF',
    crownPoints: 5,
    crownWidth: 34,
    crownHeight: 18,
    hasSparkles: true,
  },
};

const CROWN_TIMING = {
  GLINT_RAD_PER_SEC: 4.5,
  OUTLINE_MIN: 1.8,
  OUTLINE_RATIO: 0.08,
} as const;

export interface RoyalCrownOptions {
  width?: number;
  height?: number;
  tiltRad?: number;
  sparklePhase?: number;
  showSparkles?: boolean;
}

/**
 * Traces and paints a 3-point (`HONORARY`) or 5-point (`OWNER`) chibi royal gold crown
 * centered horizontally at `baseX` with its bottom rim resting at `baseY`.
 */
export function drawRoyalCrownGraphic(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  tier: HonoraryOwnerTier,
  options: RoyalCrownOptions = {}
): void {
  const spec = ROYAL_OWNER_PALETTES[tier];
  const width = options.width ?? spec.crownWidth;
  const height = options.height ?? spec.crownHeight;
  const halfW = width * 0.5;
  const outlineW = Math.max(CROWN_TIMING.OUTLINE_MIN, width * CROWN_TIMING.OUTLINE_RATIO);
  const points = spec.crownPoints;
  const showSparkles = options.showSparkles ?? spec.hasSparkles;

  ctx.save();
  ctx.translate(baseX, baseY);
  if (options.tiltRad) ctx.rotate(options.tiltRad);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Crown silhouette path (3 points for HONORARY, 5 points for OWNER)
  ctx.beginPath();
  ctx.moveTo(-halfW, 0);
  if (points === 5) {
    ctx.lineTo(-halfW * 1.06, -height * 0.74);
    ctx.lineTo(-halfW * 0.62, -height * 0.42);
    ctx.lineTo(-halfW * 0.36, -height * 0.92);
    ctx.lineTo(-halfW * 0.14, -height * 0.48);
    ctx.lineTo(0, -height * 1.08);
    ctx.lineTo(halfW * 0.14, -height * 0.48);
    ctx.lineTo(halfW * 0.36, -height * 0.92);
    ctx.lineTo(halfW * 0.62, -height * 0.42);
    ctx.lineTo(halfW * 1.06, -height * 0.74);
  } else {
    ctx.lineTo(-halfW * 0.98, -height * 0.8);
    ctx.lineTo(-halfW * 0.46, -height * 0.38);
    ctx.lineTo(0, -height * 1.02);
    ctx.lineTo(halfW * 0.46, -height * 0.38);
    ctx.lineTo(halfW * 0.98, -height * 0.8);
  }
  ctx.lineTo(halfW, 0);
  ctx.quadraticCurveTo(0, height * 0.18, -halfW, 0);
  ctx.closePath();

  ctx.fillStyle = spec.crownFill;
  ctx.fill();
  ctx.lineWidth = outlineW;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Inner warm gold rim band near the base
  ctx.beginPath();
  ctx.moveTo(-halfW * 0.84, -height * 0.14);
  ctx.quadraticCurveTo(0, -height * 0.02, halfW * 0.84, -height * 0.14);
  ctx.lineWidth = Math.max(1.4, height * 0.14);
  ctx.strokeStyle = spec.crownHighlight;
  ctx.stroke();

  // Pearl-gold tips along crown peaks
  const tipRadius = Math.max(1.3, width * 0.068);
  const tipCoords: ReadonlyArray<readonly [number, number]> =
    points === 5
      ? [
          [-halfW * 1.06, -height * 0.74],
          [-halfW * 0.36, -height * 0.92],
          [0, -height * 1.08],
          [halfW * 0.36, -height * 0.92],
          [halfW * 1.06, -height * 0.74],
        ]
      : [
          [-halfW * 0.98, -height * 0.8],
          [0, -height * 1.02],
          [halfW * 0.98, -height * 0.8],
        ];
  ctx.fillStyle = spec.crownHighlight;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = Math.max(1.2, outlineW * 0.72);
  for (let i = 0; i < tipCoords.length; i += 1) {
    const [tx, ty] = tipCoords[i];
    ctx.beginPath();
    ctx.arc(tx, ty, tipRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Side pearl/aqua gems + faceted ruby/rose center jewel
  const gemR = Math.max(1.8, height * 0.19);
  ctx.fillStyle = spec.crownSideGem;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(side * halfW * 0.54, -height * 0.24, gemR * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -height * 0.34, gemR, 0, Math.PI * 2);
  ctx.fillStyle = spec.crownGem;
  ctx.fill();
  ctx.stroke();

  // Optional 4-point mini star sparkles beside crown for top tier ('OWNER')
  if (showSparkles) {
    const phase = options.sparklePhase ?? 0;
    const sparkleAlpha = 0.55 + 0.45 * Math.sin(phase * CROWN_TIMING.GLINT_RAD_PER_SEC);
    const sparkleR = Math.max(2.6, height * 0.24);
    ctx.save();
    ctx.globalAlpha *= sparkleAlpha;
    ctx.fillStyle = spec.crownHighlight;
    for (const [sx, sy, mult] of [
      [-halfW * 1.28, -height * 0.95, 1],
      [halfW * 1.24, -height * 0.78, 0.78],
    ] as const) {
      const r = sparkleR * mult;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.32, sy - r * 0.32);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.32, sy + r * 0.32);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.32, sy + r * 0.32);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.32, sy - r * 0.32);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}
