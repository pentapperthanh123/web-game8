import { DANCE_BEATS_PER_COUNT, DANCE_CUES, isBeatInRanges } from '@shared/danceCatalog';
import type { HandSprite } from '../../core/character/types';
import type { DanceHandShape } from '../../engine/danceChoreography';
import { drawAptEffects, drawPartyHypeSpotlights } from '../../engine/drawDanceEffects';
import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** One slap per new floor of the fist tower, pitched up floor by floor. */
const APT_FLOOR_PITCH_SCALES: readonly number[] = [0.92, 1.04, 1.18, 1.34];

/** Tháp Tay Funky ("APT." hand-stack dance). */
function stepAptSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const Q = DANCE_CUES.APT;
  const { count, beatInCount } = cue;
  const routineBeat = count * DANCE_BEATS_PER_COUNT + beatInCount;
  if (isBeatInRanges(Q.STACK_BEATS, routineBeat)) {
    play('dance_stack_slap', APT_FLOOR_PITCH_SCALES[routineBeat % APT_FLOOR_PITCH_SCALES.length]);
    return;
  }
  if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
    play('dance_confetti_pop', 1.05);
    return;
  }
  if (isBeatInRanges(Q.KISS_BEATS, routineBeat)) {
    play('dance_heart_pop', routineBeat === Q.FINALE_BEAT ? 1 : 1.15);
    return;
  }
  if (routineBeat === Q.FOLD_BEATS[0][0]) {
    play('dance_glint_shine', 0.9);
    return;
  }
  if (isBeatInRanges(Q.WHIP_BEATS, routineBeat) && beatInCount === 1) {
    play('dance_swish', routineBeat % 4 === 1 ? 1.12 : 1);
    return;
  }
  if (routineBeat === Q.CHEEK_BEATS[0][0] || routineBeat === Q.POINT_BEATS[0][0]) {
    play('dance_sparkle', 1.15);
    return;
  }
  if (routineBeat === Q.SHRUG_BEATS[0][0]) {
    play('dance_wobble_shake', 1);
  }
}

function resolveAptHandSprite(shape: DanceHandShape): HandSprite {
  switch (shape) {
    case 'palm':
    case 'blade':
      return 'flatPalmDown';
    case 'fist':
      return 'fist';
    case 'point':
      return 'handSealPoint';
    case 'finger_heart':
      return 'fingerHeart';
    default:
      return 'open';
  }
}

export const aptDance: DanceModule = {
  id: 'apt',
  displayName: danceDisplayNameVi('apt'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'beat', resolveHandSprite: resolveAptHandSprite }),
  drawStageBackdrop(ctx, dance, env) {
    drawPartyHypeSpotlights(ctx, dance.blend, env.elapsedSec, dance.beatPulse);
  },
  drawFrontEffects(ctx, dance, env) {
    drawAptEffects(ctx, dance, env.cx, env.restHeadY + dance.bounceY, env.aptShout);
  },
  stepSfx: stepAptSfx,
};
