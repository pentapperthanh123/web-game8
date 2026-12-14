import { DANCE_CUES } from '@shared/danceCatalog';
import { getCupidAim } from '../../engine/cupidTargets';
import type { DanceMotion } from '../../engine/danceChoreography';
import { drawCupidEffects } from '../../engine/drawDanceEffects';
import { danceDisplayNameVi, includesCount } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Bắn Tim ("Cupid" challenge): big heart, break it, self hug, bow & arrow, finger hearts. */
function stepCupidSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  const Q = DANCE_CUES.CUPID;
  const { dance, count, beatInCount, state } = cue;
  // Arrow release lands mid-count
  if (count === Q.RELEASE_COUNT && dance.countFrac >= Q.RELEASE_AT && state.lastCupidReleaseBeat !== cue.absCount) {
    state.lastCupidReleaseBeat = cue.absCount;
    play('dance_bow_shoot', 1);
  }
  if (!cue.isNewBeat) return;
  if (includesCount(Q.HEART_COUNTS, count) && beatInCount === 0) {
    play('dance_sparkle', count === 0 ? 1 : 1.12);
    return;
  }
  if (count === Q.BREAK_COUNT && beatInCount === 0) {
    play('dance_heart_crack', 1);
    return;
  }
  if (count === Q.HUG_COUNT && beatInCount === 0) {
    play('dance_heart_pop', 0.88);
    return;
  }
  if (count === Q.DRAW_COUNT && beatInCount === 0) {
    play('dance_bow_draw', 1);
    return;
  }
  if (includesCount(Q.FINGER_HEART_COUNTS, count)) {
    play('dance_heart_pop', beatInCount === 0 ? 1.02 : 1.18);
    if (count === Q.CAMERA_HEART_COUNT && beatInCount === 0) {
      play('dance_sparkle', 1.2);
    }
  }
}

/**
 * Draw count and the release count up to the shot: string arm = the right one (the left one when the shot is
 * mirrored toward a right target). After the release the arm opens.
 */
function resolveCupidDrawArm(dance: Readonly<DanceMotion>): -1 | 0 | 1 {
  const Q = DANCE_CUES.CUPID;
  const isDrawn =
    dance.poseCount === Q.DRAW_COUNT || (dance.poseCount === Q.RELEASE_COUNT && dance.countFrac < Q.RELEASE_AT);
  if (!isDrawn) return 0;
  return getCupidAim().aimSign > 0 ? -1 : 1;
}

export const cupidHeartDance: DanceModule = {
  id: 'heart_sway',
  displayName: danceDisplayNameVi('heart_sway'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop', resolveArcherDrawArm: resolveCupidDrawArm }),
  drawFrontEffects(ctx, dance, env) {
    drawCupidEffects(ctx, dance, env.cx, env.restHeadY + dance.bounceY);
  },
  stepSfx: stepCupidSfx,
};
