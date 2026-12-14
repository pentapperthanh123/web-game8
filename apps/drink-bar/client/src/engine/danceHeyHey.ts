import { HEY_HEY_DANCE } from '@shared/config';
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
type HeyHeyLegStyle =
  /** Feet a little apart, light knee bounce. */
  | 'bounce'
  /** Fist pumps: wider, knees bending deeper on every beat. */
  | 'pump'
  /** Hands on the head: hips shaking side to side, knees soft. */
  | 'shake'
  /** Feet together for a spin. */
  | 'spin';

type HeyHeyKey = RoutineKey<HeyHeyLegStyle>;

const arms = routineArms;

function beat(armPose: RoutineArms, legs: HeyHeyLegStyle, extra: Partial<Omit<HeyHeyKey, 'arms' | 'legs'>> = {}): HeyHeyKey {
  return routineKey(armPose, legs, { glide: HEY_HEY_DANCE.GLIDE_BEATS, face: 'sparkle', crouch: 2 }, extra);
}

const FISTS = { leftHand: 'fist', rightHand: 'fist' } as const;
const PALMS = { leftHand: 'palm', rightHand: 'palm' } as const;
const TUCKED_ELBOWS = { leftElbowBiasX: -20, leftElbowBiasY: 10, rightElbowBiasX: 20, rightElbowBiasY: 10 } as const;
const STRAIGHT_ARMS = { leftElbowBiasX: -4, leftElbowBiasY: 4, rightElbowBiasX: 4, rightElbowBiasY: 4 } as const;

// Arm poses, named after what the reference video shows (b = beat of the video's grid, 0.678 s + n x 0.4286 s)

/** b0: fists on the hips. */
const FISTS_ON_HIPS = arms(-46, 56, 46, 56, { leftElbowBiasX: -28, leftElbowBiasY: -8, rightElbowBiasX: 28, rightElbowBiasY: -8, ...FISTS });
/** b0.5-b1: jazz hands, palms out at the waist. */
const JAZZ_LOW = arms(-64, 42, 64, 42, { leftElbowBiasX: -6, leftElbowBiasY: 14, rightElbowBiasX: 6, rightElbowBiasY: 14, ...PALMS });
/** b1.5: jazz hands coming up to the ribs. */
const JAZZ_MID = arms(-58, 24, 58, 24, { leftElbowBiasX: -6, leftElbowBiasY: 16, rightElbowBiasX: 6, rightElbowBiasY: 16, ...PALMS });
/** b2: screen-left arm swinging down across the body, the other arm out low. */
const SWING_ACROSS = arms(14, 62, 66, 50, { leftElbowBiasX: -16, leftElbowBiasY: 8, rightElbowBiasX: 10, rightElbowBiasY: 8, ...PALMS });
/** b3-b5 on the beat: "hey!" — screen-left fist thrown up beside the head, the other arm down. */
const HEY_FIST_UP = arms(-30, -58, 42, 66, {
  leftElbowBiasX: -14, leftElbowBiasY: 8, rightElbowBiasX: 10, rightElbowBiasY: 4, leftHand: 'fist',
});
/** b3.5-b5.5: the hand comes down to a palm by the cheek. */
const PALM_BY_CHEEK = arms(-34, -12, 42, 66, {
  leftElbowBiasX: -10, leftElbowBiasY: 16, rightElbowBiasX: 10, rightElbowBiasY: 4, leftHand: 'palm',
});
/** b6: pointing straight at the camera. */
const POINT_AT_CAMERA = arms(-16, 6, 44, 64, {
  leftElbowBiasX: -12, leftElbowBiasY: 6, rightElbowBiasX: 10, rightElbowBiasY: 4, leftHand: 'point',
});
/**
 * b7-b13 on the beat ("đánh tay"): the `side` fist pumps up by the chin, the other fist down by the hip; the hips
 * swing to the same side.
 */
function pumpArms(side: number): RoutineArms {
  const isLeftUp = side < 0;
  return arms(isLeftUp ? -26 : -40, isLeftUp ? -6 : 62, isLeftUp ? 40 : 26, isLeftUp ? 62 : -6, {
    leftElbowBiasX: isLeftUp ? -20 : -10,
    leftElbowBiasY: isLeftUp ? 20 : 4,
    rightElbowBiasX: isLeftUp ? 10 : 20,
    rightElbowBiasY: isLeftUp ? 4 : 20,
    ...FISTS,
  });
}
/** b7.5-b13.5: both fists bump together in front of the belly between two pumps. */
const FISTS_MEET = arms(-7, 40, 7, 40, { ...TUCKED_ELBOWS, ...FISTS });
/** b14-b16, b19-b20: arms tucked in for a spin. */
const SPIN_TUCK = arms(-30, 38, 30, 38, { ...TUCKED_ELBOWS, ...FISTS });
/** b17-b18: both arms flung open and up ("hey hey!"). */
const ARMS_OPEN_UP = arms(-90, -34, 90, -34, { ...STRAIGHT_ARMS, ...PALMS });
/** b18.5: waving by the cheek, the other arm low. */
const WAVE_BY_CHEEK = arms(-36, -14, 46, 60, {
  leftElbowBiasX: -10, leftElbowBiasY: 16, rightElbowBiasX: 10, rightElbowBiasY: 4, ...PALMS,
});
/** b21: screen-left arm straight up, the other out to the side. */
const ONE_ARM_UP = arms(-34, -82, 80, 8, { ...STRAIGHT_ARMS, ...PALMS });
/** b22: arms swinging down in front. */
const ARMS_SWING_DOWN = arms(-22, 56, 22, 56, { ...TUCKED_ELBOWS, ...PALMS });
/** b22.5-b30: both hands holding the head, elbows out. */
const HANDS_ON_HEAD = arms(-32, -40, 32, -40, {
  leftElbowBiasX: -30, leftElbowBiasY: -4, rightElbowBiasX: 30, rightElbowBiasY: -4, ...PALMS,
});
/** b31 (finale): facing the camera again, arms flung open low. */
const ARMS_FLUNG_LOW = arms(-84, 40, 84, 40, { ...STRAIGHT_ARMS, ...PALMS });

/** Hip / high-fist side of fist pump `i` (b7 = screen-left, then alternating). */
function pumpSide(i: number): number {
  return i % 2 === 0 ? -1 : 1;
}

const PUMP_FACES: readonly DanceFace[] = ['giggle', 'sparkle', 'giggle', 'wink'];

/** b7-b13: fist pumps, one per beat, the fists bumping together on the "and", the hips swinging with the fist. */
function fistPumps(count: number): HeyHeyKey[] {
  return Array.from({ length: count }, (_, i) => {
    const side = pumpSide(i);
    return beat(pumpArms(side), 'pump', {
      off: FISTS_MEET,
      pop: true,
      weight: side,
      lean: side * degToRad(2.9),
      tilt: side * degToRad(5.2),
      face: PUMP_FACES[i % PUMP_FACES.length],
      glide: 0.5,
    });
  });
}

/**
 * Hands on the head, the hips shaking to `sides` (one side per beat, measured on the skirt: it reaches each side
 * right on the beat). `turn` -1 = back to the camera ("lắc mông").
 */
function hipShakes(sides: readonly number[], turn: number, faces: readonly DanceFace[]): HeyHeyKey[] {
  return sides.map((side, i) =>
    beat(HANDS_ON_HEAD, 'shake', {
      weight: side,
      lean: side * degToRad(1.7),
      tilt: side * degToRad(-4.6),
      turn,
      face: faces[i % faces.length],
      glide: 0.5,
    })
  );
}

/**
 * "Cổ Động Vui": one key per beat of the reference video (routine beat r = video beat r, 140 BPM). 32 beats =
 * 16 counts; DANCE_CUES.HAY beat ranges follow it.
 */
const HEY_HEY_ROUTINE: readonly HeyHeyKey[] = [
  // b0-b2: fists on the hips, jazz hands out at the waist, the arm swinging across
  beat(FISTS_ON_HIPS, 'bounce', { off: JAZZ_LOW, weight: -0.3, face: 'sparkle' }),
  beat(JAZZ_LOW, 'bounce', { off: JAZZ_MID, weight: 0.5, face: 'giggle' }),
  beat(SWING_ACROSS, 'bounce', { weight: 0.5, tilt: degToRad(3.4), face: 'wink' }),
  // b3-b5: "hey!" fist up beside the head on the beat, palm back to the cheek on the "and"; b6: point at the camera
  beat(HEY_FIST_UP, 'bounce', { off: PALM_BY_CHEEK, pop: true, weight: -0.4, tilt: degToRad(-4.6), face: 'wink' }),
  beat(HEY_FIST_UP, 'bounce', { off: PALM_BY_CHEEK, pop: true, weight: -0.4, tilt: degToRad(-5.7), face: 'sparkle' }),
  beat(HEY_FIST_UP, 'bounce', { off: PALM_BY_CHEEK, pop: true, weight: -0.4, tilt: degToRad(-4.6), face: 'wink' }),
  beat(POINT_AT_CAMERA, 'bounce', { pop: true, weight: 0.6, tilt: degToRad(3.4), face: 'idol' }),
  // b7-b13: "đánh tay" fist pumps with the hips swinging one side per beat
  ...fistPumps(7),
  // b14-b16: arms tucked, full spin from b14.5 to b16.5
  beat(SPIN_TUCK, 'spin', { spinAt: 0.5, weight: -0.5, face: 'giggle' }),
  beat(SPIN_TUCK, 'spin', { face: 'giggle' }),
  beat(SPIN_TUCK, 'spin', { face: 'sparkle' }),
  // b17-b18: arms flung open and up ("hey hey!"), a wave by the cheek, second spin from b18.75 to b20.75
  beat(ARMS_OPEN_UP, 'bounce', { pop: true, crouch: 0, face: 'giggle' }),
  beat(ARMS_OPEN_UP, 'bounce', { off: WAVE_BY_CHEEK, spinAt: 0.75, crouch: 0, face: 'wink' }),
  beat(SPIN_TUCK, 'spin', { face: 'giggle' }),
  beat(SPIN_TUCK, 'spin', { face: 'sparkle' }),
  // b21-b22: one arm straight up, arms swinging down and up onto the head
  beat(ONE_ARM_UP, 'bounce', { pop: true, crouch: 0, weight: 0.3, face: 'giggle' }),
  beat(ARMS_SWING_DOWN, 'bounce', { off: HANDS_ON_HEAD, face: 'sparkle' }),
  // b23-b26: hands on the head, hips shaking side to side
  ...hipShakes([-0.5, 1, -1, 1], 1, ['giggle', 'blush', 'giggle', 'blush']),
  // b27-b30: turned around, hands on the head, shaking the hips one side per beat
  ...hipShakes([-1, 1, -1, 1], -1, ['giggle']).map((key, i) => (i === 0 ? { ...key, glide: 0.7 } : key)),
  // b31: turns back to the camera, arms flung open (held to the end)
  beat(ARMS_FLUNG_LOW, 'bounce', { pop: true, glide: 0.6, face: 'giggle' }),
];

const HEY_HEY_LEG_MOVES: Readonly<Record<HeyHeyLegStyle, ReturnType<typeof routineLegMove>>> = {
  bounce: routineLegMove(legShape(16, 3), legShape(16, 3), HEY_HEY_DANCE.BOUNCE_PX),
  pump: routineLegMove(legShape(22, 6), legShape(22, 6), HEY_HEY_DANCE.PUMP_BOUNCE_PX),
  shake: routineLegMove(legShape(20, 5), legShape(20, 5), HEY_HEY_DANCE.SHAKE_BOUNCE_PX),
  spin: routineLegMove(legShape(12, 2), legShape(12, 2), 0),
};

const HEY_HEY_BEAT_ROUTINE = createBeatRoutine(HEY_HEY_ROUTINE, HEY_HEY_LEG_MOVES, HEY_HEY_DANCE);

export function createHeyHeyFrame(): BeatDanceFrame {
  return createBeatDanceFrame('sparkle', 'fist');
}

/**
 * Choreography evaluator for "Cổ Động Vui" (style `hay_hay`), one key per beat (HEY_HEY_ROUTINE), measured on the
 * reference video: "hey!" fist and palm by the cheek, fist pumps with the fists bumping on the "and" and the hips
 * swinging with the raised fist, two spins, and the hands-on-head hip shake, facing the camera then turned around.
 */
export function evaluateHeyHeyChoreography(
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: BeatDanceFrame
): void {
  evaluateBeatRoutine(HEY_HEY_BEAT_ROUTINE, clock, centerX, torsoBaseY, amp, out);
}
