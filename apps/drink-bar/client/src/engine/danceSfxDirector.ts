import { DANCE_BEATS_PER_COUNT, DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import type { SfxKind } from '@shared/types';
import { getDanceModule, type DanceSfxCue, type DanceSfxState } from '../features/dances';
import type { DanceMotion } from './danceChoreography';

type PlaySfxFn = (kind: SfxKind, pitchScale?: number) => void;

const CROWD_CADENCE = {
  MIN_ROUTINE_COUNTS: 4,
  OPEN_CHEER_COUNT: 3,
  LONG_CHORUS_START: 8,
  LONG_CHORUS_END: 24,
  LONG_DANCE_MIN_COUNTS: 30,
  MID_DANCE_MIN_COUNTS: 20,
} as const;

function resetSfxState(state: DanceSfxState): void {
  state.lastNinjaPhase = 0;
  state.hasPlayedChakraCharge = false;
  state.lastPhase3Beat = -1;
  state.lastCupidReleaseBeat = -1;
  state.lastShadesGlintCount = -1;
  state.lastHorseSpinCount = -1;
}

/**
 * Triggers beat- and pose-synced chibi SFX for every dance routine: the shared crowd atmosphere here, the
 * dance's own cues in its module (features/dances, found by getDanceModule). Keeps only primitive cursor
 * fields and one reused cue object, so stepping at 30 FPS produces zero per-frame allocations.
 */
export class DanceSfxDirector {
  private lastBeatIndex = -1;
  private readonly state: DanceSfxState = {
    lastNinjaPhase: 0,
    hasPlayedChakraCharge: false,
    lastPhase3Beat: -1,
    lastCupidReleaseBeat: -1,
    lastShadesGlintCount: -1,
    lastHorseSpinCount: -1,
  };
  /** `dance` is set right before every module call (never read while null). */
  private readonly cue: DanceSfxCue = {
    dance: null as unknown as DanceMotion,
    count: 0,
    beatInCount: 0,
    absCount: 0,
    isNewBeat: false,
    state: this.state,
  };

  public reset(): void {
    this.lastBeatIndex = -1;
    resetSfxState(this.state);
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

    const danceModule = getDanceModule(dance.style);
    if (!danceModule.stepSfx) return;
    const cue = this.cue;
    cue.dance = dance;
    cue.count = dance.poseCount;
    cue.beatInCount = dance.beatIndex % DANCE_BEATS_PER_COUNT;
    cue.absCount = Math.floor(dance.beatIndex / DANCE_BEATS_PER_COUNT);
    cue.isNewBeat = isNewBeat;
    danceModule.stepSfx(cue, playSfx);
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
}
