import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Chặt Thịt: chopping thuds, a wobble, a swish, a hop and a confetti finish. */
function stepChoppingSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const { count, beatInCount } = cue;
  if (count <= 3) {
    play('dance_chop_thud', beatInCount === 0 ? 0.96 : 1.1);
    return;
  }
  if (count === 4 && beatInCount === 0) {
    play('dance_wobble_shake', 1);
    return;
  }
  if (count === 5 && beatInCount === 0) {
    play('dance_swish', 1);
    return;
  }
  if (count === 6 && beatInCount === 0) {
    play('dance_boing_hop', 1);
    return;
  }
  if (count === 7 && beatInCount === 0) {
    play('dance_confetti_pop', 1.05);
  }
}

export const choppingDance: DanceModule = {
  id: 'chat_thit',
  displayName: danceDisplayNameVi('chat_thit'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  stepSfx: stepChoppingSfx,
};
