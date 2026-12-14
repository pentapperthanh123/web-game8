import { DANCE_BEATS_PER_COUNT, DANCE_CUES, isBeatInRanges } from '@shared/danceCatalog';
import { drawHeyHeyEffects } from '../../engine/drawDanceEffects';
import { danceDisplayNameVi } from './danceModuleUtils';
import { createRiggedDanceSpec } from './riggedDancePose';
import type { DanceModule, DanceSfxCue, PlayDanceSfx } from './types';

/** Cổ Động Vui ("Hey Hey Hey" cheer): fist pumps, spins, head / back shakes, jazz hands, shouts. */
function stepCheerSfx(cue: Readonly<DanceSfxCue>, play: PlayDanceSfx): void {
  if (!cue.isNewBeat) return;
  const Q = DANCE_CUES.HAY;
  const { count, beatInCount } = cue;
  const routineBeat = count * DANCE_BEATS_PER_COUNT + beatInCount;
  if (isBeatInRanges(Q.PUMP_BEATS, routineBeat) || isBeatInRanges(Q.HEY_FIST_BEATS, routineBeat)) {
    // Each fist pump, pitched by side
    play('dance_punch_whoosh', routineBeat % 2 === 0 ? 1.14 : 1);
    return;
  }
  if ((Q.SPIN_START_BEATS as readonly number[]).includes(routineBeat)) {
    play('dance_spin_magic', 1.08);
    return;
  }
  if (isBeatInRanges(Q.HEAD_SHAKE_BEATS, routineBeat) || isBeatInRanges(Q.BACK_SHAKE_BEATS, routineBeat)) {
    play('dance_wobble_shake', routineBeat % 2 === 0 ? 1.08 : 0.96);
    return;
  }
  if (isBeatInRanges(Q.JAZZ_BEATS, routineBeat)) {
    play('dance_sparkle', beatInCount === 0 ? 1 : 1.15);
    return;
  }
  if (routineBeat === Q.POINT_BEAT) {
    play('dance_boing_hop', 1.1);
    return;
  }
  if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
    play('dance_confetti_pop', routineBeat === Q.FINALE_BEAT ? 1.12 : 1);
  }
}

export const cheerGrooveDance: DanceModule = {
  id: 'hay_hay',
  displayName: danceDisplayNameVi('hay_hay'),
  renderMode: 'rigged',
  rig: createRiggedDanceSpec({ legMode: 'beat' }),
  drawFrontEffects(ctx, dance, env) {
    drawHeyHeyEffects(ctx, dance, env.cx, env.restHeadY + dance.bounceY, env.hayShout);
  },
  stepSfx: stepCheerSfx,
};
