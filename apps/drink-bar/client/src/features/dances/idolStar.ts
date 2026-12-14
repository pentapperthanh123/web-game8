import { DANCE_CUES } from '@shared/danceCatalog';
import { drawIdolEffects, drawIdolHaloRing, drawIdolStageSpotlights } from '../../engine/drawDanceEffects';
import { danceDisplayNameVi, includesCount } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Halo ring height above the head center, and how much of the bounce it follows. */
const HALO_HEAD_DY = 20;
const HALO_BOUNCE_SHARE = 0.4;
/** Count of the mid-routine sparkle accent. */
const IDOL_SPARKLE_COUNT = 9;

/** Ngôi Sao Sân Khấu (YOASOBI "Idol"): star wink V-sign, point, cheeks, wotagei, spin, heart crown. */
function stepIdolSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const Q = DANCE_CUES.IDOL;
  const { count, beatInCount } = cue;
  if (includesCount(Q.V_WINK_COUNTS, count) && beatInCount === 0) {
    play('dance_shutter', count === 0 ? 1 : 1.08);
    return;
  }
  if (includesCount(Q.POINT_COUNTS, count)) {
    play('dance_heart_pop', beatInCount === 0 ? 1.08 : 1.22);
    return;
  }
  if (includesCount(Q.CHEEK_COUNTS, count)) {
    play('dance_boing_hop', beatInCount === 0 ? 1.15 : 1.26);
    return;
  }
  if (includesCount(Q.HOP_COUNTS, count)) {
    play('dance_boing_hop', beatInCount === 0 ? 1.05 : 1.18);
    return;
  }
  if (count === Q.CAT_PAW_COUNT) {
    play('dance_meow', beatInCount === 0 ? 1.1 : 1.24);
    return;
  }
  if (count === Q.SHY_COUNT && beatInCount === 1) {
    play('dance_sparkle', 1.3);
    return;
  }
  if (includesCount(Q.HEART_FLICK_COUNTS, count)) {
    play('dance_heart_pop', beatInCount === 0 ? 1.12 : 1.28);
    return;
  }
  if (includesCount(Q.KISS_COUNTS, count) && beatInCount === 0) {
    play('dance_heart_pop', count === Q.KISS_COUNTS[Q.KISS_COUNTS.length - 1] ? 1.12 : 0.96);
    return;
  }
  if (includesCount(Q.WOTA_COUNTS, count)) {
    play('dance_swish', beatInCount === 0 ? 0.96 : 1.16);
    return;
  }
  if (includesCount(Q.SPIN_COUNTS, count) && beatInCount === 0) {
    play('dance_spin_magic', 1);
    return;
  }
  if (count === IDOL_SPARKLE_COUNT && beatInCount === 0) {
    play('dance_sparkle', 1.18);
    return;
  }
  if (includesCount(Q.FINALE_COUNTS, count) && beatInCount === 0) {
    play('dance_confetti_pop', 1.08);
  }
}

export const idolStarDance: DanceModule = {
  id: 'super_spin',
  displayName: danceDisplayNameVi('super_spin'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'hop' }),
  drawStageBackdrop(ctx, dance, env) {
    drawIdolStageSpotlights(ctx, dance.blend, env.elapsedSec, dance.beatPulse);
    drawIdolHaloRing(
      ctx,
      env.cx,
      env.restHeadY + HALO_HEAD_DY + dance.bounceY * HALO_BOUNCE_SHARE,
      env.elapsedSec,
      dance.blend
    );
  },
  drawFrontEffects(ctx, dance, env) {
    drawIdolEffects(ctx, dance, env.cx, env.restHeadY + dance.bounceY);
  },
  stepSfx: stepIdolSfx,
};
