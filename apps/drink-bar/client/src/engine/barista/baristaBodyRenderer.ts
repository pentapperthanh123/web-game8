import {
  CHARACTER_RIG,
  DANCE_LEG_RIG,
  DREAM_BUBBLE_TIMING,
  DRINK_BAR_PALETTE,
  LANG_LA_DANCE,
  STAGE_METRICS,
} from '@shared/config';
import type {
  ActiveDrink,
  BartenderMood,
  DanceStyle,
  GiftTier,
  RushBanterKind,
} from '@shared/types';
import {
  BODY_OUTLINE_W,
  drawOpenCurvedCuff,
  LIMB_RENDER_STYLE,
} from '../../core/character/bodyRenderer';
import {
  computeExpressionMotion,
  drawExpressionHeadIcons,
  NEUTRAL_BARISTA_FX,
  type BaristaFxFrame,
  type RigFaceContext,
} from '../baristaExpression';
import { clamp01 } from '../brewEffects';
import { DANCE_MOVE_TUNING, type DanceFace, type DanceMotion } from '../danceChoreography';
import { roundedRectPath } from '../drawBarScene';
import { drawDanceSweepBeams, drawUniversalDanceStageFx } from '../drawDanceEffects';
import { getDanceModule } from '../../features/dances';
import { drawRiggedBaristaBody, drawRiggedDancer } from '../riggedBarista';
import { drawThemeCharacterHat } from '../themeDecorRegistry';
import type { IdleFrame } from '../idleDirector';
import {
  baristaRigSpring,
  BEAT_LEVEL_DANCE_STYLES,
  computeCharacterBob,
  computeDanceMotion,
  computeRushMoodMotion,
  PARTY_HYPE_CHOREO,
  stepBaristaRigSpring,
} from './baristaDanceMotion';
import {
  baristaGreetingRuntime,
  drawCharacterFace,
  drawNinjaHeadExtras,
  drawWakeUpExclamationMark,
} from './baristaFaceAndDream';
import {
  BARISTA_CENTER_X,
  BARISTA_HEAD_Y,
  baristaOutfit,
  BARISTA_SKIN,
  BARISTA_TORSO_Y,
  computeIdlePoseSnapshot,
  drawApronScallopedHem,
  drawPartyCrown,
  drawRoyalApronChestAccents,
  drawRoyalBackShoulderCape,
  drawRoyalFrontShoulderCape,
  drawRoyalPastelHeadwear,
  fillDanceStageEnv,
  getBaristaHatVariant,
  getRoyalOwnerPalette,
  hasBaristaThemeHat,
  isRiggedDance,
  OUTLINE_W,
  resolveBaristaApronColors,
  riggedBodyInput,
  riggedDanceInput,
  syncRigOutfitOverlay,
} from './baristaOutfitAndSubsteps';

import { drawSynchronizedTikTokDanceArms } from './baristaArmRigAndDance';
import { applyDanceBodyLean } from './baristaDanceMotion';
import { drawDreamBubble, drawSleepyZzzGlyphs } from './baristaFaceAndDream';
import { LEGACY_KNEE_RADIUS_PX, LEGACY_SOCK_FILL, computeDozeBlend, resetLegacyArmPaint } from './baristaOutfitAndSubsteps';
export function drawBartenderBody(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  activeDrink: ActiveDrink | null,
  isFastBoost: boolean,
  isWaving: boolean,
  isDancing: boolean,
  danceTier: GiftTier,
  danceStyle: DanceStyle,
  danceStartedAt: number,
  elapsedSec: number,
  baristaPosX = BARISTA_CENTER_X,
  walkVelocity = 0,
  idleFrame: Readonly<IdleFrame> | null = null,
  wakeUpProgress = 0,
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const effectiveIsDancing = isDancing && wakeUpProgress <= 0;
  const dance = computeDanceMotion(effectiveIsDancing, danceStyle, danceStartedAt, elapsedSec);
  const fxMotion = computeExpressionMotion(fx, elapsedSec);
  const isWorking = !isDancing && Boolean(activeDrink && activeDrink.phase === 'BREWING');
  const isCelebrating =
    isWaving ||
    Boolean(activeDrink && (activeDrink.phase === 'SHOWCASE' || activeDrink.progress >= 94));
  const rhythmFreq = isFastBoost ? 9.5 : 5.2;

  const isTrueIdle = !isDancing && !isWorking && !isCelebrating;
  const idle = isTrueIdle ? idleFrame : null;
  const idlePose = computeIdlePoseSnapshot(idle, elapsedSec);
  const idleBobOffset = idle ? idlePose.bobOffset : 0;
  const idleHeadTilt = idlePose.headTilt;

  const effectiveMood: BartenderMood = dance.isDancing ? 'TIKTOK_DANCE' : mood;
  const isTiredPose = effectiveMood === 'TIRED' && !isCelebrating && wakeUpProgress <= 0;
  const { bobOffset: tiredSlouchBob, headTilt: tiredHeadTilt } = computeRushMoodMotion(
    isTiredPose,
    rushAction,
    elapsedSec
  );

  const walkSpeedNorm = clamp01(Math.abs(walkVelocity) / 42);
  const walkHop = -Math.abs(Math.sin(elapsedSec * 14)) * 4.5 * walkSpeedNorm;
  const wakeUpHop = wakeUpProgress > 0 ? -Math.sin(wakeUpProgress * Math.PI) * 14 : 0;
  const bob =
    computeCharacterBob(dance, isWorking, elapsedSec, rhythmFreq) +
    (dance.isDancing ? 0 : walkHop + idleBobOffset + wakeUpHop + tiredSlouchBob + fxMotion.bob);
  const walkTilt = Math.sign(walkVelocity) * 0.045 * walkSpeedNorm;
  const headTilt = dance.isDancing
    ? dance.headTiltRad
    : idleHeadTilt + walkTilt + tiredHeadTilt + fxMotion.tilt;

  const cx = dance.isDancing ? BARISTA_CENTER_X + dance.swayX : baristaPosX + fxMotion.dx;

  const danceModule = dance.isDancing ? getDanceModule(dance.style) : null;
  if (danceModule) {
    // Stage layers of the dance module: its light (default sweep beams), shared stage FX, aura, behind-body FX
    const env = fillDanceStageEnv(cx, danceTier, elapsedSec);
    if (danceModule.drawStageBackdrop) danceModule.drawStageBackdrop(ctx, dance, env);
    else drawDanceSweepBeams(ctx, dance, elapsedSec);
    drawUniversalDanceStageFx(ctx, dance, cx);
    drawDanceBackAura(ctx, cx, BARISTA_HEAD_Y + 26, danceTier, dance.style, elapsedSec);
    danceModule.drawBehindBody?.(ctx, dance, env);
  } else if (isFastBoost) {
    drawTurboEnergyAura(ctx, cx, BARISTA_HEAD_Y + 28, elapsedSec);
  }

  stepBaristaRigSpring(walkVelocity, bob, dance.isDancing);
  const walkStride = Math.sin(elapsedSec * 14) * walkSpeedNorm;

  // Rigged dances draw the whole dancer here, behind the counter items: cups and machines stay in front of it
  if (danceModule && isRiggedDance(danceModule)) {
    resetLegacyArmPaint();
    syncRigOutfitOverlay();
    const input = riggedDanceInput;
    input.env.restCenterX = BARISTA_CENTER_X;
    input.env.restTorsoY = BARISTA_TORSO_Y;
    input.env.elapsedSec = elapsedSec;
    input.leanPivotX = BARISTA_CENTER_X + dance.swayX;
    input.leanPivotY = STAGE_METRICS.COUNTER_TOP_Y - LANG_LA_DANCE.RUN_LEAN_PIVOT_ABOVE_COUNTER_PX;
    input.fx = fx;
    drawRiggedDancer(ctx, dance, danceModule, input);
    ctx.restore();
    return;
  }
  if (CHARACTER_RIG.ENABLED && !dance.isDancing) {
    drawRiggedIdleBarista(
      ctx,
      effectiveMood,
      isCelebrating,
      cx,
      bob,
      headTilt,
      walkStride,
      walkSpeedNorm,
      isWorking,
      elapsedSec,
      idle,
      wakeUpProgress,
      rushAction,
      fx,
      activeDrink
    );
    ctx.restore();
    return;
  }

  const drawBody = (target: CanvasRenderingContext2D): void => {
    drawCentralBaristaTorsoAndHead(
      target,
      effectiveMood,
      isCelebrating,
      cx,
      bob,
      headTilt,
      elapsedSec,
      idle,
      walkStride,
      wakeUpProgress,
      dance,
      rushAction,
      fx,
      activeDrink
    );
  };

  // Làng Lá phase 3: two tinted shadow clones (same pose) appear beside the barista once the smoke clears
  if (dance.isDancing && dance.ninjaPhase === 3 && dance.ninjaPoof >= 1) {
    drawShadowClones(ctx, dance, drawBody);
  }

  ctx.save();
  if (dance.isDancing) applyDanceBodyLean(ctx, dance);
  drawBody(ctx);
  ctx.restore();

  ctx.restore();
}

/** Idle / brewing barista through the character rig (body, head, face, hair, skin); arms stay legacy. */
function drawRiggedIdleBarista(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  isCelebrating: boolean,
  cx: number,
  bob: number,
  headTilt: number,
  walkStride: number,
  walkSpeedNorm: number,
  isWorking: boolean,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress: number,
  rushAction: RushBanterKind,
  fx: Readonly<BaristaFxFrame>,
  activeDrink: ActiveDrink | null
): void {
  syncRigOutfitOverlay();
  const dozeBlend = computeDozeBlend(idle);
  const input = riggedBodyInput;
  input.cx = cx;
  input.restTorsoY = BARISTA_TORSO_Y;
  input.bob = bob;
  input.headTilt = headTilt;
  input.bodyLean = baristaRigSpring.bodyLeanRad;
  input.dozeBlend = dozeBlend;
  input.walkStride = walkStride;
  input.walkSpeedNorm = walkSpeedNorm;
  input.isWorking = isWorking;
  input.elapsedSec = elapsedSec;
  input.fx = fx;
  fillRigFaceContext(input.face, mood, isCelebrating, idle, wakeUpProgress, rushAction, fx, activeDrink, dozeBlend);
  drawRiggedBaristaBody(ctx, input);
  drawBaristaHeadStatusOverlays(ctx, cx, BARISTA_HEAD_Y + bob + dozeBlend * 22, elapsedSec, idle, wakeUpProgress);
}

/** The legacy face decisions (drawCharacterFace) as flags for the rig's layered face. */
function fillRigFaceContext(
  face: RigFaceContext,
  mood: BartenderMood,
  isCelebrating: boolean,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress: number,
  rushAction: RushBanterKind,
  fx: Readonly<BaristaFxFrame>,
  activeDrink: ActiveDrink | null,
  dozeBlend: number
): void {
  const isExcited = mood === 'TIKTOK_DANCE' || isCelebrating;
  const isYawning = Boolean(!isExcited && idle?.phase === 'STRETCH_YAWN' && idle.phaseElapsed >= 1.15);
  const isBrewing = Boolean(!isExcited && mood === 'BREWING' && activeDrink);
  face.fx = fx;
  face.mood = mood;
  face.rushAction = rushAction;
  face.isCelebrating = isCelebrating;
  face.isYawning = isYawning;
  face.yawnOpen = isYawning && idle ? Math.sin((idle.phaseElapsed / idle.phaseDuration) * Math.PI) : 0;
  face.isDozingEyesClosed = Boolean(!isExcited && idle?.phase === 'DOZE') && dozeBlend > 0.35 && wakeUpProgress <= 0;
  face.isSipping = Boolean(
    !isExcited && idle?.phase === 'SIP_DRINK' && Math.max(0, Math.sin(idle.phaseElapsed * 2.1)) > 0.45
  );
  face.isBrewFocused = Boolean(
    isBrewing && activeDrink!.phase === 'BREWING' && activeDrink!.progress >= 20 && activeDrink!.progress < 42
  );
  const isBrewFinishing = Boolean(isBrewing && activeDrink!.progress >= 84);
  face.isIdleHappyEyes =
    (!isExcited &&
      (idle?.phase === 'SIP_DRINK' ||
        idle?.phase === 'PET_NEKO' ||
        idle?.phase === 'IDLE_GROOVE' ||
        idle?.phase === 'POLISH_CUP' ||
        idle?.phase === 'LOOK_OUTSIDE')) ||
    isBrewFinishing;
  face.isWaveWink = Boolean(
    (!isExcited && idle?.phase === 'WAVE_CALL' && Math.floor(idle.phaseElapsed * 1.4) % 2 === 1) ||
      (isCelebrating && baristaGreetingRuntime.greetingVariant === 3)
  );
  face.isStartledWake =
    wakeUpProgress > 0 || Boolean(!isExcited && idle?.phase === 'WAKE_LOOK' && idle.phaseElapsed < 0.75);
  face.danceFace = null;
  face.lookX = baristaRigSpring.faceShiftX;
}

/** Sleepy zzz + dream bubble while dozing / chin-resting, and the "!" of a startled wake-up. */
function drawBaristaHeadStatusOverlays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null,
  wakeUpProgress: number
): void {
  if (idle?.phase === 'DOZE' && wakeUpProgress <= 0) {
    drawSleepyZzzGlyphs(ctx, cx + 40, headY - 32, idle.phaseElapsed);
    if (idle.phaseElapsed >= DREAM_BUBBLE_TIMING.DOZE_DELAY_SEC) {
      drawDreamBubble(
        ctx,
        cx,
        headY,
        idle.phaseElapsed - DREAM_BUBBLE_TIMING.DOZE_DELAY_SEC,
        elapsedSec,
        idle.dreamSeed
      );
    }
  } else if (idle?.phase === 'CHIN_REST' && wakeUpProgress <= 0) {
    drawDreamBubble(ctx, cx, headY, idle.phaseElapsed, elapsedSec, idle.dreamSeed);
  }

  if (wakeUpProgress > 0) {
    drawWakeUpExclamationMark(ctx, cx, headY, wakeUpProgress);
  } else if (idle?.phase === 'WAKE_LOOK' && idle.phaseElapsed < 0.75) {
    drawWakeUpExclamationMark(ctx, cx, headY, 1 - idle.phaseElapsed / 0.75);
  }
}

let shadowCloneLayer: HTMLCanvasElement | null = null;

function getShadowCloneLayer(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!shadowCloneLayer) shadowCloneLayer = document.createElement('canvas');
  if (shadowCloneLayer.width !== width || shadowCloneLayer.height !== height) {
    shadowCloneLayer.width = width;
    shadowCloneLayer.height = height;
  }
  return shadowCloneLayer.getContext('2d');
}

/**
 * Renders the barista (body + dance arms) once into a reused offscreen layer, tints it into a soft shadow
 * and stamps it left / right of the real barista. One extra render per frame, no allocations.
 */
function drawShadowClones(
  ctx: CanvasRenderingContext2D,
  dance: DanceMotion,
  drawBody: (target: CanvasRenderingContext2D) => void
): void {
  const L = LANG_LA_DANCE;
  const layer = getShadowCloneLayer(ctx.canvas.width, ctx.canvas.height);
  if (!layer || !shadowCloneLayer) return;
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, shadowCloneLayer.width, shadowCloneLayer.height);
  layer.setTransform(ctx.getTransform());
  layer.lineCap = 'round';
  layer.lineJoin = 'round';
  drawBody(layer);
  drawSynchronizedTikTokDanceArms(
    layer,
    BARISTA_CENTER_X + dance.swayX,
    BARISTA_HEAD_Y + dance.bounceY,
    BARISTA_TORSO_Y + dance.bounceY,
    dance
  );
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalCompositeOperation = 'source-atop';
  layer.fillStyle = L.CLONE_TINT;
  layer.fillRect(0, 0, shadowCloneLayer.width, shadowCloneLayer.height);
  layer.globalCompositeOperation = 'source-over';

  const fadeIn = clamp01((dance.ninjaPhase3Sec - L.POOF_SEC) / 0.2);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = L.CLONE_ALPHA * fadeIn * dance.blend;
  const scaleX = ctx.canvas.width / STAGE_METRICS.WIDTH;
  for (let i = 0; i < L.CLONE_COUNT; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const ring = Math.floor(i / 2) + 1;
    ctx.drawImage(shadowCloneLayer, side * ring * L.CLONE_OFFSET_X * scaleX, 0);
  }
  ctx.restore();
}

function drawTurboEnergyAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  elapsedSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9);
  const radius = 78 + pulse * 10;
  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, radius);
  grad.addColorStop(0, 'rgba(255, 224, 120, 0.42)');
  grad.addColorStop(0.55, 'rgba(255, 148, 186, 0.22)');
  grad.addColorStop(1, 'rgba(255, 148, 186, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDanceBackAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tier: GiftTier,
  style: DanceStyle,
  elapsedSec: number
): void {
  const pulse = 0.92 + Math.sin(elapsedSec * 7) * 0.08;
  const radius = (tier === 'SUPER' ? 112 : tier === 'LARGE' ? 96 : 82) * pulse;
  const grad = ctx.createRadialGradient(cx, cy, 14, cx, cy, radius);
  if (style === 'super_spin') {
    grad.addColorStop(0, 'rgba(255, 235, 120, 0.58)');
    grad.addColorStop(0.5, 'rgba(255, 130, 180, 0.35)');
    grad.addColorStop(1, 'rgba(255, 235, 120, 0)');
  } else if (style === 'party_hype') {
    grad.addColorStop(0, 'rgba(247, 201, 91, 0.45)');
    grad.addColorStop(1, 'rgba(247, 201, 91, 0)');
  } else if (style === 'groove_wave') {
    grad.addColorStop(0, 'rgba(127, 200, 217, 0.38)');
    grad.addColorStop(1, 'rgba(127, 200, 217, 0)');
  } else {
    grad.addColorStop(0, 'rgba(240, 120, 140, 0.36)');
    grad.addColorStop(1, 'rgba(240, 120, 140, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'groove_wave') {
    const waveR = 52 + ((elapsedSec * 30) % 34);
    const waveAlpha = Math.max(0, 1 - (waveR - 52) / 34) * 0.46;
    ctx.beginPath();
    ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(127, 200, 217, ${waveAlpha.toFixed(2)})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
}

const BACK_APRON_STRAP_SEGMENTS: readonly [number, number, number, number][] = [
  [-19, -37, 28, 28],
  [19, -37, -28, 28],
];

function drawBackTurnedPartyHypeBarista(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  torsoY: number,
  headTiltRad: number,
  dance: DanceMotion
): void {
  const legW = 14;
  const legH = 54;
  const leftLegKick = Math.max(0, dance.legBeatOffset);
  const rightLegKick = Math.max(0, -dance.legBeatOffset);
  const legXShift = dance.hipShakeX * 0.24;
  const leftLegY = torsoY + 100 - leftLegKick;
  const rightLegY = torsoY + 100 - rightLegKick;

  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // 1. Alternating tip-toe hopping legs behind counter + cream sock cuffs
  roundedRectPath(ctx, cx - 22 + legXShift, leftLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx - 22 + legXShift, leftLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  roundedRectPath(ctx, cx + 8 + legXShift, rightLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx + 8 + legXShift, rightLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  // 2. Swaying flared cocoa skirt ("lắc mông") + motion wiggle arcs
  const skirtCenterX = cx + dance.hipShakeX * 0.85;
  ctx.save();
  ctx.translate(skirtCenterX, torsoY + 74);
  ctx.rotate(dance.hipTiltRad);
  ctx.beginPath();
  ctx.moveTo(-33, 0);
  ctx.lineTo(-42, 33);
  ctx.quadraticCurveTo(0, 39, 42, 33);
  ctx.lineTo(33, 0);
  ctx.closePath();
  ctx.fillStyle = '#6E483B';
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-20, 12);
  ctx.lineTo(-25, 31);
  ctx.moveTo(0, 14);
  ctx.lineTo(dance.hipShakeX * 0.14, 32);
  ctx.moveTo(20, 12);
  ctx.lineTo(25, 31);
  ctx.stroke();
  ctx.restore();

  if (Math.abs(dance.hipShakeX) > 2.2) {
    ctx.save();
    ctx.strokeStyle = '#F0788C';
    ctx.lineWidth = 2.6;
    const motionShift = dance.hipShakeX * 0.25;
    // Left (( motion arcs
    ctx.beginPath();
    ctx.arc(skirtCenterX - 44 + motionShift, torsoY + 90, 9, Math.PI * 0.68, Math.PI * 1.32);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(skirtCenterX - 50 + motionShift, torsoY + 90, 13, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
    // Right )) motion arcs
    ctx.beginPath();
    ctx.arc(skirtCenterX + 44 + motionShift, torsoY + 90, 9, -Math.PI * 0.32, Math.PI * 0.32);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(skirtCenterX + 50 + motionShift, torsoY + 90, 13, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }

  // 3. White shirt back + pink crisscross apron straps + fluttering waist ribbon bow
  ctx.save();
  ctx.translate(cx + dance.hipShakeX * 0.28, torsoY + 40);
  ctx.rotate(dance.hipTiltRad * 0.35);

  ctx.beginPath();
  ctx.moveTo(-25, -40);
  ctx.quadraticCurveTo(-44, -34, -42, -6);
  ctx.lineTo(-37, 40);
  ctx.quadraticCurveTo(0, 44, 37, 40);
  ctx.lineTo(42, -6);
  ctx.quadraticCurveTo(44, -34, 25, -40);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Shirt back collar seam
  ctx.beginPath();
  ctx.moveTo(-16, -39);
  ctx.quadraticCurveTo(0, -32, 16, -39);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.28)';
  ctx.stroke();

  // Royal shoulder cape + crisscross themed apron back straps
  const backColors = resolveBaristaApronColors();
  for (let i = 0; i < BACK_APRON_STRAP_SEGMENTS.length; i += 1) {
    const seg = BACK_APRON_STRAP_SEGMENTS[i];
    ctx.beginPath();
    ctx.moveTo(seg[0], seg[1]);
    ctx.lineTo(seg[2], seg[3]);
    ctx.lineWidth = 12.2;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 7.4;
    ctx.strokeStyle = backColors.apronTrim;
    ctx.stroke();
  }
  if (backColors.royalPalette) {
    drawRoyalBackShoulderCape(ctx, backColors.royalPalette);
  }

  // Waist apron band
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  roundedRectPath(ctx, -36, 26, 72, 9.5, 4.5);
  ctx.fillStyle = backColors.apronFill;
  ctx.fill();
  ctx.stroke();

  // Cute waist ribbon bow dancing with hip sway
  ctx.save();
  ctx.translate(dance.hipShakeX * 0.14, 31);
  ctx.rotate(dance.hipTiltRad * 0.55);

  ctx.fillStyle = backColors.apronTrim;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(-16, 24);
  ctx.lineTo(-6, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.lineTo(16, 24);
  ctx.lineTo(6, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = backColors.apronBow;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-20, -12, -18, 4);
  ctx.quadraticCurveTo(-15, 13, 0, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(20, -12, 18, 4);
  ctx.quadraticCurveTo(15, 13, 0, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 1, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#F7C95B';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // 4. Back head, swaying hair silhouette, cheeky over-shoulder peek & baseball cap back strap
  ctx.save();
  ctx.translate(cx, headY);
  ctx.rotate(headTiltRad);

  // Swaying cocoa pigtails behind shoulders
  const hairSwingX = dance.hipTiltRad * 14;
  ctx.fillStyle = '#4B3227';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  ctx.beginPath();
  ctx.arc(-30 + hairSwingX, 20, 18.5, 0, Math.PI * 2);
  ctx.arc(30 + hairSwingX, 20, 18.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cheeky over-shoulder peek wink
  if (Math.abs(dance.peekDir) > 0.35) {
    const peekSign = dance.peekDir >= 0 ? 1 : -1;
    ctx.beginPath();
    ctx.ellipse(peekSign * 26, 5, 15, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = BARISTA_SKIN;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(peekSign * 31, 9, 4.8, 2.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#F9A8B8';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(peekSign * 28, 2, 3.8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.stroke();
  }

  // Ears
  ctx.fillStyle = BARISTA_SKIN;
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.beginPath();
  ctx.arc(-36, 4, 7.5, 0, Math.PI * 2);
  ctx.arc(36, 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Full rounded cocoa back hair bob
  ctx.beginPath();
  ctx.ellipse(0, 3, 37.5, 33, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#4B3227';
  ctx.fill();
  ctx.stroke();

  // Subtle hair highlight strands
  ctx.beginPath();
  ctx.arc(-10, 6, 22, Math.PI * 0.2, Math.PI * 0.72);
  ctx.strokeStyle = 'rgba(255, 232, 214, 0.18)';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Replace uniform cap (and theme hat when Royal Owner skin is active)
  const backRoyalPalette = getRoyalOwnerPalette();
  if (backRoyalPalette && baristaOutfit.ownerTier !== 'NONE') {
    drawRoyalPastelHeadwear(ctx, backRoyalPalette, baristaOutfit.ownerTier, dance.beatPhase * 0.5, true);
  } else if (hasBaristaThemeHat()) {
    drawThemeCharacterHat(
      ctx,
      getBaristaHatVariant(),
      'barista_dance',
      0,
      0,
      dance.beatPhase * 0.5,
      null,
      dance.hipTiltRad * 0.25 + Math.sin(dance.beatPhase) * 0.04
    );
  } else {
    // Subtle visor side edge hints
    ctx.fillStyle = '#F4A6BE';
    ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
    ctx.lineWidth = OUTLINE_W;
    ctx.beginPath();
    ctx.ellipse(-36, -11, 5.5, 2.8, -0.2, 0, Math.PI * 2);
    ctx.ellipse(36, -11, 5.5, 2.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Barista cap back crown
    ctx.beginPath();
    ctx.arc(0, -10, 38, Math.PI * 1.02, Math.PI * 1.98, false);
    ctx.quadraticCurveTo(0, -4, -38, -10);
    ctx.closePath();
    ctx.fillStyle = '#7D4D4A';
    ctx.fill();
    ctx.stroke();

    // Cap back keyhole cutout revealing hair + pastel pink adjustable strap
    ctx.beginPath();
    ctx.arc(0, -11, 14, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#4B3227';
    ctx.fill();
    ctx.stroke();

    roundedRectPath(ctx, -16, -15, 32, 7.5, 3.5);
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(5, -11.2, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();

    // Cap top golden button
    ctx.beginPath();
    ctx.arc(0, -49, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Front-facing legs behind the counter: stride when walking, beat hop / kick while dancing. */
function drawBaristaStandingLegs(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  dance: DanceMotion | null,
  walkStride: number
): void {
  const isDanceLegHop = Boolean(dance && dance.isDancing);
  const legHopL = isDanceLegHop ? Math.max(0, dance!.legBeatOffset) : Math.max(0, walkStride) * 4.5;
  const legHopR = isDanceLegHop ? Math.max(0, -dance!.legBeatOffset) : Math.max(0, -walkStride) * 4.5;
  const leftLegY = torsoY + 100 - legHopL;
  const rightLegY = torsoY + 100 - legHopR;
  const legW = 14;
  const legH = 54;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // Left leg + cozy cream sock cuff
  roundedRectPath(ctx, cx - 22 - walkStride * 2.5, leftLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx - 22 - walkStride * 2.5, leftLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();

  // Right leg + cozy cream sock cuff
  roundedRectPath(ctx, cx + 8 + walkStride * 2.5, rightLegY, legW, legH, 6);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx + 8 + walkStride * 2.5, rightLegY + 26, legW, legH - 26, 5);
  ctx.fillStyle = '#FFF9FA';
  ctx.fill();
  ctx.stroke();
}

/**
 * Articulated dance legs (front view; Ảo thuật Ninja, Vũ Điệu Cao Bồi, Tháp Tay Funky, Cổ Động Vui): the hips ride with the body (sway, bounce,
 * skirt swing) while the feet stand on the floor behind the counter unless lifted, so the knees bow out / knock in,
 * the legs lean as the weight shifts and a hop or kick lifts them (leg moves: danceProfiles NINJA_LEG_STYLES,
 * danceCowboy COWBOY_LEG_MOVES, danceApt / danceHeyHey leg moves). Drawn before the skirt: the skirt always covers the thighs, even with a knee
 * raised (crane, trot hop), and the shins show under the hem.
 */
function drawArticulatedDanceLegs(
  ctx: CanvasRenderingContext2D,
  cx: number,
  torsoY: number,
  dance: DanceMotion
): void {
  const R = DANCE_LEG_RIG;
  const legs = dance.danceLegs;
  const hipX = cx + dance.hipShakeX * 0.6;
  const hipY = torsoY + R.HIP_DY;
  const floorY = BARISTA_TORSO_Y + R.FLOOR_DY;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const footLX = BARISTA_CENTER_X + legs.footLX;
  const footRX = BARISTA_CENTER_X + legs.footRX;
  drawArticulatedLeg(ctx, -1, hipX - R.HIP_HALF_SPAN_PX, hipY, footLX, floorY, legs.liftL, legs.kneeOutL, legs.kneeUpL);
  drawArticulatedLeg(ctx, 1, hipX + R.HIP_HALF_SPAN_PX, hipY, footRX, floorY, legs.liftR, legs.kneeOutR, legs.kneeUpR);
}

/** Knee bend of a leg standing at rest height (straight down), subtracted so only a crouch adds bend. */
const LEG_REST_BEND_PX = Math.sqrt(
  Math.max(0, DANCE_LEG_RIG.SEGMENT_PX ** 2 - ((DANCE_LEG_RIG.FLOOR_DY - DANCE_LEG_RIG.HIP_DY) * 0.5) ** 2)
);

/**
 * One leg as hip -> knee -> foot strokes: outlined skin, then the cream sock from just under the knee. `side` is
 * -1 for the screen-left leg; `kneeOut` pushes the knee away from the body center (- = in). When the hips sink
 * toward the planted foot the knee bends further its way (two-segment IK), so every knee dip shows in the legs.
 */
function drawArticulatedLeg(
  ctx: CanvasRenderingContext2D,
  side: number,
  hipX: number,
  hipY: number,
  footX: number,
  floorY: number,
  lift: number,
  kneeOut: number,
  kneeUp: number
): void {
  const R = DANCE_LEG_RIG;
  const footY = floorY - lift;
  const halfReach = Math.hypot(footX - hipX, floorY - hipY) * 0.5;
  const seg = R.SEGMENT_PX;
  const bend = halfReach < seg ? Math.sqrt(seg * seg - halfReach * halfReach) : 0;
  const bendDir = Math.max(-1, Math.min(1, kneeOut / R.BEND_DIR_PX));
  const crouchBend =
    Math.min(R.MAX_CROUCH_BEND_PX, Math.max(0, bend - LEG_REST_BEND_PX)) * bendDir * R.CROUCH_KNEE_GAIN;
  const kneeX = (hipX + footX) * 0.5 + side * (kneeOut + crouchBend);
  const kneeY = (hipY + footY) * 0.5 - kneeUp;
  const upperDx = kneeX - hipX;
  const upperDy = kneeY - hipY;
  const upperLen = Math.hypot(upperDx, upperDy);
  const lowerDx = footX - kneeX;
  const lowerDy = footY - kneeY;
  const lowerLen = Math.hypot(lowerDx, lowerDy);
  const kneePad = Math.min(LEGACY_KNEE_RADIUS_PX, upperLen * 0.4, lowerLen * 0.4);
  const sockShare = lowerLen > 0.001 ? Math.max(R.SOCK_START, kneePad / lowerLen) : R.SOCK_START;
  const sockX = kneeX + lowerDx * sockShare;
  const sockY = kneeY + lowerDy * sockShare;
  const outlineW = R.WIDTH_PX + OUTLINE_W * 2;
  const S = LIMB_RENDER_STYLE;

  // Pass 1: unified continuous outer stroke with rounded knee bend
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  if (upperLen > 0.001 && lowerLen > 0.001 && kneePad > 0.5) {
    ctx.lineTo(kneeX - (upperDx / upperLen) * kneePad, kneeY - (upperDy / upperLen) * kneePad);
    ctx.quadraticCurveTo(kneeX, kneeY, kneeX + (lowerDx / lowerLen) * kneePad, kneeY + (lowerDy / lowerLen) * kneePad);
  } else {
    ctx.lineTo(kneeX, kneeY);
  }
  ctx.lineTo(footX, footY);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // Pass 2: interior skin fill + seamless sock fill (open C-arc sock top, no dark cut line)
  ctx.strokeStyle = BARISTA_SKIN;
  ctx.lineWidth = R.WIDTH_PX;
  ctx.stroke();

  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(sockX, sockY);
  ctx.lineTo(footX, footY);
  ctx.strokeStyle = LEGACY_SOCK_FILL;
  ctx.lineWidth = R.WIDTH_PX;
  ctx.stroke();
  drawOpenCurvedCuff(
    ctx,
    sockX,
    sockY,
    lowerDx,
    lowerDy,
    R.WIDTH_PX,
    DRINK_BAR_PALETTE.OUTLINE,
    LEGACY_SOCK_FILL,
    S.SOCK_CUFF_SPAN_SCALE,
    S.SOCK_CUFF_ARCH_PX,
    BODY_OUTLINE_W * S.SOCK_CUFF_OUTLINE_SCALE,
    0
  );
  ctx.lineCap = 'round';
}

function drawCentralBaristaTorsoAndHead(
  ctx: CanvasRenderingContext2D,
  mood: BartenderMood,
  isCelebrating: boolean,
  cx: number,
  bob: number,
  headTiltRad: number,
  elapsedSec: number,
  idle: Readonly<IdleFrame> | null = null,
  walkStride = 0,
  wakeUpProgress = 0,
  dance: DanceMotion | null = null,
  rushAction: RushBanterKind = 'RECRUIT',
  fx: Readonly<BaristaFxFrame> = NEUTRAL_BARISTA_FX,
  activeDrink: ActiveDrink | null = null
): void {
  const dozeBlend = computeDozeBlend(idle);
  const headY = BARISTA_HEAD_Y + bob + dozeBlend * 22;
  const torsoY = BARISTA_TORSO_Y + bob;

  // Party spin, key-pose spins and any pose that turns around (booty shake) scale the body on x
  const isTurnScaleActive = Boolean(
    dance && dance.isDancing && (dance.style === 'party_hype' || dance.turnScaleX < 0.98)
  );
  if (isTurnScaleActive) {
    const minScale =
      dance!.style === 'party_hype' ? PARTY_HYPE_CHOREO.MIN_BODY_SCALE_X : DANCE_MOVE_TUNING.SPIN_MIN_SCALE_X;
    const absTurnScaleX = Math.max(minScale, Math.abs(dance!.turnScaleX));
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(absTurnScaleX, 1);
    ctx.translate(-cx, 0);
    if (dance!.isBackFacing) {
      drawBackTurnedPartyHypeBarista(ctx, cx, headY, torsoY, headTiltRad, dance!);
      ctx.restore();
      return;
    }
  }

  const hasBodyLean = !isTurnScaleActive && Math.abs(baristaRigSpring.bodyLeanRad) > 0.002;
  if (hasBodyLean) {
    ctx.save();
    ctx.translate(cx, torsoY + 95);
    ctx.rotate(baristaRigSpring.bodyLeanRad);
    ctx.translate(-cx, -(torsoY + 95));
  }

  // Back hair silhouette framing neck & shoulders (with secondary spring trail!)
  ctx.fillStyle = '#4B3227';
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  ctx.beginPath();
  ctx.arc(cx - 28 + baristaRigSpring.hairLagX, headY + 20 + baristaRigSpring.hairBobY, 19, 0, Math.PI * 2);
  ctx.arc(cx + 28 + baristaRigSpring.hairLagX, headY + 20 + baristaRigSpring.hairBobY, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 1. Cute legs behind the counter (animated stride when walking, beat hop / kick while dancing)
  // (Ảo thuật Ninja, Vũ Điệu Cao Bồi: articulated legs with planted feet instead)
  const hasArticulatedLegs = Boolean(dance && dance.isDancing && BEAT_LEVEL_DANCE_STYLES.has(dance.style));
  if (hasArticulatedLegs) drawArticulatedDanceLegs(ctx, cx, torsoY, dance!);
  else drawBaristaStandingLegs(ctx, cx, torsoY, dance, walkStride);
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // 2. Flared cocoa café skirt framing the waist and legs; while dancing it swings with the hips
  const isHipSwinging = Boolean(dance && dance.isDancing);
  ctx.save();
  if (isHipSwinging) {
    ctx.translate(cx + dance!.hipShakeX * 0.6, torsoY + 74);
    ctx.rotate(dance!.hipTiltRad * 0.7);
    ctx.translate(-cx, -(torsoY + 74));
  }
  ctx.beginPath();
  ctx.moveTo(cx - 33, torsoY + 74);
  ctx.lineTo(cx - 40, torsoY + 106);
  ctx.quadraticCurveTo(cx, torsoY + 111, cx + 40, torsoY + 106);
  ctx.lineTo(cx + 33, torsoY + 74);
  ctx.closePath();
  ctx.fillStyle = '#6E483B';
  ctx.fill();
  ctx.stroke();

  // Subtle skirt pleat lines
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 22, torsoY + 86);
  ctx.lineTo(cx - 25, torsoY + 104);
  ctx.moveTo(cx + 22, torsoY + 86);
  ctx.lineTo(cx + 25, torsoY + 104);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // 3. Optional royal shoulder cape (behind torso), raglan white shirt & royal apron
  const apronColors = resolveBaristaApronColors();
  const { apronFill, apronTrim, royalPalette } = apronColors;
  if (royalPalette) {
    drawRoyalFrontShoulderCape(ctx, cx, torsoY, royalPalette);
  }

  ctx.beginPath();
  ctx.moveTo(cx - 25, torsoY);
  ctx.quadraticCurveTo(cx - 44, torsoY + 6, cx - 42, torsoY + 34);
  ctx.lineTo(cx - 37, torsoY + 80);
  ctx.quadraticCurveTo(cx, torsoY + 84, cx + 37, torsoY + 80);
  ctx.lineTo(cx + 42, torsoY + 34);
  ctx.quadraticCurveTo(cx + 44, torsoY + 6, cx + 25, torsoY);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.stroke();

  // 4. Themed barista apron overlapping skirt waist (Royal Pastel, party gold, or active theme)
  roundedRectPath(ctx, cx - 29, torsoY + 25, 58, 74, 13);
  ctx.fillStyle = apronFill;
  ctx.fill();

  if (royalPalette) {
    drawApronScallopedHem(ctx, cx, torsoY, royalPalette.apronLace, royalPalette.apronTrim, 1.8);
  } else if (apronColors.hasFurTrim) {
    drawApronScallopedHem(ctx, cx, torsoY, '#FFFDF9', DRINK_BAR_PALETTE.OUTLINE, 1.9);
  }

  roundedRectPath(ctx, cx - 29, torsoY + 25, 58, 74, 13);
  ctx.lineWidth = OUTLINE_W;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  // Apron straps
  ctx.fillStyle = apronTrim;
  roundedRectPath(ctx, cx - 22, torsoY + 2, 9.5, 27, 4);
  ctx.fill();
  ctx.stroke();
  roundedRectPath(ctx, cx + 12.5, torsoY + 2, 9.5, 27, 4);
  ctx.fill();
  ctx.stroke();

  // Chest badge pin (Royal crown pin > Holiday star pin > Coffee leaf)
  if (royalPalette) {
    drawRoyalApronChestAccents(ctx, cx, torsoY, royalPalette);
  } else if (apronColors.hasFurTrim) {
    ctx.beginPath();
    ctx.arc(cx - 17, torsoY + 38, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx - 17, torsoY + 38, 5.8, 3.6, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#89C073';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Stitched apron front pocket
  ctx.lineWidth = OUTLINE_W;
  roundedRectPath(ctx, cx - 16, torsoY + 52, 32, 22, 7);
  ctx.fillStyle = apronTrim;
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 253, 249, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(cx - 10, torsoY + 58);
  ctx.lineTo(cx + 10, torsoY + 58);
  ctx.stroke();
  ctx.setLineDash([]);
  if (royalPalette) {
    ctx.beginPath();
    ctx.arc(cx, torsoY + 65.5, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = royalPalette.crownGem;
    ctx.fill();
  }
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = OUTLINE_W;

  // Neck bow tie
  ctx.fillStyle = apronColors.apronBow;
  ctx.beginPath();
  ctx.moveTo(cx, torsoY + 12);
  ctx.lineTo(cx - 11, torsoY + 6);
  ctx.lineTo(cx - 11, torsoY + 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, torsoY + 12);
  ctx.lineTo(cx + 11, torsoY + 6);
  ctx.lineTo(cx + 11, torsoY + 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, torsoY + 11.5, royalPalette ? 4.8 : 4.2, 0, Math.PI * 2);
  ctx.fillStyle = royalPalette ? royalPalette.capeGold : '#F7C95B';
  ctx.fill();
  ctx.stroke();
  if (royalPalette) {
    ctx.beginPath();
    ctx.arc(cx, torsoY + 11.5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = royalPalette.crownGem;
    ctx.fill();
  }

  // Head + Chibi Face + Energetic Barista Baseball Cap
  ctx.save();
  ctx.translate(cx, headY);
  ctx.rotate(headTiltRad);

  ctx.fillStyle = BARISTA_SKIN;
  ctx.beginPath();
  ctx.arc(-36, 4, 7.5, 0, Math.PI * 2);
  ctx.arc(36, 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 2, 37, 33, 0, 0, Math.PI * 2);
  ctx.fillStyle = BARISTA_SKIN;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4B3227';
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.quadraticCurveTo(-22, -22, 0, -20);
  ctx.quadraticCurveTo(22, -22, 36, -6);
  ctx.quadraticCurveTo(26, -1, 14, -7);
  ctx.quadraticCurveTo(0, 0, -14, -7);
  ctx.quadraticCurveTo(-26, -1, -36, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Headwear: Royal Pastel beret + crown > theme hat > uniform cap
  if (royalPalette && baristaOutfit.ownerTier !== 'NONE') {
    const sparklePhase = dance && dance.isDancing ? dance.beatPhase * 0.5 : elapsedSec;
    drawRoyalPastelHeadwear(ctx, royalPalette, baristaOutfit.ownerTier, sparklePhase, false);
  } else if (hasBaristaThemeHat()) {
    // Cozy hair dome beneath the brim so there is no gap above the bangs
    ctx.beginPath();
    ctx.arc(0, -10, 36.5, Math.PI * 1.04, Math.PI * 1.96, false);
    ctx.closePath();
    ctx.fillStyle = '#4B3227';
    ctx.fill();
    ctx.lineWidth = OUTLINE_W;
    ctx.stroke();

    const isActivelyDancing = Boolean(dance && dance.isDancing);
    drawThemeCharacterHat(
      ctx,
      getBaristaHatVariant(),
      isActivelyDancing ? 'barista_dance' : 'barista_pose',
      0,
      0,
      isActivelyDancing ? dance!.beatPhase * 0.5 : elapsedSec * 3.2,
      null,
      isActivelyDancing ? dance!.headTiltRad * 0.16 + Math.sin(dance!.beatPhase) * 0.04 : 0
    );
    if (baristaOutfit.isParty) drawPartyCrown(ctx);
  } else {
    // Barista Cap crown
    ctx.beginPath();
    ctx.arc(0, -10, 38, Math.PI * 1.03, Math.PI * 1.97, false);
    ctx.closePath();
    ctx.fillStyle = '#7D4D4A';
    ctx.fill();
    ctx.lineWidth = OUTLINE_W;
    ctx.stroke();

    // Cap top button
    ctx.beginPath();
    ctx.arc(0, -49, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#F7C95B';
    ctx.fill();
    ctx.stroke();

    if (baristaOutfit.isParty) drawPartyCrown(ctx);

    // Pastel visor brim
    ctx.beginPath();
    ctx.moveTo(-38, -11);
    ctx.quadraticCurveTo(0, -22, 42, -11);
    ctx.quadraticCurveTo(10, -3, -38, -11);
    ctx.closePath();
    ctx.fillStyle = '#F4A6BE';
    ctx.fill();
    ctx.stroke();

    // Emblem badge
    ctx.beginPath();
    ctx.arc(0, -26, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF9FA';
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.fillStyle = '#F0788C';
    ctx.beginPath();
    ctx.arc(0, -26, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const danceFace: DanceFace | null = dance && dance.isDancing ? dance.face : null;
  ctx.save();
  if (!dance?.isDancing && Math.abs(baristaRigSpring.faceShiftX) > 0.1) {
    ctx.translate(baristaRigSpring.faceShiftX, 0);
  }
  drawCharacterFace(
    ctx,
    mood,
    isCelebrating,
    elapsedSec,
    idle,
    wakeUpProgress,
    danceFace,
    rushAction,
    fx,
    activeDrink
  );
  ctx.restore();
  drawExpressionHeadIcons(ctx, fx, elapsedSec);
  if (dance && dance.isDancing && dance.ninjaPhase > 0) drawNinjaHeadExtras(ctx, dance);
  ctx.restore();
  if (hasBodyLean) {
    ctx.restore();
  }

  drawBaristaHeadStatusOverlays(ctx, cx, headY, elapsedSec, idle, wakeUpProgress);

  if (isTurnScaleActive) {
    ctx.restore();
  }
}
