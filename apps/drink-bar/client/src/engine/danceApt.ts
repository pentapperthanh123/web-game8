import { APT_DANCE } from '@shared/config';
import { DANCE_BEATS_PER_COUNT } from '@shared/danceCatalog';
import type { BeatDanceFrame, DanceFace, DanceHandShape, DanceLegFrame } from './danceChoreography';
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
interface AptArms {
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

/** Leg move of one beat, as seen on the reference video. */
type AptLegStyle =
  | 'stand'
  /** Feet apart, knees bouncing on the beat. */
  | 'wide'
  /** Bent forward with the hands on the thighs: wide, deep knees, a deeper bounce (the hair whip). */
  | 'squat'
  /** Step in place: the `liftSide` foot comes up between two beats. */
  | 'step'
  /** Final reach: screen-left leg stretched out, screen-right knee bent. */
  | 'lunge';

/** How the body moves with a leg style over one beat. */
type AptBob = 'none' | 'bounce' | 'whip';

interface AptLegMove {
  left: DanceLegShape;
  right: DanceLegShape;
  bob: AptBob;
}

/** One beat of "Tháp Tay Funky". */
interface AptBeat {
  /** Arms landing on the beat. */
  arms: AptArms;
  /** Arms on the "and" of the beat (reached at 0.5 beat); null = hold. */
  off: AptArms | null;
  legs: AptLegStyle;
  /** Step: the foot lifted during this beat (-1 screen-left, 1 screen-right). */
  liftSide: number;
  /** A hand lands with a pop on the beat (the new top floor of the fist stack, a flex). */
  pop: boolean;
  /** Knees bent: the whole body sits this many px lower. */
  crouch: number;
  /** Weight side, -1 screen-left .. 1 screen-right (whole-body and hip shift). */
  weight: number;
  /** Torso side lean (rad, + = top toward screen-right). */
  lean: number;
  /** Head tilt (rad). */
  tilt: number;
  /** Body width while turned (1 = facing the camera). */
  turn: number;
  /** Share of the previous beat over which arms and body glide into this pose. */
  glide: number;
  face: DanceFace;
}

function arms(
  lx: number,
  ly: number,
  rx: number,
  ry: number,
  extra: Partial<Omit<AptArms, 'lx' | 'ly' | 'rx' | 'ry'>> = {}
): AptArms {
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

function beat(armPose: AptArms, legs: AptLegStyle, extra: Partial<Omit<AptBeat, 'arms' | 'legs'>> = {}): AptBeat {
  return {
    arms: armPose,
    off: null,
    legs,
    liftSide: 1,
    pop: false,
    crouch: 3,
    weight: 0,
    lean: 0,
    tilt: 0,
    turn: 1,
    glide: APT_DANCE.GLIDE_BEATS,
    face: 'sparkle',
    ...extra,
  };
}

const FISTS = { leftHand: 'fist', rightHand: 'fist' } as const;
const PALMS = { leftHand: 'palm', rightHand: 'palm' } as const;
const TUCKED_ELBOWS = { leftElbowBiasX: -20, leftElbowBiasY: 10, rightElbowBiasX: 20, rightElbowBiasY: 10 } as const;

// Arm poses, named after what the reference video shows (b = beat of the video's grid, 0.350 s + n x 0.4027 s)

/**
 * b0-b7: hand-over-hand tower in front of the chest. Floor `floor` (0..3): the hand that was below jumps on top,
 * one fist height higher than the last floor.
 */
function stackArms(floor: number): AptArms {
  const topY = 42 - floor * APT_DANCE.STACK_FLOOR_PX;
  const isLeftOnTop = floor % 2 === 0;
  return arms(isLeftOnTop ? 2 : -4, isLeftOnTop ? topY : topY + 13, isLeftOnTop ? 4 : -2, isLeftOnTop ? topY + 13 : topY, {
    ...TUCKED_ELBOWS,
    ...FISTS,
  });
}
/** b3.5, b7.5: the tower falls open, palms up by the hips. */
const OPEN_LOW = arms(-58, 50, 58, 50, { leftElbowBiasX: -8, leftElbowBiasY: 10, rightElbowBiasX: 8, rightElbowBiasY: 10, ...PALMS });
/** b8-b12: arms folded across the chest. */
const ARMS_FOLDED = arms(24, 36, -24, 30, { leftElbowBiasX: -24, leftElbowBiasY: 4, rightElbowBiasX: 24, rightElbowBiasY: 4 });
/** b13-b28: bent forward, hands on the thighs. */
const HANDS_ON_THIGHS = arms(-38, 102, 38, 102, { leftElbowBiasX: -14, leftElbowBiasY: 0, rightElbowBiasX: 14, rightElbowBiasY: 0 });
/** b29: standing up, arms swinging down by the sides. */
const ARMS_DOWN = arms(-44, 68, 44, 68, { leftElbowBiasX: -10, leftElbowBiasY: 4, rightElbowBiasX: 10, rightElbowBiasY: 4 });
/** b30-b44: hands on the hips, elbows out. */
const HANDS_ON_HIPS = arms(-48, 58, 48, 58, { leftElbowBiasX: -30, leftElbowBiasY: -10, rightElbowBiasX: 30, rightElbowBiasY: -10 });
/** b45-b49, b56-b60: jogging arms, the fist opposite the lifted foot forward at the chest. */
function jogArms(liftSide: number): AptArms {
  const isLeftForward = liftSide > 0;
  return arms(isLeftForward ? -14 : -40, isLeftForward ? 26 : 62, isLeftForward ? 40 : 14, isLeftForward ? 62 : 26, {
    ...TUCKED_ELBOWS,
    ...FISTS,
  });
}
/** b50-b55: swinging steps, the arm opposite the lifted foot flung out to the side at shoulder height. */
function swingArms(liftSide: number): AptArms {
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
function cheekPillowArms(side: number): AptArms {
  return arms(side * 50 - 5, -16, side * 50 + 5, -8, {
    leftElbowBiasX: side < 0 ? -10 : -22,
    leftElbowBiasY: 14,
    rightElbowBiasX: side < 0 ? 22 : 10,
    rightElbowBiasY: 14,
    ...PALMS,
  });
}
/** b65-b68: double flex, fists by the head, elbows out; the `high` side's fist goes up higher. */
function flexArms(high: number): AptArms {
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
function pointArms(reachY: number): AptArms {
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
function stackTower(): AptBeat[] {
  return Array.from({ length: APT_DANCE.STACK_FLOORS }, (_, floor) => {
    const isLastFloor = floor === APT_DANCE.STACK_FLOORS - 1;
    return beat(stackArms(floor), 'wide', {
      off: isLastFloor ? OPEN_LOW : null,
      pop: true,
      weight: swaySide(floor) * 0.5,
      tilt: swaySide(floor) * -0.08,
      face: isLastFloor ? 'wink' : 'sparkle',
      glide: 0.45,
    });
  });
}

/** Faces of the arms-folded beats: a sassy kiss / wink swap. */
const FOLD_FACES: readonly DanceFace[] = ['kissy', 'wink', 'kissy', 'wink', 'sparkle'];

/** Faces of each four beats on the hips: two sparkly beats, a wink, a kiss. */
const HIPS_FACES: readonly DanceFace[] = ['sparkle', 'sparkle', 'wink', 'kissy'];

/** Steps in place: `count` beats, the lifted foot swapping each beat; `armsOf` gives the arms of a lifted side. */
function stepBeats(count: number, firstLift: number, armsOf: (liftSide: number) => AptArms, face: DanceFace): AptBeat[] {
  return Array.from({ length: count }, (_, i) => {
    const liftSide = i % 2 === 0 ? firstLift : -firstLift;
    return beat(armsOf(liftSide), 'step', { liftSide, crouch: 1, weight: -liftSide * 0.4, tilt: liftSide * 0.05, face });
  });
}

/**
 * "Tháp Tay Funky": one key per beat of the reference video (routine beat r = video beat r; dance-apt.mp3 starts
 * on that beat, 13.995 s). 76 beats = 38 counts; DANCE_CUES.APT beat ranges follow it.
 */
const APT_ROUTINE: readonly AptBeat[] = [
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

const APT_COUNTS = Math.ceil(APT_ROUTINE.length / DANCE_BEATS_PER_COUNT);

const APT_LEG_MOVES: Readonly<Record<AptLegStyle, AptLegMove>> = {
  stand: { left: legShape(13, 1), right: legShape(13, 1), bob: 'none' },
  wide: { left: legShape(25, 5), right: legShape(25, 5), bob: 'bounce' },
  squat: { left: legShape(34, 14), right: legShape(34, 14), bob: 'whip' },
  step: { left: legShape(13, 2), right: legShape(13, 2), bob: 'bounce' },
  lunge: { left: legShape(40, 0), right: legShape(18, 9), bob: 'none' },
};

/** Resting leg pose of each beat (as it lands on the beat), precomputed once. */
const APT_ROUTINE_LEGS: readonly DanceLegFrame[] = APT_ROUTINE.map((key) => {
  const legs = createDanceLegFrame();
  const shape = APT_LEG_MOVES[key.legs];
  writeDanceLegShapes(shape.left, shape.right, legs);
  return legs;
});

/** Scratch frame (no per-frame allocations). */
const curLegsScratch = createDanceLegFrame();

export function createAptFrame(): BeatDanceFrame {
  return {
    legs: createDanceLegFrame(),
    leftHandShape: 'fist',
    rightHandShape: 'fist',
    face: 'sparkle',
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

/** Ease-in-out (sine): moves glide and settle on the beat rather than snap. */
function easeInOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

/** Body bob of a leg style at `beatFrac` (px, + = down): lowest on the beat, up on the "and". */
function resolveBob(bob: AptBob, beatFrac: number): number {
  const down = 0.5 + 0.5 * Math.cos(Math.PI * 2 * beatFrac);
  switch (bob) {
    case 'bounce':
      return APT_DANCE.BOUNCE_PX * down;
    case 'whip':
      return APT_DANCE.HAIR_WHIP_BOUNCE_PX * down;
    default:
      return 0;
  }
}

/** Legs of the current beat at `beatFrac`: its resting legs plus the step's lifted foot. */
function writeBeatLegs(key: AptBeat, index: number, beatFrac: number, out: DanceLegFrame): void {
  const rest = APT_ROUTINE_LEGS[index];
  out.footLX = rest.footLX;
  out.footRX = rest.footRX;
  out.kneeOutL = rest.kneeOutL;
  out.kneeOutR = rest.kneeOutR;
  out.liftL = rest.liftL;
  out.liftR = rest.liftR;
  out.kneeUpL = rest.kneeUpL;
  out.kneeUpR = rest.kneeUpR;
  if (key.legs !== 'step') return;
  // Foot down on the beat, up on the "and"
  const h = Math.sin(Math.PI * beatFrac);
  if (key.liftSide > 0) {
    out.liftR += h * APT_DANCE.STEP_FOOT_PX;
    out.kneeUpR += h * APT_DANCE.STEP_KNEE_UP_PX;
  } else {
    out.liftL += h * APT_DANCE.STEP_FOOT_PX;
    out.kneeUpL += h * APT_DANCE.STEP_KNEE_UP_PX;
  }
}

/**
 * Choreography evaluator for "Tháp Tay Funky" (style `apt`), one key per beat (APT_ROUTINE), measured on the
 * reference video: arms and body glide into each beat's pose and land on the beat (an optional "and" key in
 * between), the knees bounce on every beat, the fist tower gains a floor per beat, the steps lift a foot between
 * two beats.
 */
export function evaluateAptChoreography(
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: BeatDanceFrame
): void {
  const A = APT_DANCE;
  const routineBeats = APT_ROUTINE.length;

  // Cues follow the music; poses run slightly ahead so the motion smoothing still lands them on the beat
  const countPos = clock.beatPos / DANCE_BEATS_PER_COUNT;
  out.poseCount = Math.floor(countPos) % APT_COUNTS;
  out.countFrac = countPos - Math.floor(countPos);

  const posePos = clock.beatPos + (A.VISUAL_LEAD_SEC * clock.bpm) / 60;
  const poseBeat = Math.floor(posePos);
  const f = posePos - poseBeat;
  const curIndex = poseBeat % routineBeats;
  // The final pose is held to the end
  const nextIndex = curIndex + 1 < routineBeats ? curIndex + 1 : curIndex;
  const cur = APT_ROUTINE[curIndex];
  const next = APT_ROUTINE[nextIndex];
  const glideStart = 1 - next.glide;
  const g = f > glideStart ? easeInOut((f - glideStart) / next.glide) : 0;
  const offT = cur.off ? easeInOut((f - A.OFF_BEAT_START) / (0.5 - A.OFF_BEAT_START)) : 0;
  const onArms = cur.arms;
  const offArms = cur.off ?? cur.arms;

  // Hand shapes and face: the "and" key's shapes once the arms are on their way there, then the next beat's
  const isSwitched = g >= A.SHAPE_SWITCH_GLIDE;
  const shapeArms = isSwitched ? next.arms : offT >= 0.5 ? offArms : onArms;
  out.leftHandShape = shapeArms.leftHand;
  out.rightHandShape = shapeArms.rightHand;
  out.face = isSwitched ? next.face : cur.face;
  out.legBeatOffset = 0;
  out.spinProgress = -1;

  // Landing pop: the hand that lands on top of the tower (or both, flexing / finale)
  const landing = cur.pop ? Math.exp(-f * A.POP_DECAY) * (1 - g) : 0;
  const isLeftTop = onArms.ly < onArms.ry;
  const isRightTop = onArms.ry < onArms.ly;
  out.leftHandPop = isRightTop ? 0 : landing;
  out.rightHandPop = isLeftTop ? 0 : landing;

  const turn = lerpLeg(cur.turn, next.turn, g);
  out.turnScaleX = turn;

  // Body: weight side, crouch, the knee bounce, lean
  const curBob = resolveBob(APT_LEG_MOVES[cur.legs].bob, f);
  const nextBob = resolveBob(APT_LEG_MOVES[next.legs].bob, 0);
  const weight = lerpLeg(cur.weight, next.weight, g);
  out.swayX = weight * A.BODY_SHIFT_PX * amp;
  out.bounceY = (lerpLeg(cur.crouch, next.crouch, g) + lerpLeg(curBob, nextBob, g)) * amp;
  out.bodyLeanRad = lerpLeg(cur.lean, next.lean, g);
  out.hipShakeX = weight * A.HIP_SHIFT_PX * amp;
  out.hipTiltRad = weight * 0.1;
  out.headTiltRad = lerpLeg(cur.tilt, next.tilt, g) + weight * 0.03;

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

  // Legs: this beat's legs (with the step) glide into the next beat's resting legs
  writeBeatLegs(cur, curIndex, f, curLegsScratch);
  lerpDanceLegFrame(curLegsScratch, APT_ROUTINE_LEGS[nextIndex], g, out.legs);
  scaleDanceLegFrame(out.legs, amp);
}
