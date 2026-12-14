import { APT_DANCE } from '@shared/config';
import type { BeatDanceFrame, DanceFace } from './danceChoreography';
import {
  createBeatDanceFrame,
  createBeatRoutine,
  evaluateBeatRoutine,
  routineArms,
  routineKey,
  routineLegMove,
  type RoutineArms,
  type RoutineKey,
} from './danceBeatRoutine';
import { legShape } from './danceLegRig';
import type { DanceBeatClock } from './danceProfiles';

/** Leg move of one beat, as seen on the reference video. */
type AptLegStyle =
  /** Feet apart, knees bouncing on the beat. */
  | 'wide'
  /** Bent forward with the hands on the thighs: wide, deep knees, a deeper bounce (the hair whip). */
  | 'squat'
  /** Step in place: the `liftSide` foot comes up between two beats. */
  | 'step'
  /** Final reach: screen-left leg stretched out, screen-right knee bent. */
  | 'lunge';

type AptKey = RoutineKey<AptLegStyle>;

const arms = routineArms;

function beat(armPose: RoutineArms, legs: AptLegStyle, extra: Partial<Omit<AptKey, 'arms' | 'legs'>> = {}): AptKey {
  return routineKey(armPose, legs, { glide: APT_DANCE.GLIDE_BEATS, face: 'sparkle', crouch: 3 }, extra);
}

const FISTS = { leftHand: 'fist', rightHand: 'fist' } as const;
const PALMS = { leftHand: 'palm', rightHand: 'palm' } as const;
const TUCKED_ELBOWS = { leftElbowBiasX: -20, leftElbowBiasY: 10, rightElbowBiasX: 20, rightElbowBiasY: 10 } as const;

// Arm poses, named after what the reference video shows (b = beat of the video's grid, 0.350 s + n x 0.4027 s)

/** Forearms locked level, fists toward the middle (elbows out to the sides): the APT. stack / folded arms. */
const LEVEL_FOREARMS = { lfx: 1, lfy: 0, rfx: -1, rfy: 0 } as const;

/**
 * b0-b7: the signature "APT." hand-over-hand tower: fists stacked on level forearms in front of the chest, elbows
 * out wide. Floor `floor` (0..3): the fist that was below jumps on top, one floor higher, up to the chin.
 */
function stackArms(floor: number): RoutineArms {
  const topY = APT_DANCE.STACK_TOP_Y - floor * APT_DANCE.STACK_FLOOR_PX;
  const lowY = topY + APT_DANCE.STACK_FIST_GAP_PX;
  const isLeftOnTop = floor % 2 === 0;
  return arms(-1, isLeftOnTop ? topY : lowY, 1, isLeftOnTop ? lowY : topY, { ...LEVEL_FOREARMS, ...FISTS });
}
/** b3.5, b7.5: the tower falls open, palms up by the hips. */
const OPEN_LOW = arms(-58, 50, 58, 50, { leftElbowBiasX: -8, leftElbowBiasY: 10, rightElbowBiasX: 8, rightElbowBiasY: 10, ...PALMS });
/** b8-b12: arms folded across the chest. */
const ARMS_FOLDED = arms(24, 36, -24, 30, {
  leftElbowBiasX: -24, leftElbowBiasY: 4, rightElbowBiasX: 24, rightElbowBiasY: 4, ...LEVEL_FOREARMS,
});
/** b13-b28: bent forward, hands on the thighs. */
const HANDS_ON_THIGHS = arms(-38, 102, 38, 102, { leftElbowBiasX: -14, leftElbowBiasY: 0, rightElbowBiasX: 14, rightElbowBiasY: 0 });
/** b29: standing up, arms swinging down by the sides. */
const ARMS_DOWN = arms(-44, 68, 44, 68, { leftElbowBiasX: -10, leftElbowBiasY: 4, rightElbowBiasX: 10, rightElbowBiasY: 4 });
/** b30-b44: hands on the hips, elbows out. */
const HANDS_ON_HIPS = arms(-48, 58, 48, 58, { leftElbowBiasX: -30, leftElbowBiasY: -10, rightElbowBiasX: 30, rightElbowBiasY: -10 });
/** b45-b49, b56-b60: jogging arms, the fist opposite the lifted foot forward at the chest. */
function jogArms(liftSide: number): RoutineArms {
  const isLeftForward = liftSide > 0;
  return arms(isLeftForward ? -14 : -40, isLeftForward ? 26 : 62, isLeftForward ? 40 : 14, isLeftForward ? 62 : 26, {
    ...TUCKED_ELBOWS,
    ...FISTS,
  });
}
/** b50-b55: swinging steps, the arm opposite the lifted foot flung out to the side at shoulder height. */
function swingArms(liftSide: number): RoutineArms {
  const isLeftOut = liftSide > 0;
  return arms(isLeftOut ? -96 : -30, isLeftOut ? 16 : 40, isLeftOut ? 30 : 96, isLeftOut ? 40 : 16, {
    leftElbowBiasX: isLeftOut ? -4 : -18,
    leftElbowBiasY: isLeftOut ? 6 : 10,
    rightElbowBiasX: isLeftOut ? 18 : 4,
    rightElbowBiasY: isLeftOut ? 10 : 6,
    ...FISTS,
  });
}
/** b61: palms pressed together under the chin. */
const CLASP_CHIN = arms(-5, 8, 5, 8, { ...TUCKED_ELBOWS, ...PALMS });
/** b62-b64: both palms pillowed against one cheek (`side` -1 = screen-left), the head resting on them. */
function cheekPillowArms(side: number): RoutineArms {
  return arms(side * 50 - 5, -16, side * 50 + 5, -8, {
    leftElbowBiasX: side < 0 ? -10 : -22,
    leftElbowBiasY: 14,
    rightElbowBiasX: side < 0 ? 22 : 10,
    rightElbowBiasY: 14,
    ...PALMS,
  });
}
/** b65-b68: double flex, fists by the head, elbows out; the `high` side's fist goes up higher. */
function flexArms(high: number): RoutineArms {
  return arms(-48, high < 0 ? -40 : -22, 48, high > 0 ? -40 : -22, {
    leftElbowBiasX: -26,
    leftElbowBiasY: 20,
    rightElbowBiasX: 26,
    rightElbowBiasY: 20,
    ...FISTS,
  });
}
/** b69-b71: shrug, palms up out by the hips. */
const SHRUG = arms(-72, 34, 72, 34, { leftElbowBiasX: -4, leftElbowBiasY: 16, rightElbowBiasX: 4, rightElbowBiasY: 16, ...PALMS });
/** b72-b74: screen-left arm pointing far out to the side, the other fist at the chest. */
function pointArms(reachY: number): RoutineArms {
  return arms(-104, reachY, 4, 32, {
    leftElbowBiasX: 0,
    leftElbowBiasY: 4,
    rightElbowBiasX: 20,
    rightElbowBiasY: 10,
    leftHand: 'point',
    rightHand: 'fist',
  });
}
/** b75 (finale): finger hearts under the chin. */
const FINGER_HEARTS_CHIN = arms(-20, 18, 20, 18, { ...TUCKED_ELBOWS, leftHand: 'finger_heart', rightHand: 'finger_heart' });

/** Hip sway side of beat `i` of a section (alternates every beat, starting screen-left). */
function swaySide(i: number): number {
  return i % 2 === 0 ? -1 : 1;
}

/** b0-b3 / b4-b7: one tower of four floors with the knees bouncing, falling open on the "and" of the last floor. */
function stackTower(): AptKey[] {
  return Array.from({ length: APT_DANCE.STACK_FLOORS }, (_, floor) => {
    const isLastFloor = floor === APT_DANCE.STACK_FLOORS - 1;
    return beat(stackArms(floor), 'wide', {
      off: isLastFloor ? OPEN_LOW : null,
      pop: true,
      weight: swaySide(floor) * 0.5,
      tilt: swaySide(floor) * -0.08,
      face: isLastFloor ? 'wink' : 'sparkle',
      glide: 0.45,
      hopArcPx: APT_DANCE.STACK_HOP_ARC_PX,
    });
  });
}

/** Faces of the arms-folded beats: a sassy kiss / wink swap. */
const FOLD_FACES: readonly DanceFace[] = ['kissy', 'wink', 'kissy', 'wink', 'sparkle'];

/** Faces of each four beats on the hips: two sparkly beats, a wink, a kiss. */
const HIPS_FACES: readonly DanceFace[] = ['sparkle', 'sparkle', 'wink', 'kissy'];

/** Steps in place: `count` beats, the lifted foot swapping each beat; `armsOf` gives the arms of a lifted side. */
function stepBeats(count: number, firstLift: number, armsOf: (liftSide: number) => RoutineArms, face: DanceFace): AptKey[] {
  return Array.from({ length: count }, (_, i) => {
    const liftSide = i % 2 === 0 ? firstLift : -firstLift;
    return beat(armsOf(liftSide), 'step', { liftSide, crouch: 1, weight: -liftSide * 0.4, tilt: liftSide * 0.05, face });
  });
}

/**
 * "Tháp Tay Funky": one key per beat of the reference video (routine beat r = video beat r; dance-apt.mp3 starts
 * on that beat, 13.995 s). 76 beats = 38 counts; DANCE_CUES.APT beat ranges follow it.
 */
const APT_ROUTINE: readonly AptKey[] = [
  // b0-b7: tháp tay — two towers of four fists, knees bouncing, hips swaying
  ...stackTower(),
  ...stackTower(),
  // b8-b12: arms folded, sassy sway
  ...FOLD_FACES.map((face, i) =>
    beat(ARMS_FOLDED, 'wide', { weight: swaySide(i) * 0.6, tilt: swaySide(i) * 0.1, lean: swaySide(i) * 0.03, face })
  ),
  // b13-b28: bent forward with the hands on the thighs, the head (hair) whipping side to side on every beat
  ...Array.from({ length: 16 }, (_, i) =>
    beat(HANDS_ON_THIGHS, 'squat', {
      crouch: 14,
      weight: swaySide(i) * 0.4,
      lean: swaySide(i) * 0.04,
      tilt: swaySide(i) * APT_DANCE.HAIR_WHIP_TILT_RAD,
      face: i % 4 === 3 ? 'wink' : 'giggle',
      glide: 0.5,
    })
  ),
  // b29: stand up, arms swinging down
  beat(ARMS_DOWN, 'wide', { crouch: 2, tilt: 0.06, glide: 0.6 }),
  // b30-b44: hands on the hips, bouncing, hips swaying
  ...Array.from({ length: 15 }, (_, i) =>
    beat(HANDS_ON_HIPS, 'wide', {
      weight: swaySide(i) * 0.5,
      tilt: swaySide(i) * 0.09,
      face: HIPS_FACES[i % HIPS_FACES.length],
    })
  ),
  // b45-b60: stepping in place — jogging arms, swinging arms, jogging arms
  ...stepBeats(5, -1, jogArms, 'sparkle'),
  ...stepBeats(6, -1, swingArms, 'giggle'),
  ...stepBeats(5, -1, jogArms, 'sparkle'),
  // b61-b64: palms under the chin, then pillowed on one cheek, then the other (cute sleepy tilt)
  beat(CLASP_CHIN, 'wide', { crouch: 2, face: 'sparkle' }),
  beat(cheekPillowArms(-1), 'wide', { tilt: -0.24, weight: -0.4, face: 'blush' }),
  beat(cheekPillowArms(-1), 'wide', { tilt: -0.26, weight: -0.5, face: 'blush' }),
  beat(cheekPillowArms(1), 'wide', { tilt: 0.24, weight: 0.4, face: 'blush' }),
  // b65-b68: double flex, one fist pumping higher on each beat
  ...[-1, 1, -1, 1].map((high) =>
    beat(flexArms(high), 'wide', { pop: true, weight: high * 0.3, tilt: high * -0.06, face: 'wink' })
  ),
  // b69-b71: shrug, the head tipping side to side
  ...[0, 1, 2].map((i) => beat(SHRUG, 'wide', { crouch: 4, tilt: swaySide(i) * 0.14, weight: swaySide(i) * 0.3, face: 'giggle' })),
  // b72-b74: pointing far out to screen-left, the arm sweeping up
  beat(pointArms(16), 'lunge', { weight: -0.5, lean: -0.07, turn: 0.9, tilt: -0.08, face: 'idol', glide: 0.5 }),
  beat(pointArms(6), 'lunge', { weight: -0.5, lean: -0.08, turn: 0.9, tilt: -0.1, face: 'idol' }),
  beat(pointArms(-6), 'lunge', { weight: -0.5, lean: -0.09, turn: 0.9, tilt: -0.1, face: 'idol' }),
  // b75: finale, finger hearts under the chin with a kiss (held to the end)
  beat(FINGER_HEARTS_CHIN, 'wide', { pop: true, crouch: 2, tilt: 0.12, face: 'kissy', glide: 0.5 }),
];

const APT_LEG_MOVES: Readonly<Record<AptLegStyle, ReturnType<typeof routineLegMove>>> = {
  wide: routineLegMove(legShape(25, 5), legShape(25, 5), APT_DANCE.BOUNCE_PX),
  squat: routineLegMove(legShape(34, 14), legShape(34, 14), APT_DANCE.HAIR_WHIP_BOUNCE_PX),
  step: routineLegMove(legShape(13, 2), legShape(13, 2), APT_DANCE.BOUNCE_PX, true),
  lunge: routineLegMove(legShape(40, 0), legShape(18, 9), 0),
};

const APT_BEAT_ROUTINE = createBeatRoutine(APT_ROUTINE, APT_LEG_MOVES, APT_DANCE);

export function createAptFrame(): BeatDanceFrame {
  return createBeatDanceFrame('sparkle', 'fist');
}

/**
 * Choreography evaluator for "Tháp Tay Funky" (style `apt`), one key per beat (APT_ROUTINE), measured on the
 * reference video: the knees bounce on every beat, the fist tower gains a floor per beat, the steps lift a foot
 * between two beats (danceBeatRoutine.ts).
 */
export function evaluateAptChoreography(
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: BeatDanceFrame
): void {
  evaluateBeatRoutine(APT_BEAT_ROUTINE, clock, centerX, torsoBaseY, amp, out);
}
