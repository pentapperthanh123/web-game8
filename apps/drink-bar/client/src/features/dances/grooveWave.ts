import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Sóng Tay: a swish / sparkle on every other beat. */
function stepGrooveWaveSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const beatIndex = cue.dance.beatIndex;
  if (beatIndex % 2 !== 0) return;
  play(beatIndex % 4 === 0 ? 'dance_swish' : 'dance_sparkle', 1);
}

export const grooveWaveDance: DanceModule = {
  id: 'groove_wave',
  displayName: danceDisplayNameVi('groove_wave'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  stepSfx: stepGrooveWaveSfx,
};
