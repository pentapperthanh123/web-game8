import { DANCE_LEG_RIG, LANG_LA_DANCE } from '@shared/config';
import { DANCE_BEATS_PER_COUNT, DANCE_CATALOG_MAP, DANCE_CUES } from '@shared/danceCatalog';
import type { DanceStyle } from '@shared/types';
import { degToRad } from '../core/character/characterTuning';
import type { BeatDanceFrame, DanceFace, DanceLegFrame, DanceMotion, PoseMove } from './danceChoreography';
import { legShape, type DanceLegShape } from './danceLegRig';

/**
 * Pure audio-locked beat clock snapshot (seconds from audio.currentTime / AudioContext.currentTime).
 */
export interface DanceBeatClock {
  danceLocalSec: number;
  bpm: number;
  beatPos: number;
  beatIndex: number;
  beatFrac: number;
  beatPhase: number;
  beatSin: number;
  beatCos: number;
  halfBeatSin: number;
  doubleSin: number;
  doubleCos: number;
  /** Downbeat-locked transient (1.0 at exact drum downbeat beatFrac = 0, exponential rebound). */
  downbeatSnap: number;
  /** Unified musical pulse peaked right on downbeats (0..1) for body, frog, maneki & theme hats. */
  beatPulse: number;
}

const CHOREO_TUNING = {
  DOWNBEAT_DECAY: 4.2,
  DOWNBEAT_WEIGHT: 0.65,
  COS_WEIGHT: 0.35,
  APT_STACK_ARC_X_PX: 16,
  APT_STACK_LAND_PX: 5,
  APT_PUNCH_SNAP_PX: 15,
  APT_HEAD_SHAKE_RAD: 0.25,
  IDOL_WOTA_SWEEP_PX: 38,
  IDOL_WOTA_ARC_LIFT_PX: 14,
  IDOL_WOTA_CIRCLE_RX: 26,
  IDOL_WOTA_CIRCLE_RY: 20,
  IDOL_WINK_HEAD_RAD: 0.14,
} as const;

export function clampDanceUnit(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Computes BPM beat clock directly from the active music playback timestamp (`audioCurrentTimeSec`),
 * eliminating drift between visual frames and audio output.
 */
export function resolveDanceBeatClock(
  danceStyle: DanceStyle,
  audioCurrentTimeSec: number | null,
  danceStartedAt: number,
  fallbackElapsedSec: number
): DanceBeatClock {
  const bpm = DANCE_CATALOG_MAP[danceStyle]?.bpm ?? 120;
  const wallSec = danceStartedAt > 0 ? Math.max(0, (Date.now() - danceStartedAt) / 1000) : fallbackElapsedSec;
  const danceLocalSec = audioCurrentTimeSec !== null ? Math.max(0, audioCurrentTimeSec) : wallSec;

  const beatPos = danceLocalSec * (bpm / 60);
  const beatIndex = Math.floor(beatPos);
  const beatFrac = beatPos - beatIndex;
  const beatPhase = beatPos * Math.PI;
  const beatSin = Math.sin(beatPhase);
  const beatCos = Math.cos(beatPhase);
  const halfBeatSin = Math.sin(beatPhase * 0.5);
  const doubleSin = Math.sin(beatPhase * 2);
  const doubleCos = Math.cos(beatPhase * 2);
  const downbeatSnap = Math.exp(-beatFrac * CHOREO_TUNING.DOWNBEAT_DECAY);
  const beatPulse =
    downbeatSnap * CHOREO_TUNING.DOWNBEAT_WEIGHT +
    Math.pow(Math.abs(beatCos), 1.4) * CHOREO_TUNING.COS_WEIGHT;

  return {
    danceLocalSec,
    bpm,
    beatPos,
    beatIndex,
    beatFrac,
    beatPhase,
    beatSin,
    beatCos,
    halfBeatSin,
    doubleSin,
    doubleCos,
    downbeatSnap,
    beatPulse,
  };
}

/** Ảo thuật Ninja frame: the beat-level dance frame plus the ninja effect cues. */
export interface LangLaFrameOutput extends BeatDanceFrame {
  ninjaPhase: number;
  ninjaCloneSeal: number;
  ninjaPoof: number;
  ninjaPhase3Sec: number;
  ninjaSnap: number;
  ninjaSmokeCue: boolean;
}

/** Accent layered on a held ninja pose, on the beat. */
type NinjaMicroMove =
  | 'none'
  /** Wave: the swept-out hand ripples up after the kick and back down. */
  | 'wave_flow'
  /** Stacked forearms roll hand over hand once per beat. */
  | 'stack_roll'
  /** Raised diagonal arm pushes out on the kick, the chest fist pumps. */
  | 'diag_pulse'
  /** "X" guard: both hands pop up on the kick. */
  | 'x_pop'
  | 'point_jab'
  /** Flower hands flutter by the cheeks, head swaying. */
  | 'cheeks'
  | 'prayer_seal'
  /** Palm pushes out on the kick, the other fist recoils. */
  | 'palm_strike'
  /** Wrists flap in turn on the half beats. */
  | 'wing_flap'
  /** One-leg crane: arms lift on the kick. */
  | 'crane';

/**
 * Leg move of one beat, as seen on the reference video. The "free" leg is the one away from the weight side
 * (weight < 0: hips over the left foot, the right leg is free).
 */
type NinjaLegStyle =
  /** Knees bow out on the kick, the free leg reaching wider on a pivoting foot; legs snap together on the half beat. */
  | 'twist'
  /** Knees in, feet apart ("X" legs under the X guard and the seal). */
  | 'knock'
  /** Wide stance, both knees out. */
  | 'horse'
  /** Wide "A" stance, legs nearly straight. */
  | 'wide'
  /** Legs straight and close. */
  | 'stand'
  /** Standing, the free foot up on its toe with the knee turned in. */
  | 'tap'
  /** The free leg stretched out to the side. */
  | 'extend'
  /** Deep crouch on the weighted leg, the free leg stretched out low. */
  | 'lunge'
  /** The free foot tucked up behind the standing calf. */
  | 'flamingo'
  /** The free knee raised to hip height. */
  | 'crane';

/**
 * One beat of "Ảo thuật Ninja". Hand x is relative to the body center, hand y to the torso top (head center
 * y -30, mouth -16, chin +4, shoulders (±36, +22), chest +30, hips +58; arms reach 98 px from the shoulder).
 * "left" / "right" are screen sides, as seen in the reference video.
 */
interface NinjaKeyPose {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  leftElbowBiasX: number;
  leftElbowBiasY: number;
  rightElbowBiasX: number;
  rightElbowBiasY: number;
  /**
   * Forearm direction (elbow -> hand) the elbow is locked behind, per hand; (0, 0) = free elbow (IK bias).
   * The flat Làng Lá forearms: (1, 0) = forearm level, hand pointing screen-right.
   */
  lfx: number;
  lfy: number;
  rfx: number;
  rfy: number;
  /** Knee dip depth on the beat (px, see LANG_LA_DANCE.DIP_KEYS). */
  dip: number;
  /** Knees bent: the whole body sits this many px lower. */
  crouch: number;
  /** Weight side, -1 screen-left .. 1 screen-right (whole-body shift, measured per beat on the video). */
  weight: number;
  tilt: number;
  /** Torso side lean (rad). */
  lean: number;
  leftHand: DanceMotion['leftHandShape'];
  rightHand: DanceMotion['rightHandShape'];
  face: DanceFace;
  move: NinjaMicroMove;
  /** This beat opens with a mini smoke puff (big pose change). */
  smoke: boolean;
  legs: NinjaLegStyle;
}

function ninjaPose(
  lx: number,
  ly: number,
  rx: number,
  ry: number,
  extra: Partial<Omit<NinjaKeyPose, 'lx' | 'ly' | 'rx' | 'ry'>> = {}
): NinjaKeyPose {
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
    dip: 5,
    crouch: 4,
    weight: 0,
    tilt: 0,
    lean: 0,
    leftHand: 'round',
    rightHand: 'round',
    face: 'focus',
    move: 'none',
    smoke: false,
    legs: 'twist',
    ...extra,
  };
}

/** Left-right mirror (hands, elbows, shapes, weight, tilt and lean swap sides). */
function mirrorNinjaPose(p: NinjaKeyPose): NinjaKeyPose {
  return {
    ...p,
    lx: -p.rx,
    ly: p.ry,
    rx: -p.lx,
    ry: p.ly,
    leftElbowBiasX: -p.rightElbowBiasX,
    leftElbowBiasY: p.rightElbowBiasY,
    rightElbowBiasX: -p.leftElbowBiasX,
    rightElbowBiasY: p.leftElbowBiasY,
    lfx: -p.rfx,
    lfy: p.rfy,
    rfx: -p.lfx,
    rfy: p.lfy,
    leftHand: p.rightHand,
    rightHand: p.leftHand,
    weight: -p.weight,
    tilt: -p.tilt,
    lean: -p.lean,
  };
}

/** Same arms with the weight on another side (the hips change side on almost every beat in the video). */
function onWeight(p: NinjaKeyPose, weight: number): NinjaKeyPose {
  return { ...p, weight };
}

function withSmoke(p: NinjaKeyPose): NinjaKeyPose {
  return { ...p, smoke: true };
}

/** Same pose with another leg move (the legs change more often than the arms). */
function withLegs(p: NinjaKeyPose, legs: NinjaLegStyle): NinjaKeyPose {
  return { ...p, legs };
}

/** (0, 0) elbow bias: the arm stays straight along the shoulder -> hand line (riggedDancePose). */
const STRAIGHT_ARMS = { leftElbowBiasX: 0, leftElbowBiasY: 0, rightElbowBiasX: 0, rightElbowBiasY: 0 } as const;
const STRAIGHT_LEFT_ARM = { leftElbowBiasX: 0, leftElbowBiasY: 0 } as const;
const PALMS = { leftHand: 'palm', rightHand: 'palm' } as const;
const BLADES = { leftHand: 'blade', rightHand: 'blade' } as const;
const FISTS = { leftHand: 'fist', rightHand: 'fist' } as const;
/** Forearm locks: level, hand pointing screen-right / screen-left (the signature flat Làng Lá forearms). */
const LEFT_FLAT_IN = { lfx: 1, lfy: 0 } as const;
const RIGHT_FLAT_IN = { rfx: -1, rfy: 0 } as const;

// Quy ước góc (degToRad): 0° = buông xuôi / thẳng đứng, +90° = giang ngang (thuận kim đồng hồ), -90° = giơ thẳng lên.
// Key poses matched beat-by-beat against shared/videos/vu-dieu-lang-la-langla-trending-854-ytshorts.savetube.me.mp4
// Opening & stacked flat forearms keep wrist x near ±8..10 so placeLockedElbow (42px) flares elbows out to ±50..52
// (outside the ±36 shoulders), avoiding cramped vertical sleeves and stiff crossed chopsticks.
/** b0 / b2 (8.10 s, 8.90 s): weight left, L forearm flat across chest pointing right, R arm sweeping low-out right. */
const WAVE_SWEEP_L = ninjaPose(-8, 28, 84, 58, {
  ...BLADES, ...LEFT_FLAT_IN, rightElbowBiasX: 16, rightElbowBiasY: -8,
  dip: 6, crouch: 8, weight: -1, tilt: degToRad(-5.5), lean: degToRad(-4.5), move: 'wave_flow',
});
/** b1 (8.50 s): exact mirror of WAVE_SWEEP_L — weight right, R forearm flat across chest, L arm sweeping low-out left. */
const WAVE_SWEEP_R = mirrorNinjaPose(WAVE_SWEEP_L);
/** b3 (9.47 s): transition into fist stack — L fist curls up near chin/chest, R fist sweeps flat across chest. */
const WAVE_TO_STACK = ninjaPose(-18, 12, 6, 34, {
  ...FISTS, leftElbowBiasX: -24, leftElbowBiasY: 16, ...RIGHT_FLAT_IN,
  crouch: 6, tilt: degToRad(-2.5),
});
/** b4 / b6 (9.94 s, 10.86 s): both fists stacked horizontally flat across chest with wide flared elbows (±52). */
const FIST_STACK = ninjaPose(-10, 28, 10, 28, { ...FISTS, ...LEFT_FLAT_IN, ...RIGHT_FLAT_IN, crouch: 6, move: 'stack_roll' });
/** b5 (10.40 s): L fist stays flat across chest (elbow out -52), R hand flicks up beside right temple/ear. */
const FIST_STACK_HIGH = ninjaPose(-10, 30, 54, -22, {
  ...LEFT_FLAT_IN, leftHand: 'fist', rightHand: 'palm', rightElbowBiasX: 30, rightElbowBiasY: 4, crouch: 6,
});
/** b7-b10 (11.32-12.71 s): L fist flat across chest (elbow out -52), R arm thrown straight up-right on a diagonal. */
const DIAG_UP = ninjaPose(-10, 26, 106, -46, {
  ...LEFT_FLAT_IN, leftHand: 'fist', rightHand: 'blade', rightElbowBiasX: 0, rightElbowBiasY: 0,
  crouch: 8, tilt: degToRad(-4.6), lean: degToRad(-3.4), move: 'diag_pulse',
});
/** b11 (13.17 s): L finger pointing up by the cheek, R open hand raised high beside right temple/ear. */
const FACE_POINT = ninjaPose(-28, -14, 50, -24, {
  leftElbowBiasX: -8, leftElbowBiasY: 24, rightElbowBiasX: 26, rightElbowBiasY: 8,
  leftHand: 'point', rightHand: 'palm', crouch: 5, face: 'wink',
});
/** b12 (13.63 s): hands thrust down-forward close in front of hips to wind up the X guard. */
const GUARD_PREP = ninjaPose(-18, 46, 18, 46, {
  leftElbowBiasX: -18, leftElbowBiasY: -8, rightElbowBiasX: 18, rightElbowBiasY: -8, ...PALMS, dip: 6, crouch: 9,
});
/** b16-b19 (15.48-16.86 s): forearms crossed into an "X" across collar/upper-chest, palms out. */
const X_GUARD = ninjaPose(22, 8, -22, 8, {
  ...PALMS, lfx: 0.76, lfy: -0.65, rfx: -0.76, rfy: -0.65, crouch: 6, move: 'x_pop',
});
/** b13-b15 (14.09-15.02 s): higher "X" guard framing the chin. */
const X_GUARD_HIGH = ninjaPose(20, 0, -20, 0, {
  ...PALMS, lfx: 0.66, lfy: -0.75, rfx: -0.66, rfy: -0.75, crouch: 6, move: 'x_pop',
});
/** b20 (17.32 s): both hands point straight at the camera. */
const POINT_FWD = ninjaPose(-8, 22, 8, 22, {
  leftElbowBiasX: -26, leftElbowBiasY: 12, rightElbowBiasX: 26, rightElbowBiasY: 12,
  leftHand: 'point', rightHand: 'point', face: 'wink', move: 'point_jab',
});
/** b21-b22 (17.78-18.25 s): arms thrown open into a straight T. */
const T_OPEN = ninjaPose(-120, 12, 120, 12, { ...STRAIGHT_ARMS, ...PALMS, dip: 6 });
/** b23 (18.71 s): elbows squeezed together in front of chest, both hands framing the cheeks tightly. */
const HANDS_UP_SMALL = ninjaPose(-22, 0, 22, 0, {
  ...PALMS, lfx: -0.1, lfy: -1, rfx: 0.1, rfy: -1, face: 'happy',
});
/** b24 (19.17 s): elbows tucked, R forearm flat left under chin, L hand stacked just beneath. */
const CHIN_REST = ninjaPose(14, 6, -12, 2, {
  ...RIGHT_FLAT_IN, leftElbowBiasX: -12, leftElbowBiasY: 22, ...PALMS, face: 'blush',
});
/** b25 (19.63 s): elbows tucked tight under chest, both hands cupped vertically beside cheeks. */
const FLOWER_UP = ninjaPose(-24, -8, 24, -8, {
  ...PALMS, lfx: -0.18, lfy: -0.98, rfx: 0.18, rfy: -0.98, face: 'blush', move: 'cheeks',
});
/** b26 (20.09 s): flower palms flared horizontally wide by the cheeks, elbows tucked together. */
const FLOWER = ninjaPose(-44, -6, 44, -6, {
  ...PALMS, lfx: -0.78, lfy: -0.62, rfx: 0.78, rfy: -0.62, face: 'blush', move: 'cheeks',
});
/** b27 (20.55 s): wrists crossed under the chin (the flower closing). */
const CROSS_CHIN = ninjaPose(18, 0, -18, 0, {
  ...PALMS, lfx: 0.66, lfy: -0.75, rfx: -0.66, rfy: -0.75, crouch: 5, face: 'blush', move: 'cheeks',
});
/** b28-b29 (21.02-21.48 s): both hands pressed together forward in front of center chest, elbows tucked. */
const PALMS_TOGETHER_FWD = ninjaPose(-8, 16, 8, 16, {
  leftElbowBiasX: -10, leftElbowBiasY: 24, rightElbowBiasX: 10, rightElbowBiasY: 24,
  ...PALMS, face: 'blush', move: 'cheeks',
});
/** b30 (21.94 s): crossed wrists sweeping right out of the flower phrase. */
const CHIN_SWEEP_OUT = ninjaPose(4, 18, 28, -4, {
  ...PALMS, leftElbowBiasX: -16, leftElbowBiasY: 14, rightElbowBiasX: 10, rightElbowBiasY: 20, face: 'happy',
});
/**
 * b31-b33, b36-b38 (22.40-23.32 s, 24.71-25.63 s): iconic stacked Làng Lá wave with wide flared elbows —
 * R forearm flat HIGH across chest pointing left (elbow +50), L forearm angled DOWN-RIGHT across waist (elbow -50).
 */
const WAVE_LOW_R = ninjaPose(-14, 56, 8, 28, {
  ...BLADES, lfx: 0.86, lfy: 0.51, ...RIGHT_FLAT_IN,
  dip: 6, crouch: 10, weight: 1, tilt: degToRad(4.6), lean: degToRad(4.0), move: 'wave_flow',
});
/** b34 (23.78 s): mirror stacked wave leaning left. */
const WAVE_LOW_L = mirrorNinjaPose(WAVE_LOW_R);
/** b35 (24.24 s): deep crouch center, elbows flared (±46) with forearms meeting low in front of waist. */
const WAVE_CENTER_LOW = ninjaPose(-10, 58, 10, 58, {
  ...BLADES, lfx: 0.85, lfy: 0.52, rfx: -0.85, rfy: 0.52,
  dip: 6, crouch: 14, weight: 0, tilt: 0, lean: 0, move: 'wave_flow',
});
/** b39 (26.10 s): both open hands raised by shoulders, ready to open wide. */
const HANDS_UP_CHEST = ninjaPose(-34, 14, 34, 14, {
  ...PALMS, leftElbowBiasX: -18, leftElbowBiasY: 12, rightElbowBiasX: 18, rightElbowBiasY: 12, face: 'happy',
});
/** b40 (26.56 s): arms opened wide at waist/rib height, palms forward. */
const SPREAD_MID = ninjaPose(-94, 24, 94, 24, {
  leftElbowBiasX: -12, leftElbowBiasY: 12, rightElbowBiasX: 12, rightElbowBiasY: 12, ...PALMS, dip: 6, crouch: 7,
});
/** b41-b43 (27.02-27.94 s): hands meet in the seal in front of the mouth/chin. */
const SEAL = ninjaPose(-4, 2, 4, 2, {
  leftElbowBiasX: -14, leftElbowBiasY: 24, rightElbowBiasX: 14, rightElbowBiasY: 24,
  leftHand: 'clone_seal', rightHand: 'clone_seal', move: 'prayer_seal',
});
/** b44 (28.40 s): the seal thrust at the camera. */
const THRUST = ninjaPose(-4, 20, 4, 20, {
  leftElbowBiasX: -28, leftElbowBiasY: 10, rightElbowBiasX: 28, rightElbowBiasY: 10,
  leftHand: 'clone_seal', rightHand: 'clone_seal', dip: 7, move: 'point_jab',
});
/** b45-b46 (28.86-29.33 s): wide straight T release (the poof). */
const T_POOF = ninjaPose(-122, 8, 122, 8, { ...STRAIGHT_ARMS, ...PALMS, dip: 7, tilt: degToRad(3.4), face: 'wink' });
/** b47 (29.79 s): L arm low-left, R fist tucked flat at chest. */
const PALM_READY = ninjaPose(-56, 50, 28, 24, {
  leftElbowBiasX: -10, leftElbowBiasY: 4, ...RIGHT_FLAT_IN,
  leftHand: 'palm', rightHand: 'fist',
});
/** b48-b49 (30.25-30.71 s): L palm pushes straight forward at chest/belly, R fist pulled back horizontally to shoulder. */
const PALM_STRIKE = ninjaPose(-8, 36, 56, 16, {
  leftElbowBiasX: -18, leftElbowBiasY: 16, rightElbowBiasX: 24, rightElbowBiasY: 6,
  leftHand: 'palm', rightHand: 'fist', move: 'palm_strike',
});
/** b50 (31.17 s): L palm forward, R arm extending outward-down right. */
const PALM_EXTEND_R = ninjaPose(-6, 34, 86, 38, {
  leftElbowBiasX: -18, leftElbowBiasY: 16, rightElbowBiasX: 16, rightElbowBiasY: -6,
  leftHand: 'palm', rightHand: 'palm', move: 'palm_strike',
});
/** b51 (31.63 s): both arms sweep right (L flat across belly with elbow out -40, R straight out right). */
const PALM_SIDE = ninjaPose(2, 32, 96, 24, {
  ...LEFT_FLAT_IN, rightElbowBiasX: 0, rightElbowBiasY: 0, ...PALMS, move: 'palm_strike',
});
/** b52 (32.09 s): right arm arched over the head, left arm straight out. */
const HEAD_ARCH = ninjaPose(-116, 14, 4, -68, {
  ...STRAIGHT_LEFT_ARM, rightElbowBiasX: 32, rightElbowBiasY: -12,
  leftHand: 'palm', tilt: degToRad(6.9), face: 'wink',
});
/** b53 (32.56 s): right hand behind/beside the ear. */
const HAND_EAR = ninjaPose(-114, 18, 34, -44, {
  ...STRAIGHT_LEFT_ARM, rightElbowBiasX: 30, rightElbowBiasY: -16,
  leftHand: 'palm', tilt: degToRad(4.6), face: 'wink',
});
/** b54 (33.02 s): hand raised by the head with a pout. */
const SALUTE_POUT = ninjaPose(-112, 20, 56, -42, {
  ...STRAIGHT_LEFT_ARM, rightElbowBiasX: 18, rightElbowBiasY: 8,
  ...PALMS, tilt: degToRad(-3.4), face: 'pout',
});
/** b55 (33.48 s): L hand open/pointing at shoulder, R hand resting on hip. */
const POINT_HIP_POUT = ninjaPose(-66, 6, 48, 58, {
  leftElbowBiasX: -24, leftElbowBiasY: 16, rightElbowBiasX: 28, rightElbowBiasY: -8,
  leftHand: 'point', rightHand: 'fist', lean: degToRad(-3.4), tilt: degToRad(-3.4), face: 'pout',
});
/** b56-b57 (33.94-34.40 s): elbows bent near waist, wrists flaring low-wide. */
const WING_FLAP = ninjaPose(-78, 36, 78, 36, {
  leftElbowBiasX: -14, leftElbowBiasY: 16, rightElbowBiasX: 14, rightElbowBiasY: 16, ...PALMS, face: 'happy',
  move: 'wing_flap',
});
/** b58 (34.86 s): open palms raised beside shoulders/cheeks. */
const CHEEK_FLAP_UP = ninjaPose(-62, -2, 62, -2, {
  leftElbowBiasX: -16, leftElbowBiasY: 20, rightElbowBiasX: 16, rightElbowBiasY: 20, ...PALMS, face: 'happy',
  move: 'wing_flap',
});
/** b59 (35.33 s): L arm straight out-down left, R hand pointing up beside right ear. */
const OUT_AND_POINT = ninjaPose(-102, 36, 56, -26, {
  ...STRAIGHT_LEFT_ARM, rightElbowBiasX: 18, rightElbowBiasY: 18,
  leftHand: 'palm', rightHand: 'point', face: 'happy',
});
/** b60 (35.79 s): deep crouch leaning left, L across belly, R low on thigh/knee. */
const CROUCH = ninjaPose(12, 46, 36, 48, {
  leftElbowBiasX: -18, leftElbowBiasY: 10, rightElbowBiasX: 24, rightElbowBiasY: 6, dip: 3, crouch: 18, lean: degToRad(3.4),
});
/** b61 (36.25 s): one-leg crane, arms straight and wide. */
const CRANE = ninjaPose(-120, 12, 120, 12, { ...STRAIGHT_ARMS, ...PALMS, crouch: -4, face: 'wink', move: 'crane' });
/** b62-b63 (36.71 s+): stepping wide T finale. */
const FINALE_T = ninjaPose(-120, 18, 120, 18, { ...STRAIGHT_ARMS, ...PALMS, crouch: 0, face: 'happy', move: 'crane' });

/**
 * "Ảo thuật Ninja": 32 counts x 2 beats from the drop of the reference video
 * `shared/videos/vu-dieu-lang-la-langla-trending-854-ytshorts.savetube.me.mp4` (count 0 = 8.09 s there, 13.871 s
 * in dance-lang_la.mp3). Each count lists its two beats (the pose held on the kick); the weight sides follow the
 * torso shift measured on every beat, the leg moves what the legs do on that beat. Signature counts must match
 * DANCE_CUES.LANGLA.
 */
const NINJA_ROUTINE_COUNTS: readonly (readonly [NinjaKeyPose, NinjaKeyPose])[] = [
  // Phrase 1 (b0-b11): alternating wide-elbow sweeps, horizontal fist stack, 4-beat diagonal, face point + ear hand
  [withSmoke(WAVE_SWEEP_L), WAVE_SWEEP_R],
  [WAVE_SWEEP_L, onWeight(WAVE_TO_STACK, 1)],
  [withLegs(onWeight(FIST_STACK, -0.8), 'stand'), onWeight(FIST_STACK_HIGH, 0.6)],
  [withSmoke(onWeight(FIST_STACK, -1)), onWeight(DIAG_UP, 0.8)],
  [onWeight(DIAG_UP, -1), withLegs(onWeight(DIAG_UP, 0.6), 'stand')],
  [withLegs(onWeight(DIAG_UP, -0.8), 'stand'), onWeight(FACE_POINT, 0.5)],
  // Phrase 2 (b12-b23): wind-up guard prep -> high X guard -> collar X guard -> point -> T -> tight cheek frame
  [withSmoke(onWeight(GUARD_PREP, -0.6)), onWeight(X_GUARD_HIGH, 0.3)],
  [withLegs(onWeight(X_GUARD_HIGH, -0.6), 'knock'), onWeight(X_GUARD_HIGH, 0.2)],
  [withLegs(onWeight(X_GUARD, -0.2), 'knock'), onWeight(X_GUARD, 0.6)],
  [withLegs(onWeight(X_GUARD, -0.2), 'knock'), withLegs(onWeight(X_GUARD, 0.5), 'knock')],
  [withLegs(onWeight(POINT_FWD, 0), 'stand'), withSmoke(onWeight(T_OPEN, 1))],
  [onWeight(T_OPEN, -1), onWeight(HANDS_UP_SMALL, 0.6)],
  // Phrase 3 (b24-b31): chin rest, tulip cup, flared flower, cross chin, centered palms forward, sweep into wave
  [withLegs(onWeight(CHIN_REST, -0.6), 'knock'), onWeight(FLOWER_UP, 0.3)],
  [withLegs(onWeight(FLOWER, -0.8), 'stand'), onWeight(CROSS_CHIN, 0.2)],
  [onWeight(PALMS_TOGETHER_FWD, -1), onWeight(PALMS_TOGETHER_FWD, 0.6)],
  [onWeight(CHIN_SWEEP_OUT, -0.6), onWeight(WAVE_LOW_R, 0.9)],
  // Phrase 4 (b32-b39): tight stacked wave R, R, mirror L, center crouch, R, R, R, hands up by shoulders
  [withSmoke(onWeight(WAVE_LOW_R, -1)), onWeight(WAVE_LOW_R, 1)],
  [onWeight(WAVE_LOW_L, -0.9), { ...WAVE_CENTER_LOW, legs: 'knock' }],
  [withLegs(onWeight(WAVE_LOW_R, 1), 'extend'), onWeight(WAVE_LOW_R, -1)],
  [onWeight(WAVE_LOW_R, 1), onWeight(HANDS_UP_CHEST, -1)],
  // Phrase 5 (b40-b47): mid spread -> seal -> thrust -> double wide T poof -> palm ready
  [withLegs(onWeight(SPREAD_MID, 0.6), 'horse'), withSmoke(withLegs(onWeight(SEAL, -0.4), 'knock'))],
  [withLegs(onWeight(SEAL, 0.3), 'knock'), withLegs(onWeight(SEAL, -0.2), 'knock')],
  [withLegs(onWeight(THRUST, 0.5), 'knock'), onWeight(T_POOF, -0.4)],
  [onWeight(T_POOF, 1), withLegs(onWeight(PALM_READY, -0.9), 'tap')],
  // Phrase 6 (b48-b63): palm strikes, side sweep, head arch + ear + salute + point/hip, flaps, crouch, crane, finale T
  [withSmoke(onWeight(PALM_STRIKE, 1)), withLegs(onWeight(PALM_STRIKE, -0.6), 'wide')],
  [onWeight(PALM_EXTEND_R, 0.5), withLegs(onWeight(PALM_SIDE, -0.7), 'horse')],
  [withSmoke(withLegs(onWeight(HEAD_ARCH, 0.7), 'wide')), withLegs(onWeight(HAND_EAR, -0.6), 'extend')],
  [withLegs(onWeight(SALUTE_POUT, -0.3), 'wide'), withLegs(onWeight(POINT_HIP_POUT, 0.3), 'wide')],
  [withLegs(onWeight(WING_FLAP, 0.2), 'tap'), withLegs(onWeight(WING_FLAP, -0.2), 'wide')],
  [withLegs(onWeight(CHEEK_FLAP_UP, 0.1), 'tap'), withLegs(onWeight(OUT_AND_POINT, 0.6), 'stand')],
  [withSmoke(withLegs(onWeight(CROUCH, -0.5), 'lunge')), withLegs(onWeight(CRANE, 1), 'crane')],
  [withLegs(onWeight(FINALE_T, 0.2), 'stand'), withLegs(onWeight(FINALE_T, 0.2), 'stand')],
];

const NINJA_ROUTINE_BEATS: readonly NinjaKeyPose[] = NINJA_ROUTINE_COUNTS.flat();

const NINJA_LEG_STYLES: Readonly<
  Record<NinjaLegStyle, { weighted: DanceLegShape; free: DanceLegShape; halfBeatClose: number }>
> = {
  twist: { weighted: legShape(15, 6), free: legShape(25, 13, 3), halfBeatClose: 1 },
  knock: { weighted: legShape(18, -6), free: legShape(21, -9, 2), halfBeatClose: 0.5 },
  horse: { weighted: legShape(26, 12), free: legShape(27, 13), halfBeatClose: 0.35 },
  wide: { weighted: legShape(24, 5), free: legShape(27, 1), halfBeatClose: 0 },
  stand: { weighted: legShape(12, 1), free: legShape(12, 2), halfBeatClose: 0 },
  tap: { weighted: legShape(13, 2), free: legShape(18, -6, 6), halfBeatClose: 0.4 },
  extend: { weighted: legShape(13, 8), free: legShape(36, 0, 2), halfBeatClose: 0 },
  lunge: { weighted: legShape(10, 15), free: legShape(40, -2), halfBeatClose: 0 },
  flamingo: { weighted: legShape(9, 2), free: legShape(4, 7, 18), halfBeatClose: 0 },
  crane: { weighted: legShape(9, 1), free: legShape(12, 20, 32, 10), halfBeatClose: 0 },
};

/** Leg pose of one beat: the free leg (away from the weight) takes the free shape, scaled by how far the weight is off center. */
function resolveNinjaBeatLegs(pose: NinjaKeyPose): DanceLegFrame {
  const style = NINJA_LEG_STYLES[pose.legs];
  const offCenter = Math.min(1, Math.abs(pose.weight));
  const isRightFree = pose.weight < 0;
  const shape = (isFree: boolean, key: keyof DanceLegShape): number => {
    const mid = (style.weighted[key] + style.free[key]) * 0.5;
    return lerpNinja(mid, isFree ? style.free[key] : style.weighted[key], offCenter);
  };
  return {
    footLX: -shape(!isRightFree, 'foot'),
    footRX: shape(isRightFree, 'foot'),
    kneeOutL: shape(!isRightFree, 'knee'),
    kneeOutR: shape(isRightFree, 'knee'),
    liftL: shape(!isRightFree, 'lift'),
    liftR: shape(isRightFree, 'lift'),
    kneeUpL: shape(!isRightFree, 'kneeUp'),
    kneeUpR: shape(isRightFree, 'kneeUp'),
  };
}

const NINJA_ROUTINE_LEGS: readonly DanceLegFrame[] = NINJA_ROUTINE_BEATS.map(resolveNinjaBeatLegs);
const NINJA_ROUTINE_LEG_CLOSE: readonly number[] = NINJA_ROUTINE_BEATS.map(
  (pose) => NINJA_LEG_STYLES[pose.legs].halfBeatClose
);

/** Longest hand travel (px) of the snap into each beat, precomputed once (head nod strength, VFX cues). */
const NINJA_SNAP_TRAVEL_PX: readonly number[] = NINJA_ROUTINE_BEATS.map((pose, i) => {
  const prev = NINJA_ROUTINE_BEATS[(i + NINJA_ROUTINE_BEATS.length - 1) % NINJA_ROUTINE_BEATS.length];
  return Math.max(Math.hypot(pose.lx - prev.lx, pose.ly - prev.ly), Math.hypot(pose.rx - prev.rx, pose.ry - prev.ry));
});

const NINJA_MOVE_TUNING = {
  WAVE_FLOW_PX: 7,
  WAVE_GLIDE_X_PX: 5,
  WAVE_OUTER_Y_PX: 9,
  WAVE_TRAIL_LAG_RAD: 0.65,
  WAVE_LEAN_PULSE_RAD: 0.045,
  STACK_ROLL_Y_PX: 6,
  STACK_ROLL_X_PX: 3,
  DIAG_PULSE_OUT_PX: 5,
  DIAG_PULSE_FIST_PX: 3,
  X_POP_PX: 5,
  POINT_JAB_PX: 5,
  CHEEKS_FLUTTER_PX: 4,
  CHEEKS_TILT_RAD: 0.08,
  SEAL_PULSE_PX: 3,
  PALM_STRIKE_PX: 7,
  FIST_RECOIL_PX: 3,
  PALM_SIDE_REACH_THRESHOLD_PX: 70,
  WING_FLAP_PX: 7,
  CRANE_ARM_LIFT_PX: 6,
  /** Hand travel at which the head nod reaches full strength; smaller snaps nod less. */
  FULL_NOD_TRAVEL_PX: 80,
  /** Snaps shorter than this count as a held pose (no nod, no trail). */
  MIN_SNAP_TRAVEL_PX: 4,
} as const;

function lerpNinja(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Ease-out with a small overshoot: fast off the mark, settles exactly at 1 (the kick). */
function easeOutBackNinja(t: number): number {
  const c1 = LANG_LA_DANCE.SNAP_OVERSHOOT;
  const u = t - 1;
  return 1 + (c1 + 1) * u * u * u + c1 * u * u;
}

/** Knee dip over one beat (share of the dip depth, + = down), from LANG_LA_DANCE.DIP_KEYS. */
function resolveNinjaKneeDip(beatFrac: number): number {
  const keys = LANG_LA_DANCE.DIP_KEYS;
  for (let i = 1; i < keys.length; i += 1) {
    const [x1, y1] = keys[i];
    if (beatFrac <= x1) {
      const [x0, y0] = keys[i - 1];
      const t = (beatFrac - x0) / (x1 - x0);
      return y0 + (y1 - y0) * t * t * (3 - 2 * t);
    }
  }
  return keys[keys.length - 1][1];
}

function updateNinjaPhase(clock: DanceBeatClock, out: LangLaFrameOutput): void {
  const Q = DANCE_CUES.LANGLA;
  const beatInRoutine = clock.beatPos % NINJA_ROUTINE_BEATS.length;
  const poofBeat = Q.POOF_COUNT * DANCE_BEATS_PER_COUNT;
  if (beatInRoutine >= poofBeat) {
    const phase3Sec = ((beatInRoutine - poofBeat) * 60) / clock.bpm;
    out.ninjaPhase = 3;
    out.ninjaCloneSeal = 0;
    out.ninjaPhase3Sec = phase3Sec;
    out.ninjaPoof = clampDanceUnit(phase3Sec / LANG_LA_DANCE.POOF_SEC);
    return;
  }
  // Chakra charge from the seal until the poof
  const sealBeat = Q.PRAYER_SEAL_COUNT * DANCE_BEATS_PER_COUNT + Q.PRAYER_SEAL_BEAT;
  out.ninjaPhase = 1;
  out.ninjaPoof = 0;
  out.ninjaPhase3Sec = 0;
  out.ninjaCloneSeal = beatInRoutine >= sealBeat ? clampDanceUnit((beatInRoutine - sealBeat) / (poofBeat - sealBeat)) : 0;
}

/**
 * Beat accent of a held pose. `beatFrac` / `kick` (1 on the kick, decaying) follow the pose clock (with the
 * visual lead); `m` fades the accent out while the arms snap away.
 */
function applyNinjaMicroMove(
  move: NinjaMicroMove,
  clock: DanceBeatClock,
  beatFrac: number,
  kick: number,
  bodyX: number,
  amp: number,
  m: number,
  out: LangLaFrameOutput
): void {
  const T = NINJA_MOVE_TUNING;
  const snap = kick * m;
  switch (move) {
    case 'wave_flow': {
      // Fluid wave: flat chest hand glides horizontally and dips on the kick;
      // outer/lower arm trails behind in phase for elastic follow-through.
      const wavePhase = beatFrac * Math.PI * 2;
      const flatDip = -Math.sin(wavePhase) * T.WAVE_FLOW_PX * m;
      const flatGlide = Math.cos(wavePhase) * T.WAVE_GLIDE_X_PX * m;
      const trailWhipY = -Math.sin(wavePhase - T.WAVE_TRAIL_LAG_RAD) * T.WAVE_OUTER_Y_PX * m;
      const isLeftOuter = Math.abs(out.leftHandX - bodyX) > Math.abs(out.rightHandX - bodyX);
      if (isLeftOuter) {
        out.leftHandY += trailWhipY;
        out.rightHandY += flatDip;
        out.rightHandX -= flatGlide;
      } else {
        out.rightHandY += trailWhipY;
        out.leftHandY += flatDip;
        out.leftHandX += flatGlide;
      }
      out.bodyLeanRad += Math.sin(beatFrac * Math.PI) * T.WAVE_LEAN_PULSE_RAD * m * Math.sign(out.bodyLeanRad || 1);
      break;
    }
    case 'stack_roll': {
      const roll = clock.beatPhase * 2;
      out.leftHandY += Math.sin(roll) * T.STACK_ROLL_Y_PX * m;
      out.rightHandY -= Math.sin(roll) * T.STACK_ROLL_Y_PX * m;
      out.leftHandX += Math.cos(roll) * T.STACK_ROLL_X_PX * m;
      out.rightHandX -= Math.cos(roll) * T.STACK_ROLL_X_PX * m;
      break;
    }
    case 'diag_pulse':
      out.rightHandX += snap * T.DIAG_PULSE_OUT_PX;
      out.rightHandY -= snap * T.DIAG_PULSE_OUT_PX;
      out.leftHandY += snap * T.DIAG_PULSE_FIST_PX;
      break;
    case 'x_pop':
      out.leftHandY -= snap * T.X_POP_PX;
      out.rightHandY -= snap * T.X_POP_PX;
      out.leftHandPop = snap;
      out.rightHandPop = snap;
      break;
    case 'point_jab':
      out.leftHandY -= snap * T.POINT_JAB_PX;
      out.rightHandY -= snap * T.POINT_JAB_PX;
      out.leftHandPop = snap;
      out.rightHandPop = snap;
      break;
    case 'cheeks':
      out.leftHandY += clock.beatSin * T.CHEEKS_FLUTTER_PX * m;
      out.rightHandY -= clock.beatSin * T.CHEEKS_FLUTTER_PX * m;
      out.headTiltRad += clock.halfBeatSin * T.CHEEKS_TILT_RAD * amp * m;
      break;
    case 'prayer_seal':
      out.leftHandY -= snap * T.SEAL_PULSE_PX;
      out.rightHandY -= snap * T.SEAL_PULSE_PX;
      break;
    case 'palm_strike':
      if (out.rightHandX - bodyX > T.PALM_SIDE_REACH_THRESHOLD_PX) {
        out.rightHandX += snap * T.PALM_STRIKE_PX;
        out.rightHandPop = snap;
        out.leftHandX += snap * T.FIST_RECOIL_PX;
      } else {
        out.leftHandY -= snap * T.FIST_RECOIL_PX;
        out.leftHandPop = snap;
        out.rightHandX += snap * T.FIST_RECOIL_PX;
      }
      break;
    case 'wing_flap': {
      const flap = Math.sin(clock.beatPhase * 2) * T.WING_FLAP_PX * m;
      out.leftHandY += flap;
      out.rightHandY -= flap;
      break;
    }
    case 'crane':
      out.leftHandY -= snap * T.CRANE_ARM_LIFT_PX;
      out.rightHandY -= snap * T.CRANE_ARM_LIFT_PX;
      out.leftHandPop = snap;
      out.rightHandPop = snap;
      break;
    default:
      break;
  }
}

/**
 * Choreography evaluator for "Ảo thuật Ninja" (style `lang_la`), one key pose per beat (NINJA_ROUTINE_COUNTS).
 * Timing follows the reference video: the arms snap into the next beat's pose over the last
 * LANG_LA_DANCE.SNAP_LEAD_BEATS of a beat (fast ease-out with a small overshoot) and freeze on the kick; the
 * knees sink right after the kick; the whole body shifts to the measured weight side; the head nods on every
 * snap. Chakra charge from the seal (count 20, beat 2), smoke poof + shadow clones from the T release (count 23).
 */
export function evaluateLangLaChoreography(
  clock: DanceBeatClock,
  centerX: number,
  torsoBaseY: number,
  amp: number,
  out: LangLaFrameOutput
): void {
  const L = LANG_LA_DANCE;
  const T = NINJA_MOVE_TUNING;
  const routineBeats = NINJA_ROUTINE_BEATS.length;

  // Cues follow the music; poses run slightly ahead so the motion smoothing still lands them on the kick
  const countPos = clock.beatPos / DANCE_BEATS_PER_COUNT;
  out.poseCount = Math.floor(countPos) % NINJA_ROUTINE_COUNTS.length;
  out.countFrac = countPos - Math.floor(countPos);
  updateNinjaPhase(clock, out);

  const posePos = clock.beatPos + (L.VISUAL_LEAD_SEC * clock.bpm) / 60;
  const poseBeat = Math.floor(posePos);
  const poseFrac = posePos - poseBeat;
  const curIndex = poseBeat % routineBeats;
  const nextIndex = (poseBeat + 1) % routineBeats;
  const cur = NINJA_ROUTINE_BEATS[curIndex];
  const next = NINJA_ROUTINE_BEATS[nextIndex];
  const snapStart = 1 - L.SNAP_LEAD_BEATS;
  const snapT = poseFrac > snapStart ? (poseFrac - snapStart) / L.SNAP_LEAD_BEATS : 0;
  const e = snapT > 0 ? easeOutBackNinja(snapT) : 0;
  const isNextSnap = NINJA_SNAP_TRAVEL_PX[nextIndex] >= T.MIN_SNAP_TRAVEL_PX;
  const shapePose = snapT >= L.SHAPE_SWITCH_SNAP ? next : cur;

  out.ninjaSnap = isNextSnap ? snapT : 0;
  out.ninjaSmokeCue = cur.smoke;
  out.leftHandShape = shapePose.leftHand;
  out.rightHandShape = shapePose.rightHand;
  out.face = shapePose.face;
  out.leftHandPop = 0;
  out.rightHandPop = 0;
  out.turnScaleX = 1;
  out.spinProgress = -1;
  out.legBeatOffset = 0;

  // Body: weight side (whole-body shift + hips), knee dip just after the kick, crouch, torso lean
  const weight = lerpNinja(cur.weight, next.weight, e);
  const dip = resolveNinjaKneeDip(poseFrac) * lerpNinja(cur.dip, next.dip, e);
  out.swayX = weight * L.BODY_SHIFT_PX * amp;
  out.bounceY = (dip + lerpNinja(cur.crouch, next.crouch, e)) * amp;
  out.bodyLeanRad = lerpNinja(cur.lean, next.lean, e);
  out.hipShakeX = weight * L.HIP_SHIFT_PX * amp;
  out.hipTiltRad = weight * 0.1;

  // Head: pose tilt, lean toward the weight, and a crisp nod on beats that open with a snap
  const nodStrength = Math.min(1, NINJA_SNAP_TRAVEL_PX[curIndex] / T.FULL_NOD_TRAVEL_PX);
  const nodSign = cur.weight === 0 ? Math.sign(cur.tilt) : Math.sign(cur.weight);
  out.headTiltRad =
    lerpNinja(cur.tilt, next.tilt, e) +
    weight * L.HEAD_WEIGHT_TILT_RAD * amp +
    nodSign * nodStrength * L.HEAD_SNAP_RAD * Math.exp(-poseFrac * L.HEAD_SNAP_DECAY) * amp;

  const bodyX = centerX + out.swayX;
  const torsoY = torsoBaseY + out.bounceY;
  out.leftHandX = bodyX + lerpNinja(cur.lx, next.lx, e);
  out.leftHandY = torsoY + lerpNinja(cur.ly, next.ly, e);
  out.rightHandX = bodyX + lerpNinja(cur.rx, next.rx, e);
  out.rightHandY = torsoY + lerpNinja(cur.ry, next.ry, e);
  out.leftElbowBiasX = lerpNinja(cur.leftElbowBiasX, next.leftElbowBiasX, e);
  out.leftElbowBiasY = lerpNinja(cur.leftElbowBiasY, next.leftElbowBiasY, e);
  out.rightElbowBiasX = lerpNinja(cur.rightElbowBiasX, next.rightElbowBiasX, e);
  out.rightElbowBiasY = lerpNinja(cur.rightElbowBiasY, next.rightElbowBiasY, e);
  out.leftForearmX = lerpNinja(cur.lfx, next.lfx, e);
  out.leftForearmY = lerpNinja(cur.lfy, next.lfy, e);
  out.rightForearmX = lerpNinja(cur.rfx, next.rfx, e);
  out.rightForearmY = lerpNinja(cur.rfy, next.rfy, e);

  const kick = Math.exp(-poseFrac * L.KICK_DECAY);
  applyNinjaMicroMove(cur.move, clock, poseFrac, kick, bodyX, amp, isNextSnap ? Math.max(0, 1 - e) : 1, out);

  writeNinjaLegs(curIndex, nextIndex, poseFrac, snapStart, e, amp, out.legs);
}

/** How far the legs are closed: after the kick they draw together, then open into the next pose with the arm snap. */
function resolveNinjaLegClose(poseFrac: number, snapStart: number, e: number): number {
  const L = LANG_LA_DANCE;
  if (poseFrac > snapStart) return Math.max(0, Math.min(1, 1 - e));
  if (poseFrac <= L.LEG_CLOSE_START) return 0;
  const t = Math.min(1, (poseFrac - L.LEG_CLOSE_START) / (L.LEG_CLOSE_END - L.LEG_CLOSE_START));
  return t * t * (3 - 2 * t);
}

/** Leg pose of this frame: the current beat's legs snap into the next beat's with the arms (`e`), closing in between. */
function writeNinjaLegs(
  curIndex: number,
  nextIndex: number,
  poseFrac: number,
  snapStart: number,
  e: number,
  amp: number,
  out: DanceLegFrame
): void {
  const L = LANG_LA_DANCE;
  const a = NINJA_ROUTINE_LEGS[curIndex];
  const b = NINJA_ROUTINE_LEGS[nextIndex];
  const close = resolveNinjaLegClose(poseFrac, snapStart, e) * NINJA_ROUTINE_LEG_CLOSE[curIndex];
  const hip = DANCE_LEG_RIG.HIP_HALF_SPAN_PX;
  const closedFoot = L.LEG_CLOSED_FOOT_X;
  const closedKnee = L.LEG_CLOSED_KNEE_OUT_PX;
  // pose value -> closed value -> scaled from the resting legs by the dance amplitude
  out.footLX = -hip + (lerpNinja(lerpNinja(a.footLX, b.footLX, e), -closedFoot, close) + hip) * amp;
  out.footRX = hip + (lerpNinja(lerpNinja(a.footRX, b.footRX, e), closedFoot, close) - hip) * amp;
  out.kneeOutL = lerpNinja(lerpNinja(a.kneeOutL, b.kneeOutL, e), closedKnee, close) * amp;
  out.kneeOutR = lerpNinja(lerpNinja(a.kneeOutR, b.kneeOutR, e), closedKnee, close) * amp;
  out.liftL = lerpNinja(a.liftL, b.liftL, e) * (1 - close) * amp;
  out.liftR = lerpNinja(a.liftR, b.liftR, e) * (1 - close) * amp;
  out.kneeUpL = lerpNinja(a.kneeUpL, b.kneeUpL, e) * (1 - close) * amp;
  out.kneeUpR = lerpNinja(a.kneeUpR, b.kneeUpR, e) * (1 - close) * amp;
}

export interface SignatureMoveMutableState {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  headTilt: number;
  swayExtra: number;
  hipLean: number;
  leftHandPop: number;
  rightHandPop: number;
  customBobPulse: number | null;
}

/**
 * Evaluates micro-moves on held key poses using downbeat-locked BPM timing.
 * Returns true if handled as one of the upgraded signature choreography routines.
 */
export function applySignatureMoveMotion(
  move: PoseMove,
  clock: DanceBeatClock,
  beatInCount: number,
  amp: number,
  m: number,
  state: SignatureMoveMutableState
): boolean {
  switch (move) {
    case 'stack': {
      // APT. fist-stacking game: incoming hand hops outward briefly before snapping onto the top floor on beat 1
      const jumpCurve = Math.sin(clock.beatFrac * Math.PI);
      const landImpact = clock.downbeatSnap * CHOREO_TUNING.APT_STACK_LAND_PX * m;
      if (beatInCount === 1) {
        if (state.ly > state.ry) {
          state.ly = state.ry - 16;
          state.lx -= jumpCurve * CHOREO_TUNING.APT_STACK_ARC_X_PX * m;
        } else {
          state.ry = state.ly - 16;
          state.rx += jumpCurve * CHOREO_TUNING.APT_STACK_ARC_X_PX * m;
        }
      }
      state.ly += landImpact;
      state.ry += landImpact;
      state.customBobPulse = clock.downbeatSnap;
      return true;
    }

    case 'head_shake':
      // APT. groove break: crisp playful multi-beat head tilt + bouncy torso sway
      state.headTilt += Math.sin(clock.beatPhase * 3) * CHOREO_TUNING.APT_HEAD_SHAKE_RAD * m;
      state.swayExtra += clock.halfBeatSin * 4 * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;

    case 'punch': {
      // Beat-locked punch snap (e.g. "APT!" skyward fist pump) hitting peak right on downbeat
      const jab = clock.downbeatSnap * CHOREO_TUNING.APT_PUNCH_SNAP_PX * m;
      if (state.ly < 0) {
        state.ly -= jab;
        state.lx -= clock.downbeatSnap * 4 * m;
      } else {
        state.lx += clock.downbeatSnap * 5 * m;
      }
      if (state.ry < 0) {
        state.ry -= jab;
        state.rx += clock.downbeatSnap * 4 * m;
      } else {
        state.rx -= clock.downbeatSnap * 5 * m;
      }
      state.customBobPulse = clock.downbeatSnap;
      return true;
    }

    case 'wota': {
      // YOASOBI Idol Wotagei: twin glowsticks trace a full overhead crescent arch on every 2-beat sweep
      const sweep = Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_SWEEP_PX * m;
      const arcLift = Math.abs(Math.cos(clock.beatPhase)) * CHOREO_TUNING.IDOL_WOTA_ARC_LIFT_PX * m;
      state.lx += sweep;
      state.rx += sweep;
      state.ly -= arcLift;
      state.ry -= arcLift;
      state.headTilt += Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WINK_HEAD_RAD * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;
    }

    case 'wota_circle':
      // Twin counter-rotating wotagei glowstick circles locked to 160 BPM beats
      state.lx += Math.cos(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RX * m;
      state.ly += Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RY * m;
      state.rx -= Math.cos(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RX * m;
      state.ry += Math.sin(clock.beatPhase) * CHOREO_TUNING.IDOL_WOTA_CIRCLE_RY * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;

    case 'cheeks':
      state.lx += clock.downbeatSnap * 4 * m;
      state.rx -= clock.downbeatSnap * 4 * m;
      state.headTilt += clock.halfBeatSin * 0.13 * m;
      state.customBobPulse = clock.downbeatSnap;
      return true;

    case 'point': {
      const pop = clock.downbeatSnap;
      if (Math.abs(state.rx) > Math.abs(state.lx)) {
        state.rx += Math.sign(state.rx || 1) * pop * 8 * m;
      } else {
        state.lx += Math.sign(state.lx || -1) * pop * 8 * m;
      }
      state.leftHandPop = pop;
      state.rightHandPop = pop;
      state.customBobPulse = pop;
      return true;
    }

    default:
      return false;
  }
}

export const DANCE_BEATS_COUNT = DANCE_BEATS_PER_COUNT;

