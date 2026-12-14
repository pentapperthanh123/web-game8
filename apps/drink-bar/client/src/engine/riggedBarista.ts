import { CHARACTER_RIG } from '@shared/config';
import { loadCharacterSettings, type CharacterId, type CharacterSettings, type SkinId } from '@shared/characterCatalog';
import type { PoseTunerArmOverride, PoseTunerState } from '@shared/poseTuner';
import { DEFAULT_DRINK_BAR_THEME_ID, type DrinkBarThemeId } from '@shared/themes';
import { degToRad } from '../core/character/characterTuning';
import {
  createAmbientParticleField,
  setAmbientParticleConfig,
  stepAmbientParticles,
  type AmbientParticleField,
} from '../core/character/ambientParticles';
import { createFaceState, FaceRig } from '../core/character/faceRig';
import { createHairPhysics, resetHairPhysics, stepHairPhysics, type HairPhysicsState } from '../core/character/hairPhysics';
import {
  applyBreathing,
  BREWING_BOUNCE_CLIP,
  IDLE_STAND_CLIP,
  RigAnimator,
  sampleClipAdditive,
} from '../core/character/rigAnimator';
import {
  computeRigFrame,
  createRigFrame,
  createSkeletonPose,
  resetSkeletonPose,
  type RigFrame,
} from '../core/character/skeletonRig';
import { drawSkeletonDebug } from '../core/character/skeletonDebug';
import {
  compileSkin,
  createRigOutfitOverlay,
  renderAmbientParticles,
  renderCharacter,
  type CharacterRenderFrame,
  type CompiledSkin,
  type RigOutfitOverlay,
} from '../core/character/skinRenderer';
import { applyTransform } from '../core/character/transform2d';
import type { ArmChainPose, CharacterBlueprint, FaceState, RigAnchor, SkeletonPose, Vec2 } from '../core/character/types';
import { getCharacterBlueprint } from '../features/characters';
import type { DanceModule, RiggedDanceEnv, RiggedDanceSpec } from '../features/dances';
import { getSkinDefinition, resolveActiveSkin } from '../features/skins';
import {
  createRigFaceContext,
  drawExpressionHeadIcons,
  NEUTRAL_BARISTA_FX,
  resolveRigFaceState,
  type BaristaFxFrame,
  type RigFaceContext,
} from './baristaExpression';
import type { DanceMotion } from './danceChoreography';
import { getPoseTunerState, isPoseTunerDebugJointsVisible } from './poseTunerRuntime';

/**
 * Glue between the stage (drawBartender) and the core character rig: settings from the Admin, one runtime per
 * character (face rig, hair physics, animator, pose, solved rig, skin cache) and the two ways the rig draws:
 * - idle / brewing: body, legs, head, face, hair and skin (arms + held tools stay with the legacy action drawing);
 * - rigged dances: the whole dancer (IK arms and legs), shadow clones and the skin override of the dance.
 * Everything is created once and mutated per frame (no per-frame allocation).
 */

/** Hair / time state goes stale after a pause this long (tab hidden): the next frame starts fresh. */
const STALE_FRAME_SEC = 0.5;
const MAX_STEP_SEC = 0.1;
/** Walking: thigh swing (rad) and foot lift (px) at full stride, like the legacy stepping legs. */
const WALK_THIGH_SWING_RAD = 0.09;
const WALK_FOOT_LIFT_PX = 4.5;
/** Idle weight shift fades out while walking or working. */
const IDLE_CLIP_WEIGHT = 1;
const BREWING_CLIP_WEIGHT = 1;
const BREWING_BREATH = 0.6;
/** Ambient particles fall from around the head. */
const PARTICLE_ORIGIN_DY = -20;

// ----------------------------------------------------------------------------------------------------------------
// Settings (Admin "Nhân vật & Trang phục" panel)
// ----------------------------------------------------------------------------------------------------------------

/** Character + skin chosen in the Admin (kept in localStorage so an OBS reload keeps them). */
const settings: CharacterSettings = loadCharacterSettings();
let stageThemeId: DrinkBarThemeId = DEFAULT_DRINK_BAR_THEME_ID;

export function setCharacterSettings(next: Readonly<CharacterSettings>): void {
  settings.characterId = next.characterId;
  settings.skinChoice = next.skinChoice;
  settings.debugSkeleton = next.debugSkeleton;
}

export function getCharacterSettings(): Readonly<CharacterSettings> {
  return settings;
}

/** Theme of the stage, for the skin choice "Theo Concept" (set by the render loop every frame). */
export function setRigStageTheme(themeId: DrinkBarThemeId): void {
  stageThemeId = themeId;
}

// ----------------------------------------------------------------------------------------------------------------
// Per-character runtime
// ----------------------------------------------------------------------------------------------------------------

interface CharacterRuntime {
  blueprint: CharacterBlueprint;
  faceRig: FaceRig;
  targetFace: FaceState;
  hair: HairPhysicsState;
  animator: RigAnimator;
  pose: SkeletonPose;
  rig: RigFrame;
  anchor: RigAnchor;
  particles: AmbientParticleField;
  skins: Partial<Record<SkinId, CompiledSkin>>;
  frame: CharacterRenderFrame;
  lastSec: number;
  /** Rigged dance drawn last frame (its rig state is reset when the dance stops). */
  lastDance: Readonly<DanceModule> | null;
}

const runtimes: Partial<Record<CharacterId, CharacterRuntime>> = {};
/** Shared royal / party extras (filled by drawBartender from its outfit state). */
const outfitOverlay: RigOutfitOverlay = createRigOutfitOverlay();
const faceContext: RigFaceContext = createRigFaceContext();

export function getRigOutfitOverlay(): RigOutfitOverlay {
  return outfitOverlay;
}

function createRuntime(id: CharacterId): CharacterRuntime {
  const blueprint = getCharacterBlueprint(id);
  const skin = compileSkin(blueprint, getSkinDefinition('defaultBarista'));
  const pose = createSkeletonPose();
  const rig = createRigFrame();
  const hair = createHairPhysics(blueprint.hairConfig);
  const faceRig = new FaceRig();
  const particles = createAmbientParticleField();
  const runtime: CharacterRuntime = {
    blueprint,
    faceRig,
    targetFace: createFaceState(),
    hair,
    animator: new RigAnimator(),
    pose,
    rig,
    anchor: { x: 0, y: 0, scale: 1, turnScaleX: 1 },
    particles,
    skins: { defaultBarista: skin },
    frame: {
      blueprint,
      skin,
      pose,
      rig,
      face: faceRig.face,
      hair,
      particles,
      overlay: outfitOverlay,
      attachmentState: { elapsedSec: 0, beatPulse: 0, swingRad: 0, isDancing: false, palette: skin.palette },
      drawArms: false,
      bangSwingRad: 0,
      elapsedSec: 0,
    },
    lastSec: -1,
    lastDance: null,
  };
  return runtime;
}

function getRuntime(): CharacterRuntime {
  const id = settings.characterId;
  return runtimes[id] ?? (runtimes[id] = createRuntime(id));
}

/** Compiles a skin for this character the first time it is worn (allocates once, then cached). */
function useSkin(runtime: CharacterRuntime, skinId: SkinId): CompiledSkin {
  const cached = runtime.skins[skinId];
  if (cached) return cached;
  const compiled = compileSkin(runtime.blueprint, getSkinDefinition(skinId));
  runtime.skins[skinId] = compiled;
  return compiled;
}

function resolveWornSkinId(danceOverride: SkinId | null): SkinId {
  if (danceOverride) return danceOverride;
  return resolveActiveSkin(settings.skinChoice, stageThemeId).id;
}

/** Frame time since the last rig step (0 after a pause or a clock restart, which also resets the hair). */
function advanceClock(runtime: CharacterRuntime, elapsedSec: number): number {
  const dt = elapsedSec - runtime.lastSec;
  const isStale = runtime.lastSec < 0 || dt < 0 || dt > STALE_FRAME_SEC;
  runtime.lastSec = elapsedSec;
  if (isStale) {
    resetHairPhysics(runtime.hair);
    runtime.faceRig.reset();
    runtime.animator.reset();
    return 0;
  }
  return Math.min(MAX_STEP_SEC, dt);
}

/** Solves the rig, steps hair / face / particles and prepares the render frame for this pose. */
function finishFrame(
  runtime: CharacterRuntime,
  skinId: SkinId,
  elapsedSec: number,
  dt: number,
  beatPulse: number,
  isDancing: boolean,
  drawArms: boolean
): CharacterRenderFrame {
  const skin = useSkin(runtime, skinId);
  computeRigFrame(runtime.blueprint, runtime.pose, runtime.anchor, runtime.rig);
  if (dt > 0) stepHairPhysics(runtime.hair, runtime.blueprint.hairConfig, runtime.rig.head, dt);
  runtime.faceRig.step(runtime.targetFace, dt);
  setAmbientParticleConfig(runtime.particles, skin.definition.ambientParticles ?? null);
  const head = runtime.rig.joints.headCenter;
  stepAmbientParticles(runtime.particles, head.x, head.y + PARTICLE_ORIGIN_DY, dt);

  const frame = runtime.frame;
  frame.skin = skin;
  frame.drawArms = drawArms;
  frame.elapsedSec = elapsedSec;
  frame.bangSwingRad = runtime.hair.swingRad * runtime.blueprint.hairConfig.bangSwayGain;
  const a = frame.attachmentState;
  a.elapsedSec = elapsedSec;
  a.beatPulse = beatPulse;
  a.swingRad = runtime.hair.swingRad;
  a.isDancing = isDancing;
  a.palette = skin.palette;
  return frame;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  frame: CharacterRenderFrame,
  fx: Readonly<BaristaFxFrame>,
  elapsedSec: number
): void {
  renderCharacter(ctx, frame);
  if (fx !== NEUTRAL_BARISTA_FX && frame.rig.facing > 0) {
    ctx.save();
    applyTransform(ctx, frame.rig.sockets.faceMask);
    drawExpressionHeadIcons(ctx, fx, elapsedSec);
    ctx.restore();
  }
  renderAmbientParticles(ctx, frame, 1);
  if (settings.debugSkeleton || isPoseTunerDebugJointsVisible()) {
    drawSkeletonDebug(ctx, frame.rig, frame.pose);
  }
}

/** Sleeve / shirt / skin colors of the worn skin, for the legacy arms drawn over the rigged body (one reused object). */
export interface LegacyArmPaint {
  shirt: string;
  sleeve: string;
  skin: string;
}

/** Writes the worn skin's arm colors into `out` (unchanged when the rig is off). */
export function resolveLegacyArmPaint(out: LegacyArmPaint): void {
  if (!CHARACTER_RIG.ENABLED) return;
  const runtime = getRuntime();
  const palette = runtime.frame.skin.palette;
  out.shirt = palette.shirt;
  out.sleeve = palette.sleeve;
  out.skin = palette.skin;
}

// ----------------------------------------------------------------------------------------------------------------
// Idle / brewing body (arms stay legacy)
// ----------------------------------------------------------------------------------------------------------------

/** What drawBartender hands over for the idle / brewing body (one reused object). */
export interface RiggedBodyInput {
  /** Body center x (walk position + expression nudge). */
  cx: number;
  /** Rest top of the torso (neck) and the frame's bob on it. */
  restTorsoY: number;
  bob: number;
  headTilt: number;
  /** Walk lean of the whole body (rad). */
  bodyLean: number;
  /** 0..1 dozing head drop. */
  dozeBlend: number;
  /** Walk stride (-1..1, already scaled by the speed) and 0..1 walk speed. */
  walkStride: number;
  walkSpeedNorm: number;
  isWorking: boolean;
  elapsedSec: number;
  fx: Readonly<BaristaFxFrame>;
  /** Legacy face decisions (mood, idle phase, talking...), resolved into the layered face. */
  face: RigFaceContext;
}

export function createRiggedBodyInput(): RiggedBodyInput {
  return {
    cx: 0,
    restTorsoY: 0,
    bob: 0,
    headTilt: 0,
    bodyLean: 0,
    dozeBlend: 0,
    walkStride: 0,
    walkSpeedNorm: 0,
    isWorking: false,
    elapsedSec: 0,
    fx: NEUTRAL_BARISTA_FX,
    face: faceContext,
  };
}

function buildIdlePose(runtime: CharacterRuntime, input: Readonly<RiggedBodyInput>): void {
  const pose = runtime.pose;
  resetSkeletonPose(pose);
  pose.pelvis.offsetY = input.bob;
  pose.torso.lean = input.bodyLean;
  pose.head.tilt = input.headTilt;
  pose.head.nod = input.dozeBlend;
  // Stepping legs like the legacy ones: feet spread with the stride (+ angle = foot to screen-left), alternate lift
  const stride = input.walkStride;
  pose.leftLeg.hipAngle = stride * WALK_THIGH_SWING_RAD;
  pose.rightLeg.hipAngle = -stride * WALK_THIGH_SWING_RAD;
  pose.leftLeg.footOffsetY = -Math.max(0, stride) * WALK_FOOT_LIFT_PX;
  pose.rightLeg.footOffsetY = -Math.max(0, -stride) * WALK_FOOT_LIFT_PX;
  const restShare = 1 - input.walkSpeedNorm;
  if (input.isWorking) sampleClipAdditive(BREWING_BOUNCE_CLIP, input.elapsedSec, BREWING_CLIP_WEIGHT * restShare, pose);
  else sampleClipAdditive(IDLE_STAND_CLIP, input.elapsedSec, IDLE_CLIP_WEIGHT * restShare, pose);
  applyBreathing(pose, input.elapsedSec, input.isWorking ? BREWING_BREATH : 1);
}

/** Idle / brewing barista drawn by the rig (no arms: the legacy foreground pass draws arms and tools). */
export function drawRiggedBaristaBody(ctx: CanvasRenderingContext2D, input: Readonly<RiggedBodyInput>): void {
  const runtime = getRuntime();
  const dt = advanceClock(runtime, input.elapsedSec);
  if (runtime.lastDance) {
    runtime.lastDance.rig?.reset?.();
    runtime.lastDance = null;
  }
  buildIdlePose(runtime, input);
  runtime.animator.resolve(input.isWorking ? 'brewing' : 'idle', runtime.pose, dt);
  const anchor = runtime.anchor;
  anchor.x = input.cx;
  anchor.y = input.restTorsoY;
  anchor.scale = 1;
  anchor.turnScaleX = 1;
  resolveRigFaceState(input.face, runtime.targetFace);
  const frame = finishFrame(runtime, resolveWornSkinId(null), input.elapsedSec, dt, 0, false, false);
  drawFrame(ctx, frame, input.fx, input.elapsedSec);
}

// ----------------------------------------------------------------------------------------------------------------
// Rigged dances
// ----------------------------------------------------------------------------------------------------------------

/** Stage placement + face inputs of a rigged dance (one reused object). */
export interface RiggedDanceInput {
  env: RiggedDanceEnv;
  /** Lean pivot of the whole dancer (the legacy body lean pivot, feet stay planted). */
  leanPivotX: number;
  leanPivotY: number;
  fx: Readonly<BaristaFxFrame>;
}

export function createRiggedDanceInput(): RiggedDanceInput {
  return {
    env: { restCenterX: 0, restTorsoY: 0, elapsedSec: 0 },
    leanPivotX: 0,
    leanPivotY: 0,
    fx: NEUTRAL_BARISTA_FX,
  };
}

let cloneLayer: HTMLCanvasElement | null = null;
const tunerLeftHandTarget: Vec2 = { x: 0, y: 0 };
const tunerRightHandTarget: Vec2 = { x: 0, y: 0 };

function applyArmPoseOverride(
  arm: ArmChainPose,
  override: Readonly<PoseTunerArmOverride>,
  targetScratch: Vec2
): void {
  arm.shoulderAngle = degToRad(override.shoulderDeg);
  arm.elbowAngle = degToRad(override.elbowDeg);
  arm.wristAngle = degToRad(override.wristDeg);
  arm.armLayer = override.armLayer;
  arm.handSprite = override.handSprite;
  arm.curveCp1 = null;
  arm.curveCp2 = null;
  arm.elbowTarget = null;
  arm.elbowTargetWeight = 0;
  if (override.useIk) {
    targetScratch.x = override.handTargetX;
    targetScratch.y = override.handTargetY;
    arm.handTarget = targetScratch;
  } else {
    arm.handTarget = null;
  }
}

function applyPoseTunerOverride(pose: SkeletonPose, tuner: Readonly<PoseTunerState>): void {
  pose.pelvis.offsetX = tuner.pelvisOffsetX;
  pose.pelvis.offsetY = tuner.pelvisOffsetY;
  pose.head.tilt = degToRad(tuner.headTiltDeg);
  applyArmPoseOverride(pose.leftArm, tuner.leftArm, tunerLeftHandTarget);
  applyArmPoseOverride(pose.rightArm, tuner.rightArm, tunerRightHandTarget);
  const kneeRad = degToRad(tuner.kneeDeg);
  pose.leftLeg.kneeAngle = kneeRad;
  pose.rightLeg.kneeAngle = kneeRad;
  pose.leftLeg.footTarget = null;
  pose.rightLeg.footTarget = null;
}

function getCloneLayer(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cloneLayer) cloneLayer = document.createElement('canvas');
  if (cloneLayer.width !== width || cloneLayer.height !== height) {
    cloneLayer.width = width;
    cloneLayer.height = height;
  }
  return cloneLayer.getContext('2d');
}

function applyDancerLean(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  input: Readonly<RiggedDanceInput>
): void {
  if (Math.abs(dance.bodyLeanRad) < 0.001) return;
  ctx.translate(input.leanPivotX, input.leanPivotY);
  ctx.rotate(dance.bodyLeanRad);
  ctx.translate(-input.leanPivotX, -input.leanPivotY);
}

/**
 * Renders the dancer once into a reused offscreen layer, tints it into a soft shadow and stamps it at the
 * dance's clone offsets (same pose). One extra render per frame, no allocations.
 */
function drawShadowClones(
  ctx: CanvasRenderingContext2D,
  frame: CharacterRenderFrame,
  dance: Readonly<DanceMotion>,
  input: Readonly<RiggedDanceInput>,
  alpha: number,
  offsetsX: readonly number[],
  tint: string,
  drawProps: RiggedDanceSpec['drawProps']
): void {
  const layer = getCloneLayer(ctx.canvas.width, ctx.canvas.height);
  if (!layer || !cloneLayer) return;
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, cloneLayer.width, cloneLayer.height);
  layer.setTransform(ctx.getTransform());
  applyDancerLean(layer, dance, input);
  renderCharacter(layer, frame);
  drawProps?.(layer, dance, frame.rig);
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalCompositeOperation = 'source-atop';
  layer.fillStyle = tint;
  layer.fillRect(0, 0, cloneLayer.width, cloneLayer.height);
  layer.globalCompositeOperation = 'source-over';

  const stageScaleX = ctx.getTransform().a;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  for (let i = 0; i < offsetsX.length; i += 1) ctx.drawImage(cloneLayer, offsetsX[i] * stageScaleX, 0);
  ctx.restore();
}

/** A dance with `renderMode: 'rigged'`: the whole character (IK arms + legs), clones and the dance skin. */
export function drawRiggedDancer(
  ctx: CanvasRenderingContext2D,
  dance: Readonly<DanceMotion>,
  danceModule: Readonly<DanceModule>,
  input: Readonly<RiggedDanceInput>
): void {
  const spec = danceModule.rig;
  if (!spec) return;
  const runtime = getRuntime();
  const elapsedSec = input.env.elapsedSec;
  const dt = advanceClock(runtime, elapsedSec);
  if (runtime.lastDance && runtime.lastDance !== danceModule) runtime.lastDance.rig?.reset?.();
  runtime.lastDance = danceModule;

  resetSkeletonPose(runtime.pose);
  faceContext.fx = input.fx;
  faceContext.mood = 'TIKTOK_DANCE';
  faceContext.rushAction = 'RECRUIT';
  faceContext.isCelebrating = true;
  faceContext.isYawning = false;
  faceContext.yawnOpen = 0;
  faceContext.isDozingEyesClosed = false;
  faceContext.isSipping = false;
  faceContext.isIdleHappyEyes = false;
  faceContext.isWaveWink = false;
  faceContext.isStartledWake = false;
  faceContext.isBrewFocused = false;
  faceContext.danceFace = dance.face;
  faceContext.lookX = 0;
  resolveRigFaceState(faceContext, runtime.targetFace);
  spec.applyPose(dance, input.env, runtime.pose, runtime.targetFace);
  const tuner = getPoseTunerState();
  const isTunerActive = Boolean(tuner?.enabled);
  const isTunerPaused = Boolean(isTunerActive && tuner?.isPaused);
  const isTunerOverride = Boolean(isTunerActive && tuner?.overridePose);
  if (isTunerOverride && tuner) {
    applyPoseTunerOverride(runtime.pose, tuner);
  }
  if (!isTunerOverride && !isTunerPaused) {
    runtime.animator.resolve('dancing', runtime.pose, dt);
  }

  const anchor = runtime.anchor;
  anchor.x = input.env.restCenterX;
  anchor.y = input.env.restTorsoY;
  anchor.scale = 1;
  // Back-facing poses (booty shake, party turn) render the back view
  anchor.turnScaleX = dance.isBackFacing ? -Math.abs(dance.turnScaleX) : dance.turnScaleX;
  const skinId = resolveWornSkinId(spec.resolveSkinOverride?.(dance) ?? null);
  const effectiveDt = isTunerPaused ? 0 : dt;
  const frame = finishFrame(runtime, skinId, elapsedSec, effectiveDt, dance.beatPulse, true, true);

  ctx.save();
  // Stand on the counter top, not across its front
  ctx.translate(0, -CHARACTER_RIG.DANCE_STAGE_LIFT_PX);
  const cloneAlpha = spec.resolveCloneAlpha?.(dance) ?? 0;
  if (cloneAlpha > 0 && spec.cloneOffsetsX && spec.cloneTint) {
    drawShadowClones(ctx, frame, dance, input, cloneAlpha, spec.cloneOffsetsX, spec.cloneTint, spec.drawProps);
  }
  if (!isTunerOverride) applyDancerLean(ctx, dance, input);
  drawFrame(ctx, frame, input.fx, elapsedSec);
  spec.drawProps?.(ctx, dance, frame.rig);
  ctx.restore();
}
