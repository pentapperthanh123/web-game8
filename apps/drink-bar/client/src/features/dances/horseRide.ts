import { DANCE_BEATS_PER_COUNT, DANCE_CUES, isBeatInRanges } from '@shared/danceCatalog';
import { drawHorseRideEffects, drawPartyHypeSpotlights } from '../../engine/drawDanceEffects';
import { danceDisplayNameVi, includesCount } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Share of the shades count at which the sunglasses glint. */
const SHADES_GLINT_AT = 0.35;

/** Vũ Điệu Cao Bồi: hoof clops on the trot, lasso swish / crack, "Hey!", kicks and the final pose. */
function stepHorseRideSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  const Q = DANCE_CUES.HORSE;
  const { dance, count, beatInCount, state, absCount } = cue;
  // Sub-beat cues: sunglasses glint, then the spin (one per routine pass)
  if (
    includesCount(Q.SHADES_COUNTS, count) &&
    dance.countFrac >= SHADES_GLINT_AT &&
    state.lastShadesGlintCount !== absCount
  ) {
    state.lastShadesGlintCount = absCount;
    play('dance_glint_shine', 1.05);
  } else if (count === Q.SPIN_COUNT && dance.countFrac >= Q.SPIN_AT && state.lastHorseSpinCount !== absCount) {
    state.lastHorseSpinCount = absCount;
    play('dance_spin_magic', 1.06);
  }

  if (!cue.isNewBeat) return;
  const routineBeat = count * DANCE_BEATS_PER_COUNT + beatInCount;
  if (isBeatInRanges(Q.GALLOP_BEATS, routineBeat)) {
    play('dance_hoof_clop', beatInCount === 0 ? 0.98 : 1.08);
    return;
  }
  if (isBeatInRanges(Q.LASSO_BEATS, routineBeat)) {
    play(beatInCount === 0 ? 'dance_swish' : 'dance_whip_crack', beatInCount === 0 ? 1.08 : 1);
    return;
  }
  if (includesCount(Q.HEY_COUNTS, count) && beatInCount === 0) {
    play('dance_confetti_pop', 1);
    return;
  }
  if (isBeatInRanges(Q.RIDE_BEATS, routineBeat) && beatInCount === 0) {
    play('dance_hoof_clop', 0.9);
    return;
  }
  if (includesCount(Q.KICK_COUNTS, count) && beatInCount === 1) {
    play('dance_swish', 1.15);
    return;
  }
  if (count === Q.FINALE_COUNT) {
    play(beatInCount === 0 ? 'dance_swish' : 'dance_confetti_pop', beatInCount === 0 ? 0.92 : 1.08);
  }
}

export const horseRideDance: DanceModule = {
  id: 'cuoi_ngua',
  displayName: danceDisplayNameVi('cuoi_ngua'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'beat' }),
  drawStageBackdrop(ctx, dance, env) {
    drawPartyHypeSpotlights(ctx, dance.blend, env.elapsedSec, dance.beatPulse);
  },
  drawFrontEffects(ctx, dance, env) {
    drawHorseRideEffects(ctx, dance, env.cx, env.restHeadY + dance.bounceY, env.hayShout);
  },
  stepSfx: stepHorseRideSfx,
};
