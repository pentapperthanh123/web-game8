import { LANG_LA_DANCE } from '@shared/config';
import { DANCE_BEATS_PER_COUNT, DANCE_CUES } from '@shared/danceCatalog';
import type { FaceState, HandSprite } from '../../core/character/types';
import type { DanceHandShape, DanceMotion } from '../../engine/danceChoreography';
import { danceDisplayNameVi, includesCount } from './danceModuleUtils';
import {
  drawNinjaFrontEffects,
  drawNinjaLeafStorm,
  drawNinjaStageLight,
  NINJA_FX_BODY_DY,
} from './ninjaIllusionEffects';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/**
 * "Ảo thuật Ninja" (style `lang_la`, formerly "Vũ Điệu Làng Lá"), drawn by the skeleton rig:
 * - hands follow the beat choreography through two-bone IK (hand seals `handSealCross` / `handSealPoint`),
 *   with a short "snapBeat" overshoot along the swing on every big snap;
 * - knees dip and the hips squash on the bass beat;
 * - a bright, confident smile throughout, eyes closed in calm concentration on the seals;
 * - the smoke poof keeps the barista's own outfit (no costume swap), then two shadow clones fade in beside her.
 */
const NINJA_RIG = {
  /** Clones fade in over this long once the poof has grown. */
  CLONE_FADE_IN_SEC: 0.2,
  /** Seal hands higher than this (px above the shoulder line) read as the cross seal in front of the face. */
  SEAL_FACE_ABOVE_SHOULDER_PX: 4,
} as const;

const CLONE_OFFSETS_X: readonly number[] = buildCloneOffsets();

function buildCloneOffsets(): number[] {
  const out: number[] = [];
  for (let i = 0; i < LANG_LA_DANCE.CLONE_COUNT; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const ring = Math.floor(i / 2) + 1;
    out.push(side * ring * LANG_LA_DANCE.CLONE_OFFSET_X);
  }
  return out;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

// ----------------------------------------------------------------------------------------------------------------
// SFX: smoke poof, chakra charge, X-cross clap, shuriken point, thrust / palm whooshes, salute and finale sparkles
// ----------------------------------------------------------------------------------------------------------------

function stepNinjaSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  const Q = DANCE_CUES.LANGLA;
  const { dance, state } = cue;
  if (dance.ninjaPhase === 3 && state.lastNinjaPhase !== 3) {
    play('smoke_poof', 1);
    state.lastPhase3Beat = dance.beatIndex;
  }
  state.lastNinjaPhase = dance.ninjaPhase;

  if (dance.ninjaCloneSeal > 0 && !state.hasPlayedChakraCharge) {
    state.hasPlayedChakraCharge = true;
    play('dance_chakra_charge', 1);
  } else if (dance.ninjaCloneSeal === 0 && dance.poseCount < Q.PRAYER_SEAL_COUNT) {
    state.hasPlayedChakraCharge = false;
  }

  if (!cue.isNewBeat) return;
  const count = dance.poseCount;
  const beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;

  // Signature hits first (one sound per beat), then a soft whoosh on the other big snaps (smoke puff beats)
  if (count === Q.X_CROSS_COUNT && beatInCount === Q.X_CROSS_BEAT) {
    play('dance_clap', 1.04);
    return;
  }
  if (beatInCount === 0) {
    if (count === Q.POINT_COUNT) {
      play('dance_shuriken', 1.08);
      return;
    }
    if (count === Q.THRUST_COUNT) {
      play('dance_punch_whoosh', 1.06);
      return;
    }
    if (includesCount(Q.PALM_STRIKE_COUNTS, count)) {
      play('dance_punch_whoosh', 0.94);
      return;
    }
    if (count === Q.SALUTE_COUNT) {
      play('dance_sparkle', 1.05);
      return;
    }
  }
  if (count === Q.FINALE_COUNT && beatInCount === 1) {
    play('dance_sparkle', 1.16);
    return;
  }
  if (dance.ninjaSmokeCue) play('dance_swish', 1);
}

// ----------------------------------------------------------------------------------------------------------------
// Rig pose: shared dance pose (riggedDancePose) + ninja hand seals, snapBeat and the focus gaze
// ----------------------------------------------------------------------------------------------------------------

function resolveNinjaHandSprite(shape: DanceHandShape, handY: number, shoulderY: number): HandSprite {
  switch (shape) {
    case 'clone_seal':
      return handY < shoulderY - NINJA_RIG.SEAL_FACE_ABOVE_SHOULDER_PX ? 'handSealCross' : 'handSealPoint';
    case 'point':
    case 'thumb':
    case 'v_sign':
      return 'handSealPoint';
    case 'fist':
    case 'round':
      return 'fist';
    case 'finger_heart':
      return 'fingerHeart';
    case 'blade':
      return 'blade';
    default:
      return 'open';
  }
}

function isNinjaRunning(dance: Readonly<DanceMotion>): boolean {
  return dance.ninjaPhase === 2 && dance.ninjaCloneSeal === 0;
}

/** Hand seals and the chakra charge: eyes closed in calm concentration with a little smile (never a scowl). */
function tweakNinjaFace(dance: Readonly<DanceMotion>, face: FaceState): void {
  if (dance.ninjaCloneSeal > 0 || isNinjaRunning(dance) || dance.leftHandShape === 'clone_seal') {
    face.eyePreset = 'closed';
    face.browPreset = 'happy';
    if (face.mouthOpen < 0.06) face.mouthPreset = 'smile';
    face.faceSticker = 'none';
  }
}

const ninjaPose = createRiggedDanceSpec({
  legMode: 'beat',
  resolveHandSprite: resolveNinjaHandSprite,
  resolveSnap: (dance) => dance.ninjaSnap,
  isTrailingArms: isNinjaRunning,
  tweakFace: tweakNinjaFace,
});

function resolveNinjaCloneAlpha(dance: Readonly<DanceMotion>): number {
  if (!(dance.ninjaPhase === 3 && dance.ninjaPoof >= 1)) return 0;
  const L = LANG_LA_DANCE;
  const fadeIn = clamp01((dance.ninjaPhase3Sec - L.POOF_SEC) / NINJA_RIG.CLONE_FADE_IN_SEC);
  return L.CLONE_ALPHA * fadeIn * dance.blend;
}

export const ninjaIllusionDance: DanceModule = {
  id: 'lang_la',
  displayName: danceDisplayNameVi('lang_la'),
  renderMode: 'rigged',
  drawStageBackdrop(ctx, dance, env) {
    drawNinjaStageLight(ctx, env.cx, env.restHeadY, dance.blend);
  },
  drawBehindBody(ctx, dance, env) {
    drawNinjaLeafStorm(ctx, dance, env.elapsedSec, env.cx, env.restHeadY + NINJA_FX_BODY_DY + dance.bounceY, 'back');
  },
  drawFrontEffects(ctx, dance, env) {
    drawNinjaFrontEffects(ctx, dance, env.elapsedSec, env.cx, env.restHeadY + NINJA_FX_BODY_DY + dance.bounceY);
  },
  stepSfx: stepNinjaSfx,
  rig: {
    applyPose: ninjaPose.applyPose,
    resolveCloneAlpha: resolveNinjaCloneAlpha,
    cloneOffsetsX: CLONE_OFFSETS_X,
    cloneTint: LANG_LA_DANCE.CLONE_TINT,
    reset: ninjaPose.reset,
  },
};
