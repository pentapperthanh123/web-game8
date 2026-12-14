import { APT_DANCE } from '@shared/config';
import { degToRad } from '../core/character/characterTuning';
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

/** Forearms sloped gently up-in from rib-level elbows (~±46, 42..56), matching the real Apateu hand stack. */
const UP_IN_FOREARMS = { lfx: 0.94, lfy: -0.34, rfx: -0.94, rfy: -0.34 } as const;
const LEVEL_FOREARMS = { lfx: 1, lfy: 0, rfx: -1, rfy: 0 } as const;
const STACK_POSE = {
  TOP_Y: 28,
  TOP_ALT_OFFSET_Y: -2,
  BOTTOM_GAP_PX: 14,
  HAND_X_OFFSET: 6,
  PULL_OUT_X: 56,
  PULL_OUT_Y: 36,
  WAIT_X: 16,
  WAIT_Y: 30,
  OPEN_FLAT_X: 62,
  OPEN_FLAT_Y: 32,
  GLIDE_BEATS: 0.42,
  SWAY_WEIGHT: 0.55,
  HEAD_TILT_DEG: -7,
  TORSO_LEAN_DEG: -2.5,
} as const;

/**
 * Iconic "A-pa-teu" chest-height flat-hand swap (verified against Rosé's Short, Miss Samantha's tutorial,
 * and Korean Apateu game rules): open flat palms (`flatPalmDown`) slap alternately on top at chest height
 * with elbows tucked down-out beside the ribs — never fists climbing over the chin.
 */
function stackArms(floor: number): RoutineArms {
  const topY = STACK_POSE.TOP_Y + (floor % 2 === 0 ? 0 : STACK_POSE.TOP_ALT_OFFSET_Y);
  const lowY = topY + STACK_POSE.BOTTOM_GAP_PX;
  const isLeftOnTop = floor % 2 === 0;
  return arms(
    -STACK_POSE.HAND_X_OFFSET,
    isLeftOnTop ? topY : lowY,
    STACK_POSE.HAND_X_OFFSET,
    isLeftOnTop ? lowY : topY,
    { ...UP_IN_FOREARMS, ...PALMS }
  );
}

/** Off-beat pull-out: the bottom palm slides wide out to its side before slapping back onto the top. */
function stackPullOutArms(isLeftPulledOut: boolean): RoutineArms {
  const lx = isLeftPulledOut ? -STACK_POSE.PULL_OUT_X : -STACK_POSE.WAIT_X;
  const ly = isLeftPulledOut ? STACK_POSE.PULL_OUT_Y : STACK_POSE.WAIT_Y;
  const rx = isLeftPulledOut ? STACK_POSE.WAIT_X : STACK_POSE.PULL_OUT_X;
  const ry = isLeftPulledOut ? STACK_POSE.WAIT_Y : STACK_POSE.PULL_OUT_Y;
  return arms(lx, ly, rx, ry, {
    leftElbowBiasX: -12,
    leftElbowBiasY: 22,
    rightElbowBiasX: 12,
    rightElbowBiasY: 22,
    ...PALMS,
  });
}

/** End of a 4-beat "A-pa-teu" stack: both palms pull open flat to the sides before the next phrase. */
const OPEN_FLAT = arms(-STACK_POSE.OPEN_FLAT_X, STACK_POSE.OPEN_FLAT_Y, STACK_POSE.OPEN_FLAT_X, STACK_POSE.OPEN_FLAT_Y, {
  leftElbowBiasX: -12,
  leftElbowBiasY: 22,
  rightElbowBiasX: 12,
  rightElbowBiasY: 22,
  ...PALMS,
});
/** b8-b12: arms folded across the chest with wide flared elbows (±52). */
const ARMS_FOLDED = arms(-10, 34, 10, 26, { ...LEVEL_FOREARMS, ...FISTS });
/** b13-b15: energetic alternating overhead fist pumps (`side` -1 = left high, +1 = right high). */
function pumpArms(side: number): RoutineArms {
  const isLeftHigh = side < 0;
  if (isLeftHigh) {
    return arms(-52, -38, 10, 30, { leftElbowBiasX: -22, leftElbowBiasY: 12, rfx: -1, rfy: 0, ...FISTS });
  }
  return arms(-10, 30, 52, -38, { lfx: 1, lfy: 0, rightElbowBiasX: 22, rightElbowBiasY: 12, ...FISTS });
}
/** b20-b23: Rosé's double-arm side wave (`side` -1 = swing left, +1 = swing right). */
function roofWaveArms(side: number): RoutineArms {
  const isLeftSwing = side < 0;
  if (isLeftSwing) {
    return arms(-64, 4, 4, 24, { leftElbowBiasX: -20, leftElbowBiasY: 18, rfx: -1, rfy: 0, ...FISTS });
  }
  return arms(-4, 24, 64, 4, { lfx: 1, lfy: 0, rightElbowBiasX: 20, rightElbowBiasY: 18, ...FISTS });
}
/** b28: low clap-prep before bursting into the "FUNK!" V-pump. */
const CLAP_PREP = arms(-18, 36, 18, 36, { leftElbowBiasX: -26, leftElbowBiasY: 8, rightElbowBiasX: 26, rightElbowBiasY: 8, ...PALMS });
/** b29: triumphant double sky V-pump on the "FUNK!" shout. */
const SKY_V_PUMP = arms(-74, -36, 74, -36, { leftElbowBiasX: -18, leftElbowBiasY: 10, rightElbowBiasX: 18, rightElbowBiasY: 10, ...FISTS });
/** b30-b31: lively side-push palm wave (`side` -1 = left out, +1 = right out). */
function sidePushArms(side: number): RoutineArms {
  const isLeftOut = side < 0;
  if (isLeftOut) {
    return arms(-88, -2, 10, 30, { leftElbowBiasX: -8, leftElbowBiasY: 10, rfx: -1, rfy: 0, leftHand: 'palm', rightHand: 'fist' });
  }
  return arms(-10, 30, 88, -2, { lfx: 1, lfy: 0, rightElbowBiasX: 8, rightElbowBiasY: 10, leftHand: 'fist', rightHand: 'palm' });
}
/** b36, b38: crisp palms stacked flat across the chest, elbows wide (±52). */
const CROSS_CHEST = arms(-10, 26, 10, 26, { ...LEVEL_FOREARMS, ...PALMS });
/** b37, b39: cheerful open V-burst palms up. */
const V_BURST = arms(-86, -16, 86, -16, { leftElbowBiasX: -12, leftElbowBiasY: 12, rightElbowBiasX: 12, rightElbowBiasY: 12, ...PALMS });
/** b44: playful double point straight forward launching into the stepping section. */
const DOUBLE_POINT_FWD = arms(-16, 22, 16, 22, { ...TUCKED_ELBOWS, leftHand: 'point', rightHand: 'point' });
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

/** One 4-beat "A-pa-teu" chest-height flat-hand swap sequence: slap-pull-slap-pull-slap-pull-slap-open. */
function stackTower(): AptKey[] {
  return Array.from({ length: APT_DANCE.STACK_FLOORS }, (_, floor) => {
    const isLastFloor = floor === APT_DANCE.STACK_FLOORS - 1;
    const isLeftOnTop = floor % 2 === 0;
    const offArms = isLastFloor ? OPEN_FLAT : stackPullOutArms(!isLeftOnTop);
    const side = swaySide(floor);
    return beat(stackArms(floor), 'wide', {
      off: offArms,
      pop: true,
      weight: side * STACK_POSE.SWAY_WEIGHT,
      tilt: side * degToRad(STACK_POSE.HEAD_TILT_DEG),
      lean: side * degToRad(STACK_POSE.TORSO_LEAN_DEG),
      face: isLastFloor ? 'wink' : 'sparkle',
      glide: STACK_POSE.GLIDE_BEATS,
    });
  });
}

/** Faces of the arms-folded beats: bright sparkle / wink / giggle (avoids closed-eye frown frames mid-dance). */
const FOLD_FACES: readonly DanceFace[] = ['sparkle', 'wink', 'giggle', 'wink', 'sparkle'];

/** Steps in place: `count` beats, the lifted foot swapping each beat; `armsOf` gives the arms of a lifted side. */
function stepBeats(count: number, firstLift: number, armsOf: (liftSide: number) => RoutineArms, face: DanceFace): AptKey[] {
  return Array.from({ length: count }, (_, i) => {
    const liftSide = i % 2 === 0 ? firstLift : -firstLift;
    return beat(armsOf(liftSide), 'step', { liftSide, crouch: 1, weight: -liftSide * 0.4, tilt: liftSide * degToRad(2.9), face });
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
    beat(ARMS_FOLDED, 'wide', { weight: swaySide(i) * 0.6, tilt: swaySide(i) * degToRad(5.7), lean: swaySide(i) * degToRad(1.7), face })
  ),
  // b13-b15: energetic alternating overhead fist pumps (replaces awkward thigh-squat)
  ...[1, -1, 1].map((side) =>
    beat(pumpArms(side), 'wide', { pop: true, weight: side * 0.45, tilt: side * degToRad(-5), face: 'sparkle' })
  ),
  // b16-b19: iconic APT. hand-stack tower repeat (starts on multiple of 4 for 1-2-3-4 badges & SFX)
  ...stackTower(),
  // b20-b23: cheerful roof-raise chorus sway
  ...[0, 1, 2, 3].map((i) =>
    beat(roofWaveArms(swaySide(i)), 'wide', {
      weight: swaySide(i) * 0.5,
      tilt: swaySide(i) * degToRad(-5.5),
      lean: swaySide(i) * degToRad(-2.5),
      face: i % 2 === 0 ? 'giggle' : 'wink',
    })
  ),
  // b24-b27: iconic APT. hand-stack tower repeat (1-2-3-4)
  ...stackTower(),
  // b28-b29: clap prep -> triumphant double sky V-pump on "FUNK!"
  beat(CLAP_PREP, 'wide', { crouch: 5, face: 'sparkle', glide: 0.45 }),
  beat(SKY_V_PUMP, 'wide', { pop: true, crouch: 0, tilt: degToRad(3.4), face: 'idol', glide: 0.5 }),
  // b30-b31: lively side-push palm wave (replaces stiff hands-on-hips)
  beat(sidePushArms(-1), 'wide', { weight: -0.5, tilt: degToRad(-4.5), face: 'sparkle' }),
  beat(sidePushArms(1), 'wide', { weight: 0.5, tilt: degToRad(4.5), face: 'wink' }),
  // b32-b35: iconic APT. hand-stack tower repeat (1-2-3-4)
  ...stackTower(),
  // b36-b39: crisp chest-cross to open V-burst
  beat(CROSS_CHEST, 'wide', { weight: -0.4, tilt: degToRad(-4), face: 'sparkle' }),
  beat(V_BURST, 'wide', { pop: true, weight: 0.4, tilt: degToRad(4), face: 'wink' }),
  beat(CROSS_CHEST, 'wide', { weight: -0.4, tilt: degToRad(-4), face: 'giggle' }),
  beat(V_BURST, 'wide', { pop: true, weight: 0.4, tilt: degToRad(4), face: 'idol' }),
  // b40-b43: iconic APT. hand-stack tower repeat (1-2-3-4)
  ...stackTower(),
  // b44: playful double point forward into the stepping section
  beat(DOUBLE_POINT_FWD, 'wide', { pop: true, face: 'wink' }),
  // b45-b60: stepping in place — jogging arms, swinging arms, jogging arms
  ...stepBeats(5, -1, jogArms, 'sparkle'),
  ...stepBeats(6, -1, swingArms, 'giggle'),
  ...stepBeats(5, -1, jogArms, 'sparkle'),
  // b61-b64: palms under the chin, then pillowed on one cheek, then the other (cute sleepy tilt)
  beat(CLASP_CHIN, 'wide', { crouch: 2, face: 'sparkle' }),
  beat(cheekPillowArms(-1), 'wide', { tilt: degToRad(-13.8), weight: -0.4, face: 'blush' }),
  beat(cheekPillowArms(-1), 'wide', { tilt: degToRad(-14.9), weight: -0.5, face: 'blush' }),
  beat(cheekPillowArms(1), 'wide', { tilt: degToRad(13.8), weight: 0.4, face: 'blush' }),
  // b65-b68: double flex, one fist pumping higher on each beat
  ...[-1, 1, -1, 1].map((high) =>
    beat(flexArms(high), 'wide', { pop: true, weight: high * 0.3, tilt: high * degToRad(-3.4), face: 'wink' })
  ),
  // b69-b71: shrug, the head tipping side to side
  ...[0, 1, 2].map((i) => beat(SHRUG, 'wide', { crouch: 4, tilt: swaySide(i) * degToRad(8), weight: swaySide(i) * 0.3, face: 'giggle' })),
  // b72-b74: pointing far out to screen-left, the arm sweeping up
  beat(pointArms(16), 'lunge', { weight: -0.5, lean: degToRad(-4), turn: 0.9, tilt: degToRad(-4.6), face: 'idol', glide: 0.5 }),
  beat(pointArms(6), 'lunge', { weight: -0.5, lean: degToRad(-4.6), turn: 0.9, tilt: degToRad(-5.7), face: 'idol' }),
  beat(pointArms(-6), 'lunge', { weight: -0.5, lean: degToRad(-5.2), turn: 0.9, tilt: degToRad(-5.7), face: 'idol' }),
  // b75: finale, finger hearts under the chin with a kiss (held to the end)
  beat(FINGER_HEARTS_CHIN, 'wide', { pop: true, crouch: 2, tilt: degToRad(6.9), face: 'kissy', glide: 0.5 }),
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
