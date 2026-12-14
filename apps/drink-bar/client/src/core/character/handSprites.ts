import { CHARACTER_TUNING } from './characterTuning';
import type { HandSprite, ResolvedCharacterPalette } from './types';

/**
 * Vector hands of the rig, drawn at the wrist. Local space: +x points out of the wrist along the forearm,
 * `thumbSide` (±1) is the local y side the thumb sits on (picked so the thumb points up on screen).
 */

const OUTLINE_W = 2;
const CREASE_W = 1.2;
const HEART_RED = '#F0788C';
const MOTION_LINE = 'rgba(59, 40, 32, 0.45)';
/** A hand on a beat pop grows by this share. */
const POP_GROWTH = 0.25;
/** Shift hand anchor slightly inward along the forearm axis so wrists join without gaps. */
const WRIST_PULLBACK_PX = 2.5;

function traceOpenPalm(ctx: CanvasRenderingContext2D, ty: number): void {
  ctx.beginPath();
  ctx.moveTo(-4, ty * 5);
  ctx.bezierCurveTo(-1, ty * 9.8, 4.6, ty * 10.6, 5.4, ty * 7.2);
  ctx.quadraticCurveTo(5.6, ty * 5.4, 4.4, ty * 4.8);
  ctx.bezierCurveTo(9.8, ty * 4.6, 10.2, -ty * 5.6, 4.2, -ty * 6.4);
  ctx.bezierCurveTo(0.2, -ty * 7, -3.6, -ty * 6, -4.4, -ty * 4.2);
  ctx.quadraticCurveTo(-5.4, 0, -4, ty * 5);
  ctx.closePath();
}

function fillAndOutline(ctx: CanvasRenderingContext2D, fill: string, outline: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = outline;
  ctx.stroke();
}

function drawFist(ctx: CanvasRenderingContext2D, ty: number, p: Readonly<ResolvedCharacterPalette>, grip: boolean): void {
  ctx.beginPath();
  ctx.ellipse(1.5, 0, grip ? 7.6 : 6.8, grip ? 7 : 6.2, 0, 0, Math.PI * 2);
  fillAndOutline(ctx, p.skin, p.outline);
  // Knuckle creases + thumb tucked over the fingers
  ctx.lineWidth = CREASE_W;
  ctx.beginPath();
  ctx.moveTo(5.4, -ty * 3);
  ctx.lineTo(7.2, -ty * 3.2);
  ctx.moveTo(5.8, 0);
  ctx.lineTo(7.8, 0);
  ctx.moveTo(5.4, ty * 3);
  ctx.lineTo(7.2, ty * 3.2);
  ctx.moveTo(-1.5, ty * 4.6);
  ctx.quadraticCurveTo(2.5, ty * 2.2, 5, ty * 4.2);
  ctx.stroke();
}

/** Flat knife hand along +x (fingers together), thumb tucked along the `ty` side, finger seams on the tip. */
function drawBladeHand(ctx: CanvasRenderingContext2D, ty: number, p: Readonly<ResolvedCharacterPalette>): void {
  ctx.beginPath();
  ctx.moveTo(-3.5, -ty * 4.6);
  ctx.bezierCurveTo(4, -ty * 5.6, 12, -ty * 4.8, 15.2, -ty * 2);
  ctx.quadraticCurveTo(16.6, ty * 0.6, 14.2, ty * 2.6);
  ctx.bezierCurveTo(10, ty * 4.6, 4, ty * 4.4, 1.5, ty * 4.8);
  ctx.quadraticCurveTo(0.5, ty * 7.6, -2.4, ty * 6.4);
  ctx.quadraticCurveTo(-5, ty * 4.4, -4.4, 0);
  ctx.closePath();
  fillAndOutline(ctx, p.skin, p.outline);
  ctx.lineWidth = CREASE_W;
  ctx.beginPath();
  ctx.moveTo(9.5, -ty * 1.6);
  ctx.lineTo(14.4, -ty * 1.4);
  ctx.moveTo(9.2, ty * 1);
  ctx.lineTo(13.8, ty * 1.2);
  ctx.moveTo(1.6, ty * 4.6);
  ctx.quadraticCurveTo(4.4, ty * 2.6, 7.4, ty * 3.4);
  ctx.stroke();
}

function drawFinger(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  length: number,
  angle: number,
  p: Readonly<ResolvedCharacterPalette>
): void {
  const x1 = x0 + Math.cos(angle) * length;
  const y1 = y0 + Math.sin(angle) * length;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineCap = 'round';
  ctx.lineWidth = 6.2;
  ctx.strokeStyle = p.outline;
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = p.skin;
  ctx.stroke();
}

function drawMiniHeart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, outline: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
  ctx.closePath();
  ctx.fillStyle = HEART_RED;
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = outline;
  ctx.stroke();
}

function drawGloveCuff(ctx: CanvasRenderingContext2D, p: Readonly<ResolvedCharacterPalette>): void {
  if (!p.glove) return;
  ctx.beginPath();
  ctx.rect(-6.5, -5.6, 5, 11.2);
  fillAndOutline(ctx, p.glove, p.outline);
}

/**
 * Draws one hand sprite. `handAngle` is the canvas angle of the forearm direction (elbow -> wrist), `scale`
 * the body scale; `pop` (0..1) grows the hand on a beat accent.
 */
export function drawHandSprite(
  ctx: CanvasRenderingContext2D,
  sprite: HandSprite,
  x: number,
  y: number,
  handAngle: number,
  scale: number,
  pop: number,
  palette: Readonly<ResolvedCharacterPalette>
): void {
  if (sprite === 'none') return;
  // Thumb on the local side that faces up on screen
  const ty = Math.cos(handAngle) >= 0 ? -1 : 1;
  const s = scale * CHARACTER_TUNING.handScale * (1 + Math.max(0, Math.min(1, pop)) * POP_GROWTH);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(handAngle);
  ctx.scale(s, s);
  ctx.translate(-WRIST_PULLBACK_PX, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = palette.outline;
  switch (sprite) {
    case 'fist':
      drawFist(ctx, ty, palette, false);
      break;
    case 'holdShaker':
    case 'holdCup':
      drawFist(ctx, ty, palette, true);
      ctx.lineWidth = CREASE_W;
      ctx.beginPath();
      ctx.moveTo(-1, -ty * 6);
      ctx.quadraticCurveTo(3, -ty * 1, -1, ty * 6);
      ctx.stroke();
      break;
    case 'handSealCross':
      // Tiger seal: index + middle finger straight up out of the fist
      drawFinger(ctx, 6, -ty * 1.6, 8, 0, palette);
      drawFinger(ctx, 6, ty * 1.6, 8, 0, palette);
      drawFist(ctx, ty, palette, false);
      break;
    case 'handSealPoint':
      drawFinger(ctx, 6, -ty * 1.4, 10, -ty * 0.06, palette);
      drawFist(ctx, ty, palette, false);
      break;
    case 'fingerHeart':
      drawFist(ctx, ty, palette, false);
      drawFinger(ctx, 5, -ty * 3.5, 5, -ty * 0.7, palette);
      drawMiniHeart(ctx, 10, -ty * 9, 3.4, palette.outline);
      break;
    case 'blade':
      drawBladeHand(ctx, ty, palette);
      break;
    case 'flatPalmDown':
      ctx.beginPath();
      ctx.ellipse(4.5, -ty * 1.4, 8.6, 4.4, 0, 0, Math.PI * 2);
      fillAndOutline(ctx, palette.skin, palette.outline);
      ctx.lineWidth = CREASE_W;
      ctx.beginPath();
      ctx.moveTo(6, -ty * 0.2);
      ctx.lineTo(12.2, -ty * 0.4);
      ctx.moveTo(6.4, -ty * 2.0);
      ctx.lineTo(12.4, -ty * 2.2);
      ctx.moveTo(0.8, -ty * 3.4);
      ctx.quadraticCurveTo(3.4, -ty * 5.4, 5.8, -ty * 3.8);
      ctx.stroke();
      break;
    case 'wave':
      for (let i = -1.5; i <= 1.5; i += 1) drawFinger(ctx, 5, i * 2.6, 6.5, i * 0.28, palette);
      traceOpenPalm(ctx, ty);
      fillAndOutline(ctx, palette.skin, palette.outline);
      ctx.strokeStyle = MOTION_LINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(4, 0, 15, -0.7, -0.15);
      ctx.moveTo(4 + Math.cos(0.15) * 15, Math.sin(0.15) * 15);
      ctx.arc(4, 0, 15, 0.15, 0.7);
      ctx.stroke();
      break;
    case 'open':
    default:
      traceOpenPalm(ctx, ty);
      fillAndOutline(ctx, palette.skin, palette.outline);
      ctx.lineWidth = CREASE_W;
      ctx.beginPath();
      ctx.moveTo(5.6, -ty * 0.2);
      ctx.lineTo(8.5, -ty * 0.3);
      ctx.moveTo(5, -ty * 3.1);
      ctx.lineTo(7.6, -ty * 3.3);
      ctx.stroke();
      break;
  }
  drawGloveCuff(ctx, palette);
  ctx.restore();
}
