import { GAMEPLAY_LIMITS, LANG_LA_DANCE, STAGE_METRICS } from '@shared/config';
import { DANCE_CATALOG, DANCE_CUES } from '@shared/danceCatalog';
import { resolveDanceVariant } from '@shared/danceVariant';
import { getRecipeCreamSpec } from '@shared/ingredients';
import { isMishapHolding } from '@shared/mishaps';
import {
  drinkUsesShaker,
  getBrewStep,
  isJuiceJuicingSubstep,
  RECIPE_MAP,
  type BrewPhaseAction,
} from '@shared/recipes';
import { sharedSoundEngine } from '@shared/soundEngine';
import type { ActiveDrink, DanceStyle, MishapKind, RushBanterKind } from '@shared/types';
import { EXTRA_MISHAP_STAND_X, resolveExtraIdleTargetX } from '../bartenderExtraAnimations';
import type { IdleFrame } from '../idleDirector';
import { BAR_STATION_COORDS, SYRUP_BOTTLE_POSITIONS } from '../drawBarScene';
import {
  clamp01,
  CREAM_FRIDGE_LEAVE_PROGRESS,
  CREAM_POUR_END_PROGRESS,
  CUP_PICKUP_END_PROGRESS,
  isMilkFirstCoffeeGrabSubstep,
  LID_PICKUP_END_PROGRESS,
  MATCHA_GRAB_END_PROGRESS,
  MATCHA_MILK_PREP_END_PROGRESS,
  MATCHA_MILK_SPLIT_RATIO,
  MATCHA_SCOOP_END_PROGRESS,
  MATCHA_SHELF_END_PROGRESS,
  resolveLidPickupStartProgress,
  SHAKER_LIFT_END_PROGRESS,
  SODA_SYRUP_SPLIT_RATIO,
  TEA_URN_DISPENSE_END_PROGRESS,
  type PourVesselKind,
} from '../brewEffects';
import { getCupidAim, resolveCupidAimAngle, wrapAngleRad } from '../cupidTargets';
import { createAptFrame, evaluateAptChoreography } from '../danceApt';
import { getPoseTunerDanceLocalSec, getPoseTunerState } from '../poseTunerRuntime';
import {
  DANCE_KEY_POSES,
  DANCE_KEY_POSE_TIMING,
  DANCE_MOVE_TUNING,
  mirrorKeyPose,
  type BeatDanceFrame,
  type DanceKeyPose,
  type DanceMotion,
} from '../danceChoreography';
import { createCowboyFrame, evaluateCowboyChoreography } from '../danceCowboy';
import { createHeyHeyFrame, evaluateHeyHeyChoreography } from '../danceHeyHey';
import {
  copyDanceLegFrame,
  createDanceLegFrame,
  mirrorDanceLegFrame,
  resetDanceLegFrame,
  smoothDanceLegFrame,
} from '../danceLegRig';
import {
  applySignatureMoveMotion,
  evaluateLangLaChoreography,
  resolveDanceBeatClock,
  type DanceBeatClock,
  type LangLaFrameOutput,
  type SignatureMoveMutableState,
} from '../danceProfiles';
import {
  BARISTA_CENTER_X,
  BARISTA_HEAD_Y,
  BARISTA_TORSO_Y,
  TOPPING_TRAY_STAND_X,
  isBobaScoopSubstep,
  isBrownSugarCoatSubstep,
  isCacaoGrabSubstep,
  isCacaoReturnSubstep,
  isCacaoScoopSubstep,
  isCupPickupSubstep,
  isFridgeGrabSubstep,
  isLidPickupSubstep,
  isMatchaGrabSubstep,
  isMatchaReturnSubstep,
  isMatchaScoopSubstep,
  isShakerLiftSubstep,
  isSugarButtonSubstep,
  isTopToppingScoopSubstep,
  resolveShakerMultitaskKind,
} from './baristaOutfitAndSubsteps';

import { COCONUT_SHAKER_ICE_END_PROGRESS, CREAM_FRIDGE_STAND_X, isShakerMachineRunning, resolvePourRatio, resolveSodaPourRatio } from './baristaOutfitAndSubsteps';
/** Where the barista stands while fixing each mishap (next to the station involved). */
export const MISHAP_STAND_X: Readonly<Record<MishapKind, number>> = {
  forgot_topping: 268,
  bonus_topping: 268,
  wrong_ice: 304,
  dropped_ice: 304,
  too_much_sugar: 194,
  shaker_overflow: 148,
  power_flicker: EXTRA_MISHAP_STAND_X.power_flicker ?? 344,
  foam_volcano: EXTRA_MISHAP_STAND_X.foam_volcano ?? 382,
  spoon_drop: EXTRA_MISHAP_STAND_X.spoon_drop ?? 306,
};


export function resolveTargetBaristaX(
  drink: ActiveDrink | null,
  isDancing: boolean,
  isWaving = false,
  idleFrame: Readonly<IdleFrame> | null = null
): number {
  if (isDancing) {
    return BARISTA_CENTER_X;
  }
  if (!drink || drink.phase !== 'BREWING') {
    if (!isWaving && !drink) {
      if (idleFrame?.phase === 'PET_NEKO') {
        return 516;
      }
      if (idleFrame) {
        const extraX = resolveExtraIdleTargetX(idleFrame.phase, idleFrame.phaseElapsed, idleFrame);
        if (extraX !== null) return extraX;
      }
    }
    return BARISTA_CENTER_X;
  }

  if (isMishapHolding(drink) && drink.mishap) {
    return MISHAP_STAND_X[drink.mishap.kind];
  }

  // Sub-step 0..7%: Walk right to Cup Stack (x=502), pick cup, then carry back to center coaster (x=360)
  if (isCupPickupSubstep(drink)) {
    const pickupT = clamp01(drink.progress / CUP_PICKUP_END_PROGRESS);
    return pickupT < 0.45 ? 452 : BARISTA_CENTER_X;
  }

  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  const action = getBrewStep(drink.progress, drink.recipeId).action;
  if (action === 'dispense') {
    if (isMatchaGrabSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_MILK_PREP_END_PROGRESS) /
          (MATCHA_GRAB_END_PROGRESS - MATCHA_MILK_PREP_END_PROGRESS)
      );
      return t < 0.45 ? 448 : 408;
    }
    if (isMatchaScoopSubstep(drink)) return 408;
    if (isMatchaReturnSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_SCOOP_END_PROGRESS) /
          (MATCHA_SHELF_END_PROGRESS - MATCHA_SCOOP_END_PROGRESS)
      );
      return t < 0.4 ? 408 : 448;
    }
    if (isSugarButtonSubstep(drink)) return 194;
    if (isCacaoGrabSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_MILK_PREP_END_PROGRESS) /
          (MATCHA_GRAB_END_PROGRESS - MATCHA_MILK_PREP_END_PROGRESS)
      );
      return t < 0.45 ? 290 : 408;
    }
    if (isCacaoScoopSubstep(drink)) return 408;
    if (isCacaoReturnSubstep(drink)) {
      const t = clamp01(
        (drink.progress - MATCHA_SCOOP_END_PROGRESS) /
          (MATCHA_SHELF_END_PROGRESS - MATCHA_SCOOP_END_PROGRESS)
      );
      return t < 0.4 ? 408 : 290;
    }
    if (recipe.id === 'thai_tea') return BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X + 8;
    if (recipe.id === 'thai_green_tea') return BAR_STATION_COORDS.TEA_URN_2_SPIGOT_X + 8;
    if (recipe.id === 'thai_red_tea') return BAR_STATION_COORDS.TEA_URN_3_SPIGOT_X + 8;
    if (recipe.id === 'strawberry_milk_tea') {
      return drink.progress < 13.76 ? BAR_STATION_COORDS.TEA_URN_1_SPIGOT_X + 8 : 346;
    }
    if (recipe.id === 'taro_milk_tea') {
      return drink.progress < TEA_URN_DISPENSE_END_PROGRESS ? 408 : 418;
    }
    if (recipe.id === 'brown_sugar_milk') return 408;
    if (recipe.id === 'coconut_coffee') {
      if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) return 556;
      // Ice from the bin, then coconut cream, both go into the shaker in the machine
      if (drink.progress < COCONUT_SHAKER_ICE_END_PROGRESS) return 160;
      return 148;
    }
    if (pipeline === 'fruit_tea') {
      if (drink.progress < TEA_URN_DISPENSE_END_PROGRESS) return BAR_STATION_COORDS.TEA_URN_4_SPIGOT_X;
      return SYRUP_BOTTLE_POSITIONS[recipe.syrupSlot ?? 2].standX;
    }
    // Cà phê sữa: the machine extracts on its own while the barista pours condensed milk into the cup
    if (recipe.milkFirstWhisk) return BARISTA_CENTER_X;
    if (pipeline === 'coffee') return 508;
    if (pipeline === 'cacao') return 408;
    if (pipeline === 'soda') return SYRUP_BOTTLE_POSITIONS[recipe.syrupSlot ?? 2].standX;
    if (pipeline === 'matcha') return 408;
    if (pipeline === 'juice_smoothie') {
      return isFridgeGrabSubstep(drink) ? 556 : 296;
    }
    return 296;
  }

  if (action === 'tool_prep') {
    if (recipe.milkFirstWhisk) return BARISTA_CENTER_X;
    if (isJuiceJuicingSubstep(drink)) return 296;
    if (drinkUsesShaker(drink)) {
      if (isShakerMachineRunning(drink)) {
        const task = resolveShakerMultitaskKind(drink);
        if (task === 'pearls') return 286;
        if (task === 'ice') return 304;
        return BARISTA_CENTER_X;
      }
      return 148;
    }
    if (pipeline === 'juice_smoothie') return 296;
    return 408;
  }

  if (action === 'add_ice') {
    // Coconut coffee extracts its espresso here; ordered bottom toppings get scooped first
    if (recipe.id === 'coconut_coffee' && !isBobaScoopSubstep(drink)) return 508;
    if (isBobaScoopSubstep(drink)) return 286;
    if (isBrownSugarCoatSubstep(drink)) return BARISTA_CENTER_X;
    if (drink.iceLevel === 'NONE') return BARISTA_CENTER_X;
    return 304;
  }

  if (
    action === 'pour_mix' &&
    getRecipeCreamSpec(drink.recipeId) &&
    drink.progress >= CREAM_POUR_END_PROGRESS &&
    drink.progress < CREAM_FRIDGE_LEAVE_PROGRESS
  ) {
    return CREAM_FRIDGE_STAND_X;
  }

  if (action === 'pour_mix' && isShakerLiftSubstep(drink)) {
    const liftT = clamp01((drink.progress - 56) / (SHAKER_LIFT_END_PROGRESS - 56));
    return liftT < 0.45 ? 188 : BARISTA_CENTER_X;
  }

  if (
    action === 'pour_mix' &&
    recipe.id === 'coconut_coffee' &&
    drink.progress >= 70 &&
    drink.progress < 73
  ) {
    return 508;
  }

  if (isMilkFirstCoffeeGrabSubstep(drink.recipeId, drink.progress)) {
    return 508;
  }

  if (
    action === 'pour_mix' &&
    (recipe.id === 'strawberry_milk_tea' || recipe.id === 'lychee_tea') &&
    drink.progress >= 78 &&
    drink.progress < 81
  ) {
    return 556;
  }

  if (action === 'seal' && isTopToppingScoopSubstep(drink)) {
    return TOPPING_TRAY_STAND_X;
  }

  if (action === 'seal' && isLidPickupSubstep(drink)) {
    const lidStart = resolveLidPickupStartProgress(drink);
    const lidT = clamp01((drink.progress - lidStart) / (LID_PICKUP_END_PROGRESS - lidStart));
    return lidT < 0.45 ? 468 : BARISTA_CENTER_X;
  }

  return BARISTA_CENTER_X;
}

/** Bắn Tim draw / release counts mirrored once (bow in the right hand) for targets right of the barista. */
const CUPID_MIRRORED_POSES: ReadonlyMap<number, DanceKeyPose> = new Map(
  [DANCE_CUES.CUPID.DRAW_COUNT, DANCE_CUES.CUPID.RELEASE_COUNT].flatMap((count) => {
    const p = DANCE_KEY_POSES.heart_sway?.[count];
    return p ? [[count, mirrorKeyPose(p)] as const] : [];
  })
);

function resolveKeyPose(poses: readonly DanceKeyPose[], index: number, isCupidMirrored: boolean): DanceKeyPose {
  return (isCupidMirrored && CUPID_MIRRORED_POSES.get(index)) || poses[index];
}

/** Direction of the bow arm in the authored draw pose (left / mirrored right), the zero of the aim rotation. */
const CUPID_BOW_POSE = DANCE_KEY_POSES.heart_sway?.[DANCE_CUES.CUPID.DRAW_COUNT];
const CUPID_BOW_BASE_ANGLE_LEFT = CUPID_BOW_POSE ? Math.atan2(CUPID_BOW_POSE.ly, CUPID_BOW_POSE.lx) : Math.PI;
const CUPID_BOW_BASE_ANGLE_RIGHT = CUPID_BOW_POSE ? Math.atan2(CUPID_BOW_POSE.ly, -CUPID_BOW_POSE.lx) : 0;

function isCupidBowCount(index: number): boolean {
  return index === DANCE_CUES.CUPID.DRAW_COUNT || index === DANCE_CUES.CUPID.RELEASE_COUNT;
}

// One beat = PI radians of beat phase; tempo comes from the dance catalog (same as the music track)
const DANCE_AMP_MAP: Readonly<Record<DanceStyle, number>> = {
  heart_sway: 0.9,
  groove_wave: 1.05,
  party_hype: 1.25,
  super_spin: 1.35,
  hay_hay: 1.15,
  lang_la: 1.1,
  meo_meo: 1.0,
  rua_tay: 1.0,
  chat_thit: 1.1,
  tinh_tang: 1.0,
  cuoi_ngua: 1.1,
  apt: 1.1,
};

/** Dances whose arms reach overhead / wide (longer wrist reach than the compact groove moves). */
const WIDE_REACH_DANCE_STYLES: ReadonlySet<DanceStyle> = new Set<DanceStyle>([
  'heart_sway',
  'super_spin',
  'hay_hay',
  'lang_la',
  'meo_meo',
  'tinh_tang',
  'cuoi_ngua',
  'apt',
]);

/** Dances evaluated one key per beat, drawn with articulated legs (planted feet, knees, hops and kicks). */
export const BEAT_LEVEL_DANCE_STYLES: ReadonlySet<DanceStyle> = new Set<DanceStyle>(['lang_la', 'cuoi_ngua', 'apt', 'hay_hay']);

export const PARTY_HYPE_CHOREO = {
  BEAT_HZ: 138 / 60,
  CYCLE_BEATS: 8,
  FRONT_END_BEAT: 2.8,
  SPIN_TO_BACK_END_BEAT: 3.55,
  HIP_STAGE_ONE_END_BEAT: 5.2,
  BACK_END_BEAT: 7.25,
  PEEK_RIGHT_START_BEAT: 4.05,
  PEEK_RIGHT_END_BEAT: 5.15,
  PEEK_LEFT_START_BEAT: 5.65,
  PEEK_LEFT_END_BEAT: 6.85,
  MIN_BODY_SCALE_X: 0.24,
  FRONT_SWAY_X: 11.5,
  FRONT_BOUNCE_Y: 11.0,
  HIP_SHAKE_X: 14.5,
  HIP_TILT_RAD: 0.19,
  BACK_BOUNCE_Y: 8.8,
  LEG_HOP_PX: 8.5,
} as const;

const MAX_DANCE_ARM_REACH = 60;
const MAX_HEART_ARCH_ARM_REACH = 98;
const MIN_DANCE_ARM_REACH = 18;
export const MAX_ELBOW_BEND_PX = 32;

/**
 * Reach & retract smoothing: when an arm's target jumps (new brew sub-step, task finished), the hand glides
 * there instead of teleporting. Continuous motions (pumping, scooping, shaking) pass through untouched.
 */
export const ARM_REACH_SMOOTHING = {
  /** Target moves larger than this within one frame count as a jump. */
  JUMP_PX: 18,
  /** Exponential glide rate (1/s); ~0.18 s to cover 95% of a jump. */
  GLIDE_RATE: 16,
  /** A side that was not drawn for this long restarts without smoothing. */
  STALE_SEC: 0.3,
} as const;
export const MAX_CHIBI_ARM_REACH = 200;

export const baristaRigSpring = {
  smoothWalkVel: 0,
  hairLagX: 0,
  hairBobY: 0,
  bodyLeanRad: 0,
  faceShiftX: 0,
};

export function stepBaristaRigSpring(walkVelocity: number, bob: number, isDancing: boolean): void {
  const targetVel = isDancing ? 0 : walkVelocity;
  baristaRigSpring.smoothWalkVel += (targetVel - baristaRigSpring.smoothWalkVel) * 0.22;
  const vel = baristaRigSpring.smoothWalkVel;
  baristaRigSpring.bodyLeanRad = Math.max(-0.055, Math.min(0.055, vel * 0.00042));
  baristaRigSpring.faceShiftX = Math.max(-3.2, Math.min(3.2, vel * 0.014));
  const targetLagX = Math.max(-6, Math.min(6, -vel * 0.028));
  baristaRigSpring.hairLagX += (targetLagX - baristaRigSpring.hairLagX) * 0.24;
  const targetHairBob = Math.max(-3, Math.min(3, -bob * 0.28));
  baristaRigSpring.hairBobY += (targetHairBob - baristaRigSpring.hairBobY) * 0.28;
}
export const DANCE_COUNTER_CLEAR_Y = STAGE_METRICS.COUNTER_TOP_Y - 12;

export const DANCE_NOTE_X_OFFSETS: readonly number[] = [-68, -42, 42, 68];
export const DANCE_NOTE_SYMBOLS: readonly string[] = ['♪', '♫', '♫', '♪'];
export const DANCE_NOTE_COLORS: readonly string[] = ['#F0788C', '#F7C95B', '#7FC8D9', '#A7D397'];

// Reusable mutable dance & joint-clamp buffers (zero per-frame allocations at 30 FPS)
export const reusableDanceMotion: DanceMotion = {
  isMirrored: false,
  accentColors: DANCE_CATALOG[0].accentColors,
  fxSpeedScale: 1,
  isDancing: false,
  style: 'heart_sway',
  blend: 0,
  swayX: 0,
  bounceY: 0,
  headTiltRad: 0,
  beatPhase: 0,
  beatPulse: 0,
  beatIndex: 0,
  leftHandX: BARISTA_CENTER_X - 46,
  leftHandY: BARISTA_HEAD_Y - 8,
  rightHandX: BARISTA_CENTER_X + 46,
  rightHandY: BARISTA_HEAD_Y - 8,
  leftElbowBiasX: -12,
  leftElbowBiasY: 14,
  rightElbowBiasX: 12,
  rightElbowBiasY: 14,
  leftForearmX: 0,
  leftForearmY: 0,
  rightForearmX: 0,
  rightForearmY: 0,
  showCenterHeart: false,
  heartPulseScale: 1,
  heartArchCubic: {
    enabled: false,
    cp1Lx: 0,
    cp1Ly: 0,
    cp2Lx: 0,
    cp2Ly: 0,
    endLx: 0,
    endLy: 0,
    cp1Rx: 0,
    cp1Ry: 0,
    cp2Rx: 0,
    cp2Ry: 0,
    endRx: 0,
    endRy: 0,
  },
  leftHandShape: 'round',
  rightHandShape: 'round',
  face: 'happy',
  leftHandPop: 0,
  rightHandPop: 0,
  poseCount: 0,
  countFrac: 0,
  beatFrac: 0,
  spinProgress: -1,
  turnScaleX: 1,
  isBackFacing: false,
  hipShakeX: 0,
  hipTiltRad: 0,
  legBeatOffset: 0,
  peekDir: 0,
  bodyLeanRad: 0,
  ninjaPhase: 0,
  ninjaCloneSeal: 0,
  ninjaPoof: 0,
  ninjaPhase3Sec: 0,
  ninjaSnap: 0,
  ninjaSmokeCue: false,
  danceLegs: createDanceLegFrame(),
};

/** Articulated leg targets of this frame (smoothed into reusableDanceMotion.danceLegs). */
const reusableDanceLegTarget = createDanceLegFrame();

const reusableTargetMotion = {
  swayX: 0,
  bounceY: 0,
  headTiltRad: 0,
  leftHandX: BARISTA_CENTER_X - 46,
  leftHandY: BARISTA_HEAD_Y - 8,
  rightHandX: BARISTA_CENTER_X + 46,
  rightHandY: BARISTA_HEAD_Y - 8,
  leftElbowBiasX: -12,
  leftElbowBiasY: 14,
  rightElbowBiasX: 12,
  rightElbowBiasY: 14,
  leftForearmX: 0,
  leftForearmY: 0,
  rightForearmX: 0,
  rightForearmY: 0,
  turnScaleX: 1,
  hipShakeX: 0,
  hipTiltRad: 0,
  legBeatOffset: 0,
  peekDir: 0,
  bodyLeanRad: 0,
};

const clampedWristScratch = { x: 0, y: 0 };

function clampDanceWristTarget(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  out: { x: number; y: number },
  maxReach = MAX_DANCE_ARM_REACH
): void {
  let dx = tx - sx;
  let dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxReach && dist > 0.001) {
    const scale = maxReach / dist;
    dx *= scale;
    dy *= scale;
  } else if (dist < MIN_DANCE_ARM_REACH && dist > 0.001) {
    const scale = MIN_DANCE_ARM_REACH / dist;
    dx *= scale;
    dy *= scale;
  }
  out.x = sx + dx;
  out.y = Math.min(DANCE_COUNTER_CLEAR_Y, sy + dy);
}

export function resetDanceJointTransition(): void {
  reusableDanceMotion.blend = 0;
  reusableDanceMotion.turnScaleX = 1;
  reusableDanceMotion.isBackFacing = false;
  reusableDanceMotion.hipShakeX = 0;
  reusableDanceMotion.hipTiltRad = 0;
  reusableDanceMotion.legBeatOffset = 0;
  reusableDanceMotion.peekDir = 0;
  reusableDanceMotion.bodyLeanRad = 0;
  reusableDanceMotion.ninjaPhase = 0;
  reusableDanceMotion.ninjaCloneSeal = 0;
  reusableDanceMotion.ninjaPoof = 0;
}

function computePartyHypeTurnScaleX(cycleBeat: number): number {
  if (cycleBeat < PARTY_HYPE_CHOREO.FRONT_END_BEAT) {
    return 1;
  }
  if (cycleBeat < PARTY_HYPE_CHOREO.SPIN_TO_BACK_END_BEAT) {
    const u =
      (cycleBeat - PARTY_HYPE_CHOREO.FRONT_END_BEAT) /
      (PARTY_HYPE_CHOREO.SPIN_TO_BACK_END_BEAT - PARTY_HYPE_CHOREO.FRONT_END_BEAT);
    return Math.cos(u * Math.PI);
  }
  if (cycleBeat < PARTY_HYPE_CHOREO.BACK_END_BEAT) {
    return -1;
  }
  const u =
    (cycleBeat - PARTY_HYPE_CHOREO.BACK_END_BEAT) /
    (PARTY_HYPE_CHOREO.CYCLE_BEATS - PARTY_HYPE_CHOREO.BACK_END_BEAT);
  return -Math.cos(u * Math.PI);
}

function populatePartyHypeTargets(
  danceLocalSec: number,
  beatPhase: number,
  halfBeatSin: number,
  beatSin: number,
  beatCos: number,
  amp: number
): void {
  const cycleBeat = (danceLocalSec * PARTY_HYPE_CHOREO.BEAT_HZ) % PARTY_HYPE_CHOREO.CYCLE_BEATS;
  const turnScaleX = computePartyHypeTurnScaleX(cycleBeat);
  reusableTargetMotion.turnScaleX = turnScaleX;

  const isBackHold =
    cycleBeat >= PARTY_HYPE_CHOREO.SPIN_TO_BACK_END_BEAT &&
    cycleBeat < PARTY_HYPE_CHOREO.BACK_END_BEAT;

  if (isBackHold) {
    const hipWave = Math.sin(beatPhase * 2);
    const hipBounce = Math.pow(Math.abs(hipWave), 0.72);
    reusableTargetMotion.swayX = hipWave * 4.5 * amp;
    reusableTargetMotion.bounceY = -hipBounce * PARTY_HYPE_CHOREO.BACK_BOUNCE_Y * amp;
    reusableTargetMotion.hipShakeX = hipWave * PARTY_HYPE_CHOREO.HIP_SHAKE_X * amp;
    reusableTargetMotion.hipTiltRad = hipWave * PARTY_HYPE_CHOREO.HIP_TILT_RAD * amp;
    reusableTargetMotion.headTiltRad = -hipWave * 0.14 * amp;
    reusableTargetMotion.legBeatOffset = hipWave * PARTY_HYPE_CHOREO.LEG_HOP_PX * amp;

    let peekDir = 0;
    if (
      cycleBeat >= PARTY_HYPE_CHOREO.PEEK_RIGHT_START_BEAT &&
      cycleBeat < PARTY_HYPE_CHOREO.PEEK_RIGHT_END_BEAT
    ) {
      peekDir = 1;
    } else if (
      cycleBeat >= PARTY_HYPE_CHOREO.PEEK_LEFT_START_BEAT &&
      cycleBeat < PARTY_HYPE_CHOREO.PEEK_LEFT_END_BEAT
    ) {
      peekDir = -1;
    }
    reusableTargetMotion.peekDir = peekDir;

    const cx = BARISTA_CENTER_X + reusableTargetMotion.swayX;
    const headY = BARISTA_HEAD_Y + reusableTargetMotion.bounceY;
    const torsoY = BARISTA_TORSO_Y + reusableTargetMotion.bounceY;
    const hipBaseX = cx + reusableTargetMotion.hipShakeX * 0.78;
    const hipHandY = torsoY + 72;

    // Screen LEFT shoulder (anatomical right) holds swaying left hip
    reusableTargetMotion.rightHandX = hipBaseX - 31;
    reusableTargetMotion.rightHandY = hipHandY;
    reusableTargetMotion.rightElbowBiasX = -18;
    reusableTargetMotion.rightElbowBiasY = -2;

    // Screen RIGHT shoulder (anatomical left) pumps overhead first, then doubles on swaying hips
    if (cycleBeat < PARTY_HYPE_CHOREO.HIP_STAGE_ONE_END_BEAT) {
      reusableTargetMotion.leftHandX = cx + 46 + hipWave * 8;
      reusableTargetMotion.leftHandY = headY - 26 + Math.abs(beatCos) * 14;
      reusableTargetMotion.leftElbowBiasX = 14;
      reusableTargetMotion.leftElbowBiasY = 14;
    } else {
      reusableTargetMotion.leftHandX = hipBaseX + 31;
      reusableTargetMotion.leftHandY = hipHandY;
      reusableTargetMotion.leftElbowBiasX = 18;
      reusableTargetMotion.leftElbowBiasY = -2;
    }
    return;
  }

  const isSpinning = cycleBeat >= PARTY_HYPE_CHOREO.FRONT_END_BEAT;
  const spinLift = isSpinning ? -Math.sin((1 - Math.abs(turnScaleX)) * Math.PI * 0.5) * 12 * amp : 0;
  reusableTargetMotion.swayX = isSpinning ? 0 : halfBeatSin * PARTY_HYPE_CHOREO.FRONT_SWAY_X * amp;
  reusableTargetMotion.bounceY =
    -Math.pow(Math.abs(beatSin), 0.68) * PARTY_HYPE_CHOREO.FRONT_BOUNCE_Y * amp + spinLift;
  reusableTargetMotion.headTiltRad = isSpinning ? turnScaleX * 0.08 : beatSin * 0.12 * amp;
  reusableTargetMotion.hipShakeX = 0;
  reusableTargetMotion.hipTiltRad = 0;
  reusableTargetMotion.legBeatOffset = beatSin * 6.5 * amp;
  reusableTargetMotion.peekDir = 0;

  const cx = BARISTA_CENTER_X + reusableTargetMotion.swayX;
  const headY = BARISTA_HEAD_Y + reusableTargetMotion.bounceY;
  const pumpMix = 0.5 - 0.5 * Math.cos(beatPhase * 0.5);
  const upPumpL = headY - 30 + Math.abs(beatCos) * 14;
  const upPumpR = headY - 30 + Math.abs(beatSin) * 14;
  const crossPumpL = headY - 6 + beatSin * 20;
  const crossPumpR = headY - 6 - beatSin * 20;
  const localLx = -38 - pumpMix * 8 + beatSin * 6;
  const localRx = 38 + pumpMix * 8 + beatSin * 6;

  reusableTargetMotion.leftHandX = cx + localLx * turnScaleX;
  reusableTargetMotion.leftHandY = upPumpL + (crossPumpL - upPumpL) * pumpMix;
  reusableTargetMotion.rightHandX = cx + localRx * turnScaleX;
  reusableTargetMotion.rightHandY = upPumpR + (crossPumpR - upPumpR) * pumpMix;
  reusableTargetMotion.leftElbowBiasX = -15 * turnScaleX;
  reusableTargetMotion.leftElbowBiasY = 13 + Math.abs(beatSin) * 5;
  reusableTargetMotion.rightElbowBiasX = 15 * turnScaleX;
  reusableTargetMotion.rightElbowBiasY = 13 + Math.abs(beatCos) * 5;
}

function setHandTargets(lx: number, ly: number, rx: number, ry: number): void {
  reusableTargetMotion.leftHandX = lx;
  reusableTargetMotion.leftHandY = ly;
  reusableTargetMotion.rightHandX = rx;
  reusableTargetMotion.rightHandY = ry;
}

function setElbowBias(outX: number, downY: number): void {
  reusableTargetMotion.leftElbowBiasX = -outX;
  reusableTargetMotion.leftElbowBiasY = downY;
  reusableTargetMotion.rightElbowBiasX = outX;
  reusableTargetMotion.rightElbowBiasY = downY;
}

const reusableLangLaOut: LangLaFrameOutput = {
  ninjaPhase: 0,
  ninjaCloneSeal: 0,
  ninjaPoof: 0,
  ninjaPhase3Sec: 0,
  ninjaSnap: 0,
  ninjaSmokeCue: false,
  legs: createDanceLegFrame(),
  leftHandShape: 'round',
  rightHandShape: 'round',
  face: 'happy',
  poseCount: 0,
  countFrac: 0,
  leftHandPop: 0,
  rightHandPop: 0,
  turnScaleX: 1,
  spinProgress: -1,
  bodyLeanRad: 0,
  swayX: 0,
  bounceY: 0,
  headTiltRad: 0,
  hipShakeX: 0,
  hipTiltRad: 0,
  legBeatOffset: 0,
  leftHandX: 0,
  leftHandY: 0,
  rightHandX: 0,
  rightHandY: 0,
  leftElbowBiasX: -14,
  leftElbowBiasY: 12,
  rightElbowBiasX: 14,
  rightElbowBiasY: 12,
};

const reusableMoveState: SignatureMoveMutableState = {
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  headTilt: 0,
  swayExtra: 0,
  hipLean: 0,
  leftHandPop: 0,
  rightHandPop: 0,
  customBobPulse: null,
};

const reusableCowboyOut: BeatDanceFrame = createCowboyFrame();
const reusableAptOut: BeatDanceFrame = createAptFrame();
const reusableHeyHeyOut: BeatDanceFrame = createHeyHeyFrame();

/** Copies a beat-level dance frame (Ảo thuật Ninja, Vũ Điệu Cao Bồi, Tháp Tay Funky, Cổ Động Vui) into this frame's motion targets. */
function applyBeatDanceFrame(frame: BeatDanceFrame): void {
  reusableDanceMotion.showCenterHeart = false;
  copyDanceLegFrame(frame.legs, reusableDanceLegTarget);
  reusableDanceMotion.leftHandShape = frame.leftHandShape;
  reusableDanceMotion.rightHandShape = frame.rightHandShape;
  reusableDanceMotion.face = frame.face;
  reusableDanceMotion.poseCount = frame.poseCount;
  reusableDanceMotion.countFrac = frame.countFrac;
  reusableDanceMotion.leftHandPop = frame.leftHandPop;
  reusableDanceMotion.rightHandPop = frame.rightHandPop;
  reusableDanceMotion.spinProgress = frame.spinProgress;
  reusableTargetMotion.turnScaleX = frame.turnScaleX;
  reusableTargetMotion.peekDir = 0;
  reusableTargetMotion.bodyLeanRad = frame.bodyLeanRad;
  reusableTargetMotion.swayX = frame.swayX;
  reusableTargetMotion.bounceY = frame.bounceY;
  reusableTargetMotion.headTiltRad = frame.headTiltRad;
  reusableTargetMotion.hipShakeX = frame.hipShakeX;
  reusableTargetMotion.hipTiltRad = frame.hipTiltRad;
  reusableTargetMotion.legBeatOffset = frame.legBeatOffset;
  setHandTargets(frame.leftHandX, frame.leftHandY, frame.rightHandX, frame.rightHandY);
  reusableTargetMotion.leftElbowBiasX = frame.leftElbowBiasX;
  reusableTargetMotion.leftElbowBiasY = frame.leftElbowBiasY;
  reusableTargetMotion.rightElbowBiasX = frame.rightElbowBiasX;
  reusableTargetMotion.rightElbowBiasY = frame.rightElbowBiasY;
  reusableTargetMotion.leftForearmX = frame.leftForearmX ?? 0;
  reusableTargetMotion.leftForearmY = frame.leftForearmY ?? 0;
  reusableTargetMotion.rightForearmX = frame.rightForearmX ?? 0;
  reusableTargetMotion.rightForearmY = frame.rightForearmY ?? 0;
}

/**
 * "Ảo thuật Ninja" (style `lang_la`): delegates to the beat-level choreography in danceProfiles.ts.
 */
function populateLangLaTargets(clock: DanceBeatClock, amp: number): void {
  evaluateLangLaChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableLangLaOut);
  applyBeatDanceFrame(reusableLangLaOut);
  reusableDanceMotion.ninjaPhase = reusableLangLaOut.ninjaPhase;
  reusableDanceMotion.ninjaCloneSeal = reusableLangLaOut.ninjaCloneSeal;
  reusableDanceMotion.ninjaPoof = reusableLangLaOut.ninjaPoof;
  reusableDanceMotion.ninjaPhase3Sec = reusableLangLaOut.ninjaPhase3Sec;
  reusableDanceMotion.ninjaSnap = reusableLangLaOut.ninjaSnap;
  reusableDanceMotion.ninjaSmokeCue = reusableLangLaOut.ninjaSmokeCue;
}

/** "Vũ Điệu Cao Bồi" (style `cuoi_ngua`): delegates to the beat-level choreography in danceCowboy.ts. */
function populateCowboyTargets(clock: DanceBeatClock, amp: number): void {
  evaluateCowboyChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableCowboyOut);
  applyBeatDanceFrame(reusableCowboyOut);
}

/** "Tháp Tay Funky" (style `apt`): delegates to the beat-level choreography in danceApt.ts. */
function populateAptTargets(clock: DanceBeatClock, amp: number): void {
  evaluateAptChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableAptOut);
  applyBeatDanceFrame(reusableAptOut);
}

/** "Cổ Động Vui" (style `hay_hay`): delegates to the beat-level choreography in danceHeyHey.ts. */
function populateHeyHeyTargets(clock: DanceBeatClock, amp: number): void {
  evaluateHeyHeyChoreography(clock, BARISTA_CENTER_X, BARISTA_TORSO_Y, amp, reusableHeyHeyOut);
  applyBeatDanceFrame(reusableHeyHeyOut);
}

/** Rotates the canvas around the hips by the dance's forward lean (shared by the body and arm layers). */
export function applyDanceBodyLean(ctx: CanvasRenderingContext2D, dance: DanceMotion): void {
  if (Math.abs(dance.bodyLeanRad) < 0.001) return;
  const pivotX = BARISTA_CENTER_X + dance.swayX;
  const pivotY = STAGE_METRICS.COUNTER_TOP_Y - LANG_LA_DANCE.RUN_LEAN_PIVOT_ABOVE_COUNTER_PX;
  ctx.translate(pivotX, pivotY);
  ctx.rotate(dance.bodyLeanRad);
  ctx.translate(-pivotX, -pivotY);
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Key-pose dances (Bắn Tim, Vũ Đạo Idol + the parked ones): one pose per
 * count (2 beats) with a smooth glide between them, plus on-beat knee bounce, hip sway, leg kicks, the signature
 * micro-move of each pose (Pikki thumbs, fist stack, wotagei, bow draw...), hand shapes and faces.
 */
function populatePatternDanceTargets(
  style: DanceStyle,
  clock: DanceBeatClock,
  amp: number
): void {
  const poses = DANCE_KEY_POSES[style];
  if (!poses) return;
  const T = DANCE_KEY_POSE_TIMING;
  const M = DANCE_MOVE_TUNING;
  const motion = reusableDanceMotion;
  const target = reusableTargetMotion;
  const { beatPhase, halfBeatSin, beatSin, beatPos, doubleSin, doubleCos } = clock;
  const countPos = beatPos / T.BEATS_PER_COUNT;
  const count = Math.floor(countPos);
  const countFrac = countPos - count;
  const beatInCount = Math.floor(countFrac * T.BEATS_PER_COUNT);
  const poseCount = count % poses.length;
  // Bắn Tim: the bow turns toward the arrow's target, so the draw / release counts mirror for right targets
  const isCupidMirrored = style === 'heart_sway' && getCupidAim().aimSign > 0;
  const cur = resolveKeyPose(poses, poseCount, isCupidMirrored);
  const prev = count === 0 ? cur : resolveKeyPose(poses, (count - 1) % poses.length, isCupidMirrored);
  const glide = clamp01(countFrac / T.GLIDE_SHARE);
  const g = glide * glide * (3 - 2 * glide);
  const absBeat = Math.abs(beatSin);

  motion.poseCount = poseCount;
  motion.countFrac = countFrac;
  const shapePose = glide >= T.SHAPE_SWITCH_GLIDE ? cur : prev;
  motion.leftHandShape = shapePose.leftHand;
  motion.rightHandShape = shapePose.rightHand;
  motion.face = shapePose.face;
  const archMix = lerpNum(prev.arch ? 1 : 0, cur.arch ? 1 : 0, g);
  motion.heartArchCubic.enabled = archMix >= 0.5;
  motion.showCenterHeart = archMix >= 0.9;
  motion.heartPulseScale = 1.05 + clock.beatPulse * 0.28;

  const bounce = lerpNum(prev.bounce, cur.bounce, g);
  const hipSway = lerpNum(prev.hipSway, cur.hipSway, g);
  let hipLean = lerpNum(prev.hipLean, cur.hipLean, g);
  const kick = lerpNum(prev.kick, cur.kick, g);
  const crouch = lerpNum(prev.crouch, cur.crouch, g);
  const isDoubleTime = cur.move === 'run';
  const stepWave = isDoubleTime ? doubleSin : beatSin;
  let bobPulse = isDoubleTime ? Math.abs(doubleSin) : clock.downbeatSnap;

  let turnScaleX = cur.back ? -1 : 1;
  let spinHop = 0;
  motion.spinProgress = -1;
  if (cur.move === 'spin') {
    const raw = Math.cos(countFrac * Math.PI * 2);
    turnScaleX = Math.abs(raw) < M.SPIN_MIN_SCALE_X ? Math.sign(raw || 1) * M.SPIN_MIN_SCALE_X : raw;
    spinHop = Math.sin(countFrac * Math.PI) * M.SPIN_HOP_PX;
    motion.spinProgress = countFrac;
  }

  let lx = lerpNum(prev.lx, cur.lx, g);
  let ly = lerpNum(prev.ly, cur.ly, g);
  let rx = lerpNum(prev.rx, cur.rx, g);
  let ry = lerpNum(prev.ry, cur.ry, g);
  let headTilt = lerpNum(prev.tilt, cur.tilt, g) + halfBeatSin * 0.05 * amp;
  let swayExtra = 0;

  const m = g;
  reusableMoveState.lx = lx;
  reusableMoveState.ly = ly;
  reusableMoveState.rx = rx;
  reusableMoveState.ry = ry;
  reusableMoveState.headTilt = headTilt;
  reusableMoveState.swayExtra = swayExtra;
  reusableMoveState.hipLean = hipLean;
  reusableMoveState.leftHandPop = 0;
  reusableMoveState.rightHandPop = 0;
  reusableMoveState.customBobPulse = null;

  const handledSignature = applySignatureMoveMotion(
    cur.move,
    clock,
    beatInCount,
    amp,
    m,
    reusableMoveState
  );

  if (handledSignature) {
    lx = reusableMoveState.lx;
    ly = reusableMoveState.ly;
    rx = reusableMoveState.rx;
    ry = reusableMoveState.ry;
    headTilt = reusableMoveState.headTilt;
    swayExtra = reusableMoveState.swayExtra;
    hipLean = reusableMoveState.hipLean;
    if (reusableMoveState.leftHandPop > 0) motion.leftHandPop = reusableMoveState.leftHandPop;
    if (reusableMoveState.rightHandPop > 0) motion.rightHandPop = reusableMoveState.rightHandPop;
    if (reusableMoveState.customBobPulse !== null) bobPulse = reusableMoveState.customBobPulse;
  } else {
    const isLeftHigher = ly < ry;
    switch (cur.move) {
      case 'wiper': {
        const sweep = Math.sin(beatPhase) * 26 * m;
        const lift = Math.abs(Math.cos(beatPhase)) * 6 * m;
        lx += sweep;
        rx += sweep;
        ly -= lift;
        ry -= lift;
        headTilt += Math.sin(beatPhase) * 0.1 * m;
        break;
      }
      case 'run':
        lx += doubleSin * 3 * m;
        rx -= doubleSin * 3 * m;
        break;
      case 'seal': {
        const flip = (Math.floor(beatPos) % 2 === 0 ? 1 : -1) * 6 * m;
        ly += flip;
        ry -= flip;
        break;
      }
      case 'pump':
        if (ly < 0) ly -= clock.downbeatSnap * 9 * m;
        if (ry < 0) ry -= clock.downbeatSnap * 9 * m;
        break;
      case 'clap':
        lx += absBeat * 9 * m;
        rx -= absBeat * 9 * m;
        break;
      case 'rub':
        lx += doubleCos * 6 * m;
        ly += doubleSin * 5 * m;
        rx -= doubleCos * 6 * m;
        ry -= doubleSin * 5 * m;
        break;
      case 'scrub':
        lx += doubleSin * 9 * m;
        rx -= doubleSin * 9 * m;
        break;
      case 'chop':
        if (isLeftHigher) ly += (1 - absBeat) * 30 * m;
        else ry += (1 - absBeat) * 30 * m;
        break;
      case 'wag':
        if (isLeftHigher) lx += doubleSin * 8 * m;
        else rx += doubleSin * 8 * m;
        break;
      case 'shake': {
        const shake = Math.sin(beatPhase * 4) * 4 * m;
        lx += shake;
        ly -= shake;
        rx += shake;
        ry += shake;
        break;
      }
      case 'roll':
        lx += Math.cos(beatPhase) * 9 * m;
        ly += Math.sin(beatPhase) * 7 * m;
        rx -= Math.cos(beatPhase) * 9 * m;
        ry -= Math.sin(beatPhase) * 7 * m;
        break;
      case 'shimmy':
        swayExtra += Math.sin(beatPhase * 4) * 3 * m;
        break;
      case 'pikki': {
        if (beatInCount % 2 === 1) {
          const highX = rx;
          const highY = ry;
          rx = -lx;
          ry = ly;
          lx = -highX;
          ly = highY;
        }
        const isRightRaised = ry < ly;
        const pump = clock.downbeatSnap * M.PIKKI_PUMP_PX * m;
        if (isRightRaised) {
          ry -= pump;
          motion.rightHandPop = clock.downbeatSnap;
        } else {
          ly -= pump;
          motion.leftHandPop = clock.downbeatSnap;
        }
        hipLean = (isRightRaised ? 1 : -1) * M.PIKKI_HIP_LEAN * m;
        break;
      }
      // The drawing hand is the right one, or the left one when the shot is mirrored toward a right target
      case 'draw':
        if (isCupidMirrored) lx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX * m;
        else rx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX * m;
        break;
      case 'release':
        if (countFrac >= DANCE_CUES.CUPID.RELEASE_AT) {
          if (isCupidMirrored) {
            lx -= M.RELEASE_SNAP_PX;
            ly -= M.RELEASE_LIFT_PX;
          } else {
            rx += M.RELEASE_SNAP_PX;
            ry -= M.RELEASE_LIFT_PX;
          }
        } else if (isCupidMirrored) {
          lx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX;
        } else {
          rx += Math.sin(beatPhase * 12) * M.DRAW_TREMBLE_PX;
        }
        break;
      case 'flick': {
        const leftPop = beatSin > 0 ? beatSin * beatSin : 0;
        const rightPop = beatSin < 0 ? beatSin * beatSin : 0;
        motion.leftHandPop = leftPop;
        motion.rightHandPop = rightPop;
        ly -= leftPop * M.FLICK_PX * m;
        ry -= rightPop * M.FLICK_PX * m;
        headTilt += (rightPop - leftPop) * 0.12 * amp;
        break;
      }
      case 'hug':
        headTilt += halfBeatSin * 0.1 * m;
        swayExtra += halfBeatSin * 4 * m;
        break;
      default:
        break;
    }
  }

  target.bounceY = (-bobPulse * bounce + crouch - spinHop) * amp;
  target.swayX = (hipLean * T.BODY_LEAN_PX + halfBeatSin * 3 + swayExtra) * amp;
  target.headTiltRad = headTilt;
  target.turnScaleX = turnScaleX;
  const hipWave = cur.back ? doubleSin * T.BOOTY_SHAKE_PX : halfBeatSin * T.HIP_SWAY_PX;
  target.hipShakeX = (hipLean * T.HIP_LEAN_PX + hipWave * hipSway) * amp;
  target.hipTiltRad = (target.hipShakeX / T.BOOTY_SHAKE_PX) * 0.16;
  target.legBeatOffset = stepWave * kick * T.LEG_KICK_PX * amp;
  target.peekDir = cur.back ? (halfBeatSin >= 0 ? 1 : -1) : 0;

  const cx = BARISTA_CENTER_X + target.swayX;
  const torsoY = BARISTA_TORSO_Y + target.bounceY;
  if (style === 'heart_sway') {
    // Bắn Tim: both arms turn around the torso so the bow points at the target (also up / down)
    const prevIndex = count === 0 ? poseCount : (count - 1) % poses.length;
    const isCurBow = isCupidBowCount(poseCount);
    const isPrevBow = isCupidBowCount(prevIndex);
    const aimWeight = isCurBow && isPrevBow ? 1 : isCurBow ? g : isPrevBow ? 1 - g : 0;
    if (aimWeight > 0) {
      const base = isCupidMirrored ? CUPID_BOW_BASE_ANGLE_RIGHT : CUPID_BOW_BASE_ANGLE_LEFT;
      const rot = wrapAngleRad(resolveCupidAimAngle(cx, torsoY) - base) * aimWeight;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const nlx = lx * cos - ly * sin;
      ly = lx * sin + ly * cos;
      lx = nlx;
      const nrx = rx * cos - ry * sin;
      ry = rx * sin + ry * cos;
      rx = nrx;
    }
  }
  setHandTargets(cx + lx * turnScaleX, torsoY + ly, cx + rx * turnScaleX, torsoY + ry);
  const isRaised = ly < 0 || ry < 0;
  setElbowBias(isRaised ? 16 : 12, isRaised ? 10 : 14);
}

/** Overhead heart arch (cubic arms from the shoulders, hands meeting above the head), from the smoothed hands. */
function writeHeartArchFromHands(motion: DanceMotion): void {
  const c = motion.heartArchCubic;
  const cx = BARISTA_CENTER_X + motion.swayX;
  const headY = BARISTA_HEAD_Y + motion.bounceY;
  c.cp1Lx = cx - HEART_ARCH.CP1_DX;
  c.cp1Ly = headY + HEART_ARCH.CP1_DY;
  c.cp2Lx = cx - HEART_ARCH.CP2_DX;
  c.cp2Ly = headY + HEART_ARCH.CP2_DY;
  c.endLx = motion.leftHandX;
  c.endLy = motion.leftHandY;
  c.cp1Rx = cx + HEART_ARCH.CP1_DX;
  c.cp1Ry = headY + HEART_ARCH.CP1_DY;
  c.cp2Rx = cx + HEART_ARCH.CP2_DX;
  c.cp2Ry = headY + HEART_ARCH.CP2_DY;
  c.endRx = motion.rightHandX;
  c.endRy = motion.rightHandY;
}

const HEART_ARCH = {
  CP1_DX: 96,
  CP1_DY: 6,
  CP2_DX: 52,
  CP2_DY: -80,
} as const;

/**
 * Mirrors this frame's dance targets around the barista's center (dance variant): hands, elbows, hand shapes,
 * pops, sway, tilts, kicks and peeks swap sides. Done on the targets, so the joint smoothing stays continuous.
 */
function mirrorDanceTargets(motion: DanceMotion): void {
  const t = reusableTargetMotion;
  const leftX = t.leftHandX;
  const leftY = t.leftHandY;
  t.leftHandX = 2 * BARISTA_CENTER_X - t.rightHandX;
  t.leftHandY = t.rightHandY;
  t.rightHandX = 2 * BARISTA_CENTER_X - leftX;
  t.rightHandY = leftY;
  const leftBiasX = t.leftElbowBiasX;
  const leftBiasY = t.leftElbowBiasY;
  t.leftElbowBiasX = -t.rightElbowBiasX;
  t.leftElbowBiasY = t.rightElbowBiasY;
  t.rightElbowBiasX = -leftBiasX;
  t.rightElbowBiasY = leftBiasY;
  const leftForeX = t.leftForearmX;
  const leftForeY = t.leftForearmY;
  t.leftForearmX = -t.rightForearmX;
  t.leftForearmY = t.rightForearmY;
  t.rightForearmX = -leftForeX;
  t.rightForearmY = leftForeY;
  t.swayX = -t.swayX;
  t.headTiltRad = -t.headTiltRad;
  t.hipShakeX = -t.hipShakeX;
  t.hipTiltRad = -t.hipTiltRad;
  t.legBeatOffset = -t.legBeatOffset;
  t.peekDir = -t.peekDir;
  t.bodyLeanRad = -t.bodyLeanRad;
  mirrorDanceLegFrame(reusableDanceLegTarget);
  const leftShape = motion.leftHandShape;
  motion.leftHandShape = motion.rightHandShape;
  motion.rightHandShape = leftShape;
  const leftPop = motion.leftHandPop;
  motion.leftHandPop = motion.rightHandPop;
  motion.rightHandPop = leftPop;
}

export function stepDanceKinematics(
  isDancing: boolean,
  danceStyle: DanceStyle,
  danceStartedAt: number,
  elapsedSec: number,
  dtSec: number
): DanceMotion {
  const motion = reusableDanceMotion;
  motion.style = danceStyle;
  motion.leftHandPop = 0;
  motion.rightHandPop = 0;
  motion.leftHandShape = 'round';
  motion.rightHandShape = 'round';
  motion.face = 'happy';
  motion.poseCount = 0;
  motion.countFrac = 0;
  motion.spinProgress = -1;
  motion.showCenterHeart = false;
  motion.heartArchCubic.enabled = false;
  motion.ninjaPhase = 0;
  motion.ninjaCloneSeal = 0;
  motion.ninjaPoof = 0;
  motion.ninjaPhase3Sec = 0;
  motion.ninjaSnap = 0;
  motion.ninjaSmokeCue = false;
  // Forearm locks are set only by the beat dances that author them (applyBeatDanceFrame)
  reusableTargetMotion.leftForearmX = 0;
  reusableTargetMotion.leftForearmY = 0;
  reusableTargetMotion.rightForearmX = 0;
  reusableTargetMotion.rightForearmY = 0;
  const variant = resolveDanceVariant(danceStyle, isDancing ? danceStartedAt : 0);
  motion.isMirrored = variant.isMirrored;
  motion.accentColors = variant.accentColors;
  motion.fxSpeedScale = variant.fxSpeedScale;

  if (!isDancing) {
    motion.isDancing = false;
    motion.blend = 0;
    motion.swayX = 0;
    motion.bounceY = 0;
    motion.headTiltRad = 0;
    motion.beatPhase = 0;
    motion.beatPulse = 0;
    motion.beatIndex = 0;
    motion.beatFrac = 0;
    motion.turnScaleX = 1;
    motion.isBackFacing = false;
    motion.hipShakeX = 0;
    motion.hipTiltRad = 0;
    motion.legBeatOffset = 0;
    motion.peekDir = 0;
    motion.bodyLeanRad = 0;
    resetDanceLegFrame(motion.danceLegs);
    return motion;
  }

  const tuner = getPoseTunerState();
  const isTunerActive = Boolean(tuner?.enabled);
  const isTunerPaused = Boolean(isTunerActive && tuner?.isPaused);
  const blend = isTunerActive
    ? 1
    : danceStartedAt > 0
      ? clamp01((Date.now() - danceStartedAt) / GAMEPLAY_LIMITS.DANCE_TRANSITION_MS)
      : 1;

  const amp = DANCE_AMP_MAP[danceStyle] * blend;
  const tunerLocalSec = isTunerActive ? getPoseTunerDanceLocalSec(danceStyle, elapsedSec) : null;
  const audioCurrentTimeSec =
    tunerLocalSec !== null ? tunerLocalSec : sharedSoundEngine.getDanceAudioCurrentTimeSec(danceStyle);
  const clock = resolveDanceBeatClock(danceStyle, audioCurrentTimeSec, danceStartedAt, elapsedSec);
  const { danceLocalSec, beatPhase, halfBeatSin, beatSin, beatCos } = clock;

  motion.isDancing = true;
  motion.blend = blend;
  motion.beatPhase = beatPhase;
  motion.beatPulse = clock.beatPulse;
  motion.beatIndex = clock.beatIndex;
  motion.beatFrac = clock.beatFrac;
  reusableTargetMotion.bodyLeanRad = 0;

  if (danceStyle === 'groove_wave') {
    reusableTargetMotion.swayX = halfBeatSin * 15 * amp;
    reusableTargetMotion.bounceY = -Math.abs(beatSin) * 6.0 * amp;
    reusableTargetMotion.headTiltRad = Math.cos(beatPhase * 0.5) * 0.1 * amp;

    const cx = BARISTA_CENTER_X + reusableTargetMotion.swayX;
    const headY = BARISTA_HEAD_Y + reusableTargetMotion.bounceY;
    // Cascading wave: shoulder -> elbow -> wrist offset across left & right arms (never crosses face)
    const sweepX = Math.sin(beatPhase * 0.5) * 14;
    const leftElbowWave = Math.sin(beatPhase - 0.55);
    const leftWristWave = Math.sin(beatPhase - 1.15);
    const rightElbowWave = Math.sin(beatPhase - 1.85);
    const rightWristWave = Math.sin(beatPhase - 2.45);

    reusableTargetMotion.leftHandX = Math.min(cx - 34, cx - 44 + sweepX);
    reusableTargetMotion.leftHandY = headY - 4 + leftWristWave * 18;
    reusableTargetMotion.rightHandX = Math.max(cx + 34, cx + 44 + sweepX);
    reusableTargetMotion.rightHandY = headY - 4 + rightWristWave * 18;
    reusableTargetMotion.leftElbowBiasX = -14 + leftElbowWave * 4;
    reusableTargetMotion.leftElbowBiasY = 12 + leftElbowWave * 9;
    reusableTargetMotion.rightElbowBiasX = 14 + rightElbowWave * 4;
    reusableTargetMotion.rightElbowBiasY = 12 + rightElbowWave * 9;

    reusableTargetMotion.turnScaleX = 1;
    reusableTargetMotion.hipShakeX = 0;
    reusableTargetMotion.hipTiltRad = 0;
    reusableTargetMotion.legBeatOffset = 0;
    reusableTargetMotion.peekDir = 0;
  } else if (danceStyle === 'lang_la') {
    populateLangLaTargets(clock, amp);
  } else if (danceStyle === 'cuoi_ngua') {
    populateCowboyTargets(clock, amp);
  } else if (danceStyle === 'apt') {
    populateAptTargets(clock, amp);
  } else if (danceStyle === 'hay_hay') {
    populateHeyHeyTargets(clock, amp);
  } else if (danceStyle === 'party_hype') {
    // 138 BPM EDM/Phonk: crisp beat-locked front pumps + spin turn + back hip/booty shake
    populatePartyHypeTargets(danceLocalSec, beatPhase, halfBeatSin, beatSin, beatCos, amp);
  } else {
    populatePatternDanceTargets(danceStyle, clock, amp);
  }
  if (variant.isMirrored) mirrorDanceTargets(motion);

  // Clamp wrist targets strictly within anatomical shoulder reach & counter boundary
  const isTurnScaled =
    danceStyle === 'party_hype' ||
    BEAT_LEVEL_DANCE_STYLES.has(danceStyle) ||
    DANCE_KEY_POSES[danceStyle] !== undefined;
  const shoulderSpan = 36 * (isTurnScaled ? reusableTargetMotion.turnScaleX : 1);
  const targetLeftShoulderX = BARISTA_CENTER_X + reusableTargetMotion.swayX - shoulderSpan;
  const targetRightShoulderX = BARISTA_CENTER_X + reusableTargetMotion.swayX + shoulderSpan;
  const targetShoulderY = BARISTA_TORSO_Y + reusableTargetMotion.bounceY + 22;

  const maxArmReach = WIDE_REACH_DANCE_STYLES.has(danceStyle)
    ? MAX_HEART_ARCH_ARM_REACH
    : MAX_DANCE_ARM_REACH;

  clampDanceWristTarget(
    targetLeftShoulderX,
    targetShoulderY,
    reusableTargetMotion.leftHandX,
    reusableTargetMotion.leftHandY,
    clampedWristScratch,
    maxArmReach
  );
  reusableTargetMotion.leftHandX = clampedWristScratch.x;
  reusableTargetMotion.leftHandY = clampedWristScratch.y;

  clampDanceWristTarget(
    targetRightShoulderX,
    targetShoulderY,
    reusableTargetMotion.rightHandX,
    reusableTargetMotion.rightHandY,
    clampedWristScratch,
    maxArmReach
  );
  reusableTargetMotion.rightHandX = clampedWristScratch.x;
  reusableTargetMotion.rightHandY = clampedWristScratch.y;

  // Smooth joint reset interpolation (~120ms settle when switching styles); snap immediately while pose-tuner paused
  const smoothAlpha = isTunerPaused || dtSec <= 0 ? 1 : clamp01(1 - Math.exp(-18 * dtSec));
  const t = reusableTargetMotion;
  motion.swayX += (t.swayX - motion.swayX) * smoothAlpha;
  motion.bounceY += (t.bounceY - motion.bounceY) * smoothAlpha;
  motion.headTiltRad += (t.headTiltRad - motion.headTiltRad) * smoothAlpha;
  motion.leftHandX += (t.leftHandX - motion.leftHandX) * smoothAlpha;
  motion.leftHandY += (t.leftHandY - motion.leftHandY) * smoothAlpha;
  motion.rightHandX += (t.rightHandX - motion.rightHandX) * smoothAlpha;
  motion.rightHandY += (t.rightHandY - motion.rightHandY) * smoothAlpha;
  motion.leftElbowBiasX += (t.leftElbowBiasX - motion.leftElbowBiasX) * smoothAlpha;
  motion.leftElbowBiasY += (t.leftElbowBiasY - motion.leftElbowBiasY) * smoothAlpha;
  motion.rightElbowBiasX += (t.rightElbowBiasX - motion.rightElbowBiasX) * smoothAlpha;
  motion.rightElbowBiasY += (t.rightElbowBiasY - motion.rightElbowBiasY) * smoothAlpha;
  motion.leftForearmX += (t.leftForearmX - motion.leftForearmX) * smoothAlpha;
  motion.leftForearmY += (t.leftForearmY - motion.leftForearmY) * smoothAlpha;
  motion.rightForearmX += (t.rightForearmX - motion.rightForearmX) * smoothAlpha;
  motion.rightForearmY += (t.rightForearmY - motion.rightForearmY) * smoothAlpha;
  motion.turnScaleX += (t.turnScaleX - motion.turnScaleX) * smoothAlpha;
  motion.hipShakeX += (t.hipShakeX - motion.hipShakeX) * smoothAlpha;
  motion.hipTiltRad += (t.hipTiltRad - motion.hipTiltRad) * smoothAlpha;
  motion.legBeatOffset += (t.legBeatOffset - motion.legBeatOffset) * smoothAlpha;
  motion.peekDir += (t.peekDir - motion.peekDir) * smoothAlpha;
  motion.bodyLeanRad += (t.bodyLeanRad - motion.bodyLeanRad) * (isTunerPaused ? 1 : smoothAlpha * 0.6);
  if (BEAT_LEVEL_DANCE_STYLES.has(danceStyle)) smoothDanceLegFrame(motion.danceLegs, reusableDanceLegTarget, smoothAlpha);
  motion.isBackFacing = motion.turnScaleX < 0;
  if (motion.heartArchCubic.enabled) writeHeartArchFromHands(motion);

  return motion;
}

export function computeDanceMotion(
  isDancing: boolean,
  danceStyle: DanceStyle,
  danceStartedAt: number,
  elapsedSec: number
): DanceMotion {
  if (reusableDanceMotion.isDancing === isDancing && reusableDanceMotion.style === danceStyle) {
    return reusableDanceMotion;
  }
  return stepDanceKinematics(isDancing, danceStyle, danceStartedAt, elapsedSec, 1 / 30);
}

export function computeCharacterBob(
  dance: DanceMotion,
  isWorking: boolean,
  elapsedSec: number,
  rhythmFreq: number
): number {
  if (dance.isDancing) {
    return dance.bounceY;
  }
  if (isWorking) {
    return Math.sin(elapsedSec * rhythmFreq) * 3.4;
  }
  return Math.sin(elapsedSec * 2.05) * 2.0;
}


export function resolveActivePourColor(drink: ActiveDrink): string {
  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  const pourRatio = resolvePourRatio(drink);

  if (pipeline === 'matcha') {
    return pourRatio > MATCHA_MILK_SPLIT_RATIO
      ? (recipe.layers.topColor ?? recipe.baseColor)
      : recipe.layers.bottomColor;
  }
  if (pipeline === 'soda') {
    return resolveSodaPourRatio(drink) > SODA_SYRUP_SPLIT_RATIO
      ? (recipe.layers.topColor ?? recipe.baseColor)
      : recipe.layers.bottomColor;
  }
  if (recipe.id === 'coconut_coffee') {
    return drink.progress < 70 ? recipe.layers.bottomColor : (recipe.layers.topColor ?? recipe.baseColor);
  }
  if (pipeline === 'coffee' || pipeline === 'cacao') {
    return recipe.layers.topColor ?? recipe.layers.bottomColor;
  }
  if (pipeline === 'milktea_boba') {
    return recipe.layers.bottomColor;
  }
  return recipe.baseColor;
}

export function resolveActivePourVessel(drink: ActiveDrink): PourVesselKind {
  const recipe = RECIPE_MAP[drink.recipeId];
  const pipeline = recipe.recipeType;
  const pourRatio = resolvePourRatio(drink);

  if (pipeline === 'matcha') {
    return pourRatio <= MATCHA_MILK_SPLIT_RATIO ? 'oatside_milk' : 'chasen';
  }
  if (recipe.id === 'coconut_coffee') {
    return drink.progress < 70 ? 'shaker' : 'steel_pitcher';
  }
  if (recipe.milkFirstWhisk) {
    return 'measuring_jug';
  }
  if (drinkUsesShaker(drink)) {
    return 'shaker';
  }
  if (pipeline === 'coffee' || pipeline === 'cacao') {
    return 'steel_pitcher';
  }
  if (pipeline === 'soda') {
    return resolveSodaPourRatio(drink) <= SODA_SYRUP_SPLIT_RATIO ? 'measuring_jug' : 'soda_pour';
  }
  if (pipeline === 'juice_smoothie') {
    return 'measuring_jug';
  }
  if (pipeline === 'fruit_tea' && !recipe.usesShaker) {
    return 'measuring_jug';
  }
  return 'shaker';
}

export function resolveBrewAction(drink: ActiveDrink | null): BrewPhaseAction | null {
  if (!drink || drink.phase !== 'BREWING') {
    return null;
  }
  return getBrewStep(drink.progress, drink.recipeId).action;
}

export function computeRushMoodMotion(
  isTiredPose: boolean,
  rushAction: RushBanterKind,
  elapsedSec: number
): { bobOffset: number; headTilt: number } {
  if (!isTiredPose) {
    return { bobOffset: 0, headTilt: 0 };
  }
  if (rushAction === 'SELF_CHEER') {
    return {
      bobOffset: -Math.abs(Math.sin(elapsedSec * 7.2)) * 5.5,
      headTilt: Math.sin(elapsedSec * 5) * 0.05,
    };
  }
  return {
    bobOffset: 3.5 + Math.sin(elapsedSec * 4.2) * 2.2,
    headTilt: Math.sin(elapsedSec * 2.2) * 0.06,
  };
}
