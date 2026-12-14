import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Tình Tang: sparkles, hops, a swish, heart pops and a wiggle. */
function stepTinhTangSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const { count, beatInCount } = cue;
  if ((count === 0 || count === 1) && beatInCount === 0) {
    play('dance_sparkle', count === 0 ? 1 : 1.12);
    return;
  }
  if (count === 2 || count === 3) {
    play('dance_boing_hop', beatInCount === 0 ? 1.02 : 1.16);
    return;
  }
  if (count === 4 && beatInCount === 0) {
    play('dance_swish', 1.05);
    return;
  }
  if (count === 5 && beatInCount === 0) {
    play('dance_heart_pop', 1.05);
    return;
  }
  if (count === 6 && beatInCount === 0) {
    play('dance_wobble_shake', 1.06);
    return;
  }
  if (count === 7 && beatInCount === 0) {
    play('dance_heart_pop', 1.2);
  }
}

export const tinhTangDance: DanceModule = {
  id: 'tinh_tang',
  displayName: danceDisplayNameVi('tinh_tang'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  stepSfx: stepTinhTangSfx,
};
