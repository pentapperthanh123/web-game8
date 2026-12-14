import { DRINK_BAR_PALETTE, STAGE_METRICS } from '@shared/config';

const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;
const OUTLINE_CHIBI = 2.5;
const TAU = Math.PI * 2;

const TET_COLORS = {
  RED_MAIN: '#DF5550',
  RED_LIGHT: '#F27C77',
  RED_DEEP: '#B83632',
  GOLD_MAIN: '#F6C85F',
  GOLD_LIGHT: '#FFE89E',
  GOLD_DARK: '#D49A2A',
  PEACH_PINK: '#FF9EB5',
  PEACH_LIGHT: '#FFD6E0',
  PEACH_CENTER: '#F6C85F',
  TRUNK_BROWN: '#7A4E38',
  WOOD_WARM: '#C89F81',
  WOOD_LIGHT: '#E2C3A8',
  NIGHT_SKY_TOP: '#2C2A4A',
  NIGHT_SKY_BOTTOM: '#57466E',
  CITY_SILHOUETTE: '#3A3256',
  SILK_CREAM: '#FFF6E3',
} as const;

const TET_WINDOW_BOUNDS = {
  X: 228,
  Y: 434,
  W: 264,
  H: 196,
  R: 26,
  MID_Y_OFFSET: 96,
} as const;

const LANTERN_BULB_COLORS: readonly string[] = ['#DF5550', '#F6C85F', '#FF9EB5', '#DF5550'];

function drawFivePetalBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  petalFill: string,
  centerFill: string = TET_COLORS.PEACH_CENTER
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = petalFill;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i += 1) {
    const angle = (i * TAU) / 5 - Math.PI * 0.5;
    const px = Math.cos(angle) * (radius * 0.52);
    const py = Math.sin(angle) * (radius * 0.52);
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.44, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.28, 0, TAU);
  ctx.fillStyle = centerFill;
  ctx.fill();
  ctx.restore();
}

/**
 * Chibi Lunar New Year khăn xếp / mấn Tết headpiece with gold medallion & swaying silk side ribbon.
 */
export function drawTetHeadpiece(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  tiltRad = 0,
  swayPhase = 0
): void {
  const ribbonSway = Math.sin(swayPhase) * 2.0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);

  // Back silk ribbon tails
  ctx.beginPath();
  ctx.moveTo(22, -4);
  ctx.quadraticCurveTo(32, 3, 35, 14 + ribbonSway);
  ctx.lineTo(27, 13 + ribbonSway);
  ctx.quadraticCurveTo(25, 4, 18, -2);
  ctx.closePath();
  ctx.fillStyle = TET_COLORS.RED_DEEP;
  ctx.fill();
  ctx.stroke();

  // Layered coiled mấn crown (outer ring)
  ctx.beginPath();
  ctx.moveTo(-29, 0);
  ctx.quadraticCurveTo(-30, -18, 0, -20);
  ctx.quadraticCurveTo(30, -18, 29, 0);
  ctx.quadraticCurveTo(16, 4.5, 0, 3.8);
  ctx.quadraticCurveTo(-16, 4.5, -29, 0);
  ctx.closePath();
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.stroke();

  // Inner rolled coil bands
  ctx.beginPath();
  ctx.moveTo(-22, -4);
  ctx.quadraticCurveTo(0, -14, 22, -4);
  ctx.strokeStyle = TET_COLORS.GOLD_MAIN;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-25, 0);
  ctx.quadraticCurveTo(0, 3.2, 25, 0);
  ctx.strokeStyle = TET_COLORS.GOLD_LIGHT;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Front gold medallion + tiny peach blossom accent
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);
  ctx.beginPath();
  ctx.arc(0, -9, 6.2, 0, TAU);
  ctx.fillStyle = TET_COLORS.GOLD_MAIN;
  ctx.fill();
  ctx.stroke();

  drawFivePetalBlossom(ctx, -14, -8, 4.6, TET_COLORS.PEACH_PINK);

  ctx.restore();
}

/**
 * Lucky red & gold silk neck scarf with swaying tassel ends.
 */
export function drawTetSilkScarf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  swayPhase = 0
): void {
  const sway = Math.sin(swayPhase) * 2.1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI / Math.max(0.55, scale);

  // Hanging silk tails
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.quadraticCurveTo(-11, 13, -13 + sway, 19);
  ctx.lineTo(-5 + sway, 18);
  ctx.quadraticCurveTo(-4, 11, -1, 3);
  ctx.closePath();
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.stroke();

  // Gold hem tip
  ctx.fillStyle = TET_COLORS.GOLD_MAIN;
  ctx.fillRect(-11.5 + sway, 15, 6, 3);

  // Collar band
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 5.5, 0, 0, TAU);
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.stroke();

  // Center gold knot
  ctx.beginPath();
  ctx.arc(0, 2, 4.4, 0, TAU);
  ctx.fillStyle = TET_COLORS.GOLD_MAIN;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawTetWindowMullions(ctx: CanvasRenderingContext2D): void {
  const { X: winX, Y: winY, W: winW, H: winH, R: winR, MID_Y_OFFSET } = TET_WINDOW_BOUNDS;
  const midX = winX + winW * 0.5;
  const midY = winY + MID_Y_OFFSET;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winR);
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = TET_COLORS.WOOD_WARM;
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.strokeStyle = TET_COLORS.WOOD_WARM;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(midX, winY + 3);
  ctx.lineTo(midX, winY + winH - 3);
  ctx.moveTo(winX + 3, midY);
  ctx.lineTo(winX + winW - 3, midY);
  ctx.stroke();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(midX, winY + 3);
  ctx.lineTo(midX, winY + winH - 3);
  ctx.moveTo(winX + 3, midY);
  ctx.lineTo(winX + winW - 3, midY);
  ctx.stroke();
  ctx.restore();
}

const FIREWORK_BURSTS: readonly { x: number; y: number; r: number; color: string }[] = [
  { x: 282, y: 472, r: 22, color: '#FFE89E' },
  { x: 422, y: 486, r: 19, color: '#FF9EB5' },
  { x: 356, y: 458, r: 14, color: '#FFD27D' },
];

/**
 * Evening Lunar New Year window showing warm golden/pink fireworks and distant rooftops.
 */
export function drawTetFireworksWindow(ctx: CanvasRenderingContext2D): void {
  const { X: winX, Y: winY, W: winW, H: winH, R: winR } = TET_WINDOW_BOUNDS;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Deep twilight sky
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winR);
  ctx.clip();

  const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
  skyGrad.addColorStop(0, TET_COLORS.NIGHT_SKY_TOP);
  skyGrad.addColorStop(1, TET_COLORS.NIGHT_SKY_BOTTOM);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX, winY, winW, winH);

  // Soft stars
  ctx.fillStyle = TET_COLORS.GOLD_LIGHT;
  for (let i = 0; i < 8; i += 1) {
    const sx = winX + 20 + ((i * 33) % (winW - 40));
    const sy = winY + 18 + ((i * 23) % 72);
    ctx.beginPath();
    ctx.arc(sx, sy, i % 2 === 0 ? 1.5 : 1.0, 0, TAU);
    ctx.fill();
  }

  // Fireworks bursts
  for (const fw of FIREWORK_BURSTS) {
    ctx.strokeStyle = fw.color;
    ctx.lineWidth = 1.8;
    for (let r = 0; r < 10; r += 1) {
      const ang = (r * TAU) / 10;
      ctx.beginPath();
      ctx.moveTo(fw.x + Math.cos(ang) * 4, fw.y + Math.sin(ang) * 4);
      ctx.lineTo(fw.x + Math.cos(ang) * fw.r, fw.y + Math.sin(ang) * fw.r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(fw.x, fw.y, 2.5, 0, TAU);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Distant curved village rooftops
  ctx.fillStyle = TET_COLORS.CITY_SILHOUETTE;
  ctx.fillRect(winX, winY + winH - 36, winW, 40);
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH - 34);
  ctx.lineTo(winX + 44, winY + winH - 54);
  ctx.lineTo(winX + 96, winY + winH - 34);
  ctx.lineTo(winX + 168, winY + winH - 58);
  ctx.lineTo(winX + 225, winY + winH - 36);
  ctx.lineTo(winX + winW, winY + winH - 46);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.lineTo(winX, winY + winH);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  drawTetWindowMullions(ctx);
  ctx.restore();
}

const PEACH_TREE_BLOSSOMS: readonly { dx: number; dy: number; r: number; fill: string }[] = [
  { dx: -16, dy: -82, r: 7.5, fill: '#FF9EB5' },
  { dx: 12, dy: -92, r: 8.2, fill: '#FFB3C6' },
  { dx: -4, dy: -108, r: 7.8, fill: '#FF9EB5' },
  { dx: 20, dy: -70, r: 7.2, fill: '#FFD6E0' },
  { dx: -22, dy: -62, r: 7.0, fill: '#FFB3C6' },
  { dx: 2, dy: -74, r: 8.0, fill: '#FF9EB5' },
  { dx: 18, dy: -102, r: 6.5, fill: '#FFD6E0' },
];

/**
 * Potted blooming peach-blossom (Hoa Đào) corner tree with hanging lucky red envelopes.
 */
export function drawTetPeachBlossomTree(ctx: CanvasRenderingContext2D, cx: number, baseY: number): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI;

  // Gold-rimmed porcelain pot
  ctx.beginPath();
  ctx.moveTo(-18, -28);
  ctx.lineTo(18, -28);
  ctx.lineTo(13, 0);
  ctx.lineTo(-13, 0);
  ctx.closePath();
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = TET_COLORS.GOLD_MAIN;
  ctx.fillRect(-19, -32, 38, 6);
  ctx.strokeRect(-19, -32, 38, 6);

  // Curved bonsai peach trunk & branches
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.quadraticCurveTo(-8, -60, 4, -84);
  ctx.quadraticCurveTo(10, -98, 2, -110);
  ctx.stroke();

  ctx.strokeStyle = TET_COLORS.TRUNK_BROWN;
  ctx.lineWidth = 4.6;
  ctx.stroke();

  // Side branches
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(-2, -62);
  ctx.quadraticCurveTo(-15, -72, -20, -82);
  ctx.moveTo(2, -74);
  ctx.quadraticCurveTo(16, -80, 21, -92);
  ctx.stroke();
  ctx.strokeStyle = TET_COLORS.TRUNK_BROWN;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Hanging mini lucky red envelopes (Lì xì)
  for (const [ex, ey] of [[-16, -68], [16, -74]] as const) {
    ctx.strokeStyle = TET_COLORS.GOLD_MAIN;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ex, ey - 8);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = TET_COLORS.RED_MAIN;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.fillRect(ex - 4, ey, 8, 11);
    ctx.strokeRect(ex - 4, ey, 8, 11);
  }

  // Blossoms
  for (const b of PEACH_TREE_BLOSSOMS) {
    drawFivePetalBlossom(ctx, b.dx, b.dy, b.r, b.fill);
  }

  ctx.restore();
}

/**
 * Lucky gold coin & peach blossom wall wreath on the right wall.
 */
export function drawTetCoinWreath(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_CHIBI;

  // Outer red braided ring
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, TAU);
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.stroke();

  // Gold coin inner circle
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, TAU);
  ctx.fillStyle = TET_COLORS.GOLD_MAIN;
  ctx.fill();
  ctx.stroke();

  // Classic square coin center hole
  ctx.fillStyle = '#FFF7F2';
  ctx.fillRect(-4.5, -4.5, 9, 9);
  ctx.strokeRect(-4.5, -4.5, 9, 9);

  // Two peach blossoms on top & bottom
  drawFivePetalBlossom(ctx, 0, -19, 6.2, TET_COLORS.PEACH_PINK);
  drawFivePetalBlossom(ctx, 13, 14, 5.4, TET_COLORS.PEACH_LIGHT);

  ctx.restore();
}

/**
 * Red-gold mini lanterns draped along the upper wall shelf.
 */
export function drawTetWallLanterns(
  ctx: CanvasRenderingContext2D,
  shelfX: number,
  shelfY: number,
  shelfW: number
): void {
  const count = 4;
  const step = shelfW / (count + 1);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Draped gold cord
  ctx.strokeStyle = TET_COLORS.GOLD_DARK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(shelfX + 8, shelfY + 2);
  ctx.quadraticCurveTo(shelfX + shelfW * 0.5, shelfY + 12, shelfX + shelfW - 8, shelfY + 2);
  ctx.stroke();

  for (let i = 1; i <= count; i += 1) {
    const lx = shelfX + step * i;
    const sag = Math.sin((i / (count + 1)) * Math.PI) * 8;
    const ly = shelfY + 8 + sag;

    // Gold tassel
    ctx.strokeStyle = TET_COLORS.GOLD_MAIN;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lx, ly + 5);
    ctx.lineTo(lx, ly + 11);
    ctx.stroke();

    // Lantern body
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 6.5, 5.5, 0, 0, TAU);
    ctx.fillStyle = LANTERN_BULB_COLORS[i % LANTERN_BULB_COLORS.length];
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = TET_COLORS.GOLD_MAIN;
    ctx.fillRect(lx - 3.5, ly - 6.5, 7, 2.2);
  }
  ctx.restore();
}

/**
 * Red-gold Lunar New Year plaque frame with blossom corners.
 */
export function drawTetPlaqueFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  innerBg: string
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 5);
  ctx.fillStyle = innerBg;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = TET_COLORS.GOLD_MAIN;
  ctx.stroke();

  drawFivePetalBlossom(ctx, x + 2, y + 4, 5.2, TET_COLORS.PEACH_PINK);
  drawFivePetalBlossom(ctx, x + w - 2, y + h - 4, 5.2, TET_COLORS.GOLD_LIGHT);
  ctx.restore();
}

/**
 * Mini golden apricot (Hoa Mai) pot on the upper decorative shelf.
 */
export function drawTetApricotPot(ctx: CanvasRenderingContext2D, x: number, shelfY: number): void {
  const cx = x + 11;
  ctx.save();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;

  ctx.beginPath();
  ctx.roundRect(x + 2, shelfY - 18, 18, 18, 4);
  ctx.fillStyle = TET_COLORS.RED_MAIN;
  ctx.fill();
  ctx.stroke();

  // Stem
  ctx.beginPath();
  ctx.moveTo(cx, shelfY - 18);
  ctx.lineTo(cx, shelfY - 30);
  ctx.stroke();

  drawFivePetalBlossom(ctx, cx - 6, shelfY - 26, 4.8, TET_COLORS.GOLD_MAIN, '#E05A66');
  drawFivePetalBlossom(ctx, cx + 6, shelfY - 27, 4.8, TET_COLORS.GOLD_LIGHT, '#E05A66');
  drawFivePetalBlossom(ctx, cx, shelfY - 33, 5.4, TET_COLORS.GOLD_MAIN, '#E05A66');
  ctx.restore();
}

/**
 * Counter-front lucky envelopes (Lì xì) & draped gold ribbon.
 */
export function drawTetCounterFrontDecor(
  ctx: CanvasRenderingContext2D,
  _bodyY: number,
  trimY: number,
  _kickY: number
): void {
  const anchors: readonly number[] = [72, 188, 532, 648];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Draped gold festoon
  ctx.strokeStyle = TET_COLORS.GOLD_MAIN;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(20, trimY + 6);
  ctx.quadraticCurveTo(130, trimY + 24, 240, trimY + 6);
  ctx.moveTo(480, trimY + 6);
  ctx.quadraticCurveTo(590, trimY + 24, 700, trimY + 6);
  ctx.stroke();

  for (const ax of anchors) {
    const ay = trimY + 14;
    ctx.fillStyle = TET_COLORS.RED_DEEP;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(ax - 8, ay, 16, 22, 3);
    ctx.fill();
    ctx.stroke();

    // Gold flap & coin seal
    ctx.beginPath();
    ctx.moveTo(ax - 8, ay + 4);
    ctx.lineTo(ax, ay + 10);
    ctx.lineTo(ax + 8, ay + 4);
    ctx.strokeStyle = TET_COLORS.GOLD_MAIN;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ax, ay + 13, 3.2, 0, TAU);
    ctx.fillStyle = TET_COLORS.GOLD_MAIN;
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Delicate peach-blossom & gold-petal trim cap perched on the fridge and espresso machine.
 */
export function drawTetBlossomCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  _depth = 10
): void {
  ctx.save();
  ctx.strokeStyle = TET_COLORS.TRUNK_BROWN;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 1);
  ctx.quadraticCurveTo(x + w * 0.5, y - 4, x + w - 6, y + 1);
  ctx.stroke();

  drawFivePetalBlossom(ctx, x + 12, y - 1, 5.2, TET_COLORS.PEACH_PINK);
  drawFivePetalBlossom(ctx, x + w * 0.5, y - 3, 5.8, TET_COLORS.GOLD_LIGHT);
  drawFivePetalBlossom(ctx, x + w - 12, y - 1, 5.0, TET_COLORS.PEACH_LIGHT);
  ctx.restore();
}

const FOREGROUND_LANTERNS: readonly { x: number; y: number; phase: number }[] = [
  { x: 215, y: 408, phase: 0.2 },
  { x: 360, y: 404, phase: 1.8 },
  { x: 505, y: 408, phase: 3.1 },
];

/**
 * Gently swaying warm-glowing red/gold lanterns along the upper foreground frame.
 */
export function drawTetForegroundLanterns(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
  ctx.save();
  for (const item of FOREGROUND_LANTERNS) {
    const sway = Math.sin(elapsedSec * 2.1 + item.phase) * 0.08;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(sway);

    // Warm soft halo
    ctx.beginPath();
    ctx.arc(0, 12, 16, 0, TAU);
    ctx.fillStyle = 'rgba(255, 224, 140, 0.22)';
    ctx.fill();

    // String & tassel
    ctx.strokeStyle = TET_COLORS.GOLD_DARK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 26);
    ctx.stroke();

    // Lantern globe
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 11, 8.5, 9.5, 0, 0, TAU);
    ctx.fillStyle = TET_COLORS.RED_MAIN;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = TET_COLORS.GOLD_MAIN;
    ctx.fillRect(-4.5, 1, 9, 2.5);
    ctx.fillRect(-4.5, 19, 9, 2.5);

    ctx.restore();
  }
  ctx.restore();
}

// -----------------------------------------------------------------------------
// Pre-allocated falling peach & apricot blossom petals (0 allocations per frame)
// -----------------------------------------------------------------------------

const PETAL_COUNT = 24;

export class AmbientTetPetalsPool {
  private readonly x = new Float32Array(PETAL_COUNT);
  private readonly y = new Float32Array(PETAL_COUNT);
  private readonly speedY = new Float32Array(PETAL_COUNT);
  private readonly driftX = new Float32Array(PETAL_COUNT);
  private readonly size = new Float32Array(PETAL_COUNT);
  private readonly phase = new Float32Array(PETAL_COUNT);
  private initialized = false;

  private seedAll(): void {
    for (let i = 0; i < PETAL_COUNT; i += 1) {
      this.x[i] = ((i * 97 + 41) % (STAGE_METRICS.WIDTH - 40)) + 20;
      this.y[i] = (i * 43) % (STAGE_METRICS.COUNTER_TOP_Y - 20);
      this.speedY[i] = 16 + (i % 5) * 4.2;
      this.driftX[i] = (i % 2 === 0 ? 1 : -1) * (8 + (i % 4) * 2.5);
      this.size[i] = 2.6 + (i % 3) * 0.7;
      this.phase[i] = i * 0.7;
    }
    this.initialized = true;
  }

  public reset(): void {
    this.initialized = false;
  }

  public stepAndDraw(ctx: CanvasRenderingContext2D, dtSec: number, elapsedSec: number): void {
    if (!this.initialized) {
      this.seedAll();
    }
    const maxY = STAGE_METRICS.COUNTER_TOP_Y + 6;
    ctx.save();
    for (let i = 0; i < PETAL_COUNT; i += 1) {
      this.y[i] += this.speedY[i] * dtSec;
      this.x[i] += (this.driftX[i] + Math.sin(elapsedSec * 1.9 + this.phase[i]) * 9) * dtSec;
      if (this.y[i] > maxY) {
        this.y[i] = 44;
        this.x[i] = ((i * 89 + Math.floor(elapsedSec * 23)) % (STAGE_METRICS.WIDTH - 40)) + 20;
      }
      if (this.x[i] < 10) this.x[i] = STAGE_METRICS.WIDTH - 12;
      if (this.x[i] > STAGE_METRICS.WIDTH - 10) this.x[i] = 12;

      const rot = elapsedSec * 1.8 + this.phase[i];
      ctx.save();
      ctx.translate(this.x[i], this.y[i]);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, this.size[i], this.size[i] * 0.58, 0, 0, TAU);
      ctx.fillStyle = i % 3 === 0 ? TET_COLORS.GOLD_LIGHT : TET_COLORS.PEACH_PINK;
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

export const ambientTetPetalsPool = new AmbientTetPetalsPool();
