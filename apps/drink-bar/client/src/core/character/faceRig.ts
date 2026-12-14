import { CHARACTER_RIG } from '@shared/config';
import type { CharacterBasePalette, EyePreset, FaceState, FaceStyle } from './types';

/**
 * Layered face on the head bone: brows -> eye whites & pupils -> eyelids -> mouth -> cheeks & sticker.
 * Drawn in head space (origin = head center, unscaled), so it follows tilt, nod and squash of the head.
 */

const TAU = Math.PI * 2;
const SWEAT_FILL = '#9ED8EE';
const VEIN_RED = '#E84A6F';
const STAR_FILL = '#FFD166';
const TONGUE_FILL = '#F7A1B5';
const EYE_WHITE = '#FFFFFF';
/** Blush alpha at intensity 1 (the Classic face idles at 0.6 = the old 0.55 alpha blush). */
const BLUSH_MAX_ALPHA = 0.9;
/** Brows drawn only for an expression (faces without resting brows) use this thickness. */
const EXPRESSION_BROW_THICKNESS = 2.2;
/** Talking: a mouth open more than this switches to the open talking mouth. */
const TALK_OPEN_THRESHOLD = 0.06;
/** Eyelids fully shut from this blink progress on (a line instead of a squashed eye). */
const LID_SHUT_AT = 0.82;
/** Presets with open eyes (the natural blink only runs on these). */
const BLINKING_EYES: ReadonlySet<EyePreset> = new Set<EyePreset>(['normal', 'sparkle', 'ninjaFocus', 'winkLeft', 'winkRight']);

export function createFaceState(): FaceState {
  return {
    browPreset: 'normal',
    browY: 0,
    browTilt: 0,
    eyePreset: 'normal',
    blinkProgress: 0,
    lookOffset: { x: 0, y: 0 },
    pupilScale: 1,
    mouthPreset: 'smile',
    mouthOpen: 0,
    blushIntensity: 0.6,
    faceSticker: 'none',
  };
}

export function resetFaceState(face: FaceState): void {
  face.browPreset = 'normal';
  face.browY = 0;
  face.browTilt = 0;
  face.eyePreset = 'normal';
  face.blinkProgress = 0;
  face.lookOffset.x = 0;
  face.lookOffset.y = 0;
  face.pupilScale = 1;
  face.mouthPreset = 'smile';
  face.mouthOpen = 0;
  face.blushIntensity = 0.6;
  face.faceSticker = 'none';
}

function randomBlinkGap(): number {
  return CHARACTER_RIG.BLINK_MIN_GAP_SEC + Math.random() * (CHARACTER_RIG.BLINK_MAX_GAP_SEC - CHARACTER_RIG.BLINK_MIN_GAP_SEC);
}

/**
 * Smooths a target face into the drawn face: numbers ease, shapes switch behind a quick blink, and a natural
 * blink runs every 2.5-5 s on open eyes. One instance per character (no per-frame allocation).
 */
export class FaceRig {
  readonly face: FaceState = createFaceState();
  private blinkClock = 0;
  private nextBlinkGap = randomBlinkGap();
  private naturalBlinkT = -1;
  private switchBlinkT = -1;
  private pendingEye: EyePreset = 'normal';

  reset(): void {
    resetFaceState(this.face);
    this.blinkClock = 0;
    this.naturalBlinkT = -1;
    this.switchBlinkT = -1;
    this.pendingEye = 'normal';
  }

  step(target: Readonly<FaceState>, dtSec: number): FaceState {
    const f = this.face;
    const dt = Math.max(0, Math.min(0.1, dtSec));
    const ease = 1 - Math.exp(-CHARACTER_RIG.FACE_EASE_RATE * dt);
    const fastEase = 1 - Math.exp(-CHARACTER_RIG.FACE_EASE_RATE * 2.5 * dt);
    f.browPreset = target.browPreset;
    f.mouthPreset = target.mouthPreset;
    f.faceSticker = target.faceSticker;
    f.browY += (target.browY - f.browY) * ease;
    f.browTilt += (target.browTilt - f.browTilt) * ease;
    f.lookOffset.x += (target.lookOffset.x - f.lookOffset.x) * ease;
    f.lookOffset.y += (target.lookOffset.y - f.lookOffset.y) * ease;
    f.pupilScale += (target.pupilScale - f.pupilScale) * ease;
    f.blushIntensity += (target.blushIntensity - f.blushIntensity) * ease;
    // The mouth follows the voice level closely
    f.mouthOpen += (target.mouthOpen - f.mouthOpen) * fastEase;

    // A new eye shape swaps in at the middle of a quick blink
    if (target.eyePreset !== f.eyePreset && target.eyePreset !== this.pendingEye) {
      this.pendingEye = target.eyePreset;
      this.switchBlinkT = 0;
    }
    let switchBlink = 0;
    if (this.switchBlinkT >= 0) {
      this.switchBlinkT += dt / CHARACTER_RIG.EXPRESSION_BLINK_SEC;
      if (this.switchBlinkT >= 0.5) f.eyePreset = this.pendingEye;
      if (this.switchBlinkT >= 1) this.switchBlinkT = -1;
      else switchBlink = Math.sin(this.switchBlinkT * Math.PI);
    } else {
      this.pendingEye = f.eyePreset;
    }

    let naturalBlink = 0;
    if (BLINKING_EYES.has(f.eyePreset)) {
      this.blinkClock += dt;
      if (this.naturalBlinkT < 0 && this.blinkClock >= this.nextBlinkGap) {
        this.naturalBlinkT = 0;
        this.blinkClock = 0;
        this.nextBlinkGap = randomBlinkGap();
      }
    }
    if (this.naturalBlinkT >= 0) {
      this.naturalBlinkT += dt / CHARACTER_RIG.BLINK_DURATION_SEC;
      if (this.naturalBlinkT >= 1) this.naturalBlinkT = -1;
      else naturalBlink = Math.sin(this.naturalBlinkT * Math.PI);
    }
    f.blinkProgress = Math.max(target.blinkProgress, naturalBlink, switchBlink);
    return f;
  }
}

// -----------------------------------------------------------------------------
// Drawing (head space)
// -----------------------------------------------------------------------------

/** Brow inner-end drop (rad) and height shift (px) per preset. */
const BROW_SHAPES = {
  normal: { tilt: 0, lift: 0, arch: 1.6 },
  happy: { tilt: -0.08, lift: -2, arch: 2.6 },
  focused: { tilt: 0.28, lift: 1, arch: 0.2 },
  angry: { tilt: 0.48, lift: 1.5, arch: -0.4 },
  sad: { tilt: -0.36, lift: -1, arch: 0.6 },
  arched: { tilt: -0.12, lift: -4, arch: 3.4 },
} as const;
const BROW_HALF_LENGTH = 5;

function drawBrows(
  ctx: CanvasRenderingContext2D,
  face: Readonly<FaceState>,
  style: Readonly<FaceStyle>,
  palette: Readonly<CharacterBasePalette>
): void {
  const hasRestingBrows = style.browThickness > 0;
  if (!hasRestingBrows && face.browPreset === 'normal') return;
  const shape = BROW_SHAPES[face.browPreset];
  const y = style.browY + shape.lift + face.browY;
  ctx.strokeStyle = palette.hairMain;
  ctx.lineWidth = hasRestingBrows ? style.browThickness : EXPRESSION_BROW_THICKNESS;
  ctx.lineCap = 'round';
  for (let side = -1; side <= 1; side += 2) {
    const cx = side * style.eyeSpacing;
    // Positive tilt drops the inner end (toward the nose)
    const tilt = (shape.tilt + face.browTilt) * -side;
    const dx = Math.cos(tilt) * BROW_HALF_LENGTH;
    const dy = Math.sin(tilt) * BROW_HALF_LENGTH;
    ctx.beginPath();
    ctx.moveTo(cx - dx, y - dy);
    ctx.quadraticCurveTo(cx, y - shape.arch, cx + dx, y + dy);
    ctx.stroke();
  }
}

function drawDotEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  face: Readonly<FaceState>,
  palette: Readonly<CharacterBasePalette>,
  sparkle: boolean
): void {
  const open = 1 - face.blinkProgress;
  if (open <= 1 - LID_SHUT_AT) {
    drawShutLid(ctx, x, y, r, palette);
    return;
  }
  const lx = x + face.lookOffset.x;
  const ly = y + face.lookOffset.y;
  const rr = r * face.pupilScale * (sparkle ? 1.22 : 1);
  ctx.fillStyle = palette.outline;
  ctx.beginPath();
  ctx.ellipse(lx, ly, rr, rr * open, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = EYE_WHITE;
  ctx.beginPath();
  ctx.arc(lx - rr * 0.33, ly - rr * 0.35 * open, rr * 0.39, 0, TAU);
  if (sparkle) ctx.arc(lx + rr * 0.36, ly + rr * 0.3 * open, rr * 0.2, 0, TAU);
  ctx.fill();
}

function drawAnimeEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  face: Readonly<FaceState>,
  palette: Readonly<CharacterBasePalette>,
  sparkle: boolean
): void {
  const open = 1 - face.blinkProgress;
  if (open <= 1 - LID_SHUT_AT) {
    drawShutLid(ctx, x, y, r, palette);
    return;
  }
  const ry = r * 1.18 * open;
  // Eye white
  ctx.fillStyle = EYE_WHITE;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  // Iris + pupil follow the look offset
  const ix = x + face.lookOffset.x;
  const iy = y + face.lookOffset.y * open;
  const irisR = r * 0.8;
  ctx.fillStyle = palette.eye;
  ctx.beginPath();
  ctx.ellipse(ix, iy, irisR, Math.min(irisR * 1.1, ry * 0.95), 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = palette.outline;
  ctx.beginPath();
  ctx.ellipse(ix, iy, irisR * 0.48 * face.pupilScale, Math.min(irisR * 0.55, ry * 0.6) * face.pupilScale, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = EYE_WHITE;
  ctx.beginPath();
  ctx.arc(ix - irisR * 0.38, iy - irisR * 0.42 * open, irisR * (sparkle ? 0.42 : 0.32), 0, TAU);
  ctx.arc(ix + irisR * 0.34, iy + irisR * 0.36 * open, irisR * (sparkle ? 0.24 : 0.16), 0, TAU);
  ctx.fill();
  // Thick upper lash line
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.05, ry * 1.04, 0, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
}

function drawShutLid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  palette: Readonly<CharacterBasePalette>
): void {
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x - r * 1.1, y);
  ctx.quadraticCurveTo(x, y + r * 0.45, x + r * 1.1, y);
  ctx.stroke();
}

function drawHappyArcEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, outline: string): void {
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.2, Math.PI * 1.15, Math.PI * 1.85, false);
  ctx.stroke();
}

function drawClosedEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, outline: string): void {
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, y - 1, r * 1.13, Math.PI * 0.12, Math.PI * 0.88, false);
  ctx.stroke();
}

/** "> <" wink chevron, pointing toward the nose. */
function drawWinkEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, side: number, outline: string): void {
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x + side * r, y - r * 0.75);
  ctx.lineTo(x - side * r, y);
  ctx.lineTo(x + side * r, y + r * 0.75);
  ctx.stroke();
}

/** Narrowed, determined eye: flat upper lid slanting toward the nose, pupil under it. */
function drawNinjaFocusEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  side: number,
  face: Readonly<FaceState>,
  palette: Readonly<CharacterBasePalette>
): void {
  const open = Math.max(0.15, 1 - face.blinkProgress);
  const lx = x + face.lookOffset.x;
  const top = y - r * 0.2 * open;
  ctx.fillStyle = palette.outline;
  ctx.beginPath();
  ctx.moveTo(x - r * 1.15, top + side * r * 0.25);
  ctx.lineTo(x + r * 1.15, top - side * r * 0.25);
  ctx.quadraticCurveTo(x + r * 0.9, y + r * 0.95 * open, x, y + r * 0.95 * open);
  ctx.quadraticCurveTo(x - r * 0.9, y + r * 0.95 * open, x - r * 1.15, top + side * r * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = EYE_WHITE;
  ctx.beginPath();
  ctx.arc(lx - side * r * 0.3, y + r * 0.15 * open, r * 0.28, 0, TAU);
  ctx.fill();
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  face: Readonly<FaceState>,
  style: Readonly<FaceStyle>,
  palette: Readonly<CharacterBasePalette>
): void {
  const r = style.eyeRadius;
  for (let side = -1; side <= 1; side += 2) {
    const x = side * style.eyeSpacing;
    const y = style.eyeY;
    const preset = face.eyePreset;
    const isWinkClosed = (preset === 'winkLeft' && side < 0) || (preset === 'winkRight' && side > 0);
    if (preset === 'happyArc') drawHappyArcEye(ctx, x, y, r, palette.outline);
    else if (preset === 'closed') drawClosedEye(ctx, x, y, r, palette.outline);
    else if (isWinkClosed) drawWinkEye(ctx, x, y, r, side, palette.outline);
    else if (preset === 'ninjaFocus') drawNinjaFocusEye(ctx, x, y, r, side, face, palette);
    else if (style.eyeShape === 'anime') drawAnimeEye(ctx, x, y, r, face, palette, preset === 'sparkle');
    else drawDotEye(ctx, x, y, r, face, palette, preset === 'sparkle');
  }
}

function drawOpenMouth(
  ctx: CanvasRenderingContext2D,
  y: number,
  halfWidth: number,
  open: number,
  palette: Readonly<CharacterBasePalette>
): void {
  const depth = 2.5 + open * 7;
  ctx.beginPath();
  ctx.moveTo(-halfWidth, y);
  ctx.quadraticCurveTo(0, y - 1.5, halfWidth, y);
  ctx.quadraticCurveTo(halfWidth * 0.8, y + depth, 0, y + depth);
  ctx.quadraticCurveTo(-halfWidth * 0.8, y + depth, -halfWidth, y);
  ctx.closePath();
  ctx.fillStyle = palette.mouth;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  if (depth > 5) {
    ctx.fillStyle = TONGUE_FILL;
    ctx.beginPath();
    ctx.ellipse(0, y + depth - 2, halfWidth * 0.5, 1.8, 0, Math.PI, TAU);
    ctx.fill();
  }
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  face: Readonly<FaceState>,
  style: Readonly<FaceStyle>,
  palette: Readonly<CharacterBasePalette>
): void {
  const y = style.mouthY;
  const open = face.mouthOpen;
  ctx.strokeStyle = palette.outline;
  ctx.fillStyle = palette.mouth;
  ctx.lineCap = 'round';
  switch (face.mouthPreset) {
    case 'grin':
      drawOpenMouth(ctx, y, 6.5, Math.max(0.35, open), palette);
      return;
    case 'oShape':
      ctx.beginPath();
      ctx.ellipse(0, y + 1.5, 2.3 + open * 1.8, 2.5 + open * 4.4, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    case 'catMouth':
      if (open > TALK_OPEN_THRESHOLD) {
        drawOpenMouth(ctx, y, 5, open, palette);
        return;
      }
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-2.6, y, 2.6, 0, Math.PI, false);
      ctx.arc(2.6, y, 2.6, 0, Math.PI, false);
      ctx.stroke();
      return;
    case 'serious':
      if (open > TALK_OPEN_THRESHOLD) {
        drawOpenMouth(ctx, y, 4, open * 0.7, palette);
        return;
      }
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4, y + 1);
      ctx.quadraticCurveTo(0, y - 0.5, 4, y + 1);
      ctx.stroke();
      return;
    case 'pout':
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, y + 4, 4, Math.PI * 1.18, Math.PI * 1.82, false);
      ctx.stroke();
      return;
    case 'smile':
    default:
      if (open > TALK_OPEN_THRESHOLD) {
        drawOpenMouth(ctx, y, 5.5, open, palette);
        return;
      }
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, y - 1, 5.5, 0.15 * Math.PI, 0.85 * Math.PI, false);
      ctx.stroke();
  }
}

function drawCheeks(
  ctx: CanvasRenderingContext2D,
  face: Readonly<FaceState>,
  style: Readonly<FaceStyle>,
  palette: Readonly<CharacterBasePalette>
): void {
  const alpha = Math.min(1, face.blushIntensity * BLUSH_MAX_ALPHA);
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (style.blushStyle === 'lines') {
    ctx.strokeStyle = palette.blush;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      const bx = side * style.blushOffsetX;
      for (let i = -1; i <= 1; i += 1) {
        ctx.moveTo(bx + i * 3.2 - 1.6, style.blushY + 2.4);
        ctx.lineTo(bx + i * 3.2 + 1.6, style.blushY - 2.4);
      }
    }
    ctx.stroke();
    ctx.globalAlpha *= 0.45;
  }
  ctx.fillStyle = palette.blush;
  ctx.beginPath();
  ctx.ellipse(-style.blushOffsetX, style.blushY, 7.5, 4.2, 0, 0, TAU);
  ctx.ellipse(style.blushOffsetX, style.blushY, 7.5, 4.2, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSticker(
  ctx: CanvasRenderingContext2D,
  face: Readonly<FaceState>,
  style: Readonly<FaceStyle>,
  headRadiusX: number,
  elapsedSec: number,
  outline: string
): void {
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.8;
  switch (face.faceSticker) {
    case 'sweat': {
      const slide = (elapsedSec * 0.8) % 1;
      const x = headRadiusX * 0.78;
      const y = -14 + slide * 10;
      ctx.fillStyle = SWEAT_FILL;
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.quadraticCurveTo(x + 5, y, x, y + 4);
      ctx.quadraticCurveTo(x - 5, y, x, y - 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }
    case 'sparkle': {
      const x = style.eyeSpacing + style.eyeRadius + 6;
      const y = style.eyeY - style.eyeRadius - 6;
      const r = 4 + Math.sin(elapsedSec * 6) * 1;
      ctx.fillStyle = STAR_FILL;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const rr = i % 2 === 0 ? r : r * 0.4;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.stroke();
      return;
    }
    case 'vein': {
      const x = -headRadiusX * 0.55;
      const y = -16;
      const pulse = 1 + Math.sin(elapsedSec * 9) * 0.12;
      ctx.strokeStyle = VEIN_RED;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let q = 0; q < 4; q += 1) {
        const a = (q * Math.PI) / 2 + Math.PI / 4;
        const cx = x + Math.cos(a) * 3.2 * pulse;
        const cy = y + Math.sin(a) * 3.2 * pulse;
        ctx.moveTo(cx + Math.cos(a + 1.2) * 2.6 * pulse, cy + Math.sin(a + 1.2) * 2.6 * pulse);
        ctx.quadraticCurveTo(cx, cy, cx + Math.cos(a - 1.2) * 2.6 * pulse, cy + Math.sin(a - 1.2) * 2.6 * pulse);
      }
      ctx.stroke();
      return;
    }
    default:
  }
}

/** Draws the 5 face layers in head space (call inside the head transform). */
export function drawFace(
  ctx: CanvasRenderingContext2D,
  face: Readonly<FaceState>,
  style: Readonly<FaceStyle>,
  palette: Readonly<CharacterBasePalette>,
  headRadiusX: number,
  faceSlideY: number,
  elapsedSec: number
): void {
  ctx.save();
  if (faceSlideY !== 0) ctx.translate(0, faceSlideY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Cheeks under the eyes so the eye lines stay crisp
  drawCheeks(ctx, face, style, palette);
  drawBrows(ctx, face, style, palette);
  drawEyes(ctx, face, style, palette);
  drawMouth(ctx, face, style, palette);
  drawSticker(ctx, face, style, headRadiusX, elapsedSec, palette.outline);
  ctx.restore();
}
