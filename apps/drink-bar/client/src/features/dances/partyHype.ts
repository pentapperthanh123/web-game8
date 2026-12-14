import { drawPartyHypeSpotlights } from '../../engine/drawDanceEffects';
import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Quẩy Nhiệt: confetti on the bar, punch / hop in between. */
function stepPartyHypeSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const beatIndex = cue.dance.beatIndex;
  if (beatIndex % 4 === 0) {
    play('dance_confetti_pop', 1.04);
    return;
  }
  const isEven = beatIndex % 2 === 0;
  play(isEven ? 'dance_punch_whoosh' : 'dance_boing_hop', isEven ? 1 : 1.12);
}

export const partyHypeDance: DanceModule = {
  id: 'party_hype',
  displayName: danceDisplayNameVi('party_hype'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  drawStageBackdrop(ctx, dance, env) {
    drawPartyHypeSpotlights(ctx, dance.blend, env.elapsedSec, dance.beatPulse);
  },
  stepSfx: stepPartyHypeSfx,
};
