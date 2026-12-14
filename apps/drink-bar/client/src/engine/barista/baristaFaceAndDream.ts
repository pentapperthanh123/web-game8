import { DREAM_BUBBLE_TIMING, DRINK_BAR_PALETTE } from '@shared/config';
import type { ActiveDrink, BartenderMood, RushBanterKind } from '@shared/types';
import {
  drawExpressionFace,
  NEUTRAL_BARISTA_FX,
  resolveNaturalBlink,
  type BaristaFxFrame,
} from '../baristaExpression';
import { clamp01 } from '../brewEffects';
import type { DanceFace, DanceMotion } from '../danceChoreography';
import { roundedRectPath } from '../drawBarScene';
import { drawDanceFace } from '../drawDanceEffects';
import { resolveDreamPictureIndex, type IdleFrame } from '../idleDirector';
import { drinkParticles } from '../particlePool';
import { drawTalkingMouth } from '../talkingMouth';
import { OUTLINE_W } from './baristaOutfitAndSubsteps';

import { computeDozeBlend, reusableIdlePose } from './baristaOutfitAndSubsteps';
export function drawWakeUpExclamationMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  progress: number
): void {
  const bounceY = Math.sin(progress * Math.PI) * 12;
  const markX = cx;
  const markY = headY - 62 - bounceY;
  const scale = 0.85 + Math.sin(progress * Math.PI) * 0.35;

  ctx.save();
  ctx.translate(markX, markY);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF9E6';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.font = '900 18px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.strokeText('!', 0, 1);
  ctx.fillStyle = '#FF4757';
  ctx.fillText('!', 0, 1);

  ctx.restore();
}

export function drawDreamBubble(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  dreamElapsed: number,
  elapsedSec: number,
  dreamSeed: number
): void {
  const cycleSec = DREAM_BUBBLE_TIMING.CYCLE_SEC;
  const visibleSec = DREAM_BUBBLE_TIMING.VISIBLE_SEC;
  const cycleIndex = resolveDreamPictureIndex(
    dreamSeed,
    Math.floor(dreamElapsed / cycleSec),
    DREAM_BUBBLE_TIMING.PICTURE_COUNT
  );
  const localSec = dreamElapsed % cycleSec;

  if (localSec >= visibleSec) return;

  const visibleT = localSec / visibleSec;
  let scale = 1;
  let alpha = 1;
  if (visibleT < 0.12) {
    const inT = visibleT / 0.12;
    scale = inT * inT * (3 - 2 * inT);
    alpha = scale;
  } else if (visibleT > 0.86) {
    const outT = (1 - visibleT) / 0.14;
    scale = outT;
    alpha = outT;
  } else {
    scale = 1 + Math.sin(elapsedSec * 3.2) * 0.04;
    alpha = 0.96;
  }

  if (scale <= 0.01) return;

  const floatY = Math.sin(elapsedSec * 2.5) * 3;
  const bubble1X = headX - 28;
  const bubble1Y = headY - 14 + floatY * 0.3;
  const bubble2X = headX - 44;
  const bubble2Y = headY - 26 + floatY * 0.6;
  const mainX = headX - 74;
  const mainY = headY - 46 + floatY;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // Trail 1
  ctx.beginPath();
  ctx.arc(bubble1X, bubble1Y, 3.8 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.fill();
  ctx.stroke();

  // Trail 2
  ctx.beginPath();
  ctx.arc(bubble2X, bubble2Y, 6.0 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.0;
  ctx.fill();
  ctx.stroke();

  // Main cloud bubble
  ctx.save();
  ctx.translate(mainX, mainY);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(-14, 2, 13, Math.PI * 0.6, Math.PI * 1.5);
  ctx.arc(-4, -10, 14, Math.PI * 0.95, Math.PI * 1.85);
  ctx.arc(14, -8, 13, Math.PI * 1.25, Math.PI * 0.05);
  ctx.arc(16, 6, 12, Math.PI * 1.8, Math.PI * 0.65);
  ctx.arc(0, 12, 13, Math.PI * 0.1, Math.PI * 0.95);
  ctx.closePath();

  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  if (cycleIndex === 0) {
    drawDreamMilkTea(ctx);
  } else if (cycleIndex === 1) {
    drawDreamRose(ctx);
  } else {
    drawDreamCrown(ctx);
  }

  ctx.restore();
  ctx.restore();
}

function drawDreamMilkTea(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Straw
  ctx.beginPath();
  ctx.moveTo(1, -7);
  ctx.lineTo(5, -16);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#F0788C';
  ctx.stroke();
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Cup body
  ctx.beginPath();
  ctx.moveTo(-7, -6);
  ctx.lineTo(-5, 9);
  ctx.lineTo(5, 9);
  ctx.lineTo(7, -6);
  ctx.closePath();
  ctx.fillStyle = '#E8A265';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Cream dome lid
  ctx.beginPath();
  ctx.arc(0, -6, 7.2, Math.PI, 0);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Boba pearls
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(-2.5, 6, 1.4, 0, Math.PI * 2);
  ctx.arc(1.5, 6.5, 1.4, 0, Math.PI * 2);
  ctx.arc(3.5, 4.5, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDreamRose(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Stem & leaf
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, 11);
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = '#81C784';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(3.5, 8, 3.2, 1.8, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#A5D6A7';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Rose bloom
  ctx.beginPath();
  ctx.arc(0, -1, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#F48FB1';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Petal swirl
  ctx.beginPath();
  ctx.arc(0, -1, 3.2, 0.2, Math.PI * 1.6);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#C2185B';
  ctx.stroke();
  ctx.restore();
}

function drawDreamCrown(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Crown base & 3 peaks
  ctx.beginPath();
  ctx.moveTo(-9, 7);
  ctx.lineTo(9, 7);
  ctx.lineTo(10, -2);
  ctx.lineTo(5, 2);
  ctx.lineTo(0, -6);
  ctx.lineTo(-5, 2);
  ctx.lineTo(-10, -2);
  ctx.closePath();
  ctx.fillStyle = '#FFD54F';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // 3 peak tip jewels
  ctx.fillStyle = '#E91E63';
  ctx.beginPath();
  ctx.arc(-10, -2.5, 1.4, 0, Math.PI * 2);
  ctx.arc(0, -6.5, 1.6, 0, Math.PI * 2);
  ctx.arc(10, -2.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Center jewel
  ctx.beginPath();
  ctx.arc(0, 3.5, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#4FC3F7';
  ctx.fill();
  ctx.restore();
}

const ZZZ_FONT_STYLES: readonly string[] = [
  '900 12px "Fredoka", "Nunito", sans-serif',
  '900 15px "Fredoka", "Nunito", sans-serif',
  '900 17px "Fredoka", "Nunito", sans-serif',
];

export function drawSleepyZzzGlyphs(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  phaseElapsed: number
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i += 1) {
    const t = ((phaseElapsed * 0.55 + i * 0.33) % 1);
    const zx = originX + i * 10 + Math.sin(phaseElapsed * 2.2 + i) * 4;
    const zy = originY - t * 38;
    const alpha = Math.sin(t * Math.PI) * 0.9;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = ZZZ_FONT_STYLES[i];
    ctx.lineWidth = 3;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.strokeText('z', zx, zy);
    ctx.fillStyle = '#E8F7FA';
    ctx.fillText('z', zx, zy);
  }
  ctx.restore();
}

export function drawTiredExpressionAndSweat(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number
): void {
  // Rosy flushed cheeks from working hard
  ctx.fillStyle = 'rgba(244, 139, 163, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.6;

  // Worried/pleading eyebrows tilted up toward center
  ctx.beginPath();
  ctx.moveTo(-21, -2);
  ctx.lineTo(-10, -5);
  ctx.moveTo(21, -2);
  ctx.lineTo(10, -5);
  ctx.stroke();

  // Squeezed (> <) tired eyes
  ctx.beginPath();
  ctx.moveTo(-19, 2);
  ctx.lineTo(-11, 5.5);
  ctx.lineTo(-19, 9);
  ctx.moveTo(19, 2);
  ctx.lineTo(11, 5.5);
  ctx.lineTo(19, 9);
  ctx.stroke();

  // Wavy panting mouth
  const pantScale = 1 + Math.sin(elapsedSec * 9) * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, 15.5, 4.4, 3.2 * pantScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E47B92';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Animated anime sweat drop on the right temple
  const sweatSlide = (elapsedSec * 1.4) % 1;
  const dropY = -12 + sweatSlide * 11;
  const dropAlpha = 1 - sweatSlide * 0.65;
  ctx.save();
  ctx.globalAlpha = dropAlpha;
  ctx.beginPath();
  ctx.moveTo(26, dropY);
  ctx.quadraticCurveTo(31, dropY + 7, 26, dropY + 10);
  ctx.quadraticCurveTo(21, dropY + 7, 26, dropY);
  ctx.closePath();
  ctx.fillStyle = '#B8E8F5';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.restore();

  // Pulsing low-battery badge beside temple
  const blinkAlpha = 0.55 + Math.sin(elapsedSec * 7.5) * 0.45;
  ctx.save();
  ctx.translate(-36, -26);
  ctx.globalAlpha = blinkAlpha;
  roundedRectPath(ctx, -10, -6, 18, 11, 2.5);
  ctx.fillStyle = '#FFF5F5';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#D93848';
  ctx.stroke();
  // Battery cap
  ctx.fillStyle = '#D93848';
  ctx.fillRect(8, -3, 2.5, 5);
  // Single critical red bar
  ctx.fillRect(-7.5, -3.5, 4.5, 6);
  ctx.restore();
}

export function drawRaisePayExpression(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number
): void {
  ctx.fillStyle = 'rgba(244, 139, 163, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 8.2, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pleading upturned brows
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-21, -3);
  ctx.lineTo(-9, -6);
  ctx.moveTo(21, -3);
  ctx.lineTo(9, -6);
  ctx.stroke();

  // Shiny puppy eyes
  for (const ex of [-14, 14]) {
    ctx.beginPath();
    ctx.arc(ex, 4.5, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - 1.8, 2.5, 2.2, 0, Math.PI * 2);
    ctx.arc(ex + 1.8, 6.5, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Cute pleading 'w' mouth
  ctx.beginPath();
  ctx.moveTo(-6, 14);
  ctx.quadraticCurveTo(-3, 18, 0, 14.5);
  ctx.quadraticCurveTo(3, 18, 6, 14);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Bouncing golden coin beside temple
  const coinFloat = Math.sin(elapsedSec * 6.5) * 3;
  ctx.save();
  ctx.translate(-37, -26 + coinFloat);
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFD54F';
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = '#9A5B00';
  ctx.stroke();
  ctx.fillStyle = '#9A5B00';
  ctx.font = '900 10px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₫', 0, 0.8);
  ctx.restore();
}

export function drawSelfCheerExpression(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number
): void {
  ctx.fillStyle = 'rgba(244, 139, 163, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-20, 11.5, 8.5, 4.8, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 11.5, 8.5, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Confident determined brows
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-21, -5.5);
  ctx.lineTo(-9, -2.5);
  ctx.moveTo(21, -5.5);
  ctx.lineTo(9, -2.5);
  ctx.stroke();

  // Bright starry wide eyes
  for (const ex of [-14, 14]) {
    ctx.beginPath();
    ctx.arc(ex, 4, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - 1.5, 2, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF7D6';
    ctx.fill();
  }

  // Cheerful determined grin
  ctx.beginPath();
  ctx.arc(0, 12.5, 7, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#E47B92';
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Warm red/gold Tết sparkle badge beside temple
  const pulse = 1 + Math.sin(elapsedSec * 9) * 0.14;
  ctx.save();
  ctx.translate(36, -24);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#E11D48';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#FCD34D';
  ctx.stroke();
  ctx.fillStyle = '#FEF08A';
  ctx.font = '900 9.5px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, 0.6);
  ctx.restore();
}

export function drawRushModeFaceExpression(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  rushAction: RushBanterKind
): void {
  if (rushAction === 'RAISE_PAY') {
    drawRaisePayExpression(ctx, elapsedSec);
    return;
  }
  if (rushAction === 'SELF_CHEER') {
    drawSelfCheerExpression(ctx, elapsedSec);
    return;
  }
  drawTiredExpressionAndSweat(ctx, elapsedSec);
}

/** In head-local coordinates: leaf headband once the phase-3 smoke clears (keeps cute dance face, no angry brows). */
export function drawNinjaHeadExtras(ctx: CanvasRenderingContext2D, dance: DanceMotion): void {
  if (!(dance.ninjaPhase === 3 && dance.ninjaPoof >= 1)) return;
  ctx.save();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  // Cloth band across the forehead with tails at the back
  ctx.beginPath();
  ctx.moveTo(-37, -12);
  ctx.quadraticCurveTo(0, -17, 37, -12);
  ctx.lineTo(37, -5);
  ctx.quadraticCurveTo(0, -10, -37, -5);
  ctx.closePath();
  ctx.fillStyle = '#4C6FB5';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, -10);
  ctx.quadraticCurveTo(48, -6, 52, 4);
  ctx.lineTo(46, 6);
  ctx.quadraticCurveTo(43, -1, 35, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Metal plate with a simple leaf emblem
  roundedRectPath(ctx, -12, -17, 24, 13, 3);
  ctx.fillStyle = '#D9DEE7';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 6, 3, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#7BD389';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4.5, -8);
  ctx.lineTo(4.5, -13);
  ctx.stroke();
  ctx.restore();
}

export function drawCharacterFace(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  isCelebrating: boolean,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null = null,
  wakeUpProgress = 0,
  danceFace: DanceFace | null = null,
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX,
  activeDrink: ActiveDrink | null = null
): void {
  // Dances keep their own signature face (star wink, deadpan, sunglasses...) over the happy expression
  if (fx.expression !== 'normal' && !(danceFace && fx.expression === 'happy')) {
    drawExpressionFace(ctx, fx.expression, elapsedSec, fx.mouthOpen);
    return;
  }
  if (danceFace && danceFace !== 'happy') {
    drawDanceFace(ctx, danceFace, elapsedSec, fx.mouthOpen);
    return;
  }
  const isBlinking = resolveNaturalBlink(elapsedSec);
  const isExcited = mood === 'TIKTOK_DANCE' || isCelebrating;
  const isTired = mood === 'TIRED' && !isExcited;
  const isYawning = Boolean(!isExcited && idle?.phase === 'STRETCH_YAWN' && idle.phaseElapsed >= 1.15);
  const isDozing = Boolean(!isExcited && idle?.phase === 'DOZE');
  const isDozingEyesClosed = isDozing && computeDozeBlend(idle) > 0.35 && wakeUpProgress <= 0;
  const isTastePhase = !isExcited && idle?.phase === 'TASTE_TEST';
  const tasteP = isTastePhase && idle ? clamp01(idle.phaseElapsed / Math.max(0.2, idle.phaseDuration)) : 0;
  const isSippingNow = Boolean(
    (!isExcited && idle?.phase === 'SIP_DRINK' && Math.max(0, Math.sin(idle.phaseElapsed * 2.1)) > 0.45) ||
      (isTastePhase && tasteP >= 0.16 && tasteP < 0.44)
  );
  const isBrewFocused = Boolean(
    !isExcited &&
      mood === 'BREWING' &&
      activeDrink &&
      activeDrink.phase === 'BREWING' &&
      activeDrink.progress >= 20 &&
      activeDrink.progress < 42
  );
  const isBrewFinishing = Boolean(
    !isExcited &&
      mood === 'BREWING' &&
      activeDrink &&
      activeDrink.progress >= 84
  );
  if (isTastePhase && tasteP >= 0.45 && idle && idle.dreamSeed < 0.5) {
    drawExpressionFace(ctx, 'shaking', elapsedSec, fx.mouthOpen);
    return;
  }
  const juggleP =
    !isExcited && idle?.phase === 'JUGGLE_SHAKER'
      ? clamp01(idle.phaseElapsed / Math.max(0.2, idle.phaseDuration))
      : 0;
  if (juggleP > 0.74 && juggleP < 0.9) {
    drawExpressionFace(ctx, 'panicked', elapsedSec, fx.mouthOpen);
    return;
  }

  const crouchP =
    !isExcited && idle?.phase === 'CROUCH_SEARCH'
      ? clamp01(idle.phaseElapsed / Math.max(0.2, idle.phaseDuration))
      : 0;
  const isIdleHappyEyes = Boolean(
    (!isExcited &&
      (idle?.phase === 'SIP_DRINK' ||
        idle?.phase === 'PET_NEKO' ||
        idle?.phase === 'IDLE_GROOVE' ||
        idle?.phase === 'POLISH_CUP' ||
        idle?.phase === 'LOOK_OUTSIDE' ||
        idle?.phase === 'HIGHFIVE_FROG' ||
        (isTastePhase && tasteP >= 0.48 && (idle?.dreamSeed ?? 0) >= 0.5) ||
        crouchP >= 0.72)) ||
      isBrewFinishing
  );
  const isIdleWaveWink = Boolean(
    (!isExcited && idle?.phase === 'WAVE_CALL' && Math.floor(idle.phaseElapsed * 1.4) % 2 === 1) ||
      (isCelebrating && baristaGreetingRuntime.greetingVariant === 3)
  );
  const isStartledWake =
    wakeUpProgress > 0 ||
    Boolean(!isExcited && idle?.phase === 'WAKE_LOOK' && idle.phaseElapsed < 0.75);

  if (isTired && wakeUpProgress <= 0) {
    drawRushModeFaceExpression(ctx, elapsedSec, rushAction);
    return;
  }

  if (isStartledWake) {
    // Startled shocked face (O.O) with exclamation
    ctx.fillStyle = 'rgba(244, 139, 163, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wide white open eyes
    ctx.beginPath();
    ctx.arc(-14, 4, 6.2, 0, Math.PI * 2);
    ctx.arc(14, 4, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();

    // Small black pupils
    ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.beginPath();
    ctx.arc(-14, 4, 2.6, 0, Math.PI * 2);
    ctx.arc(14, 4, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Startled open mouth
    ctx.beginPath();
    ctx.ellipse(0, 15, 3.8, 5.0, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    return;
  }

  ctx.fillStyle = 'rgba(244, 139, 163, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 7.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.fillStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 2.6;

  if (isExcited || isIdleHappyEyes) {
    ctx.beginPath();
    ctx.arc(-14, 5, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(14, 5, 5.5, Math.PI * 1.15, Math.PI * 1.85, false);
    ctx.stroke();
  } else if (isIdleWaveWink) {
    // Cheerful wink calling viewers to order
    ctx.beginPath();
    ctx.arc(-14, 5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-15.5, 3.4, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(19, 2);
    ctx.lineTo(10, 5.5);
    ctx.lineTo(19, 9);
    ctx.stroke();
  } else if (isYawning || isDozingEyesClosed) {
    // Cozy downward sleepy closed-eye arcs (︶ ︶)
    ctx.beginPath();
    ctx.arc(-14, 4, 5.2, Math.PI * 0.12, Math.PI * 0.88, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(14, 4, 5.2, Math.PI * 0.12, Math.PI * 0.88, false);
    ctx.stroke();
  } else if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(-19, 5);
    ctx.lineTo(-9, 5);
    ctx.moveTo(9, 5);
    ctx.lineTo(19, 5);
    ctx.stroke();
  } else {
    const eyeDx = !isExcited && idle ? reusableIdlePose.lookOffsetX : 0;
    const eyeDy = !isExcited && idle ? reusableIdlePose.lookOffsetY : 0;
    ctx.beginPath();
    ctx.arc(-14 + eyeDx, 5 + eyeDy, 4.6, 0, Math.PI * 2);
    ctx.arc(14 + eyeDx, 5 + eyeDy, 4.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-15.5 + eyeDx * 1.15, 3.4 + eyeDy * 1.15, 1.8, 0, Math.PI * 2);
    ctx.arc(12.5 + eyeDx * 1.15, 3.4 + eyeDy * 1.15, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isYawning && idle) {
    const yawnOpen = Math.sin((idle.phaseElapsed / idle.phaseDuration) * Math.PI);
    const rx = 3.2 + yawnOpen * 2.6;
    const ry = 3.5 + yawnOpen * 4.4;
    ctx.beginPath();
    ctx.ellipse(0, 15, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else if (isDozingEyesClosed) {
    // Tiny cute O-mouth + gentle pastel sleep bubble
    ctx.beginPath();
    ctx.arc(0, 14.5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const bubbleR = 3.2 + Math.sin(elapsedSec * 2.6) * 1.4;
    ctx.beginPath();
    ctx.arc(4, 16.5, bubbleR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(232, 247, 250, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (drawTalkingMouth(ctx, fx.mouthOpen, elapsedSec)) {
    // Speaking wins over the excited grin / sip / focus mouths: the mouth follows the voice
  } else if (isExcited) {
    ctx.beginPath();
    ctx.arc(0, 14, 6.5, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else if (isSippingNow) {
    // Cute small pursed O-mouth while sipping through the straw
    ctx.beginPath();
    ctx.arc(1, 14.5, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#E47B92';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else if (isBrewFocused) {
    // Cute concentrated mouth (small wavy/pursed focus line with tiny cheek focus)
    ctx.beginPath();
    ctx.moveTo(-4, 14);
    ctx.quadraticCurveTo(0, 12.5, 4, 14);
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 13, 5.5, 0.15 * Math.PI, 0.85 * Math.PI, false);
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
}

export const baristaGreetingRuntime = {
  greetingVariant: 0 as 0 | 1 | 2 | 3,
  wasWavingPrevFrame: false,
  lastToolParticleSec: -1,
};

export function emitGreetingParticles(cx: number, headY: number, variant: 0 | 1 | 2 | 3): void {
  if (variant === 0) {
    for (let i = 0; i < 3; i += 1) {
      drinkParticles.spawnDanceParticle(
        i % 2 === 0 ? 'star' : 'heart',
        cx - 32 + i * 24,
        headY - 10,
        (i - 1) * 18,
        -38 - i * 8,
        6.5,
        0.9,
        i % 2 === 0 ? '#F7C95B' : '#F48BA3'
      );
    }
  } else if (variant === 2) {
    for (let i = 0; i < 2; i += 1) {
      drinkParticles.spawnDanceParticle(
        'heart',
        cx - 8 + i * 16,
        headY - 6,
        (i === 0 ? -1 : 1) * 14,
        -42 - i * 8,
        7.5,
        1.0,
        '#F0788C'
      );
    }
  }
}
