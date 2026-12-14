import { COWBOY_DANCE } from '@shared/config';
import { DANCE_BEATS_PER_COUNT } from '@shared/danceCatalog';
import { degToRad } from '../core/character/characterTuning';
import {
  DANCE_MOVE_TUNING,
  type BeatDanceFrame,
  type DanceFace,
  type DanceHandShape,
  type DanceLegFrame,
} from './danceChoreography';
import {
  createDanceLegFrame,
  legShape,
  lerpDanceLegFrame,
  lerpLeg,
  scaleDanceLegFrame,
  writeDanceLegShapes,
  type DanceLegShape,
} from './danceLegRig';
import type { DanceBeatClock } from './danceProfiles';

/**
 * Arms of one key. Hand x is relative to the body center, hand y to the torso top (head center y -30, chin +4,
 * shoulders (±36, +22), chest +30, hips +58; arms reach 98 px from the shoulder). "left" / "right" are screen sides,
 * as seen in the reference video.
 */
interface CowboyArms {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  leftElbowBiasX: number;
  leftElbowBiasY: number;
  rightElbowBiasX: number;
  rightElbowBiasY: number;
  leftHand: DanceHandShape;
  rightHand: DanceHandShape;
}

/** Accent layered on a pose, on the beat. */
type CowboyMove =
  | 'none'
  /** Crossed fists pulled down on each landing. */
  | 'reins'
  /** Screen-left hand circles a lasso overhead once per beat, the other hand pulls the reins. */
  | 'lasso'
  /** Raised fist pumps and pops on the beat ("Hey!"). */
  | 'pop'
  /** Sideways ride: the forward hand pushes out on the beat. */
  | 'ride';

/** Leg move of one beat, as seen on the reference video. */
type CowboyLegStyle =
  | 'stand'
  /** Trot: one hop per beat, one knee lifted (COWBOY_TROT_BARS), feet down on the beat. */
  | 'trot'
  /** Hands on the hips: the screen-left foot slides out on the beat and back in on the "and". */
  | 'slide'
  /** Sideways low ride: screen-left leg stretched back, screen-right knee bent. */
  | 'ride'
  /** Wide front squat, knees out. */
  | 'squat'
  | 'wide'
  /** Screen-right leg kicked high out to the side. */
  | 'kick'
  /** Both feet off the floor, knees tucked. */
  | 'jump'
  /** Final pose: screen-left leg stretched out, screen-right knee bent. */
  | 'lunge';

/** How the body moves with a leg style over one beat. */
type CowboyBob = 'none' | 'hop' | 'dip' | 'ride';

interface CowboyLegMove {
  left: DanceLegShape;
  right: DanceLegShape;
  bob: CowboyBob;
}

/** One beat of "Vũ Điệu Cao Bồi". */
interface CowboyBeat {
  /** Arms landing on the beat. */
  arms: CowboyArms;
  /** Arms on the "and" of the beat (reached at 0.5 beat), e.g. the clasp between two shrugs; null = hold. */
  off: CowboyArms | null;
  legs: CowboyLegStyle;
  /** Trot: the leg lifted on this beat's hop (-1 screen-left, 1 screen-right). */
  liftSide: number;
  move: CowboyMove;
  /** Knees bent: the whole body sits this many px lower (- = higher, a jump). */
  crouch: number;
  /** Weight side, -1 screen-left .. 1 screen-right (whole-body and hip shift). */
  weight: number;
  /** Torso side lean (rad, + = top toward screen-right). */
  lean: number;
  /** Head tilt (rad); alternating tilts read as head turns. */
  tilt: number;
  /** Body width while turned (1 = facing the camera). */
  turn: number;
  /** Share of the previous beat over which arms and body glide into this pose. */
  glide: number;
  face: DanceFace;
  /** The jump spin starts on this beat (COWBOY_DANCE.SPIN_START_FRAC). */
  spin: boolean;
}

function arms(
  lx: number,
  ly: number,
  rx: number,
  ry: number,
  extra: Partial<Omit<CowboyArms, 'lx' | 'ly' | 'rx' | 'ry'>> = {}
): CowboyArms {
  return {
    lx,
    ly,
    rx,
    ry,
    leftElbowBiasX: -14,
    leftElbowBiasY: 12,
    rightElbowBiasX: 14,
    rightElbowBiasY: 12,
    leftHand: 'round',
    rightHand: 'round',
    ...extra,
  };
}

function beat(
  armPose: CowboyArms,
  legs: CowboyLegStyle,
  extra: Partial<Omit<CowboyBeat, 'arms' | 'legs'>> = {}
): CowboyBeat {
  return {
    arms: armPose,
    off: null,
    legs,
    liftSide: 1,
    move: 'none',
    crouch: 2,
    weight: 0,
    lean: 0,
    tilt: 0,
    turn: 1,
    glide: COWBOY_DANCE.GLIDE_BEATS,
    face: 'shades',
    spin: false,
    ...extra,
  };
}

const FISTS = { leftHand: 'fist', rightHand: 'fist' } as const;
const PALMS = { leftHand: 'palm', rightHand: 'palm' } as const;
const STRAIGHT_ARMS = { leftElbowBiasX: 0, leftElbowBiasY: 4, rightElbowBiasX: 0, rightElbowBiasY: 4 } as const;

// Arm poses, named after what the reference video shows (b = beat of the video's grid, 0.0857 s + n x 0.4545 s)
/** b0-b1: screen-left hand pointing at the sky, the other hand on the hip. */
const POINT_UP = arms(-30, -76, 50, 56, {
  leftElbowBiasX: -8, leftElbowBiasY: 4, rightElbowBiasX: 28, rightElbowBiasY: -10, leftHand: 'point',
});
/** b2, b34, b41, b69: arms hanging by the sides. */
const ARMS_DOWN = arms(-42, 70, 42, 70, { leftElbowBiasX: -10, leftElbowBiasY: 4, rightElbowBiasX: 10, rightElbowBiasY: 4 });
/** b3-b10, b18-b26, b43-b49: wrists crossed in front of the chest, holding the reins. */
const REINS = arms(10, 36, -10, 42, {
  leftElbowBiasX: -18, leftElbowBiasY: 10, rightElbowBiasX: 18, rightElbowBiasY: 10, ...FISTS,
});
/** b11-b17, b27-b31: screen-left fist overhead (lasso), the other hand on the reins. */
const LASSO = arms(-22, -70, 2, 38, {
  leftElbowBiasX: -12, leftElbowBiasY: 2, rightElbowBiasX: 18, rightElbowBiasY: 10, ...FISTS,
});
/** b33: "Hey!" screen-left fist thrown up. */
const HEY_FIST = arms(-26, -74, 44, 68, {
  leftElbowBiasX: -10, leftElbowBiasY: 4, rightElbowBiasX: 10, rightElbowBiasY: 4, leftHand: 'fist',
});
/** b35-b40: hands on the hips, elbows out. */
const HANDS_HIPS = arms(-50, 56, 50, 56, {
  leftElbowBiasX: -30, leftElbowBiasY: -10, rightElbowBiasX: 30, rightElbowBiasY: -10,
});
/** b50: screen-right arm flung up before the jump spin. */
const ARM_UP_RIGHT = arms(-36, 60, 46, -70, {
  leftElbowBiasX: -10, leftElbowBiasY: 4, rightElbowBiasX: 6, rightElbowBiasY: 2, rightHand: 'palm',
});
/** b52-b58, b60: turned to screen-right in a low ride, one hand by the knee, the other reaching forward. */
const SIDE_RIDE = arms(14, 66, 56, 50, { leftElbowBiasX: -8, leftElbowBiasY: 6, rightElbowBiasX: 10, rightElbowBiasY: 8 });
/** b59, b61: facing the camera in a wide squat, hands over the knees. */
const FRONT_SQUAT = arms(-34, 72, 34, 72, { leftElbowBiasX: -14, leftElbowBiasY: 0, rightElbowBiasX: 14, rightElbowBiasY: 0 });
/** b62-b66 on the beat: hands open at the shoulders. */
const SHRUG = arms(-56, 6, 56, 6, { leftElbowBiasX: -6, leftElbowBiasY: 18, rightElbowBiasX: 6, rightElbowBiasY: 18, ...PALMS });
/** b62.5-b65.5: hands clasped in front of the chest. */
const CLASP = arms(-4, 30, 4, 30, { leftElbowBiasX: -18, leftElbowBiasY: 10, rightElbowBiasX: 18, rightElbowBiasY: 10, ...PALMS });
/** b66.5: both hands up. */
const HANDS_UP = arms(-34, -76, 34, -76, { leftElbowBiasX: -6, leftElbowBiasY: 2, rightElbowBiasX: 6, rightElbowBiasY: 2, ...PALMS });
/** b67: arms out to the sides. */
const ARMS_OUT = arms(-104, 14, 104, 14, { ...STRAIGHT_ARMS, ...PALMS });
/** b68: first side kick, screen-left fist in front of the chest. */
const KICK_GUARD = arms(-16, 30, 30, 50, {
  leftElbowBiasX: -20, leftElbowBiasY: 10, rightElbowBiasX: 16, rightElbowBiasY: 8, ...FISTS,
});
/** b70: second side kick, arms flung wide. */
const ARMS_WIDE = arms(-100, 4, 98, -8, { ...STRAIGHT_ARMS, ...PALMS });
/** b71: jump, fists tucked in. */
const JUMP_TUCK = arms(-22, 28, 18, 20, {
  leftElbowBiasX: -20, leftElbowBiasY: 12, rightElbowBiasX: 20, rightElbowBiasY: 12, ...FISTS,
});
/** b72 to the end: screen-left fist under the chin, the other forearm across the chest under that elbow. */
const CHIN_POSE = arms(-2, 6, -14, 36, {
  leftElbowBiasX: -6, leftElbowBiasY: 18, rightElbowBiasX: 16, rightElbowBiasY: 6, leftHand: 'fist',
});

/** Lifted leg on each beat of a trot bar, measured on the video from b3: bar A (b3, b11, ...) then bar B. */
const COWBOY_TROT_BARS = {
  A: [1, -1, 1, 1],
  B: [-1, 1, -1, -1],
} as const;

/** `count` beats of a trot bar (bar A or B) with the given arms. */
function trotBar(armPose: CowboyArms, move: CowboyMove, bar: keyof typeof COWBOY_TROT_BARS, count = 4): CowboyBeat[] {
  return COWBOY_TROT_BARS[bar].slice(0, count).map((liftSide) => beat(armPose, 'trot', { liftSide, move }));
}

const LOOK_LEFT = -COWBOY_DANCE.LOOK_TILT_RAD;
const LOOK_FRONT = COWBOY_DANCE.LOOK_TILT_RAD * 0.4;
const SIDE = COWBOY_DANCE.SIDE_TURN_SCALE_X;

/** Hands on the hips: weight on the screen-right leg, the head turning on alternate beats. */
// Quy ước góc (degToRad): 0° = thẳng đứng / buông xuôi, +90° = nghiêng phải / giang ngang, -90° = giơ thẳng lên.
function hipSlideBeat(tilt: number): CowboyBeat {
  return beat(HANDS_HIPS, 'slide', { weight: 0.4, lean: degToRad(1.7), tilt });
}

const SIDE_RIDE_BEAT = beat(SIDE_RIDE, 'ride', { move: 'ride', crouch: 12, weight: 0.3, lean: degToRad(5.7), turn: SIDE, tilt: degToRad(3.4) });
const FRONT_SQUAT_BEAT = beat(FRONT_SQUAT, 'squat', { crouch: 12 });
const CHIN_POSE_BEAT = beat(CHIN_POSE, 'lunge', { crouch: 8, weight: 0.3, lean: degToRad(1.7), tilt: degToRad(5.7), turn: 0.85, glide: 0.5 });

/**
 * "Vũ Điệu Cao Bồi": one key per beat from beat 1 of the reference video (routine beat r = video beat r + 1;
 * dance-cuoi_ngua.mp3 starts at that beat, 0.540 s). 74 beats = 37 counts; DANCE_CUES.HORSE counts follow it.
 */
const COWBOY_ROUTINE: readonly CowboyBeat[] = [
  // b1-b2: intro, pointing at the sky, then the arms drop
  beat(POINT_UP, 'stand', { tilt: degToRad(-3.4) }),
  beat(ARMS_DOWN, 'stand', { crouch: 4 }),
  // b3-b10: reins trot
  ...trotBar(REINS, 'reins', 'A'),
  ...trotBar(REINS, 'reins', 'B'),
  // b11-b17: lasso trot, b18: back to the reins
  ...trotBar(LASSO, 'lasso', 'A'),
  ...trotBar(LASSO, 'lasso', 'B', 3),
  beat(REINS, 'trot', { liftSide: COWBOY_TROT_BARS.B[3], move: 'reins' }),
  // b19-b26: reins trot (the camera zooms in)
  ...trotBar(REINS, 'reins', 'A'),
  ...trotBar(REINS, 'reins', 'B'),
  // b27-b31: lasso trot
  ...trotBar(LASSO, 'lasso', 'A'),
  ...trotBar(LASSO, 'lasso', 'B', 1),
  // b32-b34: stop, "Hey!" fist, arms swing down
  beat(REINS, 'stand', { weight: -0.3 }),
  beat(HEY_FIST, 'stand', { move: 'pop', tilt: degToRad(-4.6), crouch: 0 }),
  beat(ARMS_DOWN, 'stand'),
  // b35-b40: hands on the hips, screen-left foot sliding out, looking around
  hipSlideBeat(LOOK_LEFT),
  hipSlideBeat(LOOK_FRONT),
  hipSlideBeat(LOOK_LEFT),
  hipSlideBeat(LOOK_FRONT),
  hipSlideBeat(LOOK_LEFT),
  hipSlideBeat(LOOK_FRONT),
  // b41-b42: stand
  beat(ARMS_DOWN, 'stand'),
  beat(ARMS_DOWN, 'stand', { crouch: 4 }),
  // b43-b49: reins trot
  ...trotBar(REINS, 'reins', 'A'),
  ...trotBar(REINS, 'reins', 'B', 3),
  // b50: arm up, jump spin from b50.45, lands turned sideways (b51)
  beat(ARM_UP_RIGHT, 'stand', { crouch: 5, spin: true }),
  // b51-b61: sideways low ride, facing the camera in a squat on b59 and b61
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  SIDE_RIDE_BEAT,
  FRONT_SQUAT_BEAT,
  SIDE_RIDE_BEAT,
  FRONT_SQUAT_BEAT,
  // b62-b66: hands open at the shoulders on the beat, clasped on the "and"; hands up at b66.5
  beat(SHRUG, 'wide', { off: CLASP, crouch: 3 }),
  beat(SHRUG, 'wide', { off: CLASP, crouch: 3 }),
  beat(SHRUG, 'wide', { off: CLASP, crouch: 3 }),
  beat(SHRUG, 'wide', { off: CLASP, crouch: 3 }),
  beat(SHRUG, 'wide', { off: HANDS_UP, crouch: 3 }),
  // b67-b70: arms out, high side kick (b68), stand, kick with the arms wide (b70)
  beat(ARMS_OUT, 'stand', { crouch: 0 }),
  beat(KICK_GUARD, 'kick', { move: 'pop', crouch: -2, weight: -0.4, lean: degToRad(-4.6), glide: 0.5 }),
  beat(ARMS_DOWN, 'stand', { crouch: 0, glide: 0.4 }),
  beat(ARMS_WIDE, 'kick', { move: 'pop', crouch: -2, weight: -0.4, lean: degToRad(-4.6), glide: 0.5 }),
  // b71: jump; b72-b74: land in the final pose and hold it
  beat(JUMP_TUCK, 'jump', { crouch: -12, glide: 0.5 }),
  CHIN_POSE_BEAT,
  CHIN_POSE_BEAT,
  CHIN_POSE_BEAT,
];

const COWBOY_COUNTS = Math.ceil(COWBOY_ROUTINE.length / DANCE_BEATS_PER_COUNT);

const COWBOY_LEG_MOVES: Readonly<Record<CowboyLegStyle, CowboyLegMove>> = {
  stand: { left: legShape(12, 1), right: legShape(12, 1), bob: 'none' },
  trot: { left: legShape(14, 4), right: legShape(14, 4), bob: 'hop' },
  slide: { left: legShape(34, 0), right: legShape(14, 5), bob: 'dip' },
  ride: { left: legShape(32, 4), right: legShape(20, 12), bob: 'ride' },
  squat: { left: legShape(30, 14), right: legShape(30, 14), bob: 'dip' },
  wide: { left: legShape(24, 5), right: legShape(24, 5), bob: 'dip' },
  kick: { left: legShape(10, 2), right: legShape(58, 0, 44), bob: 'none' },
  jump: { left: legShape(12, 4, 12, 4), right: legShape(12, 4, 12, 4), bob: 'none' },
  lunge: { left: legShape(42, 0), right: legShape(18, 10), bob: 'none' },
};

/** 'slide': the screen-left foot drawn back in on the "and". */
const SLIDE_IN_LEFT = legShape(13, 2);

/** Resting leg pose of each beat (as it lands on the beat), precomputed once. */
const COWBOY_ROUTINE_LEGS: readonly DanceLegFrame[] = COWBOY_ROUTINE.map((key) => {
  const legs = createDanceLegFrame();
  const shape = COWBOY_LEG_MOVES[key.legs];
  writeDanceLegShapes(shape.left, shape.right, legs);
  return legs;
});

/** Routine beat where the jump spin starts. */
const COWBOY_SPIN_START_BEAT =
  COWBOY_ROUTINE.findIndex((key) => key.spin) + COWBOY_DANCE.SPIN_START_FRAC;

/** Scratch frames (no per-frame allocations). */
const curLegsScratch = createDanceLegFrame();

export function createCowboyFrame(): BeatDanceFrame {
  return {
    legs: createDanceLegFrame(),
    leftHandShape: 'round',
    rightHandShape: 'round',
    face: 'shades',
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
}

/** Ease-in-out (sine): the cowboy moves glide and settle on the beat rather than snap. */
function easeInOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

/** Trot hop over one beat (0 while the feet are down around the beat, 1 at the top of the hop). */
function resolveHopCurve(beatFrac: number): number {
  const start = COWBOY_DANCE.HOP_START;
  const end = COWBOY_DANCE.HOP_END;
  if (beatFrac <= start || beatFrac >= end) return 0;
  return Math.sin((Math.PI * (beatFrac - start)) / (end - start));
}

/** Body bob of a leg style at `beatFrac` (px, + = down). */
function resolveBob(bob: CowboyBob, beatFrac: number): number {
  const C = COWBOY_DANCE;
  switch (bob) {
    case 'hop':
      return C.LAND_DIP_PX * Math.exp(-beatFrac * C.LAND_DIP_DECAY) - resolveHopCurve(beatFrac) * C.HOP_BODY_PX;
    case 'dip':
      return C.LAND_DIP_PX * Math.exp(-beatFrac * C.LAND_DIP_DECAY);
    case 'ride':
      return C.RIDE_BOB_PX * (0.5 + 0.5 * Math.cos(Math.PI * 2 * beatFrac));
    default:
      return 0;
  }
}

/** Legs of the current beat at `beatFrac`: its resting legs plus the trot hop or the slide. */
function writeBeatLegs(key: CowboyBeat, index: number, beatFrac: number, out: DanceLegFrame): void {
  const C = COWBOY_DANCE;
  const rest = COWBOY_ROUTINE_LEGS[index];
  out.footLX = rest.footLX;
  out.footRX = rest.footRX;
  out.kneeOutL = rest.kneeOutL;
  out.kneeOutR = rest.kneeOutR;
  out.liftL = rest.liftL;
  out.liftR = rest.liftR;
  out.kneeUpL = rest.kneeUpL;
  out.kneeUpR = rest.kneeUpR;
  if (key.legs === 'trot') {
    const h = resolveHopCurve(beatFrac);
    const isRightLifted = key.liftSide > 0;
    out.liftL += h * (isRightLifted ? C.HOP_LOW_FOOT_PX : C.HOP_HIGH_FOOT_PX);
    out.liftR += h * (isRightLifted ? C.HOP_HIGH_FOOT_PX : C.HOP_LOW_FOOT_PX);
    if (isRightLifted) {
      out.kneeUpR += h * C.HOP_KNEE_UP_PX;
      out.kneeOutR += h * C.HOP_KNEE_OUT_PX;
    } else {
      out.kneeUpL += h * C.HOP_KNEE_UP_PX;
      out.kneeOutL += h * C.HOP_KNEE_OUT_PX;
    }
  } else if (key.legs === 'slide') {
    const slideIn = 0.5 - 0.5 * Math.cos(Math.PI * 2 * beatFrac);
    out.footLX = lerpLeg(rest.footLX, -SLIDE_IN_LEFT.foot, slideIn);
    out.kneeOutL = lerpLeg(rest.kneeOutL, SLIDE_IN_LEFT.knee, slideIn);
  }
}

/** Jump spin progress (0..1) at this routine beat position, or -1 outside the spin. */
function resolveSpinProgress(routinePos: number): number {
  if (COWBOY_SPIN_START_BEAT < 0) return -1;
  const p = (routinePos - COWBOY_SPIN_START_BEAT) / COWBOY_DANCE.SPIN_BEATS;
  return p >= 0 && p <= 1 ? p : -1;
}

/**
 * Choreography evaluator for "Vũ Điệu Cao Bồi" (style `cuoi_ngua`), one key per beat (COWBOY_ROUTINE), measured on
 * the reference video: arms and body glide into each beat's pose and land on the beat (an optional "and" key in
 * between), the trot hops once per beat with one knee up, the lasso circles once per beat (highest at the top of
 * the hop), and the jump spin, side kicks and final pose fall on the video's beats.
 */
export function evaluateCowboyChoreography(
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: BeatDanceFrame
): void {
  const C = COWBOY_DANCE;
  const routineBeats = COWBOY_ROUTINE.length;

  // Cues follow the music; poses run slightly ahead so the motion smoothing still lands them on the beat
  const countPos = clock.beatPos / DANCE_BEATS_PER_COUNT;
  out.poseCount = Math.floor(countPos) % COWBOY_COUNTS;
  out.countFrac = countPos - Math.floor(countPos);

  const posePos = clock.beatPos + (C.VISUAL_LEAD_SEC * clock.bpm) / 60;
  const poseBeat = Math.floor(posePos);
  const f = posePos - poseBeat;
  const curIndex = poseBeat % routineBeats;
  // The final pose is held to the end (a repeated routine starts over from the intro pose)
  const nextIndex = curIndex + 1 < routineBeats ? curIndex + 1 : curIndex;
  const cur = COWBOY_ROUTINE[curIndex];
  const next = COWBOY_ROUTINE[nextIndex];
  const glideStart = 1 - next.glide;
  const g = f > glideStart ? easeInOut((f - glideStart) / next.glide) : 0;
  const offT = cur.off ? easeInOut((f - C.OFF_BEAT_START) / (0.5 - C.OFF_BEAT_START)) : 0;
  const onArms = cur.arms;
  const offArms = cur.off ?? cur.arms;

  // Hand shapes and face: the "and" key's shapes once the arms are on their way there, then the next beat's
  const shapeArms = g >= C.SHAPE_SWITCH_GLIDE ? next.arms : offT >= 0.5 ? offArms : onArms;
  out.leftHandShape = shapeArms.leftHand;
  out.rightHandShape = shapeArms.rightHand;
  out.face = g >= C.SHAPE_SWITCH_GLIDE ? next.face : cur.face;
  out.leftHandPop = 0;
  out.rightHandPop = 0;
  out.legBeatOffset = 0;

  // Turn: the jump spin, else the pose's three-quarter turn
  const spin = resolveSpinProgress(curIndex + f);
  let turn = lerpLeg(cur.turn, next.turn, g);
  let spinHop = 0;
  out.spinProgress = spin;
  if (spin >= 0) {
    const raw = Math.cos(spin * Math.PI * 2) * lerpLeg(1, turn, spin);
    const minScale = DANCE_MOVE_TUNING.SPIN_MIN_SCALE_X;
    turn = Math.abs(raw) < minScale ? Math.sign(raw || 1) * minScale : raw;
    spinHop = Math.sin(spin * Math.PI) * C.SPIN_HOP_PX;
  }
  out.turnScaleX = turn;

  // Body: weight side, crouch, the leg style's bob (hop / dip / ride), lean
  const curBob = resolveBob(COWBOY_LEG_MOVES[cur.legs].bob, f);
  const nextBob = resolveBob(COWBOY_LEG_MOVES[next.legs].bob, 0);
  const weight = lerpLeg(cur.weight, next.weight, g);
  out.swayX = weight * C.BODY_SHIFT_PX * amp;
  out.bounceY = (lerpLeg(cur.crouch, next.crouch, g) + lerpLeg(curBob, nextBob, g) - spinHop) * amp;
  out.bodyLeanRad = lerpLeg(cur.lean, next.lean, g);
  out.hipShakeX = weight * C.HIP_SHIFT_PX * amp;
  const hop = cur.legs === 'trot' ? resolveHopCurve(f) * (1 - g) : 0;
  // The lifted leg's hip rises with the knee
  out.hipTiltRad = weight * 0.08 - cur.liftSide * hop * 0.05;
  out.headTiltRad = lerpLeg(cur.tilt, next.tilt, g) + weight * 0.04;

  // Arms: on-beat pose -> "and" pose (if any) -> glide into the next beat's pose
  const bodyX = centerX + out.swayX;
  const torsoY = torsoBaseY + out.bounceY;
  const lx = lerpLeg(lerpLeg(onArms.lx, offArms.lx, offT), next.arms.lx, g);
  const ly = lerpLeg(lerpLeg(onArms.ly, offArms.ly, offT), next.arms.ly, g);
  const rx = lerpLeg(lerpLeg(onArms.rx, offArms.rx, offT), next.arms.rx, g);
  const ry = lerpLeg(lerpLeg(onArms.ry, offArms.ry, offT), next.arms.ry, g);
  out.leftHandX = bodyX + lx * turn;
  out.leftHandY = torsoY + ly;
  out.rightHandX = bodyX + rx * turn;
  out.rightHandY = torsoY + ry;
  out.leftElbowBiasX =
    lerpLeg(lerpLeg(onArms.leftElbowBiasX, offArms.leftElbowBiasX, offT), next.arms.leftElbowBiasX, g) * turn;
  out.leftElbowBiasY = lerpLeg(lerpLeg(onArms.leftElbowBiasY, offArms.leftElbowBiasY, offT), next.arms.leftElbowBiasY, g);
  out.rightElbowBiasX =
    lerpLeg(lerpLeg(onArms.rightElbowBiasX, offArms.rightElbowBiasX, offT), next.arms.rightElbowBiasX, g) * turn;
  out.rightElbowBiasY = lerpLeg(lerpLeg(onArms.rightElbowBiasY, offArms.rightElbowBiasY, offT), next.arms.rightElbowBiasY, g);

  applyCowboyMove(cur.move, f, next.move === cur.move ? 1 : 1 - g, turn, out);

  // Legs: this beat's legs (with the hop / slide) glide into the next beat's resting legs
  writeBeatLegs(cur, curIndex, f, curLegsScratch);
  lerpDanceLegFrame(curLegsScratch, COWBOY_ROUTINE_LEGS[nextIndex], g, out.legs);
  if (spinHop > 0) {
    out.legs.liftL += spinHop;
    out.legs.liftR += spinHop;
  }
  scaleDanceLegFrame(out.legs, amp);
}

/** Beat accent of a pose; `m` fades it out while the arms glide into a pose with another accent. */
function applyCowboyMove(move: CowboyMove, beatFrac: number, m: number, turn: number, out: BeatDanceFrame): void {
  const C = COWBOY_DANCE;
  const landing = Math.exp(-beatFrac * C.POP_DECAY) * m;
  switch (move) {
    case 'reins':
      out.leftHandY += landing * C.REIN_PULL_PX;
      out.rightHandY += landing * C.REIN_PULL_PX;
      break;
    case 'lasso': {
      const a = Math.PI * 2 * beatFrac;
      out.leftHandX += Math.sin(a) * C.LASSO_RX * turn * m;
      out.leftHandY += Math.cos(a) * C.LASSO_RY * m;
      out.rightHandY += landing * C.REIN_PULL_PX;
      break;
    }
    case 'pop':
      out.leftHandPop = landing;
      out.rightHandPop = landing;
      out.leftHandY -= landing * C.REIN_PULL_PX;
      break;
    case 'ride':
      out.rightHandX += landing * C.REIN_PULL_PX * turn;
      break;
    default:
      break;
  }
}
