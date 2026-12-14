import type { SkinId } from '@shared/characterCatalog';
import type { DanceStyle, GiftTier, SfxKind } from '@shared/types';
import { degToRad } from '../../core/character/characterTuning';
import type { RigFrame } from '../../core/character/skeletonRig';
import type { FaceState, SkeletonPose } from '../../core/character/types';
import type { DanceMotion } from '../../engine/danceChoreography';

/**
 * Quy ước góc cho toàn bộ keyframe điệu nhảy (`-180` đến `180` độ, chuyển bằng `degToRad`):
 * - `0°`: buông xuôi / thẳng đứng
 * - `90°`: giang ngang (thuận chiều kim đồng hồ trên màn hình)
 * - `-90°`: giơ thẳng lên trên
 */
export { degToRad };

/**
 * `legacy`: the dance keeps its hand-tuned drawing (body + bezier arms in drawBartender).
 * `rigged`: the dance writes a SkeletonPose + FaceState and the character is drawn by the core rig and skin.
 */
export type DanceRenderMode = 'legacy' | 'rigged';

export type PlayDanceSfx = (kind: SfxKind, pitchScale?: number) => void;

/** Stage context handed to every dance hook (filled once per frame by the caller, never allocated). */
export interface DanceStageEnv {
  /** Body center x this frame (rest center + sway). */
  cx: number;
  /** Rest head-center y of the barista (no bounce). */
  restHeadY: number;
  tier: GiftTier;
  elapsedSec: number;
  /** Localized shout words of the cheer bubbles. */
  hayShout: string;
  aptShout: string;
}

/** Beat cursors kept between frames so one-shot cues fire once (primitive fields only). */
export interface DanceSfxState {
  lastNinjaPhase: number;
  hasPlayedChakraCharge: boolean;
  lastPhase3Beat: number;
  lastCupidReleaseBeat: number;
  lastShadesGlintCount: number;
  lastHorseSpinCount: number;
}

/** Where the routine is this frame, for SFX hooks (one reused object). */
export interface DanceSfxCue {
  dance: Readonly<DanceMotion>;
  /** Pose count inside the routine (0..). */
  count: number;
  /** Beat inside the count (0 / 1). */
  beatInCount: number;
  /** Count since the dance started (never wraps). */
  absCount: number;
  /** True on the first frame of a new beat. */
  isNewBeat: boolean;
  state: DanceSfxState;
}

/** Stage placement of a rigged dancer (rest neck point of the barista). */
export interface RiggedDanceEnv {
  restCenterX: number;
  restTorsoY: number;
  elapsedSec: number;
}

/** Hooks of a dance drawn by the skeleton rig. */
export interface RiggedDanceSpec {
  /** Writes this frame's skeleton pose (from the beat-level dance motion) and the target face. */
  applyPose(dance: Readonly<DanceMotion>, env: Readonly<RiggedDanceEnv>, pose: SkeletonPose, face: FaceState): void;
  /** Skin to wear right now instead of the chosen one (null = keep the chosen skin). */
  resolveSkinOverride?(dance: Readonly<DanceMotion>): SkinId | null;
  /** 0..1 opacity of the shadow clones (0 = none). */
  resolveCloneAlpha?(dance: Readonly<DanceMotion>): number;
  /** Stage x offsets of the clones (px), drawn in this order. */
  cloneOffsetsX?: readonly number[];
  /** Fill tint of the clones (source-atop over the rendered dancer). */
  cloneTint?: string;
  /** Hand props / face props drawn over the rendered dancer (stage space, rig solved for this frame). */
  drawProps?(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, rig: Readonly<RigFrame>): void;
  /** Clears per-dance rig state (called when the dance stops or another rigged dance takes over). */
  reset?(): void;
}

/**
 * One dance routine as a self-contained module: identity, how it renders, its stage FX layers and its SFX.
 * Choreography data (key poses, beat evaluators) stays in the engine's choreography files; the module is the
 * single place that wires a style to its FX / SFX / rig.
 */
export interface DanceModule {
  id: DanceStyle;
  /** Vietnamese display name (UI uses the i18n dance names; this is for tools and logs). */
  displayName: string;
  renderMode: DanceRenderMode;
  /** Stage light behind everything (replaces the default sweep beams). */
  drawStageBackdrop?(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, env: Readonly<DanceStageEnv>): void;
  /** Layer between the back aura and the body (e.g. leaves behind the dancer). */
  drawBehindBody?(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, env: Readonly<DanceStageEnv>): void;
  /** Front FX after arms (replaces the default floating music notes). */
  drawFrontEffects?(ctx: CanvasRenderingContext2D, dance: Readonly<DanceMotion>, env: Readonly<DanceStageEnv>): void;
  /** Called every frame while dancing (sub-beat cues check `cue.isNewBeat` themselves). */
  stepSfx?(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void;
  rig?: RiggedDanceSpec;
}
