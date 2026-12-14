import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Mèo Meo: meows, paw hearts, hops, a wiggle and a sparkle finish. */
function stepKittyMeowSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const { count, beatInCount } = cue;
  if ((count === 0 || count === 1) && beatInCount === 0) {
    play('dance_meow', count === 0 ? 1 : 1.12);
    return;
  }
  if (count === 2 || count === 3) {
    play('dance_heart_pop', beatInCount === 0 ? 1.05 : 1.18);
    return;
  }
  if (count === 4 || count === 5) {
    play('dance_boing_hop', beatInCount === 0 ? 1.05 : 1.2);
    return;
  }
  if (count === 6 && beatInCount === 0) {
    play('dance_wobble_shake', 1.08);
    return;
  }
  if (count === 7 && beatInCount === 0) {
    play('dance_sparkle', 1.15);
  }
}

export const kittyMeowDance: DanceModule = {
  id: 'meo_meo',
  displayName: danceDisplayNameVi('meo_meo'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  stepSfx: stepKittyMeowSfx,
};
