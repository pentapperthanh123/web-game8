import { DRINK_BAR_PALETTE, STAGE_METRICS } from '@shared/config';
import type { WindowNatureTriggerKind } from '@shared/types';
import type { WindowTimeScene } from '@shared/windowTimePhase';

const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;
const OUTLINE_CHIBI = 2.5;
const TAU = Math.PI * 2;

const NOEL_DECOR_COLORS = {
  HAT_RED: '#E05A66',
  HAT_RED_HIGHLIGHT: '#F18892',
  FUR_WHITE: '#FFFDF9',
  FUR_SHADE: '#F0E9E2',
  PINE_MAIN: '#8FB996',
  PINE_DARK: '#6E9A76',
  PINE_DEEP: '#4E7A58',
  TRUNK_BROWN: '#8D5E46',
  BAUBLE_RED: '#E05A66',
  BAUBLE_GOLD: '#F7C95B',
  BAUBLE_GOLD_DARK: '#DDA63A',
  GIFT_MINT: '#BEE3C6',
  GIFT_CREAM: '#FFF2D6',
  WINDOW_FRAME: '#C89F81',
  WINDOW_FRAME_LIGHT: '#DFBFA5',
  MOON_CREAM: '#FFF4B8',
  FAIRY_WIRE: '#5C4438',
  SNOW_FILL: '#FFFDF9',
  SNOW_TINT: '#E9F4FA',
  SNOW_FLAKE: '#FFFFFF',
  SNOW_FLAKE_TINT: '#DCEFF9',
} as const;

const FAIRY_BULB_PALETTE: readonly string[] = ['#FFE58F', '#FF9AA2', '#BEE8C5', '#FFD166'];
/** Fairy-bulb halo: soft in daylight, brighter and wider after sunset. */
const FAIRY_GLOW = {
  HALO_R: 7.8,
  HALO_ALPHA: 0.32,
  DAY_BOOST: 0.6,
  NIGHT_BOOST: 1.25,
} as const;

/**
 * Chibi pastel Santa hat in local coordinates (origin = center of brim bottom edge, y up is negative).
 * Works cleanly for both the Barista (scale ~1.0) and the Sunflower Frog (scale ~0.52).
 */
export function drawSantaHat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  tiltRad = 0,
  swayPhase = 0
): void {
  const tipBob = Math.sin(swayPhase) * 2.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);

  // 1. Drooping red conical hat body
  ctx.beginPath();
  ctx.moveTo(-27, -2);
  ctx.quadraticCurveTo(-18, -32, 4, -34);
  ctx.quadraticCurveTo(22, -35, 31, -14 + tipBob);
  ctx.quadraticCurveTo(22, -20 + tipBob * 0.5, 14, -14);
  ctx.quadraticCurveTo(24, -8, 27, -2);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.fill();
  ctx.stroke();

  // Soft pastel sheen along left crown curve
  ctx.beginPath();
  ctx.moveTo(-19, -9);
  ctx.quadraticCurveTo(-12, -25, 4, -27);
  ctx.strokeStyle = NOEL_DECOR_COLORS.HAT_RED_HIGHLIGHT;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 2. Fluffy scalloped white fur trim along the brim
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);
  ctx.beginPath();
  ctx.moveTo(-29, 0);
  ctx.quadraticCurveTo(-33, -7, -25, -10);
  ctx.quadraticCurveTo(-14, -14, 0, -13);
  ctx.quadraticCurveTo(14, -14, 25, -10);
  ctx.quadraticCurveTo(33, -7, 29, 0);
  ctx.quadraticCurveTo(16, 4.5, 0, 3.5);
  ctx.quadraticCurveTo(-16, 4.5, -29, 0);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.fill();
  ctx.stroke();

  // Subtle cream shading under the brim
  ctx.beginPath();
  ctx.moveTo(-24, -1.5);
  ctx.quadraticCurveTo(0, 1.8, 24, -1.5);
  ctx.strokeStyle = NOEL_DECOR_COLORS.FUR_SHADE;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // 3. Bouncy white pom-pom at the drooping tip
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);
  ctx.beginPath();
  ctx.arc(33, -11 + tipBob, 7.2, 0, TAU);
  ctx.fillStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Pastel pine garland draped along a wall shelf rim with red & gold ornaments (never covers labels or bottles).
 */
export function drawNoelWallGarland(
  ctx: CanvasRenderingContext2D,
  shelfX: number,
  shelfY: number,
  shelfW: number
): void {
  const swagCount = 4;
  const swagW = shelfW / swagCount;
  const startY = shelfY + 9;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pine foliage swags (dark outline under soft pastel green stroke)
  for (let pass = 0; pass < 3; pass += 1) {
    ctx.beginPath();
    for (let i = 0; i < swagCount; i += 1) {
      const x0 = shelfX + i * swagW + 4;
      const x1 = shelfX + (i + 1) * swagW - 4;
      const midX = (x0 + x1) * 0.5;
      const sagY = startY + 11;
      ctx.moveTo(x0, startY);
      ctx.quadraticCurveTo(midX, sagY, x1, startY);
    }
    if (pass === 0) {
      ctx.lineWidth = 10.5;
      ctx.strokeStyle = OUTLINE;
    } else if (pass === 1) {
      ctx.lineWidth = 6.2;
      ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_DARK;
    } else {
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_MAIN;
    }
    ctx.stroke();
  }

  // Glossy red & gold mini ornaments hanging at each swag trough and join
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  for (let i = 0; i < swagCount; i += 1) {
    const midX = shelfX + (i + 0.5) * swagW;
    const baubleY = startY + 10;
    const isRed = i % 2 === 0;
    ctx.beginPath();
    ctx.arc(midX, baubleY, 4.4, 0, TAU);
    ctx.fillStyle = isRed ? NOEL_DECOR_COLORS.BAUBLE_RED : NOEL_DECOR_COLORS.BAUBLE_GOLD;
    ctx.fill();
    ctx.stroke();

    // Specular dot
    ctx.beginPath();
    ctx.arc(midX - 1.3, baubleY - 1.3, 1.1, 0, TAU);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Small berry accents at the swag tie points
  for (let i = 1; i < swagCount; i += 1) {
    const joinX = shelfX + i * swagW;
    ctx.beginPath();
    ctx.arc(joinX - 2.2, startY + 1.5, 2.3, 0, TAU);
    ctx.arc(joinX + 2.2, startY + 1.5, 2.3, 0, TAU);
    ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_RED;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Festive candy-cane & pine-stitched Noel frame for the "♡ BẮP DAILY ♡" café plaque
 * (replaces the side wreath so neighboring jars stay 100% clear).
 */
export function drawNoelPlaqueFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  innerBg: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Candy-cane striped outer rim (cream base + diagonal pastel crimson stripes clipped to plaque)
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fillStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.lineWidth = 4.6;
  for (let sx = x - h; sx < x + w + h; sx += 12) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h + 2);
    ctx.lineTo(sx + h, y - 2);
    ctx.stroke();
  }
  ctx.restore();

  // Outer chibi border
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // 2. Clean snow-mint inner nameplate + crisp pine dashed inner stitch
  ctx.beginPath();
  ctx.roundRect(x + 4.5, y + 4.5, w - 9, h - 9, 5);
  ctx.fillStyle = innerBg;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([2.5, 2.5]);
  ctx.beginPath();
  ctx.roundRect(x + 7, y + 7, w - 14, h - 14, 3);
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_MAIN;
  ctx.stroke();
  ctx.restore();

  // 3. Tiny holly leaves & berries accent on the top-left corner of the plaque (clear of CACAO jar)
  const hx = x + 6;
  const hy = y + 1;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = NOEL_DECOR_COLORS.PINE_MAIN;
  ctx.beginPath();
  ctx.ellipse(hx - 4.5, hy + 1.5, 4.6, 2.5, -0.45, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(hx + 5, hy - 0.5, 4.6, 2.5, 0.25, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_RED;
  ctx.beginPath();
  ctx.arc(hx - 1.4, hy + 1.2, 2.0, 0, TAU);
  ctx.arc(hx + 1.8, hy + 1.2, 2.0, 0, TAU);
  ctx.arc(hx + 0.2, hy - 1.0, 2.0, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // 4. Tiny golden holiday star sparkle on the top-right corner
  const sx = x + w - 5;
  const sy = y + 1;
  drawStarIcon(ctx, sx, sy, 5.2, 2.3);
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Miniature chibi Christmas pine wreath with red bow & gold berries hung neatly beside the café plaque.
 */
export function drawNoelPlaqueWreath(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const r = 10.2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Scalloped pine ring (outline -> dark pine -> bright pastel pine)
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.lineWidth = 8.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_MAIN;
  ctx.stroke();

  // Tiny gold berries around the wreath
  const berryAngles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.12, Math.PI * 0.88];
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < berryAngles.length; i += 1) {
    const a = berryAngles[i];
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.1, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // Cute pastel red ribbon bow at the bottom
  const bowY = r - 0.5;
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_RED;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-4.2, bowY, 4.2, 2.6, -0.35, 0, TAU);
  ctx.ellipse(4.2, bowY, 4.2, 2.6, 0.35, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, bowY, 2.2, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Soft hand-drawn scalloped snow blanket resting along the top edge of an appliance (fridge / espresso machine).
 */
export function drawSnowCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  depth = 10
): void {
  const puffs = Math.max(3, Math.round(w / 20));
  const step = w / puffs;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(x - 1, y + 3);
  ctx.quadraticCurveTo(x + w * 0.5, y - 5.5, x + w + 1, y + 3);
  ctx.lineTo(x + w + 1, y + depth * 0.45);
  for (let i = puffs - 1; i >= 0; i -= 1) {
    const xRight = x + (i + 1) * step;
    const xLeft = x + i * step;
    const midX = (xLeft + xRight) * 0.5;
    const dip = i % 2 === 0 ? depth : depth * 0.68;
    ctx.quadraticCurveTo(midX, y + dip, xLeft, y + depth * 0.35);
  }
  ctx.closePath();

  ctx.fillStyle = NOEL_DECOR_COLORS.SNOW_FILL;
  ctx.fill();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Gentle pale-blue shading along the upper rim
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 2.5);
  ctx.quadraticCurveTo(x + w * 0.5, y + 5, x + w - 5, y + 2.5);
  ctx.strokeStyle = NOEL_DECOR_COLORS.SNOW_TINT;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.restore();
}

function drawRailPineSwag(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number
): void {
  const midX = (x0 + x1) * 0.5;
  const sagY = y + 9;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let pass = 0; pass < 3; pass += 1) {
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo(midX, sagY, x1, y);
    if (pass === 0) {
      ctx.lineWidth = 9.5;
      ctx.strokeStyle = OUTLINE;
    } else if (pass === 1) {
      ctx.lineWidth = 5.4;
      ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_DARK;
    } else {
      ctx.lineWidth = 3.0;
      ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_MAIN;
    }
    ctx.stroke();
  }

  // Tiny festive gold & red baubles nestled on the pine swag
  const dots: readonly [number, number, string][] = [
    [x0 + (x1 - x0) * 0.25, y + 4, NOEL_DECOR_COLORS.BAUBLE_GOLD],
    [midX, y + 6.5, NOEL_DECOR_COLORS.BAUBLE_RED],
    [x0 + (x1 - x0) * 0.75, y + 4, NOEL_DECOR_COLORS.BAUBLE_GOLD],
  ];
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < dots.length; i += 1) {
    const [dx, dy, color] = dots[i];
    ctx.beginPath();
    ctx.arc(dx, dy, 3.1, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawChristmasStocking(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipX = false,
  tiltRad = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  if (flipX) ctx.scale(-1, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.2;

  // Hanging loop
  ctx.beginPath();
  ctx.arc(-5, -2, 3.5, Math.PI * 0.9, Math.PI * 2.1);
  ctx.stroke();

  // Chibi red sock silhouette (boot + cozy rounded toe pointing right)
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.lineTo(7, 4);
  ctx.lineTo(7, 19);
  ctx.quadraticCurveTo(16, 20, 17, 27);
  ctx.quadraticCurveTo(17, 34, 8, 34);
  ctx.lineTo(-2, 34);
  ctx.quadraticCurveTo(-9, 34, -8, 25);
  ctx.lineTo(-7, 4);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.fill();
  ctx.stroke();

  // Cream heel & toe patches
  ctx.beginPath();
  ctx.arc(11.5, 27.5, 4.6, -Math.PI * 0.45, Math.PI * 0.55);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.GIFT_CREAM;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(-5.5, 28, 3.8, -Math.PI * 0.4, Math.PI * 0.45);
  ctx.fillStyle = NOEL_DECOR_COLORS.GIFT_CREAM;
  ctx.fill();

  // Re-stroke sock outline cleanly over patches
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.lineTo(7, 4);
  ctx.lineTo(7, 19);
  ctx.quadraticCurveTo(16, 20, 17, 27);
  ctx.quadraticCurveTo(17, 34, 8, 34);
  ctx.lineTo(-2, 34);
  ctx.quadraticCurveTo(-9, 34, -8, 25);
  ctx.lineTo(-7, 4);
  ctx.closePath();
  ctx.stroke();

  // Fluffy white cuff on top
  ctx.beginPath();
  ctx.roundRect(-9.5, 0, 19, 8.5, 4);
  ctx.fillStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawCandyCane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tiltRad = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const traceCane = () => {
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(0, 7);
    ctx.arc(5.5, 7, 5.5, Math.PI, 0, false);
  };

  // Outer outline
  traceCane();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 8.4;
  ctx.stroke();

  // White candy body
  traceCane();
  ctx.strokeStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.lineWidth = 4.4;
  ctx.stroke();

  // Festive red candy stripes
  traceCane();
  ctx.strokeStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.lineWidth = 4.2;
  ctx.setLineDash([4.2, 4.4]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawJingleBellHolly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.0;

  // Two pastel pine/holly leaves behind the bell
  ctx.fillStyle = NOEL_DECOR_COLORS.PINE_MAIN;
  ctx.beginPath();
  ctx.ellipse(-8, 2, 7.5, 4.0, -0.45, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(8, 2, 7.5, 4.0, 0.45, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // Chibi golden bell body
  ctx.beginPath();
  ctx.moveTo(-7, 13);
  ctx.quadraticCurveTo(-7.5, 4, 0, 3);
  ctx.quadraticCurveTo(7.5, 4, 7, 13);
  ctx.quadraticCurveTo(9, 16, 8, 17);
  ctx.lineTo(-8, 17);
  ctx.quadraticCurveTo(-9, 16, -7, 13);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.fill();
  ctx.stroke();

  // Bell clapper
  ctx.beginPath();
  ctx.arc(0, 18, 2.6, 0, TAU);
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD_DARK;
  ctx.fill();
  ctx.stroke();

  // Specular highlight on bell
  ctx.beginPath();
  ctx.moveTo(-3.2, 7.5);
  ctx.quadraticCurveTo(-3.5, 11, -3, 13);
  ctx.strokeStyle = 'rgba(255, 253, 244, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Three red holly berries at the top knot
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_RED;
  const berries: readonly [number, number][] = [
    [-2.6, 2.2],
    [2.6, 2.2],
    [0, -0.5],
  ];
  for (let i = 0; i < berries.length; i += 1) {
    ctx.beginPath();
    ctx.arc(berries[i][0], berries[i][1], 2.4, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawMiniGiftBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
  boxColor: string,
  ribbonColor: string
): void {
  const topY = bottomY - h;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.1;

  // Box base
  ctx.beginPath();
  ctx.roundRect(x, topY + 4, w, h - 4, 3);
  ctx.fillStyle = boxColor;
  ctx.fill();
  ctx.stroke();

  // Vertical ribbon
  ctx.fillStyle = ribbonColor;
  ctx.fillRect(x + w * 0.5 - 2.6, topY + 4, 5.2, h - 4);
  ctx.strokeRect(x + w * 0.5 - 2.6, topY + 4, 5.2, h - 4);

  // Lid slightly wider
  ctx.beginPath();
  ctx.roundRect(x - 1.5, topY, w + 3, 6.5, 2.5);
  ctx.fillStyle = boxColor;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ribbonColor;
  ctx.fillRect(x + w * 0.5 - 2.6, topY, 5.2, 6.5);
  ctx.strokeRect(x + w * 0.5 - 2.6, topY, 5.2, 6.5);

  // Ribbon bow loops on top
  const cx = x + w * 0.5;
  ctx.fillStyle = ribbonColor;
  ctx.beginPath();
  ctx.ellipse(cx - 4.2, topY - 2, 4.2, 2.6, -0.35, 0, TAU);
  ctx.ellipse(cx + 4.2, topY - 2, 4.2, 2.6, 0.35, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawStenciledSnowflake(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  const diag = r * 0.72;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 251, 246, 0.42)';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - diag, cy - diag);
  ctx.lineTo(cx + diag, cy + diag);
  ctx.moveTo(cx + diag, cy - diag);
  ctx.lineTo(cx - diag, cy + diag);
  ctx.stroke();
  ctx.restore();
}

/**
 * Festive Noel decorations mounted on the lower counter front panel (flanking the bulletin plaque
 * and along the baseboards). Baked into the counter offscreen cache -> 0 per-frame CPU cost.
 */
export function drawNoelCounterFrontDecor(
  ctx: CanvasRenderingContext2D,
  bodyY: number,
  trimY: number,
  kickY: number
): void {
  const railMidY = trimY + 5;

  // 1. Subtle stenciled snowflakes along the wine-red counter front wood slats
  const flakes: readonly [number, number, number][] = [
    [176, bodyY + 78, 6.2],
    [264, bodyY + 86, 5.0],
    [456, bodyY + 86, 5.0],
    [544, bodyY + 78, 6.2],
  ];
  for (let i = 0; i < flakes.length; i += 1) {
    drawStenciledSnowflake(ctx, flakes[i][0], flakes[i][1], flakes[i][2]);
  }

  // 2. Left rail Noel garland + hanging Christmas stocking + candy cane & jingle bell
  drawRailPineSwag(ctx, 22, 128, railMidY);
  drawChristmasStocking(ctx, 50, trimY + 9, false, -0.1);
  drawCandyCane(ctx, 98, trimY + 12, 0.22);
  drawJingleBellHolly(ctx, 92, trimY + 9);

  // 3. Right rail Noel garland + jingle bell & candy cane + hanging Christmas stocking
  drawRailPineSwag(ctx, STAGE_METRICS.WIDTH - 128, STAGE_METRICS.WIDTH - 22, railMidY);
  drawCandyCane(ctx, STAGE_METRICS.WIDTH - 98, trimY + 12, -0.22);
  drawJingleBellHolly(ctx, STAGE_METRICS.WIDTH - 92, trimY + 9);
  drawChristmasStocking(ctx, STAGE_METRICS.WIDTH - 50, trimY + 9, true, 0.1);

  // 4. Cozy mini Christmas gift boxes perched on far-left & far-right baseboard corners
  drawMiniGiftBox(ctx, 18, kickY, 24, 20, NOEL_DECOR_COLORS.GIFT_MINT, NOEL_DECOR_COLORS.HAT_RED);
  drawMiniGiftBox(ctx, 44, kickY, 18, 15, NOEL_DECOR_COLORS.GIFT_CREAM, NOEL_DECOR_COLORS.PINE_MAIN);

  drawMiniGiftBox(
    ctx,
    STAGE_METRICS.WIDTH - 42,
    kickY,
    24,
    20,
    NOEL_DECOR_COLORS.GIFT_CREAM,
    NOEL_DECOR_COLORS.HAT_RED
  );
  drawMiniGiftBox(
    ctx,
    STAGE_METRICS.WIDTH - 62,
    kickY,
    18,
    15,
    NOEL_DECOR_COLORS.GIFT_MINT,
    NOEL_DECOR_COLORS.BAUBLE_GOLD
  );
}

const NOEL_WINDOW_BOUNDS = {
  X: 228,
  Y: 434,
  W: 264,
  H: 196,
  R: 26,
  MID_Y_OFFSET: 96,
} as const;

interface ArchedWindowStyle {
  frameColor: string;
  ledgeColor: string;
  hasSnowFrost: boolean;
  landscape: 'winter_snow' | 'pastel_cafe';
}

const WINDOW_NATURE_CONFIG = {
  MAX_DT_SEC: 0.1,
  BIRDS: {
    POOL_SIZE: 4,
    FIRST_DELAY_MIN_SEC: 8,
    FIRST_DELAY_MAX_SEC: 18,
    COOLDOWN_MIN_SEC: 18,
    COOLDOWN_MAX_SEC: 38,
    MIN_SPEED_PX: 32,
    MAX_SPEED_PX: 52,
    Y_MIN_PX: 20,
    Y_MAX_PX: 88,
    SPAWN_MARGIN_PX: 22,
    FLAP_FREQ_MIN: 8.0,
    FLAP_FREQ_MAX: 11.5,
    WAVE_AMP_MIN: 2.4,
    WAVE_AMP_MAX: 5.2,
    NIGHT_STAR_THRESHOLD: 0.45,
    RAIN_ALPHA_THRESHOLD: 0.15,
    COLORS: ['#7A5448', '#5E7C94', '#8B6254', '#6E5B7A'] as readonly string[],
    BEAK_COLOR: '#F2A65A',
    BELLY_COLOR: '#FFF5E6',
  },
  WIND: {
    FIRST_DELAY_MIN_SEC: 6,
    FIRST_DELAY_MAX_SEC: 14,
    COOLDOWN_MIN_SEC: 14,
    COOLDOWN_MAX_SEC: 28,
    DURATION_MIN_SEC: 6.5,
    DURATION_MAX_SEC: 11.5,
    RIBBON_COUNT: 4,
    LEAF_COUNT: 16,
    RIBBON_COLOR: 'rgba(255, 255, 255, 0.72)',
    RIBBON_SHADOW_COLOR: 'rgba(195, 224, 240, 0.45)',
    SPRING_LEAF_COLORS: ['#F4A2B8', '#FAD2DC', '#9BD3A8', '#BEE8C5'] as readonly string[],
    WINTER_FLURRY_COLORS: ['#FFFFFF', '#DCEFF9', '#E9F4FA'] as readonly string[],
    NIGHT_DIM_FACTOR: 0.62,
  },
  SHOWER: {
    FIRST_DELAY_MIN_SEC: 38,
    FIRST_DELAY_MAX_SEC: 68,
    COOLDOWN_MIN_SEC: 72,
    COOLDOWN_MAX_SEC: 132,
    DURATION_MIN_SEC: 16,
    DURATION_MAX_SEC: 28,
    FADE_RATE_PER_SEC: 0.7,
    ACTIVE_THRESHOLD: 0.015,
    OVERCAST_TINT: 'rgba(132, 160, 194, 0.24)',
    CLOUD_TINT: '#D8E3EE',
    STREAK_COUNT: 26,
    STREAK_COLOR: 'rgba(232, 245, 255, 0.65)',
    STREAK_MIN_SPEED: 215,
    STREAK_MAX_SPEED: 305,
    STREAK_MIN_LEN: 11,
    STREAK_MAX_LEN: 20,
    STREAK_SLANT_RATIO: 0.2,
    DROPLET_COUNT: 12,
    DROPLET_COLOR: 'rgba(245, 251, 255, 0.72)',
    DROPLET_MIN_SPEED: 11,
    DROPLET_MAX_SPEED: 22,
  },
} as const;

interface WindowBirdSlot {
  active: boolean;
  x: number;
  baseY: number;
  vx: number;
  scale: number;
  flapPhase: number;
  flapFreq: number;
  waveAmp: number;
  wavePhase: number;
  colorIndex: number;
}

interface WindowWindLeafSlot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spinPhase: number;
  spinSpeed: number;
  colorIndex: number;
}

interface WindowRainStreakSlot {
  x: number;
  y: number;
  speed: number;
  length: number;
}

interface WindowGlassDropletSlot {
  x: number;
  y: number;
  speed: number;
  radius: number;
  wobblePhase: number;
}

interface WindowNatureState {
  initialized: boolean;
  lastElapsedSec: number;
  cloudOffsets: number[];
  nextBirdBurstSec: number;
  pendingBirdChirp: boolean;
  birds: WindowBirdSlot[];
  windActive: boolean;
  windStartSec: number;
  windDurationSec: number;
  windDirection: 1 | -1;
  windRibbonY: number[];
  windRibbonPhase: number[];
  nextWindSec: number;
  windLeaves: WindowWindLeafSlot[];
  showerActive: boolean;
  showerEndSec: number;
  nextShowerSec: number;
  rainAlpha: number;
  rainStreaks: WindowRainStreakSlot[];
  glassDroplets: WindowGlassDropletSlot[];
}

function randomInRange(minVal: number, maxVal: number): number {
  return minVal + Math.random() * (maxVal - minVal);
}

function createWindowNatureState(): WindowNatureState {
  const { W: winW, H: winH } = NOEL_WINDOW_BOUNDS;
  const birds: WindowBirdSlot[] = [];
  for (let i = 0; i < WINDOW_NATURE_CONFIG.BIRDS.POOL_SIZE; i += 1) {
    birds.push({
      active: false,
      x: 0,
      baseY: 40,
      vx: 36,
      scale: 1,
      flapPhase: 0,
      flapFreq: 8.5,
      waveAmp: 3,
      wavePhase: 0,
      colorIndex: 0,
    });
  }

  const windLeaves: WindowWindLeafSlot[] = [];
  for (let i = 0; i < WINDOW_NATURE_CONFIG.WIND.LEAF_COUNT; i += 1) {
    windLeaves.push({
      x: (i / WINDOW_NATURE_CONFIG.WIND.LEAF_COUNT) * winW,
      y: 24 + ((i * 37) % (winH - 42)),
      vx: 44 + (i % 4) * 11,
      vy: 14 + (i % 3) * 6,
      size: 2.2 + (i % 3) * 0.65,
      spinPhase: i * 1.1,
      spinSpeed: 3.0 + (i % 4) * 0.8,
      colorIndex: i,
    });
  }

  const rainStreaks: WindowRainStreakSlot[] = [];
  for (let i = 0; i < WINDOW_NATURE_CONFIG.SHOWER.STREAK_COUNT; i += 1) {
    rainStreaks.push({
      x: ((i * 41) % (winW + 40)) - 20,
      y: (i * 29) % winH,
      speed: randomInRange(WINDOW_NATURE_CONFIG.SHOWER.STREAK_MIN_SPEED, WINDOW_NATURE_CONFIG.SHOWER.STREAK_MAX_SPEED),
      length: randomInRange(WINDOW_NATURE_CONFIG.SHOWER.STREAK_MIN_LEN, WINDOW_NATURE_CONFIG.SHOWER.STREAK_MAX_LEN),
    });
  }

  const glassDroplets: WindowGlassDropletSlot[] = [];
  for (let i = 0; i < WINDOW_NATURE_CONFIG.SHOWER.DROPLET_COUNT; i += 1) {
    glassDroplets.push({
      x: 16 + ((i * 53) % (winW - 32)),
      y: 12 + ((i * 37) % (winH - 36)),
      speed: randomInRange(WINDOW_NATURE_CONFIG.SHOWER.DROPLET_MIN_SPEED, WINDOW_NATURE_CONFIG.SHOWER.DROPLET_MAX_SPEED),
      radius: 1.4 + (i % 2) * 0.55,
      wobblePhase: i * 1.3,
    });
  }

  return {
    initialized: false,
    lastElapsedSec: 0,
    cloudOffsets: [],
    nextBirdBurstSec: 0,
    pendingBirdChirp: false,
    birds,
    windActive: false,
    windStartSec: 0,
    windDurationSec: 8,
    windDirection: 1,
    windRibbonY: [38, 72, 114],
    windRibbonPhase: [0, 1.8, 3.4],
    nextWindSec: 0,
    windLeaves,
    showerActive: false,
    showerEndSec: 0,
    nextShowerSec: 0,
    rainAlpha: 0,
    rainStreaks,
    glassDroplets,
  };
}

const windowNatureState = createWindowNatureState();

function resetWindowNatureTimers(state: WindowNatureState, elapsedSec: number): void {
  state.initialized = true;
  state.lastElapsedSec = elapsedSec;
  for (let i = 0; i < NOEL_SKY.CLOUDS.length; i += 1) {
    state.cloudOffsets[i] = NOEL_SKY.CLOUDS[i][3];
  }
  state.nextBirdBurstSec =
    elapsedSec + randomInRange(WINDOW_NATURE_CONFIG.BIRDS.FIRST_DELAY_MIN_SEC, WINDOW_NATURE_CONFIG.BIRDS.FIRST_DELAY_MAX_SEC);
  state.nextWindSec =
    elapsedSec + randomInRange(WINDOW_NATURE_CONFIG.WIND.FIRST_DELAY_MIN_SEC, WINDOW_NATURE_CONFIG.WIND.FIRST_DELAY_MAX_SEC);
  state.nextShowerSec =
    elapsedSec + randomInRange(WINDOW_NATURE_CONFIG.SHOWER.FIRST_DELAY_MIN_SEC, WINDOW_NATURE_CONFIG.SHOWER.FIRST_DELAY_MAX_SEC);
  state.windActive = false;
  state.showerActive = false;
  state.rainAlpha = 0;
  for (let i = 0; i < state.birds.length; i += 1) {
    state.birds[i].active = false;
  }
}

function spawnBirdFlock(state: WindowNatureState): void {
  const cfg = WINDOW_NATURE_CONFIG.BIRDS;
  const count = 2 + Math.floor(Math.random() * (cfg.POOL_SIZE - 1));
  const direction = Math.random() < 0.5 ? 1 : -1;
  const startX = direction > 0 ? -cfg.SPAWN_MARGIN_PX : NOEL_WINDOW_BOUNDS.W + cfg.SPAWN_MARGIN_PX;
  const leadY = randomInRange(cfg.Y_MIN_PX, cfg.Y_MAX_PX);
  const baseSpeed = randomInRange(cfg.MIN_SPEED_PX, cfg.MAX_SPEED_PX);

  for (let i = 0; i < count; i += 1) {
    const bird = state.birds[i];
    const xLag = i * (14 + Math.random() * 8) * direction;
    const spreadSign = i % 2 === 1 ? -1 : 1;
    const ySpread = i === 0 ? 0 : spreadSign * (8 + Math.random() * 6);
    bird.active = true;
    bird.x = startX - xLag;
    bird.baseY = Math.max(cfg.Y_MIN_PX, Math.min(cfg.Y_MAX_PX + 10, leadY + ySpread));
    bird.vx = direction * (baseSpeed + randomInRange(-3, 4));
    bird.scale = randomInRange(0.78, 1.08);
    bird.flapPhase = Math.random() * TAU;
    bird.flapFreq = randomInRange(cfg.FLAP_FREQ_MIN, cfg.FLAP_FREQ_MAX);
    bird.waveAmp = randomInRange(cfg.WAVE_AMP_MIN, cfg.WAVE_AMP_MAX);
    bird.wavePhase = Math.random() * TAU;
    bird.colorIndex = i % cfg.COLORS.length;
  }
  state.pendingBirdChirp = true;
}

function startWindGust(state: WindowNatureState, elapsedSec: number): void {
  const cfg = WINDOW_NATURE_CONFIG.WIND;
  const { W: winW, H: winH } = NOEL_WINDOW_BOUNDS;
  const direction: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  state.windActive = true;
  state.windStartSec = elapsedSec;
  state.windDurationSec = randomInRange(cfg.DURATION_MIN_SEC, cfg.DURATION_MAX_SEC);
  state.windDirection = direction;

  for (let i = 0; i < cfg.RIBBON_COUNT; i += 1) {
    state.windRibbonY[i] = 28 + i * 38 + randomInRange(-8, 10);
    state.windRibbonPhase[i] = Math.random() * TAU;
  }

  for (let i = 0; i < state.windLeaves.length; i += 1) {
    const leaf = state.windLeaves[i];
    leaf.x = randomInRange(0, winW);
    leaf.y = randomInRange(14, winH - 26);
    leaf.vx = direction * randomInRange(62, 108);
    leaf.vy = randomInRange(6, 18);
    leaf.spinPhase = Math.random() * TAU;
  }
}

function stepWindowNatureState(
  elapsedSec: number,
  dtSec: number,
  isWeatherRaining: boolean,
  scene: Readonly<WindowTimeScene>
): number {
  const state = windowNatureState;
  if (!state.initialized || elapsedSec < state.lastElapsedSec - 0.5) {
    resetWindowNatureTimers(state, elapsedSec);
  }
  const dt = Math.min(Math.max(dtSec, 0), WINDOW_NATURE_CONFIG.MAX_DT_SEC);
  state.lastElapsedSec = elapsedSec;

  // 0. Smooth, constant-rate cloud drift integration (never multiplies elapsedSec by varying boost)
  const cloudLane = NOEL_WINDOW_BOUNDS.W + NOEL_SKY.CLOUD_HALF_W * 4;
  for (let i = 0; i < NOEL_SKY.CLOUDS.length; i += 1) {
    const speed = NOEL_SKY.CLOUDS[i][2];
    state.cloudOffsets[i] = (state.cloudOffsets[i] + speed * dt) % cloudLane;
  }

  // 1. Passing rain shower scheduler + smooth rain alpha envelope
  const showerCfg = WINDOW_NATURE_CONFIG.SHOWER;
  if (!state.showerActive && elapsedSec >= state.nextShowerSec) {
    state.showerActive = true;
    state.showerEndSec = elapsedSec + randomInRange(showerCfg.DURATION_MIN_SEC, showerCfg.DURATION_MAX_SEC);
  } else if (state.showerActive && elapsedSec >= state.showerEndSec) {
    state.showerActive = false;
    state.nextShowerSec = elapsedSec + randomInRange(showerCfg.COOLDOWN_MIN_SEC, showerCfg.COOLDOWN_MAX_SEC);
  }

  const targetRainAlpha = isWeatherRaining || state.showerActive ? 1 : 0;
  const alphaDelta = dt * showerCfg.FADE_RATE_PER_SEC;
  if (state.rainAlpha < targetRainAlpha) {
    state.rainAlpha = Math.min(1, state.rainAlpha + alphaDelta);
  } else if (state.rainAlpha > targetRainAlpha) {
    state.rainAlpha = Math.max(0, state.rainAlpha - alphaDelta);
  }

  // 2. Step rain streaks & glass droplets while visible
  const { W: winW, H: winH } = NOEL_WINDOW_BOUNDS;
  if (state.rainAlpha > showerCfg.ACTIVE_THRESHOLD) {
    for (let i = 0; i < state.rainStreaks.length; i += 1) {
      const s = state.rainStreaks[i];
      s.x -= s.speed * showerCfg.STREAK_SLANT_RATIO * dt;
      s.y += s.speed * dt;
      if (s.y > winH + 12) {
        s.y = -s.length;
        s.x = randomInRange(-10, winW + 44);
      }
    }
    for (let i = 0; i < state.glassDroplets.length; i += 1) {
      const d = state.glassDroplets[i];
      d.y += d.speed * dt;
      d.wobblePhase += dt * 3.1;
      if (d.y > winH - 6) {
        d.y = randomInRange(6, 36);
        d.x = randomInRange(14, winW - 14);
      }
    }
  }

  // 3. Step active birds & schedule next non-rain daytime flock
  let anyBirdActive = false;
  const margin = WINDOW_NATURE_CONFIG.BIRDS.SPAWN_MARGIN_PX + 12;
  for (let i = 0; i < state.birds.length; i += 1) {
    const bird = state.birds[i];
    if (!bird.active) continue;
    bird.x += bird.vx * dt;
    bird.flapPhase += bird.flapFreq * dt;
    bird.wavePhase += 2.2 * dt;
    if (bird.x < -margin || bird.x > winW + margin) {
      bird.active = false;
      continue;
    }
    anyBirdActive = true;
  }

  const canSpawnBirds =
    !anyBirdActive &&
    elapsedSec >= state.nextBirdBurstSec &&
    state.rainAlpha < WINDOW_NATURE_CONFIG.BIRDS.RAIN_ALPHA_THRESHOLD &&
    scene.starAlpha < WINDOW_NATURE_CONFIG.BIRDS.NIGHT_STAR_THRESHOLD;
  if (canSpawnBirds) {
    spawnBirdFlock(state);
    state.nextBirdBurstSec =
      elapsedSec + randomInRange(WINDOW_NATURE_CONFIG.BIRDS.COOLDOWN_MIN_SEC, WINDOW_NATURE_CONFIG.BIRDS.COOLDOWN_MAX_SEC);
  }

  // 4. Step wind gusts & schedule next breeze
  if (!state.windActive && elapsedSec >= state.nextWindSec) {
    startWindGust(state, elapsedSec);
  }
  if (!state.windActive) return 0;

  const gustProgress = (elapsedSec - state.windStartSec) / Math.max(state.windDurationSec, 0.1);
  if (gustProgress >= 1) {
    state.windActive = false;
    state.nextWindSec =
      elapsedSec + randomInRange(WINDOW_NATURE_CONFIG.WIND.COOLDOWN_MIN_SEC, WINDOW_NATURE_CONFIG.WIND.COOLDOWN_MAX_SEC);
    return 0;
  }

  for (let i = 0; i < state.windLeaves.length; i += 1) {
    const leaf = state.windLeaves[i];
    leaf.x += leaf.vx * dt;
    leaf.y += leaf.vy * dt + Math.sin(elapsedSec * 3.1 + i) * 7 * dt;
    leaf.spinPhase += leaf.spinSpeed * dt;
    if (leaf.x > winW + 10) leaf.x = -10;
    if (leaf.x < -10) leaf.x = winW + 10;
    if (leaf.y > winH - 8) {
      leaf.y = randomInRange(8, 52);
      leaf.x = state.windDirection > 0 ? randomInRange(-10, winW * 0.75) : randomInRange(winW * 0.25, winW + 10);
    }
  }

  return Math.sin(gustProgress * Math.PI);
}

const NOEL_WINDOW_STYLE: ArchedWindowStyle = {
  frameColor: NOEL_DECOR_COLORS.WINDOW_FRAME,
  ledgeColor: NOEL_DECOR_COLORS.WINDOW_FRAME_LIGHT,
  hasSnowFrost: true,
  landscape: 'winter_snow',
};

const PASTEL_CAFE_WINDOW_STYLE: ArchedWindowStyle = {
  frameColor: '#E8C6B6',
  ledgeColor: '#F6E2D7',
  hasSnowFrost: false,
  landscape: 'pastel_cafe',
};

/** Wooden crossbars, optional frost ledge & inner opening rim drawn on top of sky life. */
function drawWindowMullions(
  ctx: CanvasRenderingContext2D,
  frameColor: string,
  hasSnowFrost: boolean
): void {
  const { X: winX, Y: winY, W: winW, H: winH, R: winR, MID_Y_OFFSET } = NOEL_WINDOW_BOUNDS;
  const midX = winX + winW * 0.5;
  const midY = winY + MID_Y_OFFSET;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winR);
  ctx.clip();

  ctx.fillStyle = frameColor;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.fillRect(midX - 4.5, winY, 9, winH);
  ctx.strokeRect(midX - 4.5, winY, 9, winH);
  ctx.fillRect(winX, midY - 4, winW, 8);
  ctx.strokeRect(winX, midY - 4, winW, 8);

  if (hasSnowFrost) {
    // Soft snow frost resting atop the horizontal muntin
    ctx.fillStyle = NOEL_DECOR_COLORS.SNOW_FILL;
    ctx.beginPath();
    ctx.roundRect(winX + 8, midY - 7.5, midX - winX - 18, 5, 2.5);
    ctx.roundRect(midX + 10, midY - 7.5, winX + winW - midX - 18, 5, 2.5);
    ctx.fill();
  }
  ctx.restore();

  // Crisp inner window opening border
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winR);
  ctx.lineWidth = OUTLINE_CHIBI;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();
}

/** Window-local sky layout: sun / moon size, the stars' spots, the drifting clouds' lanes. */
const NOEL_SKY = {
  SUN_R: 12,
  SUN_GLOW_R: 34,
  SUN_GLOW_ALPHA: 0.55,
  MOON_X: 42,
  MOON_Y: 34,
  /** [x, y, radius] in window px; the first two are the ones that peek out at sunset. */
  STARS: [
    [168, 26, 4.4],
    [46, 72, 2.8],
    [86, 28, 3.8],
    [214, 46, 3.6],
    [236, 24, 3.0],
    [196, 74, 3.2],
    [24, 52, 2.4],
    [104, 62, 2.6],
    [182, 50, 2.5],
    [246, 68, 3.3],
  ] as readonly (readonly [number, number, number])[],
  STAR_TWINKLE_RAD_PER_SEC: 2.4,
  /** [lane y, scale, speed px/s, start offset px]: slow clouds above the hills, drifting left to right. */
  CLOUDS: [
    [30, 1.0, 5.5, 0],
    [62, 0.75, 8, 150],
    [92, 0.6, 4, 260],
  ] as readonly (readonly [number, number, number, number])[],
  CLOUD_HALF_W: 26,
} as const;

function traceSkyStar(ctx: CanvasRenderingContext2D, sx: number, sy: number, sr: number): void {
  ctx.beginPath();
  ctx.moveTo(sx, sy - sr);
  ctx.quadraticCurveTo(sx + sr * 0.25, sy - sr * 0.25, sx + sr, sy);
  ctx.quadraticCurveTo(sx + sr * 0.25, sy + sr * 0.25, sx, sy + sr);
  ctx.quadraticCurveTo(sx - sr * 0.25, sy + sr * 0.25, sx - sr, sy);
  ctx.quadraticCurveTo(sx - sr * 0.25, sy - sr * 0.25, sx, sy - sr);
}

/** Puffy chibi cloud centred on (cx, cy): three bumps on a flat base. */
function traceCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number): void {
  const w = NOEL_SKY.CLOUD_HALF_W * scale;
  ctx.beginPath();
  ctx.moveTo(cx - w, cy);
  ctx.arc(cx - w * 0.55, cy - 2 * scale, 8 * scale, Math.PI * 0.95, Math.PI * 1.75);
  ctx.arc(cx, cy - 7 * scale, 11 * scale, Math.PI * 1.15, Math.PI * 1.9);
  ctx.arc(cx + w * 0.55, cy - 2 * scale, 8.5 * scale, Math.PI * 1.3, Math.PI * 0.05);
  ctx.lineTo(cx + w, cy + 4 * scale);
  ctx.lineTo(cx - w, cy + 4 * scale);
  ctx.closePath();
}

function drawWinterWindowLandscape(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  winX: number,
  winY: number,
  winW: number,
  winH: number
): void {
  const { palette } = scene;
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + 150);
  ctx.quadraticCurveTo(winX + 75, winY + 128, winX + 148, winY + 148);
  ctx.quadraticCurveTo(winX + 212, winY + 164, winX + winW, winY + 138);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.fillStyle = palette.hillFar;
  ctx.fill();

  const farPines: readonly [number, number, number][] = [
    [winX + 34, winY + 154, 0.9],
    [winX + 60, winY + 148, 0.72],
    [winX + 206, winY + 156, 0.85],
    [winX + 234, winY + 148, 1.0],
  ];
  ctx.fillStyle = palette.pine;
  for (let i = 0; i < farPines.length; i += 1) {
    const [px, py, sc] = farPines[i];
    ctx.beginPath();
    ctx.moveTo(px, py - 24 * sc);
    ctx.lineTo(px + 10 * sc, py);
    ctx.lineTo(px - 10 * sc, py);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px, py - 32 * sc);
    ctx.lineTo(px + 7.5 * sc, py - 12 * sc);
    ctx.lineTo(px - 7.5 * sc, py - 12 * sc);
    ctx.closePath();
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + 170);
  ctx.quadraticCurveTo(winX + 95, winY + 158, winX + 185, winY + 172);
  ctx.quadraticCurveTo(winX + 235, winY + 178, winX + winW, winY + 166);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.fillStyle = palette.hillNear;
  ctx.fill();
}

function drawPastelCafeLandscape(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  winX: number,
  winY: number,
  winW: number,
  winH: number
): void {
  const { palette } = scene;
  // Soft rolling pastel meadow far hill
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + 148);
  ctx.quadraticCurveTo(winX + 76, winY + 128, winX + 150, winY + 148);
  ctx.quadraticCurveTo(winX + 214, winY + 164, winX + winW, winY + 138);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.fillStyle = palette.meadowFar;
  ctx.fill();

  // Fluffy rounded pastel café trees & subtle cherry blossom accents in the left/right panes
  const trees: readonly [number, number, number, boolean][] = [
    [winX + 34, winY + 148, 0.95, true],
    [winX + 64, winY + 146, 0.72, false],
    [winX + 204, winY + 152, 0.8, false],
    [winX + 234, winY + 144, 1.0, true],
  ];
  for (let i = 0; i < trees.length; i += 1) {
    const [tx, ty, sc, hasBlossom] = trees[i];
    ctx.fillStyle = palette.treeCanopy;
    ctx.beginPath();
    ctx.arc(tx, ty - 14 * sc, 11 * sc, 0, TAU);
    ctx.arc(tx - 8 * sc, ty - 8 * sc, 8 * sc, 0, TAU);
    ctx.arc(tx + 8 * sc, ty - 8 * sc, 8 * sc, 0, TAU);
    ctx.fill();
    if (hasBlossom) {
      ctx.fillStyle = palette.blossom;
      ctx.beginPath();
      ctx.arc(tx - 4 * sc, ty - 15 * sc, 3.2 * sc, 0, TAU);
      ctx.arc(tx + 5 * sc, ty - 10 * sc, 2.8 * sc, 0, TAU);
      ctx.arc(tx + 1 * sc, ty - 20 * sc, 2.5 * sc, 0, TAU);
      ctx.fill();
    }
  }

  // Near pastel meadow hill
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX, winY + 168);
  ctx.quadraticCurveTo(winX + 95, winY + 156, winX + 185, winY + 170);
  ctx.quadraticCurveTo(winX + 235, winY + 176, winX + winW, winY + 164);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.closePath();
  ctx.fillStyle = palette.meadowNear;
  ctx.fill();
}

/**
 * Shared arched window renderer behind the Barista (y: 434..630, x: 228..492), lit by the time of day:
 * dawn / day / sunset / night sky, the sun on its path or the crescent moon, and theme-matched hills.
 */
function drawArchedTimeWindow(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  style: ArchedWindowStyle
): void {
  const { palette } = scene;
  const { X: winX, Y: winY, W: winW, H: winH, R: winR } = NOEL_WINDOW_BOUNDS;
  const midX = winX + winW * 0.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer wall shadow
  ctx.beginPath();
  ctx.roundRect(winX - 5, winY - 3, winW + 10, winH + 10, winR + 4);
  ctx.fillStyle = 'rgba(110, 74, 58, 0.14)';
  ctx.fill();

  // Outer warm wooden / pastel frame
  ctx.beginPath();
  ctx.roundRect(winX - 7, winY - 7, winW + 14, winH + 14, winR + 5);
  ctx.fillStyle = style.frameColor;
  ctx.fill();
  ctx.lineWidth = OUTLINE_CHIBI;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Clipped interior sky & vista
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winR);
  ctx.clip();

  // 1. Sky gradient for the time of day (every phase stays light enough to keep Barista's dark hair crisp)
  const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.55, palette.skyMid);
  skyGrad.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX, winY, winW, winH);

  // 2. Sun on its path (right pane, clear of Barista's head)
  if (scene.sunAlpha > 0.01) {
    const sunX = winX + winW * scene.sunX;
    const sunY = winY + winH * scene.sunY;
    ctx.globalAlpha = scene.sunAlpha * NOEL_SKY.SUN_GLOW_ALPHA;
    const glow = ctx.createRadialGradient(sunX, sunY, NOEL_SKY.SUN_R * 0.6, sunX, sunY, NOEL_SKY.SUN_GLOW_R);
    glow.addColorStop(0, palette.sunGlow);
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, NOEL_SKY.SUN_GLOW_R, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = scene.sunAlpha;
    ctx.fillStyle = palette.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, NOEL_SKY.SUN_R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(sunX - 3.5, sunY - 3.5, NOEL_SKY.SUN_R * 0.38, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 3. Cute pastel crescent moon + soft moonlight halo (upper left pane) at night
  if (scene.moonAlpha > 0.01) {
    const moonX = winX + NOEL_SKY.MOON_X;
    const moonY = winY + NOEL_SKY.MOON_Y;
    ctx.globalAlpha = scene.moonAlpha * 0.35;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 32);
    moonGlow.addColorStop(0, NOEL_DECOR_COLORS.MOON_CREAM);
    moonGlow.addColorStop(1, 'rgba(255, 244, 184, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 32, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = scene.moonAlpha;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 13, 0, TAU);
    ctx.fillStyle = NOEL_DECOR_COLORS.MOON_CREAM;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(moonX + 6, moonY - 3, 11.5, 0, TAU);
    ctx.fillStyle = palette.skyTop;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 4. Theme-specific hills & trees
  if (style.landscape === 'winter_snow') {
    drawWinterWindowLandscape(ctx, scene, winX, winY, winW, winH);
  } else {
    drawPastelCafeLandscape(ctx, scene, winX, winY, winW, winH);
  }

  // 5. Soft diagonal glass reflection sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(winX + 28, winY);
  ctx.lineTo(winX + 68, winY);
  ctx.lineTo(winX + 16, winY + winH);
  ctx.lineTo(winX - 24, winY + winH);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // 6. Cross mullions + crisp inner frame rim
  drawWindowMullions(ctx, style.frameColor, style.hasSnowFrost);

  // Windowsill ledge at bottom
  ctx.beginPath();
  ctx.roundRect(winX - 13, winY + winH + 2, winW + 26, 11, 5);
  ctx.fillStyle = style.ledgeColor;
  ctx.fill();
  ctx.stroke();

  // Warm interior glow halo centered behind Barista head so she pops cleanly against the glass
  const warmHalo = ctx.createRadialGradient(midX, 530, 18, midX, 530, 96);
  warmHalo.addColorStop(0, 'rgba(255, 240, 200, 0.34)');
  warmHalo.addColorStop(0.65, 'rgba(255, 232, 188, 0.12)');
  warmHalo.addColorStop(1, 'rgba(255, 232, 188, 0)');
  ctx.fillStyle = warmHalo;
  ctx.beginPath();
  ctx.arc(midX, 530, 96, 0, TAU);
  ctx.fill();

  ctx.restore();
}

export function drawNoelWinterWindow(ctx: CanvasRenderingContext2D, scene: Readonly<WindowTimeScene>): void {
  drawArchedTimeWindow(ctx, scene, NOEL_WINDOW_STYLE);
}

export function drawPastelCafeWindow(ctx: CanvasRenderingContext2D, scene: Readonly<WindowTimeScene>): void {
  drawArchedTimeWindow(ctx, scene, PASTEL_CAFE_WINDOW_STYLE);
}

function drawWindowBirds(ctx: CanvasRenderingContext2D): void {
  const { X: winX, Y: winY } = NOEL_WINDOW_BOUNDS;
  const cfg = WINDOW_NATURE_CONFIG.BIRDS;
  const birds = windowNatureState.birds;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < birds.length; i += 1) {
    const bird = birds[i];
    if (!bird.active) continue;
    const bx = winX + bird.x;
    const by = winY + bird.baseY + Math.sin(bird.wavePhase) * bird.waveAmp;
    const sc = bird.scale;
    const dir = bird.vx >= 0 ? 1 : -1;
    const wingSpan = 8.4 * sc;
    const flapWave = Math.sin(bird.flapPhase) * 0.78 + Math.sin(bird.flapPhase * 0.5) * 0.22;
    const tipY = by - flapWave * 4.8 * sc;
    const midY = by - 3.4 * sc - flapWave * 1.8 * sc;
    const color = cfg.COLORS[bird.colorIndex % cfg.COLORS.length];

    // Subtle soft air flutter trail behind flying bird
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.1 * sc;
    ctx.beginPath();
    ctx.moveTo(bx - dir * 5 * sc, by + 1 * sc);
    ctx.lineTo(bx - dir * 13 * sc, by + 1.5 * sc);
    ctx.stroke();

    // Wings
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.0 * sc;
    ctx.beginPath();
    ctx.moveTo(bx - wingSpan, tipY);
    ctx.quadraticCurveTo(bx - wingSpan * 0.42, midY, bx, by);
    ctx.quadraticCurveTo(bx + wingSpan * 0.42, midY, bx + wingSpan, tipY);
    ctx.stroke();

    // Plump chibi bird body + cream belly + tiny beak
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(bx, by + 0.8 * sc, 3.2 * sc, 2.2 * sc, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = cfg.BELLY_COLOR;
    ctx.beginPath();
    ctx.ellipse(bx + dir * 0.4 * sc, by + 1.5 * sc, 2.0 * sc, 1.1 * sc, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = cfg.BEAK_COLOR;
    ctx.beginPath();
    ctx.moveTo(bx + dir * 2.8 * sc, by + 0.1 * sc);
    ctx.lineTo(bx + dir * 5.0 * sc, by + 0.8 * sc);
    ctx.lineTo(bx + dir * 2.8 * sc, by + 1.5 * sc);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function tracePointedLeaf(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number
): void {
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.quadraticCurveTo(0, -width, length, 0);
  ctx.quadraticCurveTo(0, width, -length, 0);
  ctx.closePath();
}

function drawWindowWindGust(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  elapsedSec: number,
  windEnvelope: number,
  style: ArchedWindowStyle
): void {
  if (windEnvelope <= 0.02) return;
  const state = windowNatureState;
  const cfg = WINDOW_NATURE_CONFIG.WIND;
  const { X: winX, Y: winY, W: winW, H: winH } = NOEL_WINDOW_BOUNDS;
  const isNightDim = scene.starAlpha > 0.35;
  const visibilityScale = isNightDim ? cfg.NIGHT_DIM_FACTOR : 1;
  const dir = state.windDirection;

  ctx.save();
  ctx.lineCap = 'round';

  // 1. Sleek tapered breeze air-streaks zooming across the window panes
  const streakCount = 8;
  for (let i = 0; i < streakCount; i += 1) {
    const speedFactor = 0.95 + (i % 3) * 0.28;
    const laneProgress = (elapsedSec * speedFactor + i * 0.17) % 1;
    const travel = dir > 0 ? laneProgress : 1 - laneProgress;
    const streakLen = 46 + (i % 4) * 16;
    const rx = winX - streakLen + travel * (winW + streakLen * 2);
    const ry = winY + 18 + ((i * 23) % (winH - 42)) + Math.sin(elapsedSec * 4.5 + i) * 2.5;
    const endX = rx + streakLen * dir;
    const endY = ry + 4.5;
    const fadeAlpha = windEnvelope * visibilityScale * Math.sin(laneProgress * Math.PI) * 0.58;

    const grad = ctx.createLinearGradient(rx, ry, endX, endY);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.5, `rgba(255, 255, 255, ${fadeAlpha.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.15 + (i % 2) * 0.45;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(
      (rx + endX) * 0.5,
      (ry + endY) * 0.5 - 2.2,
      endX,
      endY
    );
    ctx.stroke();
  }

  // 2. Pointed fluttering leaves & sakura petals swept horizontally by the gust
  const palette = style.landscape === 'winter_snow' ? cfg.WINTER_FLURRY_COLORS : cfg.SPRING_LEAF_COLORS;
  for (let i = 0; i < state.windLeaves.length; i += 1) {
    const leaf = state.windLeaves[i];
    const lx = winX + leaf.x;
    const ly = winY + leaf.y;
    const flutterAngle = dir * 0.25 + Math.sin(leaf.spinPhase * 1.4) * 0.65;
    const leafLen = leaf.size * 1.65;
    const leafWid = leaf.size * (0.42 + 0.38 * Math.abs(Math.cos(leaf.spinPhase)));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(flutterAngle);
    ctx.globalAlpha = windEnvelope * 0.88 * visibilityScale;
    ctx.fillStyle = palette[leaf.colorIndex % palette.length];
    tracePointedLeaf(ctx, leafLen, leafWid);
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 68, 56, 0.26)';
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Subtle blossom rustle over pastel café tree crowns during gusts
  if (style.landscape === 'pastel_cafe') {
    const swayX = Math.sin(elapsedSec * 7.5) * 3.4 * windEnvelope * dir;
    ctx.globalAlpha = windEnvelope * 0.72 * visibilityScale;
    ctx.fillStyle = scene.palette.blossom;
    ctx.beginPath();
    ctx.arc(winX + 34 + swayX, winY + 132, 3.2, 0, TAU);
    ctx.arc(winX + 41 + swayX * 0.8, winY + 138, 2.6, 0, TAU);
    ctx.arc(winX + 234 + swayX * 1.1, winY + 126, 3.4, 0, TAU);
    ctx.arc(winX + 227 + swayX * 0.9, winY + 133, 2.7, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

function drawWindowRainShower(
  ctx: CanvasRenderingContext2D,
  rainAlpha: number,
  style: ArchedWindowStyle
): void {
  const cfg = WINDOW_NATURE_CONFIG.SHOWER;
  if (rainAlpha <= cfg.ACTIVE_THRESHOLD) return;
  const state = windowNatureState;
  const { X: winX, Y: winY } = NOEL_WINDOW_BOUNDS;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = cfg.STREAK_COLOR;
  ctx.lineWidth = style.landscape === 'winter_snow' ? 1.6 : 1.25;
  ctx.globalAlpha = rainAlpha * 0.85;

  ctx.beginPath();
  for (let i = 0; i < state.rainStreaks.length; i += 1) {
    const s = state.rainStreaks[i];
    const sx = winX + s.x;
    const sy = winY + s.y;
    const drawLen = style.landscape === 'winter_snow' ? s.length * 0.45 : s.length;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - drawLen * cfg.STREAK_SLANT_RATIO, sy + drawLen);
  }
  ctx.stroke();

  if (style.landscape !== 'winter_snow') {
    ctx.fillStyle = cfg.DROPLET_COLOR;
    for (let i = 0; i < state.glassDroplets.length; i += 1) {
      const d = state.glassDroplets[i];
      const dx = winX + d.x + Math.sin(d.wobblePhase) * 0.9;
      const dy = winY + d.y;
      ctx.globalAlpha = rainAlpha * 0.72;
      ctx.beginPath();
      ctx.arc(dx, dy, d.radius, 0, TAU);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Per-frame life in the window sky (clipped to the glass): drifting clouds, twinkling stars,
 * occasional non-looping bird flocks, wind gusts with petals, and passing outdoor rain showers.
 * Redraws the mullions on top, so everything happens outdoors behind the panes.
 */
function drawWindowSkyLife(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  elapsedSec: number,
  style: ArchedWindowStyle,
  dtSec = 1 / 30,
  isWeatherRaining = false
): void {
  const windEnvelope = stepWindowNatureState(elapsedSec, dtSec, isWeatherRaining, scene);
  const rainAlpha = windowNatureState.rainAlpha;
  const starCount = Math.min(scene.starCount, NOEL_SKY.STARS.length);
  const hasStars = starCount > 0 && scene.starAlpha > 0.01;
  const hasClouds = scene.cloudAlpha > 0.02 || rainAlpha > WINDOW_NATURE_CONFIG.SHOWER.ACTIVE_THRESHOLD;
  const hasBirds = windowNatureState.birds.some((bird) => bird.active);
  const hasWind = windEnvelope > 0.02;
  const hasRain = rainAlpha > WINDOW_NATURE_CONFIG.SHOWER.ACTIVE_THRESHOLD;
  if (!hasStars && !hasClouds && !hasBirds && !hasWind && !hasRain) return;

  const { X: winX, Y: winY, W: winW, H: winH, R: winR } = NOEL_WINDOW_BOUNDS;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winR);
  ctx.clip();

  if (hasStars) {
    const starRainDim = 1 - rainAlpha * 0.65;
    ctx.fillStyle = NOEL_DECOR_COLORS.MOON_CREAM;
    for (let i = 0; i < starCount; i += 1) {
      const [sx, sy, sr] = NOEL_SKY.STARS[i];
      const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * NOEL_SKY.STAR_TWINKLE_RAD_PER_SEC + i * 1.7);
      ctx.globalAlpha = scene.starAlpha * twinkle * starRainDim;
      traceSkyStar(ctx, winX + sx, winY + sy, sr * (0.85 + 0.15 * twinkle));
      ctx.fill();
    }
  }

  if (hasRain) {
    ctx.globalAlpha = rainAlpha;
    ctx.fillStyle = WINDOW_NATURE_CONFIG.SHOWER.OVERCAST_TINT;
    ctx.fillRect(winX, winY, winW, winH);
  }

  if (hasClouds) {
    const cloudBoost = Math.max(scene.cloudAlpha, rainAlpha * 0.72);
    ctx.globalAlpha = cloudBoost;
    ctx.fillStyle = rainAlpha > 0.35 ? WINDOW_NATURE_CONFIG.SHOWER.CLOUD_TINT : scene.palette.cloud;
    for (let i = 0; i < NOEL_SKY.CLOUDS.length; i += 1) {
      const [laneY, scale] = NOEL_SKY.CLOUDS[i];
      const cx = winX - NOEL_SKY.CLOUD_HALF_W * 2 + windowNatureState.cloudOffsets[i];
      traceCloud(ctx, cx, winY + laneY, scale);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  if (hasBirds) {
    drawWindowBirds(ctx);
  }
  if (hasWind) {
    drawWindowWindGust(ctx, scene, elapsedSec, windEnvelope, style);
  }
  if (hasRain) {
    drawWindowRainShower(ctx, rainAlpha, style);
  }

  ctx.restore();
  drawWindowMullions(ctx, style.frameColor, style.hasSnowFrost);
}

export function consumePendingBirdChirp(): boolean {
  if (!windowNatureState.pendingBirdChirp) return false;
  windowNatureState.pendingBirdChirp = false;
  return true;
}

export function getWindowNatureAudioState(): { isWindActive: boolean; isShowerActive: boolean } {
  return {
    isWindActive: windowNatureState.windActive,
    isShowerActive: windowNatureState.rainAlpha > WINDOW_NATURE_CONFIG.SHOWER.ACTIVE_THRESHOLD,
  };
}

export function triggerManualWindowNature(kind: WindowNatureTriggerKind): void {
  const state = windowNatureState;
  const nowSec = state.lastElapsedSec;
  if (kind === 'birds') {
    spawnBirdFlock(state);
    state.nextBirdBurstSec =
      nowSec + randomInRange(WINDOW_NATURE_CONFIG.BIRDS.COOLDOWN_MIN_SEC, WINDOW_NATURE_CONFIG.BIRDS.COOLDOWN_MAX_SEC);
    return;
  }
  if (kind === 'wind') {
    startWindGust(state, nowSec);
    return;
  }
  state.showerActive = true;
  state.showerEndSec =
    nowSec + randomInRange(WINDOW_NATURE_CONFIG.SHOWER.DURATION_MIN_SEC, WINDOW_NATURE_CONFIG.SHOWER.DURATION_MAX_SEC);
}

export function drawNoelWindowSkyLife(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  elapsedSec: number,
  dtSec = 1 / 30,
  isWeatherRaining = false
): void {
  drawWindowSkyLife(ctx, scene, elapsedSec, NOEL_WINDOW_STYLE, dtSec, isWeatherRaining);
}

export function drawPastelCafeWindowSkyLife(
  ctx: CanvasRenderingContext2D,
  scene: Readonly<WindowTimeScene>,
  elapsedSec: number,
  dtSec = 1 / 30,
  isWeatherRaining = false
): void {
  drawWindowSkyLife(ctx, scene, elapsedSec, PASTEL_CAFE_WINDOW_STYLE, dtSec, isWeatherRaining);
}

export function drawNoelFramedWindowMullions(ctx: CanvasRenderingContext2D): void {
  drawWindowMullions(ctx, NOEL_WINDOW_STYLE.frameColor, NOEL_WINDOW_STYLE.hasSnowFrost);
}

export function drawPastelFramedWindowMullions(ctx: CanvasRenderingContext2D): void {
  drawWindowMullions(ctx, PASTEL_CAFE_WINDOW_STYLE.frameColor, PASTEL_CAFE_WINDOW_STYLE.hasSnowFrost);
}

function drawStarIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function traceFluffyTreeTier(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  halfW: number,
  scallopCount: number
): void {
  const h = bottomY - topY;
  const edgeY = bottomY - 5;
  const stepW = (halfW * 2) / scallopCount;

  ctx.beginPath();
  ctx.moveTo(cx, topY);
  // Gently convex right pine slope
  ctx.quadraticCurveTo(cx + halfW * 0.62, topY + h * 0.44, cx + halfW, edgeY);
  // Fluffy downward-bulging rounded bough scallops from right to left
  for (let i = scallopCount - 1; i >= 0; i -= 1) {
    const xRight = cx - halfW + (i + 1) * stepW;
    const xLeft = cx - halfW + i * stepW;
    const midX = (xRight + xLeft) * 0.5;
    const dipY = i === 0 || i === scallopCount - 1 ? bottomY + 3.5 : bottomY + 5.5;
    const joinY = i === 0 ? edgeY : bottomY - 2;
    ctx.quadraticCurveTo(midX, dipY, xLeft, joinY);
  }
  // Gently convex left pine slope back to peak
  ctx.quadraticCurveTo(cx - halfW * 0.62, topY + h * 0.44, cx, topY);
  ctx.closePath();
}

/**
 * Plump, fluffy chibi Christmas tree placed in the left wall nook behind the counter (clear of frog,
 * topping board, and Barista). Baked into the resting backdrop cache -> 0 per-frame CPU cost.
 */
export function drawNoelMiniTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI;

  // Trunk & festive red-and-gold planter pot
  ctx.fillStyle = NOEL_DECOR_COLORS.TRUNK_BROWN;
  ctx.fillRect(cx - 6.5, baseY - 24, 13, 14);
  ctx.strokeRect(cx - 6.5, baseY - 24, 13, 14);

  ctx.beginPath();
  ctx.roundRect(cx - 17, baseY - 15, 34, 15, 4.5);
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.fill();
  ctx.stroke();

  // Golden pot rim band
  ctx.beginPath();
  ctx.roundRect(cx - 19, baseY - 17, 38, 5.5, 2.8);
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_CHIBI;

  // 3 plump fluffy pine tiers (bottom -> mid -> top) with soft inner highlights
  const tiers: readonly {
    topY: number;
    bottomY: number;
    halfW: number;
    scallops: number;
    fill: string;
    highlight: string;
    garlandHalfW: number;
    garlandY: number;
  }[] = [
    {
      topY: baseY - 68,
      bottomY: baseY - 23,
      halfW: 37,
      scallops: 4,
      fill: NOEL_DECOR_COLORS.PINE_DEEP,
      highlight: NOEL_DECOR_COLORS.PINE_DARK,
      garlandHalfW: 25,
      garlandY: baseY - 35,
    },
    {
      topY: baseY - 98,
      bottomY: baseY - 51,
      halfW: 30,
      scallops: 3,
      fill: NOEL_DECOR_COLORS.PINE_DARK,
      highlight: NOEL_DECOR_COLORS.PINE_MAIN,
      garlandHalfW: 19,
      garlandY: baseY - 63,
    },
    {
      topY: baseY - 124,
      bottomY: baseY - 80,
      halfW: 22,
      scallops: 3,
      fill: NOEL_DECOR_COLORS.PINE_MAIN,
      highlight: '#A9CFAF',
      garlandHalfW: 12,
      garlandY: baseY - 92,
    },
  ];

  for (let i = 0; i < tiers.length; i += 1) {
    const t = tiers[i];
    traceFluffyTreeTier(ctx, cx, t.topY, t.bottomY, t.halfW, t.scallops);
    ctx.fillStyle = t.fill;
    ctx.fill();

    // Soft bright pastel highlight along left-upper canopy inside the tier clip
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(cx - t.halfW * 0.25, t.topY + (t.bottomY - t.topY) * 0.45, t.halfW * 0.55, (t.bottomY - t.topY) * 0.48, -0.25, 0, TAU);
    ctx.fillStyle = t.highlight;
    ctx.fill();

    // Curved beaded gold garland strictly clipped inside the pine silhouette
    ctx.strokeStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - t.garlandHalfW, t.garlandY - 3);
    ctx.quadraticCurveTo(cx, t.garlandY + 6, cx + t.garlandHalfW, t.garlandY - 2);
    ctx.stroke();

    // Delicate pastel snow dusting along scalloped bottom tips
    ctx.strokeStyle = 'rgba(255, 253, 249, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - t.halfW * 0.68, t.bottomY - 1.5);
    ctx.quadraticCurveTo(cx - t.halfW * 0.34, t.bottomY + 2.5, cx, t.bottomY - 1);
    ctx.quadraticCurveTo(cx + t.halfW * 0.34, t.bottomY + 2.5, cx + t.halfW * 0.68, t.bottomY - 1.5);
    ctx.stroke();
    ctx.restore();

    // Crisp outer chibi outline
    traceFluffyTreeTier(ctx, cx, t.topY, t.bottomY, t.halfW, t.scallops);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = OUTLINE_CHIBI;
    ctx.stroke();
  }

  // Glossy chibi ornaments with specular shine dots
  const baubles: readonly [number, number, string][] = [
    [cx - 6, baseY - 94, NOEL_DECOR_COLORS.BAUBLE_RED],
    [cx + 8, baseY - 88, NOEL_DECOR_COLORS.BAUBLE_GOLD],
    [cx - 13, baseY - 64, NOEL_DECOR_COLORS.FUR_WHITE],
    [cx + 3, baseY - 60, NOEL_DECOR_COLORS.BAUBLE_RED],
    [cx + 15, baseY - 58, NOEL_DECOR_COLORS.BAUBLE_GOLD],
    [cx - 18, baseY - 36, NOEL_DECOR_COLORS.BAUBLE_RED],
    [cx - 1, baseY - 33, NOEL_DECOR_COLORS.BAUBLE_GOLD],
    [cx + 16, baseY - 35, NOEL_DECOR_COLORS.FUR_WHITE],
  ];
  for (let i = 0; i < baubles.length; i += 1) {
    const [bx, by, color] = baubles[i];
    ctx.beginPath();
    ctx.arc(bx, by, 3.8, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Specular highlight dot
    ctx.beginPath();
    ctx.arc(bx - 1.1, by - 1.1, 1.0, 0, TAU);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Plump golden star topper with warm halo
  const starY = baseY - 129;
  const starGlow = ctx.createRadialGradient(cx, starY, 2, cx, starY, 19);
  starGlow.addColorStop(0, 'rgba(255, 232, 130, 0.78)');
  starGlow.addColorStop(1, 'rgba(255, 232, 130, 0)');
  ctx.fillStyle = starGlow;
  ctx.beginPath();
  ctx.arc(cx, starY, 19, 0, TAU);
  ctx.fill();

  drawStarIcon(ctx, cx, starY, 10.8, 5.2);
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  ctx.fill();
  ctx.stroke();

  // Mini gift boxes tucked beside tree pot
  drawMiniGiftBox(ctx, cx - 36, baseY, 18, 15, NOEL_DECOR_COLORS.GIFT_CREAM, NOEL_DECOR_COLORS.HAT_RED);
  drawMiniGiftBox(ctx, cx + 18, baseY, 16, 13, NOEL_DECOR_COLORS.GIFT_MINT, NOEL_DECOR_COLORS.BAUBLE_GOLD);

  ctx.restore();
}

/**
 * Larger chibi Christmas wall wreath for the open right wall nook (balancing the left mini tree).
 */
export function drawNoelWallWreath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
): void {
  const r = 22;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pine ring (outline -> deep pine -> soft pastel pine highlight)
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.lineWidth = 15;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 10.2;
  ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_DARK;
  ctx.stroke();
  ctx.lineWidth = 5.4;
  ctx.strokeStyle = NOEL_DECOR_COLORS.PINE_MAIN;
  ctx.stroke();

  // Red & gold berries around the wreath
  const ornaments: readonly [number, string][] = [
    [-Math.PI * 0.8, NOEL_DECOR_COLORS.BAUBLE_RED],
    [-Math.PI * 0.2, NOEL_DECOR_COLORS.BAUBLE_RED],
    [Math.PI * 0.15, NOEL_DECOR_COLORS.BAUBLE_GOLD],
    [Math.PI * 0.85, NOEL_DECOR_COLORS.BAUBLE_GOLD],
    [Math.PI * 0.5, NOEL_DECOR_COLORS.BAUBLE_RED],
  ];
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < ornaments.length; i += 1) {
    const a = ornaments[i][0];
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 3.4, 0, TAU);
    ctx.fillStyle = ornaments[i][1];
    ctx.fill();
    ctx.stroke();
  }

  // Hanging mini golden bell inside center of wreath
  ctx.beginPath();
  ctx.moveTo(-5.5, 4);
  ctx.quadraticCurveTo(-5.5, -4, 0, -4.5);
  ctx.quadraticCurveTo(5.5, -4, 5.5, 4);
  ctx.lineTo(-5.5, 4);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.lineWidth = 1.8;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 5, 2.0, 0, TAU);
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD_DARK;
  ctx.fill();
  ctx.stroke();

  // Big festive red bow at the top of the wreath
  const bowY = -r;
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(-8.5, bowY, 8.2, 4.8, -0.3, 0, TAU);
  ctx.ellipse(8.5, bowY, 8.2, 4.8, 0.3, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, bowY, 3.6, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Festive red Poinsettia potted plant on the upper shelf (replaces the default pink-pot green plant).
 */
export function drawNoelPoinsettiaPlant(
  ctx: CanvasRenderingContext2D,
  x: number,
  shelfY: number
): void {
  const cx = x + 11;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;

  // Festive pine-green planter pot with gold rim band
  ctx.beginPath();
  ctx.roundRect(x, shelfY - 22, 22, 22, 5);
  ctx.fillStyle = NOEL_DECOR_COLORS.PINE_DARK;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.fillRect(x + 2, shelfY - 17, 18, 4);

  // Back green leaves
  ctx.fillStyle = NOEL_DECOR_COLORS.PINE_MAIN;
  ctx.beginPath();
  ctx.ellipse(cx - 9, shelfY - 25, 6.2, 3.6, -0.45, 0, TAU);
  ctx.ellipse(cx + 9, shelfY - 25, 6.2, 3.6, 0.45, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // Bright red Poinsettia petals
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  const petals: readonly [number, number, number][] = [
    [-6, -28, -0.6],
    [6, -28, 0.6],
    [0, -33, 0],
    [-4, -24, -0.2],
    [4, -24, 0.2],
  ];
  for (let i = 0; i < petals.length; i += 1) {
    ctx.beginPath();
    ctx.ellipse(cx + petals[i][0], shelfY + petals[i][1], 5.2, 3.1, petals[i][2], 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // Tiny gold berry cluster center
  ctx.fillStyle = NOEL_DECOR_COLORS.BAUBLE_GOLD;
  ctx.beginPath();
  ctx.arc(cx, shelfY - 28, 2.4, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Cozy striped red-and-white chibi winter scarf for Sunflower Frog and Maneki Neko.
 */
export function drawNoelScarf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  swayPhase = 0
): void {
  const tailSwing = Math.sin(swayPhase) * 2.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);

  // Hanging scarf tail on right side
  ctx.beginPath();
  ctx.moveTo(6, 2);
  ctx.quadraticCurveTo(13 + tailSwing * 0.5, 9, 14 + tailSwing, 18);
  ctx.lineTo(7 + tailSwing * 0.7, 19);
  ctx.quadraticCurveTo(6, 11, 2, 4);
  ctx.closePath();
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.fill();
  ctx.stroke();

  // White stripe on tail
  ctx.beginPath();
  ctx.moveTo(6.5 + tailSwing * 0.4, 12);
  ctx.lineTo(12.2 + tailSwing * 0.6, 11.2);
  ctx.strokeStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Cozy neck wrap
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);
  ctx.beginPath();
  ctx.roundRect(-16, -4.5, 32, 9.5, 4.8);
  ctx.fillStyle = NOEL_DECOR_COLORS.HAT_RED;
  ctx.fill();
  ctx.stroke();

  // Cute festive white vertical stripes across the neck wrap
  ctx.fillStyle = NOEL_DECOR_COLORS.FUR_WHITE;
  ctx.fillRect(-9.5, -3.2, 3.2, 6.8);
  ctx.fillRect(0.5, -3.2, 3.2, 6.8);
  ctx.fillRect(9.2, -3.2, 3.0, 6.8);

  // Re-stroke neck wrap edge cleanly
  ctx.beginPath();
  ctx.roundRect(-16, -4.5, 32, 9.5, 4.8);
  ctx.stroke();

  ctx.restore();
}

/**
 * Warm twinkling fairy string lights draped gracefully under the lower shelf and along the upper arch.
 * `lampWarmth` (0 by day .. 1 at night, from the window's time of day) makes the glow softer in daylight and
 * warmer and wider once the sun goes down. Lightweight (zero per-frame allocations) at 30 FPS.
 */
export function drawNoelFairyLights(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  lampWarmth = 1
): void {
  const glowBoost = FAIRY_GLOW.DAY_BOOST + (FAIRY_GLOW.NIGHT_BOOST - FAIRY_GLOW.DAY_BOOST) * lampWarmth;
  const haloR = FAIRY_GLOW.HALO_R * (0.8 + 0.2 * glowBoost);
  const swags: readonly { x0: number; x1: number; y0: number; sag: number; count: number }[] = [
    { x0: 162, x1: 360, y0: 411, sag: 14, count: 6 },
    { x0: 360, x1: 558, y0: 411, sag: 14, count: 6 },
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Delicate dark cocoa wire
  ctx.strokeStyle = NOEL_DECOR_COLORS.FAIRY_WIRE;
  ctx.lineWidth = 1.6;
  for (let s = 0; s < swags.length; s += 1) {
    const sw = swags[s];
    const midX = (sw.x0 + sw.x1) * 0.5;
    ctx.beginPath();
    ctx.moveTo(sw.x0, sw.y0);
    ctx.quadraticCurveTo(midX, sw.y0 + sw.sag, sw.x1, sw.y0);
    ctx.stroke();
  }

  // Warm twinkling fairy bulbs along each wire
  let bulbIdx = 0;
  for (let s = 0; s < swags.length; s += 1) {
    const sw = swags[s];
    const midX = (sw.x0 + sw.x1) * 0.5;
    const midY = sw.y0 + sw.sag;
    for (let i = 1; i <= sw.count; i += 1) {
      const t = i / (sw.count + 1);
      const inv = 1 - t;
      const bx = inv * inv * sw.x0 + 2 * inv * t * midX + t * t * sw.x1;
      const by = inv * inv * sw.y0 + 2 * inv * t * midY + t * t * sw.y0 + 3.2;
      const color = FAIRY_BULB_PALETTE[bulbIdx % FAIRY_BULB_PALETTE.length];
      const pulse = 0.58 + 0.42 * Math.sin(elapsedSec * 2.8 + bulbIdx * 1.15);
      bulbIdx += 1;

      // Soft warm glow halo
      ctx.globalAlpha = Math.min(1, FAIRY_GLOW.HALO_ALPHA * pulse * glowBoost);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx, by, haloR, 0, TAU);
      ctx.fill();

      // Bulb body
      ctx.globalAlpha = 0.72 + 0.28 * pulse;
      ctx.beginPath();
      ctx.arc(bx, by, 3.0, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
  }

  ctx.restore();
}

interface AmbientSnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
  swayAmp: number;
  isFlake: boolean;
}

const MAX_AMBIENT_SNOW_PARTICLES = 25;
const SNOW_MIN_X = NOEL_WINDOW_BOUNDS.X - 8;
const SNOW_MAX_X = NOEL_WINDOW_BOUNDS.X + NOEL_WINDOW_BOUNDS.W + 8;
const SNOW_MIN_Y = NOEL_WINDOW_BOUNDS.Y - 4;
const SNOW_MAX_Y = NOEL_WINDOW_BOUNDS.Y + NOEL_WINDOW_BOUNDS.H + 4;

/**
 * Fixed 25-particle snowfall pool clipped strictly inside the winter window glass (0 allocations at 30 FPS).
 * Redraws the window mullions on top so snowflakes realistically drift outside behind the window panes.
 */
export class AmbientSnowPool {
  private readonly particles: AmbientSnowParticle[] = [];
  private isActive = false;

  constructor() {
    for (let i = 0; i < MAX_AMBIENT_SNOW_PARTICLES; i += 1) {
      this.particles.push({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: 2.5,
        alpha: 0.7,
        phase: 0,
        swayAmp: 6,
        isFlake: false,
      });
    }
    this.seedAll();
  }

  private seedParticle(p: AmbientSnowParticle, index: number, scatterY: boolean): void {
    const frac = (index + 0.5) / MAX_AMBIENT_SNOW_PARTICLES;
    const spanX = SNOW_MAX_X - SNOW_MIN_X;
    p.x = SNOW_MIN_X + ((index * 67 + 19) % spanX);
    p.y = scatterY
      ? SNOW_MIN_Y + frac * (SNOW_MAX_Y - SNOW_MIN_Y)
      : SNOW_MIN_Y - 4 - (index % 5) * 4;
    p.vx = 8 + (index % 4) * 2.8;
    p.vy = 18 + (index % 5) * 5.2;
    p.isFlake = index % 4 === 0;
    p.r = p.isFlake ? 3.4 + (index % 2) * 1.1 : 1.9 + (index % 3) * 0.85;
    p.alpha = p.isFlake ? 0.92 : 0.68 + (index % 3) * 0.12;
    p.phase = index * 0.9;
    p.swayAmp = 4 + (index % 3) * 2.5;
  }

  private seedAll(): void {
    for (let i = 0; i < this.particles.length; i += 1) {
      this.seedParticle(this.particles[i], i, true);
    }
  }

  public reset(): void {
    if (!this.isActive) return;
    this.isActive = false;
    this.seedAll();
  }

  public stepAndDraw(ctx: CanvasRenderingContext2D, dtSec: number, elapsedSec: number): void {
    if (!this.isActive) {
      this.isActive = true;
      this.seedAll();
    }
    const clampedDt = Math.min(0.1, Math.max(0, dtSec));
    const { X: winX, Y: winY, W: winW, H: winH, R: winR } = NOEL_WINDOW_BOUNDS;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(winX, winY, winW, winH, winR);
    ctx.clip();
    ctx.lineCap = 'round';

    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      if (p.y > SNOW_MAX_Y) {
        this.seedParticle(p, i, false);
      }
      if (p.x > SNOW_MAX_X) {
        p.x = SNOW_MIN_X + (p.x - SNOW_MAX_X);
      }

      const drawX = p.x + Math.sin(elapsedSec * 1.4 + p.phase) * p.swayAmp;
      const drawY = p.y;
      ctx.globalAlpha = p.alpha;

      if (p.isFlake) {
        ctx.strokeStyle = NOEL_DECOR_COLORS.SNOW_FLAKE;
        ctx.lineWidth = 1.5;
        const arm = p.r;
        const diag = arm * 0.72;
        ctx.beginPath();
        ctx.moveTo(drawX - arm, drawY);
        ctx.lineTo(drawX + arm, drawY);
        ctx.moveTo(drawX, drawY - arm);
        ctx.lineTo(drawX, drawY + arm);
        ctx.moveTo(drawX - diag, drawY - diag);
        ctx.lineTo(drawX + diag, drawY + diag);
        ctx.moveTo(drawX + diag, drawY - diag);
        ctx.lineTo(drawX - diag, drawY + diag);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(drawX, drawY, p.r, 0, TAU);
        ctx.fillStyle = i % 2 === 0 ? NOEL_DECOR_COLORS.SNOW_FLAKE : NOEL_DECOR_COLORS.SNOW_FLAKE_TINT;
        ctx.fill();
      }
    }
    ctx.restore();

    // Redraw wooden crossbars & inner window rim over the snow so snowfall stays outside the panes
    drawWindowMullions(ctx, NOEL_WINDOW_STYLE.frameColor, NOEL_WINDOW_STYLE.hasSnowFrost);
  }
}

export const ambientSnowPool = new AmbientSnowPool();

