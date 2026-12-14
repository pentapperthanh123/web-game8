import { drawAmbientParticles, type AmbientParticleField } from './ambientParticles';
import {
  BODY_OUTLINE_W,
  drawRigArm,
  drawRigCurveArm,
  drawRigBackHairSilhouette,
  drawRigHairTie,
  drawRigHeadBase,
  drawRigLeg,
  drawRigSkirt,
  drawRigTorsoBack,
  drawRigTorsoOutfit,
  type ApronColorOverride,
  type HeadDrawOptions,
} from './bodyRenderer';
import { drawFace } from './faceRig';
import { drawHairStrands, type HairPhysicsState } from './hairPhysics';
import { drawHandSprite } from './handSprites';
import type { RigFrame } from './skeletonRig';
import { getCachedSprite, preloadSprites } from './spriteCache';
import { applyTransform } from './transform2d';
import type {
  ArmChainPose,
  ArmLayer,
  AttachmentLayer,
  AttachmentRenderState,
  BoneAttachment,
  BoneName,
  CharacterBlueprint,
  FaceState,
  ResolvedCharacterPalette,
  SkeletonPose,
  SkinDefinition,
  Vec2,
} from './types';

/**
 * Draws a character blueprint wearing a skin on a solved skeleton, in this order:
 * behindCharacter accessories -> back hair -> back arms -> legs -> skirt -> torso outfit -> head (hair, hats,
 * face) -> front arms + hands -> frontOfCharacter accessories -> ambient particles.
 * Accessories are pinned to bone sockets, so they follow the pose and scale with the character's proportions.
 */

const HEAD_BONES: readonly BoneName[] = ['headBack', 'headTop', 'faceMask'];
const TORSO_BONES: readonly BoneName[] = ['torsoBack', 'neck', 'torsoFront'];
const LEG_BONES: readonly BoneName[] = ['leftThigh', 'rightThigh', 'leftFoot', 'rightFoot'];
const PELVIS_BONES: readonly BoneName[] = ['pelvis'];
const LEFT_ARM_BONES: readonly BoneName[] = ['leftUpperArm', 'leftForearm', 'leftHand'];
const RIGHT_ARM_BONES: readonly BoneName[] = ['rightUpperArm', 'rightForearm', 'rightHand'];
/** A nod slides the face down this many px (chin toward the chest). */
const NOD_FACE_SLIDE_PX = 3;
/** The áo dài panel / sash tails swing this share of the accessory swing. */
const CLOTH_SWING_SHARE = 0.35;

const headOptionsScratch: HeadDrawOptions = { hair: undefined, bangSwingRad: 0, isBackView: false };

type AttachmentBuckets = Record<BoneName, Record<AttachmentLayer, BoneAttachment[]>>;

/** A skin resolved for one character: merged palette + accessories bucketed by bone and layer. */
export interface CompiledSkin {
  readonly definition: SkinDefinition;
  readonly palette: ResolvedCharacterPalette;
  readonly buckets: AttachmentBuckets;
  /** Every accessory of a layer, for the passes that draw a whole layer at once. */
  readonly byLayer: Readonly<Record<AttachmentLayer, readonly BoneAttachment[]>>;
}

export function resolveSkinPalette(blueprint: Readonly<CharacterBlueprint>, skin: Readonly<SkinDefinition>): ResolvedCharacterPalette {
  const base = blueprint.basePalette;
  const o = skin.paletteOverrides ?? {};
  return {
    ...base,
    hairTie: skin.hairAccessoryOverride?.tieColor ?? base.hairTie,
    shirt: o.shirt ?? '#FFFDF9',
    sleeve: o.sleeve ?? o.shirt ?? '#FFFDF9',
    collar: o.collar ?? '#FFFDF9',
    apronFill: o.apronFill ?? '#F29BB5',
    apronTrim: o.apronTrim ?? '#E5809E',
    apronBow: o.apronBow ?? '#F0788C',
    apronHasFurTrim: o.apronHasFurTrim ?? false,
    skirt: o.skirt ?? '#6E483B',
    sock: o.sock ?? '#FFF9FA',
    shoe: o.shoe ?? '#7D4D4A',
    glove: o.glove ?? null,
    badge: o.badge ?? '#F7C95B',
    trim: o.trim ?? '#F7C95B',
  };
}

/** Run when the character or skin changes (allocates; never per frame). */
export function compileSkin(blueprint: Readonly<CharacterBlueprint>, skin: SkinDefinition): CompiledSkin {
  const buckets = {} as AttachmentBuckets;
  const byLayer: Record<AttachmentLayer, BoneAttachment[]> = { behindCharacter: [], bodyLayer: [], frontOfCharacter: [] };
  const sprites: string[] = [];
  for (const attachment of skin.boneAttachments) {
    const boneLayers = buckets[attachment.bone] ?? (buckets[attachment.bone] = { behindCharacter: [], bodyLayer: [], frontOfCharacter: [] });
    boneLayers[attachment.layer].push(attachment);
    byLayer[attachment.layer].push(attachment);
    if (attachment.spriteUrl && !attachment.drawVector) sprites.push(attachment.spriteUrl);
  }
  preloadSprites(sprites);
  return { definition: skin, palette: resolveSkinPalette(blueprint, skin), buckets, byLayer };
}

/** Royal / gift-spectacle extras the stage layers over any skin (set by the legacy outfit state). */
export interface RigOutfitOverlay {
  apron: ApronColorOverride | null;
  /** Replaces the skin's head accessories (Classic head space). */
  drawHeadwear: ((ctx: CanvasRenderingContext2D, elapsedSec: number) => void) | null;
  /** Drawn over the head accessories (party crown). */
  drawHeadExtra: ((ctx: CanvasRenderingContext2D) => void) | null;
  /** Torso-top space, behind / over the torso outfit (royal capes). */
  drawBackOfTorso: ((ctx: CanvasRenderingContext2D) => void) | null;
  drawOverTorso: ((ctx: CanvasRenderingContext2D) => void) | null;
}

export function createRigOutfitOverlay(): RigOutfitOverlay {
  return { apron: null, drawHeadwear: null, drawHeadExtra: null, drawBackOfTorso: null, drawOverTorso: null };
}

export interface CharacterRenderFrame {
  blueprint: CharacterBlueprint;
  skin: CompiledSkin;
  pose: SkeletonPose;
  rig: RigFrame;
  face: FaceState;
  hair: HairPhysicsState;
  particles: AmbientParticleField | null;
  overlay: RigOutfitOverlay;
  attachmentState: AttachmentRenderState;
  /** Draw the rig arms (rigged dances); idle / brewing arms come from the legacy tool-action drawing. */
  drawArms: boolean;
  /** Bangs rotate by this (rad) with the hair swing. */
  bangSwingRad: number;
  elapsedSec: number;
}

function drawAttachment(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame, attachment: BoneAttachment): void {
  ctx.save();
  applyTransform(ctx, frame.rig.sockets[attachment.bone]);
  ctx.translate(attachment.offsetX, attachment.offsetY);
  if (attachment.rotation !== 0) ctx.rotate(attachment.rotation);
  if (attachment.scale !== 1) ctx.scale(attachment.scale, attachment.scale);
  ctx.translate(-attachment.pivotX, -attachment.pivotY);
  if (attachment.drawVector) {
    attachment.drawVector(ctx, frame.rig.sockets[attachment.bone], frame.attachmentState);
  } else if (attachment.spriteUrl) {
    const image = getCachedSprite(attachment.spriteUrl);
    if (image) {
      const w = attachment.spriteWidth ?? image.naturalWidth;
      const h = attachment.spriteHeight ?? image.naturalHeight;
      ctx.drawImage(image, -w * 0.5, -h * 0.5, w, h);
    }
  }
  ctx.restore();
}

function drawBoneAttachments(
  ctx: CanvasRenderingContext2D,
  frame: CharacterRenderFrame,
  bones: readonly BoneName[],
  layer: AttachmentLayer
): void {
  const buckets = frame.skin.buckets;
  for (let b = 0; b < bones.length; b += 1) {
    const list = buckets[bones[b]]?.[layer];
    if (!list) continue;
    for (let i = 0; i < list.length; i += 1) drawAttachment(ctx, frame, list[i]);
  }
}

function drawAllOfLayer(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame, layer: AttachmentLayer): void {
  const list = frame.skin.byLayer[layer];
  for (let i = 0; i < list.length; i += 1) drawAttachment(ctx, frame, list[i]);
}

function drawArmChain(
  ctx: CanvasRenderingContext2D,
  frame: CharacterRenderFrame,
  arm: ArmChainPose,
  shoulder: Vec2,
  elbow: Vec2,
  wrist: Vec2,
  bones: readonly BoneName[]
): void {
  const { blueprint, rig, skin } = frame;
  const hasHand = arm.handSprite !== 'none';
  const side: -1 | 1 = arm === frame.pose.leftArm ? -1 : 1;
  const handAngle =
    arm.curveCp1 && arm.curveCp2
      ? drawRigCurveArm(ctx, shoulder, arm.curveCp1, arm.curveCp2, wrist, blueprint.proportions, skin.palette, rig.bodyScale, undefined, hasHand, side)
      : drawRigArm(ctx, shoulder, elbow, wrist, blueprint.proportions, skin.palette, rig.bodyScale, hasHand, side);
  drawBoneAttachments(ctx, frame, bones, 'bodyLayer');
  drawHandSprite(ctx, arm.handSprite, wrist.x, wrist.y, handAngle + arm.wristAngle, rig.bodyScale, arm.handPop, skin.palette);
}

function drawArms(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame, layer: ArmLayer): void {
  if (!frame.drawArms) return;
  const { pose, rig } = frame;
  const j = rig.joints;
  if (pose.leftArm.armLayer === layer) {
    drawArmChain(ctx, frame, pose.leftArm, j.leftShoulder, j.leftElbow, j.leftWrist, LEFT_ARM_BONES);
  }
  if (pose.rightArm.armLayer === layer) {
    drawArmChain(ctx, frame, pose.rightArm, j.rightShoulder, j.rightElbow, j.rightWrist, RIGHT_ARM_BONES);
  }
}

function drawLegs(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame): void {
  const { blueprint, rig, pose, skin } = frame;
  const j = rig.joints;
  const P = blueprint.proportions;
  drawRigLeg(ctx, j.leftHip, j.leftKnee, j.leftAnkle, rig.leftShinAngle + pose.leftLeg.ankleAngle, -1, P, skin.palette, rig.bodyScale);
  drawRigLeg(ctx, j.rightHip, j.rightKnee, j.rightAnkle, rig.rightShinAngle + pose.rightLeg.ankleAngle, 1, P, skin.palette, rig.bodyScale);
  drawBoneAttachments(ctx, frame, LEG_BONES, 'bodyLayer');
}

function drawPelvis(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame): void {
  ctx.save();
  applyTransform(ctx, frame.rig.pelvis);
  drawRigSkirt(
    ctx,
    frame.blueprint.proportions,
    frame.skin.palette,
    frame.skin.definition.outfitStyle,
    frame.attachmentState.swingRad * CLOTH_SWING_SHARE - frame.pose.pelvis.roll * 0.5
  );
  ctx.restore();
  drawBoneAttachments(ctx, frame, PELVIS_BONES, 'bodyLayer');
}

function drawTorso(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame, isBackView: boolean): void {
  const { overlay, skin, blueprint } = frame;
  ctx.save();
  applyTransform(ctx, frame.rig.torsoTop);
  overlay.drawBackOfTorso?.(ctx);
  if (isBackView) {
    drawRigTorsoBack(ctx, blueprint.proportions, skin.palette, skin.definition.outfitStyle, overlay.apron);
  } else {
    drawRigTorsoOutfit(
      ctx,
      blueprint.proportions,
      skin.palette,
      skin.definition.outfitStyle,
      overlay.apron,
      frame.attachmentState.swingRad * CLOTH_SWING_SHARE
    );
    overlay.drawOverTorso?.(ctx);
  }
  ctx.restore();
  if (!isBackView) drawBoneAttachments(ctx, frame, TORSO_BONES, 'bodyLayer');
}

function drawHead(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame, isBackView: boolean): void {
  const { blueprint, skin, overlay, rig } = frame;
  const hairOverride = skin.definition.hairAccessoryOverride;
  ctx.save();
  applyTransform(ctx, rig.head);
  headOptionsScratch.hair = hairOverride;
  headOptionsScratch.bangSwingRad = frame.bangSwingRad;
  headOptionsScratch.isBackView = isBackView;
  drawRigHeadBase(ctx, blueprint, skin.palette, headOptionsScratch);
  if (!isBackView) drawRigHairTie(ctx, blueprint, skin.palette, skin.palette.hairTie);
  ctx.restore();

  if (overlay.drawHeadwear) {
    ctx.save();
    applyTransform(ctx, rig.sockets.faceMask);
    overlay.drawHeadwear(ctx, frame.elapsedSec);
    ctx.restore();
  } else {
    drawBoneAttachments(ctx, frame, HEAD_BONES, 'bodyLayer');
  }
  if (overlay.drawHeadExtra) {
    ctx.save();
    applyTransform(ctx, rig.sockets.faceMask);
    overlay.drawHeadExtra(ctx);
    ctx.restore();
  }
  if (isBackView) return;

  ctx.save();
  applyTransform(ctx, rig.head);
  drawFace(
    ctx,
    frame.face,
    blueprint.faceStyle,
    skin.palette,
    blueprint.proportions.headRadiusX,
    frame.pose.head.nod * NOD_FACE_SLIDE_PX,
    frame.elapsedSec
  );
  ctx.restore();
}

/** Renders the whole character (see the file comment for the layer order). */
export function renderCharacter(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame): void {
  const isBackView = frame.rig.facing < 0;
  const scale = frame.rig.bodyScale;
  // Seen from behind, arms posed in front of the chest are hidden by the back and trailing arms show over it
  const nearArmLayer: ArmLayer = isBackView ? 'back' : 'front';
  const farArmLayer: ArmLayer = isBackView ? 'front' : 'back';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  drawAllOfLayer(ctx, frame, 'behindCharacter');
  if (!isBackView) {
    ctx.save();
    applyTransform(ctx, frame.rig.head);
    drawRigBackHairSilhouette(ctx, frame.blueprint, frame.skin.palette, frame.hair.swingRad);
    ctx.restore();
    drawHairStrands(ctx, frame.hair, 'back', frame.skin.palette, scale, BODY_OUTLINE_W * scale);
  }
  drawArms(ctx, frame, farArmLayer);
  drawLegs(ctx, frame);
  drawPelvis(ctx, frame);
  drawTorso(ctx, frame, isBackView);
  drawHead(ctx, frame, isBackView);
  if (isBackView) {
    // Seen from behind the tail and long hair hang over the head and back
    ctx.save();
    applyTransform(ctx, frame.rig.head);
    drawRigBackHairSilhouette(ctx, frame.blueprint, frame.skin.palette, frame.hair.swingRad);
    ctx.restore();
    drawHairStrands(ctx, frame.hair, 'back', frame.skin.palette, scale, BODY_OUTLINE_W * scale);
  } else {
    drawHairStrands(ctx, frame.hair, 'front', frame.skin.palette, scale, BODY_OUTLINE_W * scale);
  }
  drawArms(ctx, frame, nearArmLayer);
  drawAllOfLayer(ctx, frame, 'frontOfCharacter');
  ctx.restore();
}

/** Ambient skin particles (snow, petals, leaves) around the character, drawn after it. */
export function renderAmbientParticles(ctx: CanvasRenderingContext2D, frame: CharacterRenderFrame, blend: number): void {
  if (frame.particles) drawAmbientParticles(ctx, frame.particles, blend);
}
