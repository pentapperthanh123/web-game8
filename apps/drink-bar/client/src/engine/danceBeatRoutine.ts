import { DANCE_BEATS_PER_COUNT } from '@shared/danceCatalog';
import { DANCE_MOVE_TUNING, type BeatDanceFrame, type DanceFace, type DanceHandShape, type DanceLegFrame } from './danceChoreography';
import {
  createDanceLegFrame,
  lerpDanceLegFrame,
  lerpLeg,
  scaleDanceLegFrame,
  writeDanceLegShapes,
  type DanceLegShape,
} from './danceLegRig';
import type { DanceBeatClock } from './danceProfiles';

/**
 * Shared engine of the "one key per beat" dances measured on a reference video (Tháp Tay Funky, Cổ Động Vui):
 * arms and body glide into each beat's key and land on the beat, an optional "and" key in between, knee bounce,
 * weight / hip side, steps, landing pops and spins.
 */

/**
 * Arms of one key. Hand x is relative to the body center, hand y to the torso top (head center y -30, chin +4,
 * shoulders (±36, +22), chest +30, hips +58; arms reach 98 px from the shoulder). "left" / "right" are screen sides,
 * as seen in the reference video.
 */
export interface RoutineArms {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  leftElbowBiasX: number;
  leftElbowBiasY: number;
  rightElbowBiasX: number;
  rightElbowBiasY: number;
  /**
   * Forearm lock per hand: direction elbow -> hand the elbow is placed behind ((1, 0) = forearm level, hand
   * pointing screen-right); (0, 0) = free elbow (IK bias). See DanceMotion.leftForearmX.
   */
  lfx: number;
  lfy: number;
  rfx: number;
  rfy: number;
  leftHand: DanceHandShape;
  rightHand: DanceHandShape;
}

/** Legs of a leg style: resting shapes, knee bounce on the beat, and whether the `liftSide` foot steps up. */
export interface RoutineLegMove {
  left: DanceLegShape;
  right: DanceLegShape;
  /** The body sits this much lower on the beat (px), back up on the "and". */
  bobPx: number;
  isStep: boolean;
}

/** One beat of a routine. */
export interface RoutineKey<L extends string> {
  /** Arms landing on the beat. */
  arms: RoutineArms;
  /** Arms on the "and" of the beat (reached at 0.5 beat); null = hold. */
  off: RoutineArms | null;
  legs: L;
  /** Step: the foot lifted during this beat (-1 screen-left, 1 screen-right). */
  liftSide: number;
  /** The top hand (or both when level) lands with a pop on the beat. */
  pop: boolean;
  /** Knees bent: the whole body sits this many px lower. */
  crouch: number;
  /** Weight side, -1 screen-left .. 1 screen-right (whole-body and hip shift). */
  weight: number;
  /** Torso side lean (rad, + = top toward screen-right). */
  lean: number;
  /** Head tilt (rad). */
  tilt: number;
  /** Body width while turned (1 = facing the camera, -1 = back to the camera). */
  turn: number;
  /** Share of the previous beat over which arms and body glide into this pose. */
  glide: number;
  face: DanceFace;
  /** A full spin starts this far into this beat (0..1), -1 = none. */
  spinAt: number;
  /**
   * Gliding into this key, a hand that climbs from below the other hand to above it swings out to its own side
   * by up to this many px (mid-glide): it hops over the other fist instead of through it (0 = straight line).
   */
  hopArcPx: number;
}

export interface BeatRoutineTuning {
  /** Poses run this far ahead of the music, so the motion smoothing still lands them on the beat. */
  readonly VISUAL_LEAD_SEC: number;
  /** "And" arms start this far into the beat and are reached at 0.5. */
  readonly OFF_BEAT_START: number;
  /** Hand shapes and face switch to the next beat's once the glide is this far along. */
  readonly SHAPE_SWITCH_GLIDE: number;
  /** Step in place: lifted foot and knee rise at the top of the step (px). */
  readonly STEP_FOOT_PX: number;
  readonly STEP_KNEE_UP_PX: number;
  /** Hand pop on a landing decays at this rate (1/beat). */
  readonly POP_DECAY: number;
  /** Whole-body / hip side shift per unit of weight side (px), hip tilt per unit (rad). */
  readonly BODY_SHIFT_PX: number;
  readonly HIP_SHIFT_PX: number;
  readonly HIP_TILT_RAD: number;
  /** Length of a spin (beats). */
  readonly SPIN_BEATS: number;
}

export interface BeatRoutine<L extends string> {
  keys: readonly RoutineKey<L>[];
  legMoves: Readonly<Record<L, RoutineLegMove>>;
  /** Resting leg pose of each beat (as it lands on the beat). */
  restLegs: readonly DanceLegFrame[];
  counts: number;
  /** Routine beat positions where a spin starts. */
  spinStarts: readonly number[];
  tuning: BeatRoutineTuning;
}

/** The head follows the weight side a little. */
const HEAD_FOLLOW_WEIGHT_RAD = 0.03;

export function routineArms(
  lx: number,
  ly: number,
  rx: number,
  ry: number,
  extra: Partial<Omit<RoutineArms, 'lx' | 'ly' | 'rx' | 'ry'>> = {}
): RoutineArms {
  return {
    lx,
    ly,
    rx,
    ry,
    leftElbowBiasX: -14,
    leftElbowBiasY: 12,
    rightElbowBiasX: 14,
    rightElbowBiasY: 12,
    lfx: 0,
    lfy: 0,
    rfx: 0,
    rfy: 0,
    leftHand: 'round',
    rightHand: 'round',
    ...extra,
  };
}

/** A key with the routine's defaults (`defaults`) and this beat's own values (`extra`). */
export function routineKey<L extends string>(
  arms: RoutineArms,
  legs: L,
  defaults: Pick<RoutineKey<L>, 'glide' | 'face' | 'crouch'>,
  extra: Partial<Omit<RoutineKey<L>, 'arms' | 'legs'>> = {}
): RoutineKey<L> {
  return {
    arms,
    off: null,
    legs,
    liftSide: 1,
    pop: false,
    weight: 0,
    lean: 0,
    tilt: 0,
    turn: 1,
    spinAt: -1,
    hopArcPx: 0,
    ...defaults,
    ...extra,
  };
}

export function routineLegMove(left: DanceLegShape, right: DanceLegShape, bobPx: number, isStep = false): RoutineLegMove {
  return { left, right, bobPx, isStep };
}

export function createBeatRoutine<L extends string>(
  keys: readonly RoutineKey<L>[],
  legMoves: Readonly<Record<L, RoutineLegMove>>,
  tuning: BeatRoutineTuning
): BeatRoutine<L> {
  const restLegs = keys.map((key) => {
    const legs = createDanceLegFrame();
    const move = legMoves[key.legs];
    writeDanceLegShapes(move.left, move.right, legs);
    return legs;
  });
  const spinStarts: number[] = [];
  keys.forEach((key, i) => {
    if (key.spinAt >= 0) spinStarts.push(i + key.spinAt);
  });
  return {
    keys,
    legMoves,
    restLegs,
    counts: Math.ceil(keys.length / DANCE_BEATS_PER_COUNT),
    spinStarts,
    tuning,
  };
}

export function createBeatDanceFrame(face: DanceFace, hand: DanceHandShape): BeatDanceFrame {
  return {
    legs: createDanceLegFrame(),
    leftHandShape: hand,
    rightHandShape: hand,
    face,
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

/** Body bob at `beatFrac` (px, + = down): lowest on the beat, up on the "and". */
function resolveBob(bobPx: number, beatFrac: number): number {
  return bobPx * (0.5 + 0.5 * Math.cos(Math.PI * 2 * beatFrac));
}

/** Spin progress (0..1) at this routine beat position, or -1 outside every spin. */
function resolveSpinProgress<L extends string>(routine: BeatRoutine<L>, routinePos: number): number {
  for (let i = 0; i < routine.spinStarts.length; i += 1) {
    const p = (routinePos - routine.spinStarts[i]) / routine.tuning.SPIN_BEATS;
    if (p >= 0 && p <= 1) return p;
  }
  return -1;
}

/** Keeps a turned body from collapsing to a line (it is drawn at least this wide), keeping the facing side. */
function clampTurn(turn: number): number {
  const minScale = DANCE_MOVE_TUNING.SPIN_MIN_SCALE_X;
  return Math.abs(turn) < minScale ? (turn < 0 ? -minScale : minScale) : turn;
}

/** Scratch frame (no per-frame allocations). */
const curLegsScratch = createDanceLegFrame();

/** Legs of the current beat at `beatFrac`: its resting legs plus the step's lifted foot. */
function writeBeatLegs<L extends string>(routine: BeatRoutine<L>, index: number, beatFrac: number, out: DanceLegFrame): void {
  const key = routine.keys[index];
  const rest = routine.restLegs[index];
  out.footLX = rest.footLX;
  out.footRX = rest.footRX;
  out.kneeOutL = rest.kneeOutL;
  out.kneeOutR = rest.kneeOutR;
  out.liftL = rest.liftL;
  out.liftR = rest.liftR;
  out.kneeUpL = rest.kneeUpL;
  out.kneeUpR = rest.kneeUpR;
  if (!routine.legMoves[key.legs].isStep) return;
  // Foot down on the beat, up on the "and"
  const h = Math.sin(Math.PI * beatFrac);
  const T = routine.tuning;
  if (key.liftSide > 0) {
    out.liftR += h * T.STEP_FOOT_PX;
    out.kneeUpR += h * T.STEP_KNEE_UP_PX;
  } else {
    out.liftL += h * T.STEP_FOOT_PX;
    out.kneeUpL += h * T.STEP_KNEE_UP_PX;
  }
}

/** Evaluates a beat routine at the music clock into `out` (hands in canvas px around `centerX` / `torsoBaseY`). */
export function evaluateBeatRoutine<L extends string>(
  routine: BeatRoutine<L>,
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: BeatDanceFrame
): void {
  const T = routine.tuning;
  const keys = routine.keys;

  // Cues follow the music; poses run slightly ahead so the motion smoothing still lands them on the beat
  const countPos = clock.beatPos / DANCE_BEATS_PER_COUNT;
  out.poseCount = Math.floor(countPos) % routine.counts;
  out.countFrac = countPos - Math.floor(countPos);

  const posePos = clock.beatPos + (T.VISUAL_LEAD_SEC * clock.bpm) / 60;
  const poseBeat = Math.floor(posePos);
  const f = posePos - poseBeat;
  const curIndex = poseBeat % keys.length;
  // The final pose is held to the end
  const nextIndex = curIndex + 1 < keys.length ? curIndex + 1 : curIndex;
  const cur = keys[curIndex];
  const next = keys[nextIndex];
  const glideStart = 1 - next.glide;
  const g = f > glideStart ? easeInOut((f - glideStart) / next.glide) : 0;
  const offT = cur.off ? easeInOut((f - T.OFF_BEAT_START) / (0.5 - T.OFF_BEAT_START)) : 0;
  const onArms = cur.arms;
  const offArms = cur.off ?? cur.arms;

  // Hand shapes and face: the "and" key's shapes once the arms are on their way there, then the next beat's
  const isSwitched = g >= T.SHAPE_SWITCH_GLIDE;
  const shapeArms = isSwitched ? next.arms : offT >= 0.5 ? offArms : onArms;
  out.leftHandShape = shapeArms.leftHand;
  out.rightHandShape = shapeArms.rightHand;
  out.face = isSwitched ? next.face : cur.face;
  out.legBeatOffset = 0;

  // Landing pop: the hand that lands on top (both when level)
  const landing = cur.pop ? Math.exp(-f * T.POP_DECAY) * (1 - g) : 0;
  out.leftHandPop = onArms.ry < onArms.ly ? 0 : landing;
  out.rightHandPop = onArms.ly < onArms.ry ? 0 : landing;

  // Turn: a spin, else the key's facing
  const spin = resolveSpinProgress(routine, curIndex + f);
  out.spinProgress = spin;
  const turn = clampTurn(spin >= 0 ? Math.cos(spin * Math.PI * 2) : lerpLeg(cur.turn, next.turn, g));
  out.turnScaleX = turn;

  // Body: weight side, crouch, the knee bounce, lean
  const curBob = resolveBob(routine.legMoves[cur.legs].bobPx, f);
  const nextBob = resolveBob(routine.legMoves[next.legs].bobPx, 0);
  const weight = lerpLeg(cur.weight, next.weight, g);
  out.swayX = weight * T.BODY_SHIFT_PX * amp;
  out.bounceY = (lerpLeg(cur.crouch, next.crouch, g) + lerpLeg(curBob, nextBob, g)) * amp;
  out.bodyLeanRad = lerpLeg(cur.lean, next.lean, g);
  out.hipShakeX = weight * T.HIP_SHIFT_PX * amp;
  // The hip that pops out rises: the skirt tilts so its hem flares to the side the hips go
  out.hipTiltRad = -weight * T.HIP_TILT_RAD;
  out.headTiltRad = lerpLeg(cur.tilt, next.tilt, g) + weight * HEAD_FOLLOW_WEIGHT_RAD;

  // Arms: on-beat pose -> "and" pose (if any) -> glide into the next beat's pose
  const bodyX = centerX + out.swayX;
  const torsoY = torsoBaseY + out.bounceY;
  const fromLy = lerpLeg(onArms.ly, offArms.ly, offT);
  const fromRy = lerpLeg(onArms.ry, offArms.ry, offT);
  // Hop over: the hand climbing past the other one arcs out to its own side
  const arc = next.hopArcPx > 0 ? next.hopArcPx * Math.sin(Math.PI * g) : 0;
  const leftArc = fromLy > fromRy && next.arms.ly < next.arms.ry ? -arc : 0;
  const rightArc = fromRy > fromLy && next.arms.ry < next.arms.ly ? arc : 0;
  const lx = lerpLeg(lerpLeg(onArms.lx, offArms.lx, offT), next.arms.lx, g) + leftArc;
  const ly = lerpLeg(fromLy, next.arms.ly, g);
  const rx = lerpLeg(lerpLeg(onArms.rx, offArms.rx, offT), next.arms.rx, g) + rightArc;
  const ry = lerpLeg(fromRy, next.arms.ry, g);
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
  out.leftForearmX = lerpLeg(lerpLeg(onArms.lfx, offArms.lfx, offT), next.arms.lfx, g) * turn;
  out.leftForearmY = lerpLeg(lerpLeg(onArms.lfy, offArms.lfy, offT), next.arms.lfy, g);
  out.rightForearmX = lerpLeg(lerpLeg(onArms.rfx, offArms.rfx, offT), next.arms.rfx, g) * turn;
  out.rightForearmY = lerpLeg(lerpLeg(onArms.rfy, offArms.rfy, offT), next.arms.rfy, g);

  // Legs: this beat's legs (with the step) glide into the next beat's resting legs
  writeBeatLegs(routine, curIndex, f, curLegsScratch);
  lerpDanceLegFrame(curLegsScratch, routine.restLegs[nextIndex], g, out.legs);
  scaleDanceLegFrame(out.legs, amp);
}
