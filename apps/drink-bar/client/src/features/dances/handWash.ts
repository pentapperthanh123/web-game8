import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Rửa Tay: bubbly rubbing, a shake-off, a wiggle and a confetti finish. */
function stepHandWashSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const { count, beatInCount } = cue;
  if (count <= 4) {
    play('dance_bubble_rub', beatInCount === 0 ? 0.96 : 1.14);
    return;
  }
  if (count === 5 && beatInCount === 0) {
    play('dance_swish', 1.1);
    return;
  }
  if (count === 6 && beatInCount === 0) {
    play('dance_wobble_shake', 1.12);
    return;
  }
  if (count === 7 && beatInCount === 0) {
    play('dance_confetti_pop', 1.08);
  }
}

export const handWashDance: DanceModule = {
  id: 'rua_tay',
  displayName: danceDisplayNameVi('rua_tay'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  stepSfx: stepHandWashSfx,
};
