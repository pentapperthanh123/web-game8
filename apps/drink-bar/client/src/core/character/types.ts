/**
 * Core character contracts: skeleton pose, layered face state, character blueprint and outfit skin.
 *
 * Coordinates: canvas pixels, y down. Limb angles are 0 when the limb hangs straight down and grow clockwise on
 * screen (a hanging arm with a positive angle swings toward screen-left). "left" / "right" are screen sides.
 */
import type { CharacterId, SkinId } from '@shared/characterCatalog';
import type { DrinkBarThemeId } from '@shared/themes';

export interface Vec2 {
  x: number;
  y: number;
}

/** 2D affine matrix in canvas order: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export interface WorldTransform {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

// -----------------------------------------------------------------------------
// 1. Skeleton pose (parent -> child: pelvis -> torso -> head / arms, pelvis -> legs)
// -----------------------------------------------------------------------------

export type HandSprite =
  | 'open'
  | 'fist'
  | 'holdShaker'
  | 'holdCup'
  | 'handSealCross'
  | 'handSealPoint'
  | 'fingerHeart'
  | 'wave'
  /** Flat "knife" hand: fingers together, straight on along the forearm, thumb tucked to its side. */
  | 'blade'
  /** Flat palm facing downward (pressing / stacking hand). */
  | 'flatPalmDown'
  /** No rig hand: the caller draws its own hand / prop at the wrist (dance props). */
  | 'none';

/** `front` = drawn over the torso and face (hand in front of the chest); `back` = behind the body. */
export type ArmLayer = 'front' | 'back';

export interface PelvisPose {
  /** Whole-body offset from the rest position (px, body space). */
  offsetX: number;
  offsetY: number;
  /** Hip tilt (rad). Tilts the skirt and the leg sockets only; the torso keeps its own lean. */
  roll: number;
  /** Hip-only side shift (px): the skirt and hips swing while the shoulders stay over the feet. */
  hipShiftX: number;
  /** Elastic squash & stretch of the body (1 = none). */
  squashX: number;
  squashY: number;
}

export interface TorsoPose {
  /** Side lean around the waist (rad). */
  lean: number;
  /** Breathing stretch of the torso height (1 = rest). */
  breatheScale: number;
}

export interface HeadPose {
  tilt: number;
  /** 0..1: the head drops toward the chest (doze, nod on a beat); the face slides down with it. */
  nod: number;
  squashX: number;
  squashY: number;
}

export interface ArmChainPose {
  /** Upper arm angle in torso space (0 = hanging down). */
  shoulderAngle: number;
  /** Forearm angle relative to the upper arm. */
  elbowAngle: number;
  /** Hand angle relative to the forearm. */
  wristAngle: number;
  handSprite: HandSprite;
  armLayer: ArmLayer;
  /** Stage-space wrist target. When set, the two-bone IK replaces `shoulderAngle` / `elbowAngle`. */
  handTarget?: Vec2 | null;
  /** IK only: which side the elbow bends to (+1 / -1; between = partly toward the camera, see solveTwoBoneIK). */
  ikBendDir: number;
  /**
   * IK only, 0..1: cartoon stretch of an arm raised around the head. At 1 the bones lengthen (capped) so the hand
   * sits well inside the reach and the elbow keeps a wide bend around the head; 0 = rigid bones.
   */
  ikStretch: number;
  /**
   * IK only: stage point the elbow is pulled to (owned by the caller), blended over the IK elbow by
   * `elbowTargetWeight` 0..1. Places a folded arm exactly (an archer's draw arm: forearm along the arrow).
   */
  elbowTarget?: Vec2 | null;
  elbowTargetWeight: number;
  /**
   * Stage-space cubic control points (owned by the caller, like `handTarget`). When both are set with a hand
   * target, the arm is drawn as one smooth curve shoulder -> cp1 -> cp2 -> hand (the overhead heart's wide arms)
   * instead of two bones.
   */
  curveCp1?: Vec2 | null;
  curveCp2?: Vec2 | null;
  /** 0..1 beat "pop" of the hand (scale accent). */
  handPop: number;
}

export interface LegChainPose {
  /** Thigh angle in pelvis space (0 = straight down). */
  hipAngle: number;
  /** Shin angle relative to the thigh. */
  kneeAngle: number;
  /** Foot angle relative to the shin. */
  ankleAngle: number;
  /** Lifts the foot (px, negative = up) by bending the knee. */
  footOffsetY: number;
  /** Stage-space ankle target. When set, the two-bone IK places the knee. */
  footTarget?: Vec2 | null;
  ikBendDir: number;
}

export interface SkeletonPose {
  pelvis: PelvisPose;
  torso: TorsoPose;
  head: HeadPose;
  leftArm: ArmChainPose;
  rightArm: ArmChainPose;
  leftLeg: LegChainPose;
  rightLeg: LegChainPose;
}

/** Where the skeleton stands on the stage. `y` is the rest height of the neck (top of the torso). */
export interface RigAnchor {
  x: number;
  y: number;
  scale: number;
  /** Body turn: 1 = facing the camera, < 0 = back view, |x| < 1 squashes x (spin). */
  turnScaleX: number;
}

export type BoneName =
  | 'headTop'
  | 'headBack'
  | 'faceMask'
  | 'neck'
  | 'torsoFront'
  | 'torsoBack'
  | 'leftUpperArm'
  | 'rightUpperArm'
  | 'leftForearm'
  | 'rightForearm'
  | 'leftHand'
  | 'rightHand'
  | 'pelvis'
  | 'leftThigh'
  | 'rightThigh'
  | 'leftFoot'
  | 'rightFoot';

/** World transform of every attachment socket, recomputed each frame in place. */
export type BoneSockets = Record<BoneName, WorldTransform>;

// -----------------------------------------------------------------------------
// 2. Layered face
// -----------------------------------------------------------------------------

export type BrowPreset = 'normal' | 'happy' | 'focused' | 'angry' | 'sad' | 'arched';
export type EyePreset = 'normal' | 'happyArc' | 'sparkle' | 'ninjaFocus' | 'winkLeft' | 'winkRight' | 'closed';
export type MouthPreset = 'smile' | 'grin' | 'oShape' | 'catMouth' | 'serious' | 'pout';
export type FaceSticker = 'none' | 'sweat' | 'sparkle' | 'vein';

export interface FaceState {
  browPreset: BrowPreset;
  /** Extra brow height (px, negative = up). */
  browY: number;
  /** Extra brow tilt (rad, + = inner ends down). */
  browTilt: number;
  eyePreset: EyePreset;
  /** 0 = eyes open, 1 = eyelids shut (natural blink is added by the face rig). */
  blinkProgress: number;
  /** Pupil offset (px) toward where the character looks. */
  lookOffset: Vec2;
  pupilScale: number;
  mouthPreset: MouthPreset;
  /** 0..1 open amount (talking / singing: driven by the TTS or music level). */
  mouthOpen: number;
  blushIntensity: number;
  faceSticker: FaceSticker;
}

// -----------------------------------------------------------------------------
// 3. Character blueprint (body proportions, base colors, hair, face style)
// -----------------------------------------------------------------------------

export interface CharacterProportions {
  /** Neck (top of the torso) to the waist pivot. */
  torsoHeight: number;
  /** Shoulder-to-shoulder silhouette half width at the chest, and at the waist. */
  chestHalfWidth: number;
  waistHalfWidth: number;
  headRadiusX: number;
  headRadiusY: number;
  /** Neck to head center (the head sits this far above the torso top). */
  neckToHeadCenter: number;
  shoulderHalfSpan: number;
  /** Shoulder joints sit this far below the neck. */
  shoulderDrop: number;
  /** Hip joints: ± half span and drop below the waist pivot. */
  hipHalfSpan: number;
  hipDrop: number;
  upperArmLength: number;
  forearmLength: number;
  thighLength: number;
  shinLength: number;
  armWidth: number;
  legWidth: number;
  /** Skirt: length below the waist and hem half width. */
  skirtLength: number;
  skirtHemHalfWidth: number;
}

export interface CharacterBasePalette {
  skin: string;
  outline: string;
  hairMain: string;
  hairHighlight: string;
  eye: string;
  mouth: string;
  blush: string;
  hairTie: string;
}

export type HairBackStyle = 'twinLobes' | 'longFlow';
export type HairBangStyle = 'sweptCurtain' | 'bluntChibi';
export type HairTailStyle = 'none' | 'highPonytail';
/** `lobe` = round tuft at the chain tip, `lock` = tapered ribbon along the chain. */
export type HairStrandKind = 'lobe' | 'lock';

export interface HairStrandConfig {
  kind: HairStrandKind;
  layer: 'back' | 'front';
  /** Root in head space (px from the head center). */
  anchorX: number;
  anchorY: number;
  segmentCount: number;
  segmentLength: number;
  /** Rest angle of the first segment in head space (0 = down); later segments rest straight after it. */
  restAngle: number;
  widthStart: number;
  widthEnd: number;
  lobeRadius: number;
}

export interface HairConfig {
  backStyle: HairBackStyle;
  bangStyle: HairBangStyle;
  tailStyle: HairTailStyle;
  strands: readonly HairStrandConfig[];
  /** Spring pulling each segment back to rest (1/s²), velocity damping (1/s), gravity (px/s²). */
  stiffness: number;
  damping: number;
  gravity: number;
  /** How much the bangs rotate with the hair swing (rad per rad). */
  bangSwayGain: number;
}

export type EyeShape = 'dot' | 'anime';
export type BlushStyle = 'oval' | 'lines';

export interface FaceStyle {
  eyeShape: EyeShape;
  eyeSpacing: number;
  eyeY: number;
  eyeRadius: number;
  browThickness: number;
  browY: number;
  mouthY: number;
  blushStyle: BlushStyle;
  blushOffsetX: number;
  blushY: number;
}

export interface CharacterBlueprint {
  id: CharacterId;
  /** Vietnamese name shown in the UI (from shared/i18n.ts). */
  displayName: string;
  proportions: CharacterProportions;
  basePalette: CharacterBasePalette;
  hairConfig: HairConfig;
  faceStyle: FaceStyle;
}

// -----------------------------------------------------------------------------
// 4. Outfit skin (palette + accessories pinned to bones)
// -----------------------------------------------------------------------------

/** Body clothing drawn by the skin renderer; accessories go in `boneAttachments`. */
export type OutfitStyle = 'barista' | 'aoDai' | 'ninjaGi';

export interface SkinPaletteOverrides {
  shirt?: string;
  sleeve?: string;
  collar?: string;
  apronFill?: string;
  apronTrim?: string;
  apronBow?: string;
  apronHasFurTrim?: boolean;
  skirt?: string;
  sock?: string;
  shoe?: string;
  /** Wrist cuff / glove band (null = bare hands). */
  glove?: string | null;
  badge?: string;
  trim?: string;
}

/** Base palette + skin overrides, resolved once per skin change. */
export interface ResolvedCharacterPalette extends CharacterBasePalette {
  shirt: string;
  sleeve: string;
  collar: string;
  apronFill: string;
  apronTrim: string;
  apronBow: string;
  apronHasFurTrim: boolean;
  skirt: string;
  sock: string;
  shoe: string;
  glove: string | null;
  badge: string;
  trim: string;
}

export interface HairAccessoryOverride {
  /** A hood / closed hat hides the top hair dome. */
  hideTopHair?: boolean;
  hideBangs?: boolean;
  tieColor?: string;
}

export type AttachmentLayer = 'behindCharacter' | 'bodyLayer' | 'frontOfCharacter';

/** Per-frame values an accessory can animate with. */
export interface AttachmentRenderState {
  elapsedSec: number;
  /** 0..1 music pulse while dancing, 0 otherwise. */
  beatPulse: number;
  /** Spring swing (rad) of loose accessories (pompom, scarf tails), driven by the head motion. */
  swingRad: number;
  isDancing: boolean;
  palette: Readonly<ResolvedCharacterPalette>;
}

export type AttachmentDrawFn = (
  ctx: CanvasRenderingContext2D,
  worldTransform: Readonly<WorldTransform>,
  state: Readonly<AttachmentRenderState>
) => void;

export interface BoneAttachment {
  bone: BoneName;
  layer: AttachmentLayer;
  offsetX: number;
  offsetY: number;
  pivotX: number;
  pivotY: number;
  scale: number;
  rotation: number;
  /** Vector drawing in the socket's local space (after offset / rotation / scale / pivot). */
  drawVector?: AttachmentDrawFn;
  /** PNG / WebP drawn centered on the pivot (cached by spriteCache). Used when `drawVector` is absent. */
  spriteUrl?: string;
  spriteWidth?: number;
  spriteHeight?: number;
}

export type AmbientParticleKind = 'snow' | 'petal' | 'leaf' | 'smoke';

export interface AmbientParticleConfig {
  kind: AmbientParticleKind;
  /** Particles alive at once (capped by CHARACTER_RIG.AMBIENT_PARTICLE_POOL). */
  count: number;
  colors: readonly string[];
  /** Spawn box around the character (px from the head center). */
  halfWidth: number;
  top: number;
  bottom: number;
  fallSpeed: number;
  swayAmplitude: number;
  sizeMin: number;
  sizeMax: number;
  alpha: number;
}

export interface SkinDefinition {
  id: SkinId;
  /** Vietnamese name shown in the UI (from shared/i18n.ts). */
  displayName: string;
  /** With the skin choice on `auto`, this skin is worn while the stage uses this theme. */
  linkedThemeId?: DrinkBarThemeId;
  outfitStyle: OutfitStyle;
  paletteOverrides?: SkinPaletteOverrides;
  hairAccessoryOverride?: HairAccessoryOverride;
  boneAttachments: readonly BoneAttachment[];
  ambientParticles?: AmbientParticleConfig;
}
