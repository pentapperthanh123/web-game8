import { DRINK_BAR_PALETTE, FROG_MASCOT, STAGE_METRICS } from '@shared/config';
import { DANCE_BEATS_PER_COUNT, DANCE_CUES, isBeatInRanges } from '@shared/danceCatalog';
import type { DanceFace, DanceMotion } from './danceChoreography';
import { drawDanceSparkleStar, drawFloatingHeart, drawShoutBubble } from './drawDanceHands';
import { getCupidAim, resolveCupidAimAngle } from './cupidTargets';
import { drawTalkingMouth } from './talkingMouth';

const OUTLINE = DRINK_BAR_PALETTE.OUTLINE;

/** Signature moments come from DANCE_CUES (shared with the choreography and the music). */
const CUPID_FX = {
  /** Hearts in the arrow's trail. */
  ARROW_TRAIL_HEARTS: 5,
  /** Hearts in the burst where the arrow lands on the cat or a guest. */
  IMPACT_HEARTS: 6,
  /** Share of the bow-to-target distance the arrow keeps flying straight along the aim before curving in. */
  FLIGHT_CURVE_SHARE: 0.45,
  /** Part of that straight run kept when the target is perpendicular to the aim. */
  FLIGHT_MIN_REACH_SHARE: 0.35,
  /** Line segments of the curved speed ribbon. */
  STREAK_SEGMENTS: 8,
  BOW_HALF_HEIGHT: 30,
  BOW_BULGE: 16,
  HEART_COLORS: ['#F0788C', '#FF5E7E', '#FF8FA3'],
} as const;

const IDOL_FX = {
  RIBBON_COLORS: ['#FF7EB6', '#70D6FF'],
  STAR_COLORS: ['#FFD166', '#FF7EB6', '#70D6FF'],
} as const;

const HORSE_FX = {
  ROPE: '#C8893E',
  DUST: 'rgba(230, 205, 170, 0.9)',
  LOOP_RX: 30,
  LOOP_RY: 9,
  /** The lasso rope shows while the raised hand is this far above the head center (px). */
  LASSO_MIN_RAISE_PX: 20,
  /** The "HEY!" bubble floats at least this far above the head center (px). */
  SHOUT_ABOVE_HEAD_PX: 56,
} as const;

const APT_FX = {
  FLOOR_COLORS: ['#FF4F8B', '#FFD23F', '#3DDBD9', '#9B7BFF'],
  HEART_COLORS: ['#FF5E8E', '#FF8FB1', '#FFB3C7'],
  /** Hearts rising beside the head while the palms are pillowed on a cheek, and in the finale burst. */
  CHEEK_HEARTS: 3,
  FINALE_HEARTS: 6,
  /** "FUNK!" bubble: never lower than this far above the head center. */
  SHOUT_ABOVE_HEAD_PX: 56,
} as const;

const STAGE_FX_LAYOUT = {
  BEAM_TOP_Y: 86,
  BEAM_BOTTOM_Y: 660,
  FLOOR_RING_Y: STAGE_METRICS.COUNTER_TOP_Y - 12,
  FLOOR_RING_RX: 78,
  FLOOR_RING_RY: 16,
} as const;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return `rgba(255, 190, 210, ${alpha.toFixed(3)})`;
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(255, 190, 210, ${alpha.toFixed(3)})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

const FACE = {
  BLUSH: 'rgba(244, 139, 163, 0.55)',
  IDOL_BLUSH: 'rgba(255, 118, 162, 0.72)',
  MOUTH: '#E47B92',
  /** Eye centers (head-local) and the mouth line. */
  EYE_X: 14,
  EYE_Y: 5,
  MOUTH_Y: 14,
} as const;

function fillBlush(ctx: CanvasRenderingContext2D, color: string, scale: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(-20, 12, 7.5 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 7.5 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

function strokeHappyEye(ctx: CanvasRenderingContext2D, x: number): void {
  ctx.beginPath();
  ctx.arc(x, FACE.EYE_Y, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
  ctx.stroke();
}

/** ">" wink on the screen-right eye. */
function strokeWinkEye(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(19, 2);
  ctx.lineTo(10, 5.5);
  ctx.lineTo(19, 9);
  ctx.stroke();
}

function fillOpenSmile(ctx: CanvasRenderingContext2D, width: number): void {
  ctx.beginPath();
  ctx.arc(0, FACE.MOUTH_Y, width, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = FACE.MOUTH;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/**
 * Ninja focus eye: a flat upper lid over a dark half-moon pupil, with a small eyeliner flick at the outer
 * corner. Reads cool and focused, never angry (no slanted brows). `side` -1 = screen-left eye.
 */
function drawFocusEye(ctx: CanvasRenderingContext2D, side: -1 | 1): void {
  const x = side * FACE.EYE_X;
  ctx.beginPath();
  ctx.ellipse(x, FACE.EYE_Y + 0.6, 4.9, 4.4, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = OUTLINE;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + side * 1.7, FACE.EYE_Y + 2.4, 1.25, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - side * 5.8, FACE.EYE_Y + 0.6);
  ctx.lineTo(x + side * 5.8, FACE.EYE_Y + 0.6);
  ctx.lineTo(x + side * 8.4, FACE.EYE_Y - 1.8);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Confident one-sided smirk. */
function strokeSmirk(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-4.5, FACE.MOUTH_Y + 0.8);
  ctx.quadraticCurveTo(1, FACE.MOUTH_Y + 3.6, 5.5, FACE.MOUTH_Y - 1.2);
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Tháp Tay Funky cute faces: the floating kiss heart and the laugh mouth. */
const CUTE_FACE = {
  KISS_HEART_COLOR: '#FF5E8E',
  /** The kiss heart floats up and fades over this many seconds, then starts again. */
  KISS_HEART_LOOP_SEC: 0.9,
  KISS_HEART_RISE_PX: 14,
  TONGUE: '#FF9BB0',
} as const;

/** Big round shiny eye: dark iris, a large and a small highlight (`side` -1 = screen-left eye). */
function drawShinyEye(ctx: CanvasRenderingContext2D, side: -1 | 1, twinkle: number): void {
  const x = side * FACE.EYE_X;
  ctx.beginPath();
  ctx.ellipse(x, FACE.EYE_Y, 5.4, 6.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 1.8, FACE.EYE_Y - 2.2, 2.2 + twinkle * 0.3, 0, Math.PI * 2);
  ctx.arc(x + 1.9, FACE.EYE_Y + 2.1, 1.1, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
}

/** Small "ω" cat smile. */
function strokeCatSmile(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-6.5, FACE.MOUTH_Y - 0.5);
  ctx.quadraticCurveTo(-3.3, FACE.MOUTH_Y + 4.5, 0, FACE.MOUTH_Y);
  ctx.quadraticCurveTo(3.3, FACE.MOUTH_Y + 4.5, 6.5, FACE.MOUTH_Y - 0.5);
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Pursed "3" kiss lips, slightly to screen-right, with a little heart floating up off them. */
function drawKissLips(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
  const x = 2;
  ctx.beginPath();
  ctx.moveTo(x - 2, FACE.MOUTH_Y - 4);
  ctx.quadraticCurveTo(x + 3.5, FACE.MOUTH_Y - 3, x, FACE.MOUTH_Y);
  ctx.quadraticCurveTo(x + 3.5, FACE.MOUTH_Y + 3, x - 2, FACE.MOUTH_Y + 4);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  const t = (elapsedSec % CUTE_FACE.KISS_HEART_LOOP_SEC) / CUTE_FACE.KISS_HEART_LOOP_SEC;
  ctx.save();
  ctx.globalAlpha *= t < 0.75 ? 1 : (1 - t) * 4;
  drawFloatingHeart(ctx, x + 12 + t * 4, FACE.MOUTH_Y - 2 - t * CUTE_FACE.KISS_HEART_RISE_PX, 4 + t * 2.5, CUTE_FACE.KISS_HEART_COLOR);
  ctx.restore();
}

/** "> <" squeezed laughing eyes. */
function strokeSqueezedEyes(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-19, 2);
  ctx.lineTo(-10, 5.5);
  ctx.lineTo(-19, 9);
  ctx.stroke();
  strokeWinkEye(ctx);
}

/** Big open laugh: wide "D" mouth with a little tongue. */
function fillLaughMouth(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-7.5, FACE.MOUTH_Y - 1);
  ctx.lineTo(7.5, FACE.MOUTH_Y - 1);
  ctx.quadraticCurveTo(7.5, FACE.MOUTH_Y + 9, 0, FACE.MOUTH_Y + 9);
  ctx.quadraticCurveTo(-7.5, FACE.MOUTH_Y + 9, -7.5, FACE.MOUTH_Y - 1);
  ctx.closePath();
  ctx.fillStyle = FACE.MOUTH;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0, FACE.MOUTH_Y + 8.5, 4.6, 3.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = CUTE_FACE.TONGUE;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Big sparkly eye with a pink star in the pupil (the "Idol" star eye). */
function drawStarEye(ctx: CanvasRenderingContext2D, x: number, twinkle: number): void {
  ctx.beginPath();
  ctx.ellipse(x, FACE.EYE_Y, 6, 6.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  drawDanceSparkleStar(ctx, x, FACE.EYE_Y + 0.5, 4 + twinkle * 0.8, '#FF7EB6');
  ctx.beginPath();
  ctx.arc(x - 2.4, FACE.EYE_Y - 3, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
}

const SUNGLASSES_COLORS = {
  LENS: '#2B2230',
  GLARE: 'rgba(255, 255, 255, 0.7)',
} as const;

/** Draws pastel-dark sunglasses centered near the origin (scale 1 fits the barista head). */
export function drawSunglasses(ctx: CanvasRenderingContext2D, scale = 1): void {
  ctx.save();
  if (scale !== 1) ctx.scale(scale, scale);

  const strokeScale = scale < 1 ? Math.sqrt(scale) : 1;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4 / strokeScale;
  ctx.beginPath();
  ctx.moveTo(-36, 2);
  ctx.lineTo(-24, 3);
  ctx.moveTo(24, 3);
  ctx.lineTo(36, 2);
  ctx.moveTo(-5, 3);
  ctx.quadraticCurveTo(0, 0, 5, 3);
  ctx.stroke();
  ctx.fillStyle = SUNGLASSES_COLORS.LENS;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 4, -1);
    ctx.lineTo(side * 25, -1);
    ctx.quadraticCurveTo(side * 25, 12, side * 15, 12);
    ctx.quadraticCurveTo(side * 4, 12, side * 4, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Lens glare
  ctx.strokeStyle = SUNGLASSES_COLORS.GLARE;
  ctx.lineWidth = 1.8 / strokeScale;
  ctx.beginPath();
  ctx.moveTo(-21, 2);
  ctx.lineTo(-17, 7);
  ctx.moveTo(8, 2);
  ctx.lineTo(12, 7);
  ctx.stroke();

  ctx.restore();
}

/**
 * Signature dance faces in head-local coordinates (eyes at ±14, 5; mouth at 0, 14): Idol star eye + wink,
 * wink, Pikki Pikki deadpan, Gangnam sunglasses smirk, Cupid broken-heart pout, self-hug blush, ninja focus,
 * Tháp Tay Funky kiss / giggle / sparkle.
 */
export function drawDanceFace(
  ctx: CanvasRenderingContext2D,
  face: DanceFace,
  elapsedSec: number,
  /** Voice loudness 0..1: a thank-you spoken mid-dance still moves the mouth. */
  mouthOpen = 0
): void {
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  switch (face) {
    case 'idol':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.1);
      drawStarEye(ctx, -FACE.EYE_X, Math.sin(elapsedSec * 9));
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.6;
      strokeWinkEye(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 6.5);
      break;
    case 'wink':
      fillBlush(ctx, FACE.BLUSH, 1);
      strokeHappyEye(ctx, -FACE.EYE_X);
      strokeWinkEye(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 6.5);
      break;
    case 'deadpan':
      // Cute playful ":3" cat-smile with sparkling eyes and soft rosy cheeks (never grumpy)
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.08);
      for (const side of [-1, 1] as const) {
        const ex = side * FACE.EYE_X;
        ctx.beginPath();
        ctx.arc(ex, FACE.EYE_Y, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex - 1.5, FACE.EYE_Y - 1.5, 1.7, 0, Math.PI * 2);
        ctx.arc(ex + 1.6, FACE.EYE_Y + 1.4, 0.9, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) {
        ctx.beginPath();
        ctx.moveTo(-6, FACE.MOUTH_Y);
        ctx.quadraticCurveTo(-3, FACE.MOUTH_Y + 4.5, 0, FACE.MOUTH_Y + 0.5);
        ctx.quadraticCurveTo(3, FACE.MOUTH_Y + 4.5, 6, FACE.MOUTH_Y);
        ctx.lineWidth = 2.3;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
      break;
    case 'shades':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.05);
      drawSunglasses(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 5.8);
      break;
    case 'pout':
      // Cute glossy puppy eyes and sweet shy "o" mouth (no grumpy furrowed brows)
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.12);
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.arc(side * FACE.EYE_X, FACE.EYE_Y, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = OUTLINE;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(side * FACE.EYE_X - 1.6, FACE.EYE_Y - 1.7, 1.9, 0, Math.PI * 2);
        ctx.arc(side * FACE.EYE_X + 1.6, FACE.EYE_Y + 1.5, 1.1, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) {
        ctx.beginPath();
        ctx.ellipse(0, FACE.MOUTH_Y + 1.5, 3.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = FACE.MOUTH;
        ctx.fill();
        ctx.lineWidth = 2.1;
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
      }
      break;
    case 'blush':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.25);
      strokeHappyEye(ctx, -FACE.EYE_X);
      strokeHappyEye(ctx, FACE.EYE_X);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillOpenSmile(ctx, 5);
      break;
    case 'focus':
      // Ảo thuật Ninja: focused, cool gaze and a smirk while the hand seals and strikes land
      fillBlush(ctx, FACE.BLUSH, 0.9);
      drawFocusEye(ctx, -1);
      drawFocusEye(ctx, 1);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) strokeSmirk(ctx);
      break;
    case 'kissy':
      // Tháp Tay Funky: eyes closed, "3" kiss with a heart floating off it
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.2);
      strokeHappyEye(ctx, -FACE.EYE_X);
      strokeHappyEye(ctx, FACE.EYE_X);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) drawKissLips(ctx, elapsedSec);
      break;
    case 'giggle':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.3);
      strokeSqueezedEyes(ctx);
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) fillLaughMouth(ctx);
      break;
    case 'sparkle':
      fillBlush(ctx, FACE.IDOL_BLUSH, 1.1);
      drawShinyEye(ctx, -1, Math.sin(elapsedSec * 8));
      drawShinyEye(ctx, 1, Math.sin(elapsedSec * 8 + 1.2));
      if (!drawTalkingMouth(ctx, mouthOpen, elapsedSec)) strokeCatSmile(ctx);
      break;
    default:
      break;
  }
  ctx.restore();
}

function isCount(list: readonly number[], count: number): boolean {
  return list.includes(count);
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

/** Reused point for the arrow's flight curve (no per-frame allocation). */
const cupidFlightPoint = { x: 0, y: 0 };

/** Quadratic Bézier point S -> C -> T at t, written into cupidFlightPoint. */
function writeCupidFlightPoint(
  sx: number, sy: number, cx: number, cy: number, tx: number, ty: number, t: number
): void {
  const u = 1 - t;
  cupidFlightPoint.x = u * u * sx + 2 * u * t * cx + t * t * tx;
  cupidFlightPoint.y = u * u * sy + 2 * u * t * cy + t * t * ty;
}

/** Arrow (shaft, fletching, heart head pointing forward) drawn at the tip, along `angle`. */
function drawCupidArrowAt(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, angle: number, length: number): void {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(-6, 0);
  ctx.lineWidth = 5;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#FFE6A8';
  ctx.stroke();
  // Fletching at the tail
  ctx.fillStyle = '#FF8FA3';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(-length - 8, -6);
  ctx.lineTo(-length - 4, 0);
  ctx.lineTo(-length - 8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Heart head: its point (local +y) turned to face the flight direction
  ctx.rotate(-Math.PI / 2);
  drawFloatingHeart(ctx, 0, 0, 8.5, '#FF5E7E');
  ctx.restore();
}

/**
 * Bow held in the hand on the target's side (left by default, right when the shot is mirrored), aimed at the
 * target (the arms turn with it, see drawBartender), string pulled by the other hand. On release the arrow flies
 * along a curve that leaves the bow straight and ends on the routine's target (see cupidTargets.ts), always
 * pointing where it flies.
 */
function drawCupidBowAndArrow(ctx: CanvasRenderingContext2D, dance: DanceMotion, released: boolean, flightT: number): void {
  const F = CUPID_FX;
  const aim = getCupidAim();
  const isLeftBow = aim.aimSign < 0;
  const bx = isLeftBow ? dance.leftHandX : dance.rightHandX;
  const by = isLeftBow ? dance.leftHandY : dance.rightHandY;
  const pullX = isLeftBow ? dance.rightHandX : dance.leftHandX;
  const pullY = isLeftBow ? dance.rightHandY : dance.leftHandY;
  const aimAngle = resolveCupidAimAngle(bx, by);
  const ax = Math.cos(aimAngle);
  const ay = Math.sin(aimAngle);

  // Bow and string in the bow's frame: +x forward (toward the target), the bow limbs along y
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(aimAngle);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-5, -F.BOW_HALF_HEIGHT);
  if (released) {
    const twangDecay = Math.max(0, 1 - flightT * 2.2);
    const twangX = Math.sin(flightT * 44) * 10 * twangDecay;
    ctx.quadraticCurveTo(-5 + twangX, 0, -5, F.BOW_HALF_HEIGHT);
  } else {
    const dx = pullX - bx;
    const dy = pullY - by;
    ctx.lineTo(dx * ax + dy * ay, -dx * ay + dy * ax);
    ctx.lineTo(-5, F.BOW_HALF_HEIGHT);
  }
  ctx.stroke();
  // Bow wood: pink arc bulging toward the target
  ctx.beginPath();
  ctx.moveTo(-5, -F.BOW_HALF_HEIGHT);
  ctx.quadraticCurveTo(F.BOW_BULGE, 0, -5, F.BOW_HALF_HEIGHT);
  ctx.lineWidth = 7;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FF6F91';
  ctx.stroke();

  // Muzzle release burst and speed lines snapping forward off the bow
  if (released && flightT < 0.45) {
    const burstT = flightT / 0.45;
    ctx.save();
    ctx.globalAlpha *= (1 - burstT) * 0.92;
    ctx.beginPath();
    ctx.ellipse(16 + burstT * 10, 0, 6 + burstT * 12, 16 + burstT * 20, 0, 0, Math.PI * 2);
    ctx.lineWidth = 3.2 * (1 - burstT * 0.5);
    ctx.strokeStyle = '#FF7EA8';
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#FFD166';
    for (let i = -1; i <= 1; i += 1) {
      const sx = 24 + burstT * 26;
      ctx.beginPath();
      ctx.moveTo(sx - 16, i * 14);
      ctx.lineTo(sx + 8, i * 18);
      ctx.stroke();
    }
    drawDanceSparkleStar(ctx, 26 + burstT * 16, -16 - burstT * 8, 5.5 * (1 - burstT * 0.4), '#FFD166');
    drawDanceSparkleStar(ctx, 28 + burstT * 18, 16 + burstT * 8, 4.8 * (1 - burstT * 0.4), '#FF8FA3');
    ctx.restore();
  }
  ctx.restore();
  // Golden hearts on the bow tips, upright on screen
  drawFloatingHeart(ctx, bx - 5 * ax + F.BOW_HALF_HEIGHT * ay, by - 5 * ay - F.BOW_HALF_HEIGHT * ax, 4.4, '#FFD166');
  drawFloatingHeart(ctx, bx - 5 * ax - F.BOW_HALF_HEIGHT * ay, by - 5 * ay + F.BOW_HALF_HEIGHT * ax, 4.4, '#FFD166');

  const startTipX = bx + ax * 22;
  const startTipY = by + ay * 22;
  if (!released) {
    // Nocked arrow from the drawing hand to just past the bow, with a pulsing charge glow on its heart head
    const nockLength = Math.max(24, (startTipX - pullX) * ax + (startTipY - pullY) * ay);
    drawCupidArrowAt(ctx, startTipX, startTipY, aimAngle, nockLength);
    ctx.save();
    ctx.globalAlpha *= 0.32 + dance.beatPulse * 0.28;
    ctx.beginPath();
    ctx.arc(startTipX, startTipY, 12 + dance.beatPulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FF8FA3';
    ctx.fill();
    ctx.restore();
    drawDanceSparkleStar(ctx, startTipX - 10, startTipY - 10, 4.5 + dance.beatPulse * 3.2, '#FFD166');
    drawDanceSparkleStar(ctx, startTipX - 8, startTipY + 12, 3.2 + dance.beatPulse * 2.4, '#FF7EB6');
    return;
  }

  // Flight: leaves the bow straight along the aim, then curves onto the target
  const impactFlightT = FROG_MASCOT.CUPID_HIT.ARROW_IMPACT_FLIGHT_T;
  const hasImpacted = flightT >= impactFlightT;
  const travelT = Math.min(1, flightT / impactFlightT);
  const targetX = aim.targetX;
  const targetY = aim.targetY;
  // Straight run along the aim, shorter when the target is off the aim line (e.g. right below the barista),
  // so the arrow dips onto it instead of looping wide
  const dist = Math.hypot(targetX - startTipX, targetY - startTipY);
  const alignment = dist > 0 ? Math.max(0, ((targetX - startTipX) * ax + (targetY - startTipY) * ay) / dist) : 1;
  const reach = dist * F.FLIGHT_CURVE_SHARE * (F.FLIGHT_MIN_REACH_SHARE + (1 - F.FLIGHT_MIN_REACH_SHARE) * alignment);
  const ctrlX = startTipX + ax * reach;
  const ctrlY = startTipY + ay * reach;
  writeCupidFlightPoint(startTipX, startTipY, ctrlX, ctrlY, targetX, targetY, travelT);
  const tipX = cupidFlightPoint.x;
  const tipY = cupidFlightPoint.y;
  // Curve tangent = flight direction
  const tanX = (1 - travelT) * (ctrlX - startTipX) + travelT * (targetX - ctrlX);
  const tanY = (1 - travelT) * (ctrlY - startTipY) + travelT * (targetY - ctrlY);
  const flightAngle = tanX === 0 && tanY === 0 ? aimAngle : Math.atan2(tanY, tanX);
  const postImpactFade = hasImpacted ? Math.max(0, 1 - (flightT - impactFlightT) / (1 - impactFlightT)) : 1;

  // Glowing pink-gold kinetic speed ribbon along the path behind the arrow
  ctx.save();
  ctx.globalAlpha *= 0.65 * postImpactFade;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const streakStartT = Math.max(0, travelT - 0.52);
  for (let i = 0; i <= F.STREAK_SEGMENTS; i += 1) {
    writeCupidFlightPoint(
      startTipX, startTipY, ctrlX, ctrlY, targetX, targetY,
      streakStartT + ((travelT - streakStartT) * i) / F.STREAK_SEGMENTS
    );
    if (i === 0) ctx.moveTo(cupidFlightPoint.x, cupidFlightPoint.y);
    else ctx.lineTo(cupidFlightPoint.x, cupidFlightPoint.y);
  }
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255, 126, 168, 0.45)';
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = '#FFF5B8';
  ctx.stroke();
  ctx.restore();

  for (let i = 1; i <= F.ARROW_TRAIL_HEARTS; i += 1) {
    const trailProgress = travelT - i * 0.06;
    if (trailProgress <= 0) continue;
    writeCupidFlightPoint(startTipX, startTipY, ctrlX, ctrlY, targetX, targetY, trailProgress);
    ctx.save();
    ctx.globalAlpha *= (1 - i / (F.ARROW_TRAIL_HEARTS + 1)) * postImpactFade;
    if (i % 2 === 1) {
      drawFloatingHeart(ctx, cupidFlightPoint.x, cupidFlightPoint.y + Math.sin(i * 1.7) * 6, 4.4 + i * 0.4, F.HEART_COLORS[i % F.HEART_COLORS.length]);
    } else {
      drawDanceSparkleStar(ctx, cupidFlightPoint.x, cupidFlightPoint.y - Math.sin(i * 1.7) * 6, 4.2 + i * 0.3, '#FFD166');
    }
    ctx.restore();
  }

  if (hasImpacted) {
    // The frog draws the stuck arrow itself; the cat and guests get a heart burst instead
    if (aim.kind !== 'frog') {
      drawCupidImpactBurst(ctx, targetX, targetY, (flightT - impactFlightT) / (1 - impactFlightT));
    }
    return;
  }
  drawCupidArrowAt(ctx, tipX, tipY, flightAngle, 64);
}

/** Ring of hearts popping out where the arrow lands on the cat or a guest (t: 0..1 after the impact). */
function drawCupidImpactBurst(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const F = CUPID_FX;
  ctx.save();
  ctx.globalAlpha *= 1 - t;
  const radius = 10 + easeOutCubic(t) * 34;
  for (let i = 0; i < F.IMPACT_HEARTS; i += 1) {
    const a = (Math.PI * 2 * i) / F.IMPACT_HEARTS - Math.PI / 2;
    drawFloatingHeart(ctx, x + Math.cos(a) * radius, y + Math.sin(a) * radius, 4.5 + (1 - t) * 3, F.HEART_COLORS[i % F.HEART_COLORS.length]);
  }
  drawDanceSparkleStar(ctx, x, y, 7 * (1 - t) + 2, '#FFD166');
  ctx.restore();
}

/** Heart cracked in two halves that drift apart and droop (count 2: "break the heart"). */
function drawBrokenHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number): void {
  const spread = easeOutCubic(t) * 26;
  const drop = t * t * 18;
  ctx.save();
  ctx.globalAlpha *= 1 - Math.max(0, t - 0.7) / 0.3;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(cx + side * spread, cy + drop);
    ctx.rotate(side * t * 0.5);
    ctx.beginPath();
    ctx.rect(side < 0 ? -20 : 0, -20, 20, 30);
    ctx.clip();
    drawFloatingHeart(ctx, side * 1.5, 0, 16, '#F0788C');
    ctx.restore();
  }
  // Zigzag crack sparkle at the split
  if (t < 0.35) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx - 3, cy - 2);
    ctx.lineTo(cx + 3, cy + 2);
    ctx.lineTo(cx, cy + 7);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Bắn Tim ("Cupid" challenge) overlays: broken heart, self-hug hearts, bow & arrow shot with a heart trail,
 * and a heart that zooms toward the camera on the last count.
 */
export function drawCupidEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number): void {
  const F = CUPID_FX;
  const Q = DANCE_CUES.CUPID;
  const count = dance.poseCount;
  if (count === Q.BREAK_COUNT) {
    drawBrokenHeart(ctx, cx, headY - 58, Math.min(1, dance.countFrac * 1.6));
    return;
  }
  if (count === Q.HUG_COUNT) {
    for (let i = 0; i < 4; i += 1) {
      const t = (dance.countFrac + i * 0.25) % 1;
      const side = i % 2 === 0 ? -1 : 1;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, t * 4) * (1 - t);
      drawFloatingHeart(ctx, cx + side * (46 + t * 16), headY + 30 - t * 70, 5 + (i % 2) * 2, F.HEART_COLORS[i % 3]);
      ctx.restore();
    }
    return;
  }
  if (count === Q.DRAW_COUNT || count === Q.RELEASE_COUNT) {
    const isReleased = count === Q.RELEASE_COUNT && dance.countFrac >= Q.RELEASE_AT;
    const flightT = isReleased ? Math.min(1, (dance.countFrac - Q.RELEASE_AT) / (1 - Q.RELEASE_AT)) : 0;
    drawCupidBowAndArrow(ctx, dance, isReleased, flightT);
    return;
  }
  if (count === Q.CAMERA_HEART_COUNT) {
    // Heart launched from the finger heart, growing as it "flies at the viewer" (drifts away from the face)
    const t = dance.countFrac;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, t * 5) * (1 - t * t);
    drawFloatingHeart(ctx, dance.rightHandX + 30 + t * 40, dance.rightHandY - 20 - t * 40, 8 + easeOutCubic(t) * 30);
    ctx.restore();
  }
}

/** Two pastel ribbons twirling around the waist while the idol spins. */
function drawSpinRibbons(ctx: CanvasRenderingContext2D, cx: number, cy: number, spin: number): void {
  const a = spin * Math.PI * 2;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < IDOL_FX.RIBBON_COLORS.length; i += 1) {
    const start = a + i * Math.PI;
    ctx.beginPath();
    ctx.ellipse(cx, cy + i * 18, 70 - i * 6, 18, 0, start, start + Math.PI * 1.1);
    ctx.lineWidth = 7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 4.4;
    ctx.strokeStyle = IDOL_FX.RIBBON_COLORS[i];
    ctx.stroke();
    const sx = cx + Math.cos(start + Math.PI * 1.1) * (70 - i * 6);
    const sy = cy + i * 18 + Math.sin(start + Math.PI * 1.1) * 18;
    drawDanceSparkleStar(ctx, sx, sy, 5.5, IDOL_FX.STAR_COLORS[i]);
  }
  ctx.restore();
}

/**
 * Vũ Đạo Idol (YOASOBI "Idol") overlays: twinkling stars at the V-sign wink, a star burst from the pointing
 * finger, cheek hearts, ribbons while spinning, a gold star on the heart crown.
 */
export function drawIdolEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number): void {
  const Q = DANCE_CUES.IDOL;
  const count = dance.poseCount;
  const twinkle = 1 - dance.beatFrac;
  // The V-sign / pointing hand is the right one, or the left one when this dance's variant is mirrored
  const leadHandX = dance.isMirrored ? dance.leftHandX : dance.rightHandX;
  const leadHandY = dance.isMirrored ? dance.leftHandY : dance.rightHandY;
  const leadSide = dance.isMirrored ? -1 : 1;
  if (isCount(Q.V_WINK_COUNTS, count)) {
    for (let i = 0; i < 3; i += 1) {
      const a = -0.9 + i * 0.7 + dance.countFrac * 0.6;
      drawDanceSparkleStar(
        ctx,
        leadHandX + Math.cos(a) * (24 + i * 4) * leadSide,
        leadHandY - 10 + Math.sin(a) * 20,
        3 + twinkle * 3 * ((i + dance.beatIndex) % 2 === 0 ? 1 : 0.5),
        IDOL_FX.STAR_COLORS[i]
      );
    }
  } else if (isCount(Q.POINT_COUNTS, count)) {
    const dx = leadHandX - cx;
    for (let i = 0; i < 4; i += 1) {
      const t = (dance.beatFrac + i * 0.25) % 1;
      ctx.save();
      ctx.globalAlpha *= 1 - t;
      drawDanceSparkleStar(ctx, leadHandX + Math.sign(dx) * (14 + t * 46), leadHandY - 8 - t * 16 + (i - 1.5) * 6, 3 + t * 3, IDOL_FX.STAR_COLORS[i % 3]);
      ctx.restore();
    }
  } else if (isCount(Q.CHEEK_COUNTS, count)) {
    const pop = twinkle;
    drawFloatingHeart(ctx, cx - 56, headY - 6 - pop * 8, 5 + pop * 3);
    drawFloatingHeart(ctx, cx + 56, headY - 6 - pop * 8, 5 + pop * 3);
  } else if (isCount(Q.KISS_COUNTS, count)) {
    // Blown kiss: three hearts drift from whichever hand is raised toward the camera, growing as they go
    const isLeft = dance.leftHandY < dance.rightHandY;
    const hx = isLeft ? dance.leftHandX : dance.rightHandX;
    const hy = isLeft ? dance.leftHandY : dance.rightHandY;
    const dir = Math.sign(hx - cx) || 1;
    for (let i = 0; i < 3; i += 1) {
      const t = (dance.countFrac + i / 3) % 1;
      ctx.save();
      ctx.globalAlpha *= 1 - t;
      drawFloatingHeart(ctx, hx + dir * (10 + t * 54), hy - 6 - t * 30 + (i - 1) * 6, 4 + t * 5);
      ctx.restore();
    }
  } else if (isCount(Q.HEART_FLICK_COUNTS, count)) {
    // A small heart pops over whichever hand flicks on this beat
    const isLeft = dance.beatIndex % 2 === 0;
    drawFloatingHeart(
      ctx,
      isLeft ? dance.leftHandX : dance.rightHandX,
      (isLeft ? dance.leftHandY : dance.rightHandY) - 14 - twinkle * 10,
      4 + twinkle * 3
    );
  } else if (isCount(Q.HOP_COUNTS, count)) {
    drawDanceSparkleStar(ctx, cx - 30, headY - 52 - twinkle * 6, 2.5 + twinkle * 2.5, IDOL_FX.STAR_COLORS[0]);
    drawDanceSparkleStar(ctx, cx + 30, headY - 52 - twinkle * 6, 2.5 + twinkle * 2.5, IDOL_FX.STAR_COLORS[1]);
  }
  if (dance.spinProgress >= 0) {
    drawSpinRibbons(ctx, cx, headY + 70, dance.spinProgress);
  }
}

/** Little dust clouds kicked up by each trot landing (one hop per beat, left / right alternating). */
function drawGallopDust(ctx: CanvasRenderingContext2D, cx: number, dance: DanceMotion): void {
  const t = dance.beatFrac;
  const side = dance.beatIndex % 2 === 0 ? -1 : 1;
  const baseY = STAGE_METRICS.COUNTER_TOP_Y - 4;
  ctx.save();
  ctx.globalAlpha *= 1 - t;
  ctx.fillStyle = HORSE_FX.DUST;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx + side * (24 + i * 10 + t * 14), baseY - i * 3 - t * 8, 5 + t * 6 - i, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Rope from the raised fist to a spinning lasso loop above it. */
function drawLasso(ctx: CanvasRenderingContext2D, dance: DanceMotion): void {
  const isLeft = dance.leftHandY < dance.rightHandY;
  const hx = isLeft ? dance.leftHandX : dance.rightHandX;
  const hy = isLeft ? dance.leftHandY : dance.rightHandY;
  const loopY = hy - 22;
  const a = dance.beatPhase * 2;
  const knotX = hx + Math.cos(a) * HORSE_FX.LOOP_RX;
  const knotY = loopY + Math.sin(a) * HORSE_FX.LOOP_RY;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [w, color] of [[5.6, OUTLINE], [3, HORSE_FX.ROPE]] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.ellipse(hx, loopY, HORSE_FX.LOOP_RX, HORSE_FX.LOOP_RY, 0, 0, Math.PI * 2);
    ctx.moveTo(hx, hy - 4);
    ctx.quadraticCurveTo(hx + Math.cos(a) * 8, hy - 14, knotX, knotY);
    ctx.stroke();
  }
  // Swoosh lines trailing the loop
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(hx, loopY, HORSE_FX.LOOP_RX + 9, HORSE_FX.LOOP_RY + 5, 0, a - 1.2, a - 0.3);
  ctx.stroke();
  ctx.restore();
}

/** Vũ Điệu Cao Bồi ("Gangnam Style") overlays: trot dust, spinning lasso, sunglasses glint, "HEY!" bursts. */
export function drawHorseRideEffects(
  ctx: CanvasRenderingContext2D,
  dance: DanceMotion,
  cx: number,
  headY: number,
  shout: string
): void {
  const Q = DANCE_CUES.HORSE;
  const count = dance.poseCount;
  const beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;
  const routineBeat = count * DANCE_BEATS_PER_COUNT + beatInCount;
  const isLasso = isBeatInRanges(Q.LASSO_BEATS, routineBeat);
  if (isLasso || isBeatInRanges(Q.GALLOP_BEATS, routineBeat) || isBeatInRanges(Q.RIDE_BEATS, routineBeat)) {
    drawGallopDust(ctx, cx, dance);
  }
  // The rope only while the lasso hand is up over the head
  if (isLasso && Math.min(dance.leftHandY, dance.rightHandY) < headY - HORSE_FX.LASSO_MIN_RAISE_PX) {
    drawLasso(ctx, dance);
  }
  if (isCount(Q.SHADES_COUNTS, count) && dance.countFrac > 0.35) {
    const glint = Math.sin(Math.min(1, (dance.countFrac - 0.35) / 0.4) * Math.PI);
    drawDanceSparkleStar(ctx, cx - 16, headY - 4, 2 + glint * 7, '#FFFFFF');
  }
  const isHeyBeat =
    (isCount(Q.HEY_COUNTS, count) && beatInCount === 0) ||
    (isCount(Q.KICK_COUNTS, count) && beatInCount === 1) ||
    (count === Q.FINALE_COUNT && beatInCount === 1);
  if (isHeyBeat) {
    const pop = 1 - dance.beatFrac;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop * 1.6);
    // Over the raised fist, never lower than over the hat (the kicks keep the hands low)
    const bubbleY = Math.min(dance.leftHandY, dance.rightHandY, headY - HORSE_FX.SHOUT_ABOVE_HEAD_PX) - 30;
    drawShoutBubble(ctx, cx, bubbleY - dance.beatFrac * 10, 0.9 + pop * 0.3, shout, '#FFE066', '#E8335E');
    ctx.restore();
  }
}

/** Floor number popping beside the top fist of the tower (the "apateu" stacking game). */
function drawAptFloorBadge(ctx: CanvasRenderingContext2D, dance: DanceMotion, floor: number, pop: number): void {
  const isTopLeft = dance.leftHandY < dance.rightHandY;
  const topX = isTopLeft ? dance.leftHandX : dance.rightHandX;
  const topY = Math.min(dance.leftHandY, dance.rightHandY);
  const color = APT_FX.FLOOR_COLORS[(floor - 1) % APT_FX.FLOOR_COLORS.length];
  ctx.save();
  ctx.globalAlpha *= Math.min(1, pop * 2);
  ctx.beginPath();
  ctx.arc(topX, topY, 12 + (1 - pop) * 14, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  const bx = topX + 34;
  const by = topY - 6 - (1 - pop) * 8;
  ctx.beginPath();
  ctx.arc(bx, by, 11 + pop * 2, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.font = '900 14px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFDF9';
  ctx.lineWidth = 3;
  ctx.strokeText(String(floor), bx, by + 1);
  ctx.fillText(String(floor), bx, by + 1);
  ctx.restore();
}

/** Motion arcs on the side the head (hair) is whipping toward. */
function drawAptWhipArcs(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number, pop: number): void {
  const side = dance.headTiltRad < 0 ? -1 : 1;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, pop * 1.5);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    const r = 46 + i * 8;
    ctx.beginPath();
    ctx.arc(cx, headY - 4, r, side < 0 ? Math.PI - 0.4 : -0.4, side < 0 ? Math.PI + 0.3 : 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

/** Small hearts rising from (x, y), staggered over the beat. */
function drawAptRisingHearts(ctx: CanvasRenderingContext2D, x: number, y: number, count: number, beatFrac: number, spread: number): void {
  for (let i = 0; i < count; i += 1) {
    const t = (beatFrac + i / count) % 1;
    ctx.save();
    ctx.globalAlpha *= t < 0.7 ? 1 : (1 - t) / 0.3;
    const hx = x + Math.sin((t + i) * Math.PI * 2) * 6 + (i - (count - 1) / 2) * spread;
    drawFloatingHeart(ctx, hx, y - t * 34, 5 + t * 3, APT_FX.HEART_COLORS[i % APT_FX.HEART_COLORS.length]);
    ctx.restore();
  }
}

/**
 * Tháp Tay Funky overlays (DANCE_CUES.APT routine beats): floor numbers beside the top fist of the tower, motion
 * arcs on the hair whip, "FUNK!" bursts, hearts by the pillowed cheek, sparkles on the flexed fists and the pointing
 * finger, a heart burst on the finale.
 */
export function drawAptEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number, shout: string): void {
  const Q = DANCE_CUES.APT;
  const beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;
  const routineBeat = dance.poseCount * DANCE_BEATS_PER_COUNT + beatInCount;
  const pop = 1 - dance.beatFrac;
  if (isBeatInRanges(Q.STACK_BEATS, routineBeat)) {
    drawAptFloorBadge(ctx, dance, (routineBeat % APT_FX.FLOOR_COLORS.length) + 1, pop);
    return;
  }
  if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop * 1.6);
    const bubbleY = Math.min(dance.leftHandY, dance.rightHandY, headY - APT_FX.SHOUT_ABOVE_HEAD_PX) - 30;
    drawShoutBubble(ctx, cx, bubbleY - dance.beatFrac * 10, 0.9 + pop * 0.3, shout, '#FFD23F', '#E0306E');
    ctx.restore();
    return;
  }
  if (isBeatInRanges(Q.WHIP_BEATS, routineBeat)) {
    drawAptWhipArcs(ctx, dance, cx, headY, pop);
    return;
  }
  if (isBeatInRanges(Q.CHEEK_BEATS, routineBeat)) {
    const side = dance.headTiltRad < 0 ? -1 : 1;
    drawAptRisingHearts(ctx, cx + side * 52, headY - 20, APT_FX.CHEEK_HEARTS, dance.beatFrac, 10);
    return;
  }
  if (isBeatInRanges(Q.FLEX_BEATS, routineBeat)) {
    drawDanceSparkleStar(ctx, dance.leftHandX - 12, dance.leftHandY - 14, 3 + pop * 4, '#FFD23F');
    drawDanceSparkleStar(ctx, dance.rightHandX + 12, dance.rightHandY - 14, 3 + pop * 4, '#FFD23F');
    return;
  }
  if (isBeatInRanges(Q.POINT_BEATS, routineBeat)) {
    const isLeftPointing = dance.leftHandShape === 'point';
    const pointX = isLeftPointing ? dance.leftHandX - 22 : dance.rightHandX + 22;
    const pointY = isLeftPointing ? dance.leftHandY : dance.rightHandY;
    drawDanceSparkleStar(ctx, pointX, pointY - 10, 3 + pop * 4, '#FFD23F');
    return;
  }
  if (routineBeat === Q.FINALE_BEAT) {
    drawAptRisingHearts(ctx, cx, headY - 40, APT_FX.FINALE_HEARTS, dance.countFrac, 14);
  }
}

const HEY_FX = {
  COLORS: ['#FF5C8A', '#FFD166', '#5CE1E6'],
  /** Skirt (hips) center below the head center (px) and its swing share of the hip shake (front view, as drawn). */
  HIPS_BELOW_HEAD_PX: 104,
  SKIRT_SWING_SHARE: 0.6,
  /** Hip motion arcs show while the hips are at least this far out to a side (px). */
  HIP_ARC_MIN_SHIFT_PX: 5,
  /** "YEAH!" bubble: never lower than this far above the head center. */
  SHOUT_ABOVE_HEAD_PX: 50,
} as const;

/** Impact lines bursting off a fist right on the beat. */
function drawFistImpactLines(ctx: CanvasRenderingContext2D, x: number, y: number, beatFrac: number): void {
  if (beatFrac >= 0.4) return;
  ctx.save();
  ctx.globalAlpha *= 1 - beatFrac / 0.4;
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i += 1) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.42;
    const r1 = 26 + (1 - beatFrac) * 6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14);
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

/** "))" motion arcs on the side the hips are swinging to (front view; the back view draws its own). */
function drawHipSwingArcs(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number): void {
  const shift = dance.hipShakeX;
  if (Math.abs(shift) < HEY_FX.HIP_ARC_MIN_SHIFT_PX || dance.isBackFacing) return;
  const side = shift < 0 ? -1 : 1;
  const hipX = cx + shift * HEY_FX.SKIRT_SWING_SHARE;
  const hipY = headY + HEY_FX.HIPS_BELOW_HEAD_PX;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, (Math.abs(shift) - HEY_FX.HIP_ARC_MIN_SHIFT_PX) / 6);
  ctx.strokeStyle = '#F0788C';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    const r = 9 + i * 5;
    const x = hipX + side * (46 + i * 6);
    ctx.beginPath();
    if (side > 0) ctx.arc(x - r, hipY, r, -0.6, 0.6);
    else ctx.arc(x + r, hipY, r, Math.PI - 0.6, Math.PI + 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Cổ Động Vui overlays (DANCE_CUES.HAY routine beats): "YEAH!" bursts off the raised fist, impact lines on every
 * fist pump and a spark where the fists bump on the "and", sparkles on the jazz hands, hip swing arcs, spin
 * ribbons.
 */
export function drawHeyHeyEffects(ctx: CanvasRenderingContext2D, dance: DanceMotion, cx: number, headY: number, shout: string): void {
  const Q = DANCE_CUES.HAY;
  const beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;
  const routineBeat = dance.poseCount * DANCE_BEATS_PER_COUNT + beatInCount;
  const beatFrac = dance.beatFrac;
  const pop = 1 - beatFrac;
  const isLeftHigher = dance.leftHandY < dance.rightHandY;
  const fistX = isLeftHigher ? dance.leftHandX : dance.rightHandX;
  const fistY = Math.min(dance.leftHandY, dance.rightHandY);

  if (dance.spinProgress >= 0) drawSpinRibbons(ctx, cx, headY + 70, dance.spinProgress);
  drawHipSwingArcs(ctx, dance, cx, headY);

  if (isBeatInRanges(Q.JAZZ_BEATS, routineBeat)) {
    const twinkle = Math.sin(beatFrac * Math.PI * 4);
    drawDanceSparkleStar(ctx, dance.leftHandX - 14, dance.leftHandY - 10, 3 + Math.abs(twinkle) * 3, HEY_FX.COLORS[1]);
    drawDanceSparkleStar(ctx, dance.rightHandX + 14, dance.rightHandY - 10, 3 + Math.abs(twinkle) * 3, HEY_FX.COLORS[2]);
  }
  const isPump = isBeatInRanges(Q.PUMP_BEATS, routineBeat);
  if (isPump || isBeatInRanges(Q.HEY_FIST_BEATS, routineBeat)) drawFistImpactLines(ctx, fistX, fistY, beatFrac);
  if (isPump && beatFrac > 0.35 && beatFrac < 0.75) {
    // The fists bump together in front of the belly on the "and"
    const t = (beatFrac - 0.35) / 0.4;
    const bumpX = (dance.leftHandX + dance.rightHandX) / 2;
    const bumpY = (dance.leftHandY + dance.rightHandY) / 2 - 8;
    ctx.save();
    ctx.globalAlpha *= Math.sin(t * Math.PI);
    drawDanceSparkleStar(ctx, bumpX, bumpY, 4 + t * 4, HEY_FX.COLORS[routineBeat % HEY_FX.COLORS.length]);
    ctx.restore();
  }
  if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
    const isBothUp = Math.abs(dance.leftHandY - dance.rightHandY) < 14;
    const bx = isBothUp ? cx : fistX + (isLeftHigher ? -18 : 18);
    const by = Math.min(fistY, headY - HEY_FX.SHOUT_ABOVE_HEAD_PX) - 30;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop * 1.6);
    drawShoutBubble(ctx, bx, by - beatFrac * 12, 0.85 + pop * 0.3, shout, '#FFE066', '#E8335E');
    ctx.restore();
  }
}

/** Pastel sweeping spotlights for dances without custom spotlight rigs. */
export function drawDanceSweepBeams(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  elapsedSec: number
): void {
  const colors = dance.accentColors;
  const sway = Math.sin(elapsedSec * 3.8 * dance.fxSpeedScale) * 26;
  const beamAlpha = (0.2 + dance.beatPulse * 0.14) * dance.blend;

  ctx.save();
  ctx.globalAlpha = beamAlpha;
  const pairs: readonly [number, number, string][] = [
    [252, 342 + sway, colors[0]],
    [468, 378 - sway, colors[1 % colors.length]],
  ];
  for (const [topX, botX, color] of pairs) {
    const grad = ctx.createLinearGradient(topX, STAGE_FX_LAYOUT.BEAM_TOP_Y, botX, STAGE_FX_LAYOUT.BEAM_BOTTOM_Y);
    grad.addColorStop(0, hexToRgba(color, 0));
    grad.addColorStop(0.22, hexToRgba(color, 0.82));
    grad.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(topX - 18, STAGE_FX_LAYOUT.BEAM_TOP_Y);
    ctx.lineTo(topX + 18, STAGE_FX_LAYOUT.BEAM_TOP_Y);
    ctx.lineTo(botX + 76, STAGE_FX_LAYOUT.BEAM_BOTTOM_Y);
    ctx.lineTo(botX - 76, STAGE_FX_LAYOUT.BEAM_BOTTOM_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawDanceFloorPulseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  dance: Readonly<DanceMotion>,
  colors: readonly string[]
): void {
  const { FLOOR_RING_Y, FLOOR_RING_RX, FLOOR_RING_RY } = STAGE_FX_LAYOUT;
  const glowRx = FLOOR_RING_RX + dance.beatPulse * 14;
  const glowRy = FLOOR_RING_RY + dance.beatPulse * 4;

  ctx.save();
  ctx.globalAlpha = dance.blend;
  const padGrad = ctx.createRadialGradient(cx, FLOOR_RING_Y, 8, cx, FLOOR_RING_Y, glowRx);
  padGrad.addColorStop(0, hexToRgba(colors[0], 0.34 + dance.beatPulse * 0.16));
  padGrad.addColorStop(0.65, hexToRgba(colors[1 % colors.length], 0.16));
  padGrad.addColorStop(1, hexToRgba(colors[0], 0));
  ctx.fillStyle = padGrad;
  ctx.beginPath();
  ctx.ellipse(cx, FLOOR_RING_Y, glowRx, glowRy, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 2; i += 1) {
    const waveT = (dance.beatFrac + i * 0.5) % 1;
    const rx = FLOOR_RING_RX * (0.62 + waveT * 0.72);
    const ry = FLOOR_RING_RY * (0.62 + waveT * 0.72);
    ctx.strokeStyle = hexToRgba(colors[i % colors.length], (1 - waveT) * 0.72);
    ctx.lineWidth = 2.6 - waveT * 1.1;
    ctx.beginPath();
    ctx.ellipse(cx, FLOOR_RING_Y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Shared BPM-locked floor soundwave pulse for ALL active dances.
 */
export function drawUniversalDanceStageFx(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  cx: number
): void {
  drawDanceFloorPulseRing(ctx, cx, dance, dance.accentColors);
}

const SPOTLIGHT_ORIGIN_Y = 86;
const IDOL_HALO_COLORS: readonly string[] = ['#FFD166', '#FF7EB6', '#70D6FF', '#F7C95B', '#FF99C8', '#A0E7E5'];

/** Ngôi Sao Sân Khấu: three swaying idol beams (pink, gold, cyan) from the ceiling to the counter. */
export function drawIdolStageSpotlights(
  ctx: CanvasRenderingContext2D,
  blend: number,
  elapsedSec: number,
  beatPulse = 0.5
): void {
  ctx.save();
  ctx.globalAlpha = (0.3 + beatPulse * 0.2) * blend;
  const swayA = Math.sin(elapsedSec * 4.8) * 34;
  const swayB = Math.cos(elapsedSec * 3.9) * 30;

  // Sakura pink left stage beam (starts cleanly from ceiling edge with soft top fade)
  const leftGrad = ctx.createLinearGradient(220, SPOTLIGHT_ORIGIN_Y, 340 + swayA, 660);
  leftGrad.addColorStop(0, 'rgba(255, 130, 186, 0)');
  leftGrad.addColorStop(0.18, 'rgba(255, 130, 186, 0.85)');
  leftGrad.addColorStop(1, 'rgba(255, 130, 186, 0)');
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(205, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(248, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(425 + swayA, 660);
  ctx.lineTo(255 + swayA, 660);
  ctx.closePath();
  ctx.fill();

  // Golden center Idol beam
  const centerGrad = ctx.createLinearGradient(360, SPOTLIGHT_ORIGIN_Y, 360 + swayB * 0.4, 660);
  centerGrad.addColorStop(0, 'rgba(255, 224, 120, 0)');
  centerGrad.addColorStop(0.18, 'rgba(255, 224, 120, 0.75)');
  centerGrad.addColorStop(1, 'rgba(255, 224, 120, 0)');
  ctx.fillStyle = centerGrad;
  ctx.beginPath();
  ctx.moveTo(335, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(385, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(445 + swayB * 0.4, 660);
  ctx.lineTo(275 + swayB * 0.4, 660);
  ctx.closePath();
  ctx.fill();

  // Sky cyan right stage beam
  const rightGrad = ctx.createLinearGradient(500, SPOTLIGHT_ORIGIN_Y, 380 - swayA, 660);
  rightGrad.addColorStop(0, 'rgba(112, 214, 255, 0)');
  rightGrad.addColorStop(0.18, 'rgba(112, 214, 255, 0.82)');
  rightGrad.addColorStop(1, 'rgba(112, 214, 255, 0)');
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(472, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(515, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(465 - swayA, 660);
  ctx.lineTo(295 - swayA, 660);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Ngôi Sao Sân Khấu: ring of stars and hearts orbiting the barista. */
export function drawIdolHaloRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  elapsedSec: number,
  blend: number
): void {
  const radiusX = 82;
  const radiusY = 66;
  ctx.save();
  ctx.globalAlpha = 0.85 * blend;
  for (let i = 0; i < 6; i += 1) {
    const angle = elapsedSec * 1.9 + (Math.PI * 2 * i) / 6;
    const ox = cx + Math.cos(angle) * radiusX;
    const oy = cy + Math.sin(angle) * radiusY;
    if (i % 2 === 0) {
      drawDanceSparkleStar(ctx, ox, oy, 7.5 + Math.sin(elapsedSec * 6 + i) * 1.5, IDOL_HALO_COLORS[i]);
    } else {
      drawFloatingHeart(ctx, ox, oy, 6.2);
    }
  }
  ctx.restore();
}

/** Warm + cool party beams (Quẩy Nhiệt, Vũ Điệu Cao Bồi, Tháp Tay Funky). */
export function drawPartyHypeSpotlights(
  ctx: CanvasRenderingContext2D,
  blend: number,
  elapsedSec: number,
  beatPulse = 0.5
): void {
  ctx.save();
  ctx.globalAlpha = (0.24 + beatPulse * 0.14) * blend;
  const sway = Math.sin(elapsedSec * 4.2) * 28;

  const leftGrad = ctx.createLinearGradient(240, SPOTLIGHT_ORIGIN_Y, 330 + sway, 660);
  leftGrad.addColorStop(0, 'rgba(255, 214, 138, 0)');
  leftGrad.addColorStop(0.18, 'rgba(255, 214, 138, 0.8)');
  leftGrad.addColorStop(1, 'rgba(255, 214, 138, 0)');
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(222, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(262, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(410 + sway, 660);
  ctx.lineTo(250 + sway, 660);
  ctx.closePath();
  ctx.fill();

  const rightGrad = ctx.createLinearGradient(480, SPOTLIGHT_ORIGIN_Y, 390 - sway, 660);
  rightGrad.addColorStop(0, 'rgba(174, 226, 244, 0)');
  rightGrad.addColorStop(0.18, 'rgba(174, 226, 244, 0.8)');
  rightGrad.addColorStop(1, 'rgba(174, 226, 244, 0)');
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(458, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(498, SPOTLIGHT_ORIGIN_Y);
  ctx.lineTo(470 - sway, 660);
  ctx.lineTo(310 - sway, 660);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
