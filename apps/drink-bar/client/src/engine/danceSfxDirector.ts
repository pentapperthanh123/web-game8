import { DANCE_BEATS_PER_COUNT, DANCE_CATALOG_MAP, DANCE_CUES, isBeatInRanges } from '@shared/danceCatalog';
import type { DanceSfxKind, SfxKind } from '@shared/types';
import type { DanceMotion } from './danceChoreography';

type PlaySfxFn = (kind: SfxKind, pitchScale?: number) => void;

const APT_FLOOR_PITCH_SCALES: readonly number[] = [0.92, 1.04, 1.18, 1.34];
const SHADES_GLINT_AT = 0.35;
const CROWD_CADENCE = {
  MIN_ROUTINE_COUNTS: 4,
  OPEN_CHEER_COUNT: 3,
  LONG_CHORUS_START: 8,
  LONG_CHORUS_END: 24,
  LONG_DANCE_MIN_COUNTS: 30,
  MID_DANCE_MIN_COUNTS: 20,
} as const;

function includesCount(list: readonly number[], count: number): boolean {
  return list.includes(count);
}

/**
 * Triggers beat- and pose-synced chibi SFX for every dance routine (active and parked).
 * Keeps only primitive cursor fields so stepping at 30 FPS produces zero per-frame allocations.
 */
export class DanceSfxDirector {
  private lastBeatIndex = -1;
  private lastNinjaPhase = 0;
  private hasPlayedChakraCharge = false;
  private lastCupidReleaseBeat = -1;
  private lastShadesGlintCount = -1;
  private lastHorseSpinCount = -1;
  private lastPhase3Beat = -1;

  public reset(): void {
    this.lastBeatIndex = -1;
    this.lastNinjaPhase = 0;
    this.hasPlayedChakraCharge = false;
    this.lastCupidReleaseBeat = -1;
    this.lastShadesGlintCount = -1;
    this.lastHorseSpinCount = -1;
    this.lastPhase3Beat = -1;
  }

  public step(dance: Readonly<DanceMotion>, playSfx: PlaySfxFn): void {
    if (!dance.isDancing) {
      this.reset();
      return;
    }

    const isNewBeat = dance.beatIndex !== this.lastBeatIndex;
    if (isNewBeat) {
      this.lastBeatIndex = dance.beatIndex;
      this.stepCrowdAtmosphere(dance, playSfx);
    }

    if (dance.style === 'lang_la') {
      this.stepLangLa(dance, isNewBeat, playSfx);
      return;
    }

    const count = dance.poseCount;
    const beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;

    // Sub-beat precision cues (arrow release, glasses glint, X-cross flash)
    this.stepMidCountCues(dance, count, playSfx);

    if (!isNewBeat) return;

    switch (dance.style) {
      case 'heart_sway':
        this.onCupidBeat(count, beatInCount, playSfx);
        break;
      case 'hay_hay':
        this.onHayHayBeat(count, beatInCount, playSfx);
        break;
      case 'super_spin':
        this.onIdolBeat(count, beatInCount, playSfx);
        break;
      case 'cuoi_ngua':
        this.onHorseRideBeat(count, beatInCount, playSfx);
        break;
      case 'apt':
        this.onAptBeat(count, beatInCount, playSfx);
        break;
      case 'meo_meo':
        this.onMeoMeoBeat(count, beatInCount, playSfx);
        break;
      case 'rua_tay':
        this.onRuaTayBeat(count, beatInCount, playSfx);
        break;
      case 'chat_thit':
        this.onChatThitBeat(count, beatInCount, playSfx);
        break;
      case 'tinh_tang':
        this.onTinhTangBeat(count, beatInCount, playSfx);
        break;
      case 'groove_wave':
        this.onGrooveWaveBeat(dance.beatIndex, playSfx);
        break;
      case 'party_hype':
        this.onPartyHypeBeat(dance.beatIndex, playSfx);
        break;
      default:
        break;
    }
  }

  private stepCrowdAtmosphere(dance: Readonly<DanceMotion>, playSfx: PlaySfxFn): void {
    if (dance.beatIndex % DANCE_BEATS_PER_COUNT !== 0) return;

    const entry = DANCE_CATALOG_MAP[dance.style];
    const routineCounts = Math.max(
      CROWD_CADENCE.MIN_ROUTINE_COUNTS,
      Math.round(entry.routineBeats / DANCE_BEATS_PER_COUNT)
    );
    const absCount = Math.floor(dance.beatIndex / DANCE_BEATS_PER_COUNT);
    const cycleCount = absCount % routineCounts;
    const midCount = Math.floor(routineCounts * 0.5);
    const lateCheerCount = Math.floor(routineCounts * 0.7);

    if (cycleCount === routineCounts - 1) {
      playSfx('dance_party_horn', 1.04);
      return;
    }

    const isChorusApplause =
      cycleCount === midCount ||
      (routineCounts >= CROWD_CADENCE.LONG_DANCE_MIN_COUNTS &&
        (cycleCount === CROWD_CADENCE.LONG_CHORUS_START || cycleCount === CROWD_CADENCE.LONG_CHORUS_END));
    if (isChorusApplause) {
      playSfx('dance_crowd_applause', 1.02);
      return;
    }

    const isHypeCheer =
      cycleCount === CROWD_CADENCE.OPEN_CHEER_COUNT ||
      (routineCounts >= CROWD_CADENCE.MID_DANCE_MIN_COUNTS && cycleCount === lateCheerCount);
    if (isHypeCheer) {
      playSfx('dance_crowd_cheer', 1.02);
    }
  }

  private stepMidCountCues(dance: Readonly<DanceMotion>, count: number, playSfx: PlaySfxFn): void {
    const absCount = Math.floor(dance.beatIndex / DANCE_BEATS_PER_COUNT);

    if (
      dance.style === 'heart_sway' &&
      count === DANCE_CUES.CUPID.RELEASE_COUNT &&
      dance.countFrac >= DANCE_CUES.CUPID.RELEASE_AT &&
      this.lastCupidReleaseBeat !== absCount
    ) {
      this.lastCupidReleaseBeat = absCount;
      playSfx('dance_bow_shoot', 1);
      return;
    }

    if (
      dance.style === 'cuoi_ngua' &&
      includesCount(DANCE_CUES.HORSE.SHADES_COUNTS, count) &&
      dance.countFrac >= SHADES_GLINT_AT &&
      this.lastShadesGlintCount !== absCount
    ) {
      this.lastShadesGlintCount = absCount;
      playSfx('dance_glint_shine', 1.05);
      return;
    }

    if (
      dance.style === 'cuoi_ngua' &&
      count === DANCE_CUES.HORSE.SPIN_COUNT &&
      dance.countFrac >= DANCE_CUES.HORSE.SPIN_AT &&
      this.lastHorseSpinCount !== absCount
    ) {
      this.lastHorseSpinCount = absCount;
      playSfx('dance_spin_magic', 1.06);
    }
  }

  private stepLangLa(dance: Readonly<DanceMotion>, isNewBeat: boolean, playSfx: PlaySfxFn): void {
    const Q = DANCE_CUES.LANGLA;
    if (dance.ninjaPhase === 3 && this.lastNinjaPhase !== 3) {
      playSfx('smoke_poof', 1);
      this.lastPhase3Beat = dance.beatIndex;
    }
    this.lastNinjaPhase = dance.ninjaPhase;

    if (dance.ninjaCloneSeal > 0 && !this.hasPlayedChakraCharge) {
      this.hasPlayedChakraCharge = true;
      playSfx('dance_chakra_charge', 1);
    } else if (dance.ninjaCloneSeal === 0 && dance.poseCount < Q.PRAYER_SEAL_COUNT) {
      this.hasPlayedChakraCharge = false;
    }

    if (!isNewBeat) return;
    const count = dance.poseCount;
    const beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;

    // Signature hits first (one sound per beat), then a soft whoosh on the other big snaps (smoke puff beats)
    if (count === Q.X_CROSS_COUNT && beatInCount === Q.X_CROSS_BEAT) {
      playSfx('dance_clap', 1.04);
      return;
    }
    if (beatInCount === 0) {
      if (count === Q.POINT_COUNT) {
        playSfx('dance_shuriken', 1.08);
        return;
      }
      if (count === Q.THRUST_COUNT) {
        playSfx('dance_punch_whoosh', 1.06);
        return;
      }
      if (includesCount(Q.PALM_STRIKE_COUNTS, count)) {
        playSfx('dance_punch_whoosh', 0.94);
        return;
      }
      if (count === Q.SALUTE_COUNT) {
        playSfx('dance_sparkle', 1.05);
        return;
      }
    }
    if (count === Q.FINALE_COUNT && beatInCount === 1) {
      playSfx('dance_sparkle', 1.16);
      return;
    }
    if (dance.ninjaSmokeCue) playSfx('dance_swish', 1);
  }

  private onCupidBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    const Q = DANCE_CUES.CUPID;
    if (includesCount(Q.HEART_COUNTS, count) && beatInCount === 0) {
      playSfx('dance_sparkle', count === 0 ? 1 : 1.12);
      return;
    }
    if (count === Q.BREAK_COUNT && beatInCount === 0) {
      playSfx('dance_heart_crack', 1);
      return;
    }
    if (count === Q.HUG_COUNT && beatInCount === 0) {
      playSfx('dance_heart_pop', 0.88);
      return;
    }
    if (count === Q.DRAW_COUNT && beatInCount === 0) {
      playSfx('dance_bow_draw', 1);
      return;
    }
    if (includesCount(Q.FINGER_HEART_COUNTS, count)) {
      playSfx('dance_heart_pop', beatInCount === 0 ? 1.02 : 1.18);
      if (count === Q.CAMERA_HEART_COUNT && beatInCount === 0) {
        playSfx('dance_sparkle', 1.2);
      }
    }
  }

  private onHayHayBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    const Q = DANCE_CUES.HAY;
    if (count === 0 || count === 1) {
      playSfx('dance_punch_whoosh', beatInCount === 0 ? 1 : 1.14);
      return;
    }
    if (includesCount(Q.PIKKI_COUNTS, count)) {
      const kind: DanceSfxKind = count === Q.PIKKI_COUNTS[0] ? 'dance_boing_hop' : 'dance_heart_pop';
      playSfx(kind, beatInCount === 0 ? 1 : 1.16);
      return;
    }
    if (count === Q.WIPER_COUNT) {
      playSfx('dance_swish', beatInCount === 0 ? 0.96 : 1.14);
      return;
    }
    if (count === Q.BACK_CLAP_COUNT) {
      playSfx('dance_clap', beatInCount === 0 ? 1 : 1.08);
      return;
    }
    if (count === 6) {
      if (beatInCount === 0) {
        playSfx('dance_confetti_pop', 1.04);
      }
      return;
    }
    if (count === 7 && beatInCount === 0) {
      playSfx('dance_sparkle', 1.16);
    }
  }

  private onIdolBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    const Q = DANCE_CUES.IDOL;
    if (includesCount(DANCE_CUES.IDOL.V_WINK_COUNTS, count) && beatInCount === 0) {
      playSfx('dance_shutter', count === 0 ? 1 : 1.08);
      return;
    }
    if (includesCount(Q.POINT_COUNTS, count)) {
      playSfx('dance_heart_pop', beatInCount === 0 ? 1.08 : 1.22);
      return;
    }
    if (includesCount(Q.CHEEK_COUNTS, count)) {
      playSfx('dance_boing_hop', beatInCount === 0 ? 1.15 : 1.26);
      return;
    }
    if (includesCount(Q.HOP_COUNTS, count)) {
      playSfx('dance_boing_hop', beatInCount === 0 ? 1.05 : 1.18);
      return;
    }
    if (count === Q.CAT_PAW_COUNT) {
      playSfx('dance_meow', beatInCount === 0 ? 1.1 : 1.24);
      return;
    }
    if (count === Q.SHY_COUNT && beatInCount === 1) {
      playSfx('dance_sparkle', 1.3);
      return;
    }
    if (includesCount(Q.HEART_FLICK_COUNTS, count)) {
      playSfx('dance_heart_pop', beatInCount === 0 ? 1.12 : 1.28);
      return;
    }
    if (includesCount(Q.KISS_COUNTS, count) && beatInCount === 0) {
      playSfx('dance_heart_pop', count === Q.KISS_COUNTS[Q.KISS_COUNTS.length - 1] ? 1.12 : 0.96);
      return;
    }
    if (includesCount(Q.WOTA_COUNTS, count)) {
      playSfx('dance_swish', beatInCount === 0 ? 0.96 : 1.16);
      return;
    }
    if (includesCount(Q.SPIN_COUNTS, count) && beatInCount === 0) {
      playSfx('dance_spin_magic', 1);
      return;
    }
    if (count === 9 && beatInCount === 0) {
      playSfx('dance_sparkle', 1.18);
      return;
    }
    if (includesCount(Q.FINALE_COUNTS, count) && beatInCount === 0) {
      playSfx('dance_confetti_pop', 1.08);
    }
  }

  /** Vũ Điệu Cao Bồi: hoof clops on the trot, lasso swish / crack, "Hey!", kicks and the final pose. */
  private onHorseRideBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    const Q = DANCE_CUES.HORSE;
    const routineBeat = count * DANCE_BEATS_PER_COUNT + beatInCount;
    if (isBeatInRanges(Q.GALLOP_BEATS, routineBeat)) {
      playSfx('dance_hoof_clop', beatInCount === 0 ? 0.98 : 1.08);
      return;
    }
    if (isBeatInRanges(Q.LASSO_BEATS, routineBeat)) {
      playSfx(beatInCount === 0 ? 'dance_swish' : 'dance_whip_crack', beatInCount === 0 ? 1.08 : 1);
      return;
    }
    if (includesCount(Q.HEY_COUNTS, count) && beatInCount === 0) {
      playSfx('dance_confetti_pop', 1);
      return;
    }
    if (isBeatInRanges(Q.RIDE_BEATS, routineBeat) && beatInCount === 0) {
      playSfx('dance_hoof_clop', 0.9);
      return;
    }
    if (includesCount(Q.KICK_COUNTS, count) && beatInCount === 1) {
      playSfx('dance_swish', 1.15);
      return;
    }
    if (count === Q.FINALE_COUNT) {
      playSfx(beatInCount === 0 ? 'dance_swish' : 'dance_confetti_pop', beatInCount === 0 ? 0.92 : 1.08);
    }
  }

  private onAptBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    const Q = DANCE_CUES.APT;
    const routineBeat = count * DANCE_BEATS_PER_COUNT + beatInCount;
    if (isBeatInRanges(Q.STACK_BEATS, routineBeat)) {
      // One slap per new floor of the fist tower, pitched up floor by floor
      playSfx('dance_stack_slap', APT_FLOOR_PITCH_SCALES[routineBeat % APT_FLOOR_PITCH_SCALES.length]);
      return;
    }
    if (isBeatInRanges(Q.SHOUT_BEATS, routineBeat)) {
      playSfx('dance_confetti_pop', 1.05);
      return;
    }
    if (isBeatInRanges(Q.KISS_BEATS, routineBeat)) {
      playSfx('dance_heart_pop', routineBeat === Q.FINALE_BEAT ? 1 : 1.15);
      return;
    }
    if (routineBeat === Q.FOLD_BEATS[0][0]) {
      playSfx('dance_glint_shine', 0.9);
      return;
    }
    if (isBeatInRanges(Q.WHIP_BEATS, routineBeat) && beatInCount === 1) {
      playSfx('dance_swish', routineBeat % 4 === 1 ? 1.12 : 1);
      return;
    }
    if (routineBeat === Q.CHEEK_BEATS[0][0] || routineBeat === Q.POINT_BEATS[0][0]) {
      playSfx('dance_sparkle', 1.15);
      return;
    }
    if (routineBeat === Q.SHRUG_BEATS[0][0]) {
      playSfx('dance_wobble_shake', 1);
    }
  }

  private onMeoMeoBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    if ((count === 0 || count === 1) && beatInCount === 0) {
      playSfx('dance_meow', count === 0 ? 1 : 1.12);
      return;
    }
    if (count === 2 || count === 3) {
      playSfx('dance_heart_pop', beatInCount === 0 ? 1.05 : 1.18);
      return;
    }
    if (count === 4 || count === 5) {
      playSfx('dance_boing_hop', beatInCount === 0 ? 1.05 : 1.2);
      return;
    }
    if (count === 6 && beatInCount === 0) {
      playSfx('dance_wobble_shake', 1.08);
      return;
    }
    if (count === 7 && beatInCount === 0) {
      playSfx('dance_sparkle', 1.15);
    }
  }

  private onRuaTayBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    if (count <= 4) {
      playSfx('dance_bubble_rub', beatInCount === 0 ? 0.96 : 1.14);
      return;
    }
    if (count === 5 && beatInCount === 0) {
      playSfx('dance_swish', 1.1);
      return;
    }
    if (count === 6 && beatInCount === 0) {
      playSfx('dance_wobble_shake', 1.12);
      return;
    }
    if (count === 7 && beatInCount === 0) {
      playSfx('dance_confetti_pop', 1.08);
    }
  }

  private onChatThitBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    if (count <= 3) {
      playSfx('dance_chop_thud', beatInCount === 0 ? 0.96 : 1.1);
      return;
    }
    if (count === 4 && beatInCount === 0) {
      playSfx('dance_wobble_shake', 1);
      return;
    }
    if (count === 5 && beatInCount === 0) {
      playSfx('dance_swish', 1);
      return;
    }
    if (count === 6 && beatInCount === 0) {
      playSfx('dance_boing_hop', 1);
      return;
    }
    if (count === 7 && beatInCount === 0) {
      playSfx('dance_confetti_pop', 1.05);
    }
  }

  private onTinhTangBeat(count: number, beatInCount: number, playSfx: PlaySfxFn): void {
    if ((count === 0 || count === 1) && beatInCount === 0) {
      playSfx('dance_sparkle', count === 0 ? 1 : 1.12);
      return;
    }
    if (count === 2 || count === 3) {
      playSfx('dance_boing_hop', beatInCount === 0 ? 1.02 : 1.16);
      return;
    }
    if (count === 4 && beatInCount === 0) {
      playSfx('dance_swish', 1.05);
      return;
    }
    if (count === 5 && beatInCount === 0) {
      playSfx('dance_heart_pop', 1.05);
      return;
    }
    if (count === 6 && beatInCount === 0) {
      playSfx('dance_wobble_shake', 1.06);
      return;
    }
    if (count === 7 && beatInCount === 0) {
      playSfx('dance_heart_pop', 1.2);
    }
  }

  private onGrooveWaveBeat(beatIndex: number, playSfx: PlaySfxFn): void {
    if (beatIndex % 2 !== 0) return;
    const kind: DanceSfxKind = beatIndex % 4 === 0 ? 'dance_swish' : 'dance_sparkle';
    playSfx(kind, 1);
  }

  private onPartyHypeBeat(beatIndex: number, playSfx: PlaySfxFn): void {
    if (beatIndex % 4 === 0) {
      playSfx('dance_confetti_pop', 1.04);
      return;
    }
    const kind: DanceSfxKind = beatIndex % 2 === 0 ? 'dance_punch_whoosh' : 'dance_boing_hop';
    playSfx(kind, beatIndex % 2 === 0 ? 1 : 1.12);
  }
}
