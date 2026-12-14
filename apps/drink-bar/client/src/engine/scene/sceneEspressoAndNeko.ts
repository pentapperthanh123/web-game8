import { DRINK_BAR_PALETTE } from '@shared/config';
import type { ThemeCharacterHatVariant, ThemeCharacterNeckVariant } from '@shared/themes';
import type { DanceStyle } from '@shared/types';
import { drawSunglasses } from '../drawDanceEffects';
import { drawFloatingHeart } from '../drawDanceHands';
import {
  drawRoyalCrownGraphic,
  drawThemeCharacterHat,
  drawThemeCharacterNeck,
  type RoyalOwnerSkinTier,
} from '../themeDecorRegistry';
import {
  ESPRESSO_MACHINE_H,
  ESPRESSO_MACHINE_W,
  OUTLINE_MEDIUM,
  roundedRectPath,
} from './sceneConstants';

export function drawCounterEspressoMachine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  isExtracting: boolean,
  stepProgress: number,
  elapsedSec: number
): void {
  const w = ESPRESSO_MACHINE_W;
  const h = ESPRESSO_MACHINE_H;
  const topY = baseY - h;
  const cx = x + w * 0.5;

  ctx.save();
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;

  roundedRectPath(ctx, x, topY, w, h, 9);
  ctx.fillStyle = '#D48F59';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 6, topY + 6, w - 12, 24, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  // Pressure gauge + status LED
  ctx.beginPath();
  ctx.arc(x + 22, topY + 18, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FCEBF1';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 22, topY + 18);
  ctx.lineTo(x + 25.5, topY + 14);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + w - 16, topY + 18, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = isExtracting ? '#7FD972' : '#F4A6BE';
  ctx.fill();
  ctx.stroke();

  // Extraction recess bay
  ctx.lineWidth = OUTLINE_MEDIUM;
  roundedRectPath(ctx, x + 10, topY + 36, w - 20, 48, 5);
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, x + 8, baseY - 12, w - 16, 10, 3);
  ctx.fillStyle = '#E4E7EB';
  ctx.fill();
  ctx.stroke();

  // Grouphead & portafilter
  const spoutX = cx;
  const spoutY = topY + 48;
  roundedRectPath(ctx, cx - 10, topY + 38, 20, 9, 3);
  ctx.fillStyle = '#E4E7EB';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, cx - 24, topY + 40, 15, 5, 2.5);
  ctx.fillStyle = '#2B1B14';
  ctx.fill();
  ctx.stroke();

  // Graduated measuring cup on drip tray
  const jugW = 24;
  const jugH = 24;
  const jugX = cx - jugW * 0.5;
  const jugY = baseY - 12 - jugH;
  roundedRectPath(ctx, jugX, jugY, jugW, jugH, 4);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.stroke();

  const fillFrac = isExtracting ? 0.25 + stepProgress * 0.65 : 0.22;
  const fillH = Math.max(4, (jugH - 4) * fillFrac);
  const liquidTopY = baseY - 14 - fillH;
  roundedRectPath(ctx, jugX + 2, liquidTopY, jugW - 4, fillH, 2);
  ctx.fillStyle = '#5A321C';
  ctx.fill();

  ctx.strokeStyle = 'rgba(59, 40, 32, 0.55)';
  ctx.lineWidth = 1.2;
  for (let tick = 1; tick <= 3; tick += 1) {
    const ty = jugY + tick * 5.5;
    ctx.beginPath();
    ctx.moveTo(jugX + 3, ty);
    ctx.lineTo(jugX + 8.5, ty);
    ctx.stroke();
  }

  if (isExtracting) {
    ctx.strokeStyle = '#5A321C';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(spoutX, spoutY);
    ctx.lineTo(spoutX, liquidTopY + 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 232, 200, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(spoutX - 0.7, spoutY + 1);
    ctx.lineTo(spoutX - 0.7, liquidTopY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 253, 249, 0.72)';
    ctx.lineWidth = 2.0;
    for (let s = 0; s < 2; s += 1) {
      const phase = (elapsedSec * 1.4 + s * 0.5) % 1;
      const sx = cx + (s === 0 ? -28 : 28) + Math.sin(elapsedSec * 3.5 + s) * 3;
      const sy = topY - 4 - phase * 18;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.7;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 6);
      ctx.quadraticCurveTo(sx + 3, sy, sx - 2, sy - 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

const MANEKI_NEKO_SHADES = {
  OFFSET_Y: -35.0,
  SCALE: 0.42,
} as const;

const MANEKI_ROYAL_CROWN_SPECS = {
  OFFSET_Y: -43.5,
  DIMS: {
    HONORARY: { width: 15, height: 8.5 },
    OWNER: { width: 17.5, height: 10 },
  },
} as const;

export function drawManekiNeko(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  elapsedSec: number,
  excitedProgress: number,
  danceStyle: DanceStyle | null,
  danceBeatPulse: number,
  danceBeatPhase: number,
  cupidHitT: number,
  hatVariant: ThemeCharacterHatVariant = 'none',
  neckVariant: ThemeCharacterNeckVariant = 'none',
  hasShades = false,
  ownerTier: RoyalOwnerSkinTier = 'NONE',
  lookDx = 0,
  lookDy = 0,
  isPowerFlicker = false
): void {
  const isExcited = excitedProgress > 0.01;
  const isDancing = danceStyle !== null;
  const isCupidHit = cupidHitT >= 0;

  // Smooth squash & bounce: dance BPM locks directly while dancing; otherwise regular excited/idle wave
  let bounceY = 0;
  let scaleX = 1;
  let scaleY = 1;
  if (isDancing) {
    bounceY = -danceBeatPulse * 4.2;
    scaleX = 1 + danceBeatPulse * 0.06;
    scaleY = 1 - danceBeatPulse * 0.05;
  } else if (isExcited) {
    const hop = Math.abs(Math.sin(elapsedSec * 14)) * excitedProgress;
    bounceY = -hop * 5.2;
    scaleX = 1 + hop * 0.08;
    scaleY = 1 - hop * 0.06;
  }

  const waveAngle = isDancing
    ? -0.35 + Math.sin(danceBeatPhase) * 0.46
    : -0.35 + Math.sin(elapsedSec * (isExcited ? 12.2 : 3.6)) * (isExcited ? 0.52 : 0.34);
  const isBlinking = !isExcited && !isDancing && elapsedSec % 4.4 > 4.22;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;

  // 1. Cozy pastel silk cushion sitting flush on top of espresso machine
  roundedRectPath(ctx, cx - 18, baseY - 5, 36, 6, 3);
  ctx.fillStyle = '#F0788C';
  ctx.fill();
  ctx.stroke();

  ctx.translate(cx, baseY - 3 + bounceY);
  if (isCupidHit) ctx.rotate(resolveManekiCupidSwoonAngle(cupidHitT));
  ctx.scale(scaleX, scaleY);

  // 2. Cute curved cream tail peeking from right side
  const tailWag = (isDancing ? Math.sin(danceBeatPhase * 0.5) : Math.sin(elapsedSec * (isExcited ? 10 : 2.6))) * 2.2;
  ctx.beginPath();
  ctx.moveTo(11, -5);
  ctx.quadraticCurveTo(21, -8 + tailWag, 19, -17 + tailWag);
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#FFFDF9';
  ctx.stroke();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;

  // 3. Plump chibi cream body
  ctx.beginPath();
  ctx.moveTo(-12, -21);
  ctx.quadraticCurveTo(-16, -8, -14, -1);
  ctx.quadraticCurveTo(0, 2, 14, -1);
  ctx.quadraticCurveTo(16, -8, 12, -21);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Soft warm belly tint
  ctx.beginPath();
  ctx.ellipse(0, -10, 9.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF2EC';
  ctx.fill();

  // Cute sitting feet/paws at bottom edge
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.ellipse(-8.5, -1.5, 4.8, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(8.5, -1.5, 4.8, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 4. Beckoning raised arm (left side, smoothly pivoted at shoulder)
  ctx.save();
  ctx.translate(-11.5, -16.5);
  ctx.rotate(waveAngle);
  roundedRectPath(ctx, -4, -15, 8, 16, 4);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -11.5, 2.1, 0, Math.PI * 2);
  ctx.fillStyle = '#F4A6BE';
  ctx.fill();
  ctx.restore();

  // 5. Right arm hugging a mini gold Koban lucky coin / plaque
  roundedRectPath(ctx, 5.5, -18, 10.5, 14.5, 4.5);
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#9E6610';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10.8, -14.5);
  ctx.lineTo(10.8, -7.2);
  ctx.moveTo(8.5, -11);
  ctx.lineTo(13.1, -11);
  ctx.stroke();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_MEDIUM;
  ctx.beginPath();
  ctx.ellipse(12, -10.5, 4.2, 3.4, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // 6. Neck accessory slot (falls back to red collar ribbon when slot is 'none') + small golden bell
  if (!drawThemeCharacterNeck(ctx, neckVariant, 'maneki', 0, 0, elapsedSec * (isExcited ? 10 : 2.8))) {
    ctx.beginPath();
    ctx.moveTo(-11.5, -21);
    ctx.quadraticCurveTo(0, -17.5, 11.5, -21);
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#E85D75';
    ctx.stroke();
  }

  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(0, -18, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = DRINK_BAR_PALETTE.VIP_GOLD;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(0, -17.3, 1.0, 0, Math.PI * 2);
  ctx.fill();

  // 7. Chibi round cat head + light pink inner ears
  ctx.lineWidth = OUTLINE_MEDIUM;
  drawManekiNekoEar(ctx, -1);
  drawManekiNekoEar(ctx, 1);

  ctx.beginPath();
  ctx.ellipse(0, -31.5, 15.5, 12.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // Soft pastel rosy cheeks
  ctx.fillStyle = 'rgba(244, 139, 163, 0.58)';
  ctx.beginPath();
  ctx.ellipse(-9.2, -28.5, 3.1, 1.9, 0, 0, Math.PI * 2);
  ctx.ellipse(9.2, -28.5, 3.1, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (happy crescents when excited, occasional blink in idle, bright glossy dots otherwise)
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  if (isCupidHit) {
    // Love-struck: heart eyes pulsing with the swoon
    const pulse = 1 + Math.sin(cupidHitT * Math.PI * 10) * 0.12;
    drawFloatingHeart(ctx, -6, -32.5, 3.4 * pulse, '#FF5E7E');
    drawFloatingHeart(ctx, 6, -32.5, 3.4 * pulse, '#FF5E7E');
  } else if (isPowerFlicker) {
    // Surprised wide eyes during power flicker brownout
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-6, -32.5, 3.0, 0, Math.PI * 2);
    ctx.arc(6, -32.5, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.arc(-6, -32.5, 1.3, 0, Math.PI * 2);
    ctx.arc(6, -32.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (hasShades) {
    ctx.save();
    ctx.translate(0, MANEKI_NEKO_SHADES.OFFSET_Y);
    drawSunglasses(ctx, MANEKI_NEKO_SHADES.SCALE);
    ctx.restore();
  } else if (isExcited) {
    ctx.beginPath();
    ctx.arc(-6, -32.2, 2.7, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6, -32.2, 2.7, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();
  } else if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(-8.4, -32.5);
    ctx.lineTo(-3.6, -32.5);
    ctx.moveTo(3.6, -32.5);
    ctx.lineTo(8.4, -32.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-6 + lookDx, -32.5 + lookDy, 2.2, 0, Math.PI * 2);
    ctx.arc(6 + lookDx, -32.5 + lookDy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-6.7 + lookDx, -33.2 + lookDy, 0.85, 0, Math.PI * 2);
    ctx.arc(5.3 + lookDx, -33.2 + lookDy, 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute pink kitty nose & ω smile
  ctx.fillStyle = '#F48BA3';
  ctx.beginPath();
  ctx.ellipse(0, -29.5, 1.8, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-2.1, -27.2, 2.0, 0.1 * Math.PI, 0.9 * Math.PI, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(2.1, -27.2, 2.0, 0.1 * Math.PI, 0.9 * Math.PI, false);
  ctx.stroke();

  // Delicate whisker lines
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-12.5, -31.5);
  ctx.lineTo(-16.5, -32.2);
  ctx.moveTo(-12.5, -28.8);
  ctx.lineTo(-16.5, -28.5);
  ctx.moveTo(12.5, -31.5);
  ctx.lineTo(16.5, -32.2);
  ctx.moveTo(12.5, -28.8);
  ctx.lineTo(16.5, -28.5);
  ctx.stroke();

  const manekiSway = isDancing ? danceBeatPhase * 0.5 : elapsedSec * (isExcited ? 10 : 3.2);
  const manekiTilt = isDancing ? Math.sin(danceBeatPhase * 0.5) * 0.06 : 0;
  if (ownerTier !== 'NONE') {
    const dim = MANEKI_ROYAL_CROWN_SPECS.DIMS[ownerTier];
    drawRoyalCrownGraphic(ctx, 0, MANEKI_ROYAL_CROWN_SPECS.OFFSET_Y, ownerTier, {
      width: dim.width,
      height: dim.height,
      tiltRad: manekiTilt,
      sparklePhase: manekiSway,
      showSparkles: false,
    });
  } else {
    drawThemeCharacterHat(
      ctx,
      hatVariant,
      'maneki',
      0,
      0,
      manekiSway,
      null,
      manekiTilt
    );
  }

  ctx.restore();

  if (isCupidHit) drawManekiCupidHearts(ctx, cx, baseY - 3 + bounceY, cupidHitT);
}

const MANEKI_CUPID_SWOON = {
  /** Head tilt peak (rad) and its wobble, both fading out over the reaction. */
  TILT_RAD: 0.22,
  WOBBLE_CYCLES: 3,
  HEARTS: 4,
  HEART_RISE_PX: 46,
  HEART_COLORS: ['#FF5E7E', '#F0788C', '#FF8FA3'],
} as const;

/** Dreamy side-to-side swoon after the Cupid hit, fading back to upright. */
function resolveManekiCupidSwoonAngle(t: number): number {
  const S = MANEKI_CUPID_SWOON;
  return Math.sin(t * Math.PI * 2 * S.WOBBLE_CYCLES) * S.TILT_RAD * (1 - t);
}

/** Small hearts floating up from the cat's head while it swoons. */
function drawManekiCupidHearts(ctx: CanvasRenderingContext2D, cx: number, baseY: number, t: number): void {
  const S = MANEKI_CUPID_SWOON;
  ctx.save();
  for (let i = 0; i < S.HEARTS; i += 1) {
    const local = (t * 2 + i / S.HEARTS) % 1;
    ctx.globalAlpha = Math.sin(local * Math.PI) * (1 - t * 0.6);
    const x = cx + Math.sin(local * Math.PI * 2 + i * 1.9) * 12 + (i - 1.5) * 7;
    const y = baseY - 48 - local * S.HEART_RISE_PX;
    drawFloatingHeart(ctx, x, y, 3.2 + (i % 2) * 1.2, S.HEART_COLORS[i % S.HEART_COLORS.length]);
  }
  ctx.restore();
}

function drawManekiNekoEar(ctx: CanvasRenderingContext2D, side: -1 | 1): void {
  ctx.beginPath();
  ctx.moveTo(side * 5, -40);
  ctx.quadraticCurveTo(side * 12, -49, side * 14.5, -36);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(side * 7.2, -39.2);
  ctx.quadraticCurveTo(side * 11.2, -44.2, side * 12.6, -37.2);
  ctx.closePath();
  ctx.fillStyle = '#F4A6BE';
  ctx.fill();
}
