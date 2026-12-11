import { DANCE_BEATS_PER_COUNT } from '@shared/danceCatalog';
import type { DanceStyle } from '@shared/types';

/**
 * Hand drawn at the end of a dance arm. Signature hand shapes are what make a TikTok trend readable
 * (Pikki Pikki thumbs, Idol V-sign, Cupid finger heart, APT. stacked fists).
 */
export type DanceHandShape =
  | 'round'
  | 'fist'
  | 'thumb'
  | 'point'
  | 'v_sign'
  | 'palm'
  | 'finger_heart'
  | 'lightstick'
  | 'bow'
  | 'clone_seal';

/** Dance face drawn over the normal excited face. */
export type DanceFace = 'happy' | 'idol' | 'wink' | 'deadpan' | 'shades' | 'pout' | 'blush';

/** Micro-move layered on a held pose, on the music beat. */
export type PoseMove =
  | 'none'
  | 'pump'
  | 'punch'
  | 'wiper'
  | 'run'
  | 'seal'
  | 'clap'
  | 'rub'
  | 'scrub'
  | 'chop'
  | 'wag'
  | 'shake'
  | 'roll'
  | 'shimmy'
  /** Pikki Pikki: raised thumb and low thumb swap sides on every beat. */
  | 'pikki'
  /** APT.: the lower fist jumps on top of the other one on the second beat. */
  | 'stack'
  | 'head_shake'
  /** Gangnam: the raised hand circles a lasso once per beat. */
  | 'lasso'
  /** Gangnam: double-time trot, the reins bounce on every half beat. */
  | 'gallop'
  /** Wotagei: both light sticks sweep side to side overhead. */
  | 'wota'
  /** Wotagei "romance": light sticks circle in opposite directions. */
  | 'wota_circle'
  /** Cupid: bow drawn, arm trembling with tension. */
  | 'draw'
  /** Cupid: the drawing hand lets go halfway through the count (the arrow flies). */
  | 'release'
  /** Finger hearts popping alternately on the beat. */
  | 'flick'
  | 'point'
  | 'cheeks'
  /** One full 360 spin over the count. */
  | 'spin'
  | 'hug';

/**
 * One count of a key-pose dance (held for 2 beats). Hand x is relative to the body center, hand y to the torso
 * top (head center is about y -30, eyes y -25, cheeks y -18, shoulders y +22, hips y +58).
 * "left" / "right" are screen sides.
 */
export interface DanceKeyPose {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  /** Knee-bounce depth on each beat (px). */
  bounce: number;
  /** Hip / skirt sway on the half-beat (0..1); turned around it becomes a fast booty shake. */
  hipSway: number;
  /** Weight shifted to one side (-1 left .. 1 right). */
  hipLean: number;
  tilt: number;
  /** Alternating leg kick / step (0..1). */
  kick: number;
  /** Turned around (back to the camera) for a booty shake. */
  back: boolean;
  move: PoseMove;
  /** Knees bent: the whole body sits this many px lower. */
  crouch: number;
  leftHand: DanceHandShape;
  rightHand: DanceHandShape;
  face: DanceFace;
  /** Arms drawn as the big overhead heart arch (hands should meet above the head). */
  arch: boolean;
}

/** Positional builder (hands round, happy face) used by the compact pose tables. */
export function pose(
  lx: number, ly: number, rx: number, ry: number,
  bounce: number, hipSway: number, hipLean: number, tilt: number, kick: number,
  move: PoseMove = 'none', back = false, crouch = 0
): DanceKeyPose {
  return {
    lx, ly, rx, ry, bounce, hipSway, hipLean, tilt, kick, back, move, crouch,
    leftHand: 'round', rightHand: 'round', face: 'happy', arch: false,
  };
}

/** Same pose with signature hands / face / arch set. */
function styled(base: DanceKeyPose, extra: Partial<DanceKeyPose>): DanceKeyPose {
  return { ...base, ...extra };
}

const HANDS_ON_HIPS_BACK = pose(-42, 56, 42, 56, 4, 1, 0, 0, 0.3, 'none', true);
const FISTS = { leftHand: 'fist', rightHand: 'fist' } as const;

// --- Bắn Tim ("Cupid" challenge): big heart, break it, self hug, bow & arrow, finger hearts -----------------
const CUPID_OVERHEAD_HEART = styled(pose(-5, -74, 5, -74, 5, 0.6, 0, 0.06, 0.3), { arch: true });
const CUPID_BOW_DRAW = styled(pose(-100, 8, 30, 10, 3, 0.2, -0.3, -0.08, 0.2, 'draw'), {
  leftHand: 'bow', rightHand: 'fist', face: 'wink',
});

// --- Vũ Đạo Idol (YOASOBI "Idol"): star wink V-sign, point, cheeks, wotagei, spin, heart crown ---------------
// V-sign hand sits just outside the head so the two fingers frame the winking eye
const IDOL_V_WINK = styled(pose(-40, 56, 46, -16, 6, 0.6, 0.5, 0.14, 0.4), {
  rightHand: 'v_sign', face: 'idol',
});
const IDOL_WOTA_SWEEP = styled(pose(-40, -62, 40, -62, 9, 0.4, 0, 0, 0.8, 'wota'), {
  leftHand: 'lightstick', rightHand: 'lightstick', face: 'wink',
});
const IDOL_WOTA_CIRCLE = styled(IDOL_WOTA_SWEEP, { move: 'wota_circle', face: 'happy' });

// --- Cưỡi Ngựa ("Gangnam Style" horse dance) ---------------------------------------------------------------
const HORSE_REINS = styled(pose(12, 40, -12, 46, 7, 0.3, 0, 0, 1, 'gallop'), FISTS);
const HORSE_LASSO = styled(pose(-8, 42, 26, -80, 7, 0.3, 0.3, -0.06, 1, 'lasso'), { ...FISTS, face: 'wink' });

// --- Chồng Tay APT ("APT." hand-stack game) -------------------------------------------------------------------
const APT_STACK_LOW = styled(pose(-3, 52, 3, 36, 5, 0.4, 0, 0, 0.5, 'stack'), FISTS);
const APT_STACK_HIGH = styled(pose(-3, 20, 3, 4, 6, 0.4, 0, 0, 0.5, 'stack'), FISTS);
const APT_SHOUT = styled(pose(-52, -66, 52, -66, 14, 0, 0, 0, 1, 'punch'), { ...FISTS, face: 'wink' });
const APT_HEAD_SHAKE = styled(pose(-42, 56, 42, 56, 4, 1, 0, 0, 0.4, 'head_shake'), { face: 'happy' });
const APT_CROSS = styled(pose(26, 32, -26, 28, 6, 0.3, 0, 0.08, 0.5), FISTS);
const APT_POINT = styled(pose(-42, 56, 56, -12, 6, 0.5, 0.5, 0.1, 0.5, 'point'), {
  rightHand: 'v_sign', face: 'wink',
});

/** Left-right mirror of a key pose (hands, hand shapes, lean and tilt swap sides). */
export function mirrorKeyPose(p: DanceKeyPose): DanceKeyPose {
  return {
    ...p,
    lx: -p.rx,
    ly: p.ry,
    rx: -p.lx,
    ry: p.ly,
    leftHand: p.rightHand,
    rightHand: p.leftHand,
    hipLean: -p.hipLean,
    tilt: -p.tilt,
  };
}

/**
 * Key-pose dances: one entry per count (2 beats each), played in order and looped. Signature counts must match
 * DANCE_CUES (shared/danceCatalog.ts), which the stage effects and the music sync to.
 */
export const DANCE_KEY_POSES: Partial<Record<DanceStyle, readonly DanceKeyPose[]>> = {
  // Cupid: overhead heart (2 counts), break it (pout), self hug, draw the bow, release the arrow,
  // double finger hearts, finger heart to the camera
  heart_sway: [
    CUPID_OVERHEAD_HEART,
    styled(CUPID_OVERHEAD_HEART, { hipLean: 0.6, tilt: 0.14 }),
    styled(pose(-72, 0, 72, 0, 3, 0.2, 0, -0.12, 0.2), { leftHand: 'palm', rightHand: 'palm', face: 'pout' }),
    styled(pose(28, 40, -28, 46, 4, 1, 0, 0.16, 0.3, 'hug'), { face: 'blush' }),
    CUPID_BOW_DRAW,
    styled(CUPID_BOW_DRAW, { move: 'release' }),
    styled(pose(-30, 32, 30, 32, 6, 0.6, 0, 0, 0.4, 'flick'), {
      leftHand: 'finger_heart', rightHand: 'finger_heart',
    }),
    styled(pose(-42, 56, 26, 10, 7, 0.6, 0.5, 0.12, 0.4, 'flick'), { rightHand: 'finger_heart', face: 'wink' }),
  ],
  // Hây Hây = cheerful dance: punch right "hây", punch left, alternating cute V-sign & finger-heart
  // (2 counts), windshield wipers overhead, back turn clapping + booty shake, V jump, finishing V-sign
  hay_hay: [
    styled(pose(-28, 30, 32, -80, 8, 0.5, 0.5, 0.1, 0.8, 'punch'), FISTS),
    styled(pose(-32, -80, 28, 30, 8, 0.5, -0.5, -0.1, 0.8, 'punch'), FISTS),
    styled(pose(-42, 54, 34, -40, 3, 0, 0, 0, 0.6, 'pikki'), {
      leftHand: 'v_sign', rightHand: 'v_sign', face: 'blush',
    }),
    styled(pose(-42, 54, 34, -40, 3, 0, 0, 0, 0.6, 'pikki'), {
      leftHand: 'finger_heart', rightHand: 'finger_heart', face: 'wink',
    }),
    pose(-38, -64, 38, -64, 6, 1, 0, 0, 0.5, 'wiper'),
    pose(-24, -70, 24, -70, 5, 1, 0, 0, 0.3, 'clap', true),
    styled(pose(-62, -72, 62, -72, 16, 0, 0, 0, 1, 'punch'), FISTS),
    styled(pose(-46, 58, 60, -56, 7, 0.4, 0.5, 0.12, 0.5, 'point'), { rightHand: 'v_sign', face: 'wink' }),
  ],
  // Vũ Đạo Idol (YOASOBI "Idol"): 40 counts (80 beats = 30.00s); Act 1 concert, Act 2 aegyo, Act 3 finale
  super_spin: [
    IDOL_V_WINK,
    styled(pose(-46, -16, 40, 56, 6, 0.6, -0.5, -0.14, 0.4), { leftHand: 'v_sign', face: 'idol' }),
    styled(pose(-40, 56, 52, -8, 7, 0.5, 0.5, 0.08, 0.5, 'point'), { rightHand: 'finger_heart', face: 'wink' }),
    styled(pose(-40, -16, 40, -16, 5, 0.8, 0, 0.12, 0.3, 'cheeks'), {
      leftHand: 'palm', rightHand: 'palm', face: 'blush',
    }),
    IDOL_WOTA_SWEEP,
    styled(pose(-56, -70, 56, -70, 10, 0.4, 0, 0.06, 0.8, 'pump'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'idol',
    }),
    IDOL_WOTA_CIRCLE,
    styled(pose(-14, 18, 14, 28, 7, 0.3, 0, 0, 0.6, 'stack'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'wink',
    }),
    styled(pose(-62, -12, 62, -12, 4, 0, 0, 0, 0.6, 'spin'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'idol',
    }),
    styled(pose(-40, 56, 50, -72, 12, 0.5, 0.5, 0.1, 1, 'pump'), { rightHand: 'lightstick', face: 'wink' }),
    styled(CUPID_OVERHEAD_HEART, { face: 'idol', bounce: 10 }),
    styled(pose(-48, -68, 48, -68, 13, 0, 0, 0, 1, 'punch'), {
      leftHand: 'v_sign', rightHand: 'v_sign', face: 'happy',
    }),
    // Act 2 (counts 12..23): aegyo set, no light sticks and no Act 1 move (see DANCE_CUES.IDOL)
    // Bunny ears: V-signs on top of the head, little hops
    styled(pose(-20, -64, 20, -64, 11, 0.5, 0, 0.08, 0.7, 'pump'), {
      leftHand: 'v_sign', rightHand: 'v_sign', face: 'blush',
    }),
    // "Nyan nyan" cat paws by the cheeks, scratching up and down in turn
    styled(pose(-30, -26, 30, -26, 6, 0.8, 0, 0.1, 0.4, 'seal'), { ...FISTS, face: 'wink' }),
    // Gwiyomi: fists under the chin, head tilting side to side
    styled(pose(-13, -4, 13, -4, 5, 0.8, 0, 0.14, 0.3, 'cheeks'), { ...FISTS, face: 'blush' }),
    // Shy: palms cover the face, then open for a peekaboo on every beat
    styled(pose(-12, -28, 12, -28, 4, 0.6, 0, 0.08, 0.2, 'clap'), {
      leftHand: 'palm', rightHand: 'palm', face: 'blush',
    }),
    // "Ppi ppi": index fingers poke both cheeks
    styled(pose(-30, -18, 30, -18, 6, 0.7, 0, 0.12, 0.4, 'cheeks'), {
      leftHand: 'point', rightHand: 'point', face: 'wink',
    }),
    // Blown kiss: hand from the lips out to the camera
    styled(pose(-40, 56, 30, -22, 6, 0.6, 0.5, 0.12, 0.4, 'point'), { rightHand: 'palm', face: 'wink' }),
    // Side hop with a cute back kick, hands at the hips
    styled(pose(-40, 48, 40, 48, 13, 1, 0, 0, 1), { face: 'happy' }),
    // Turn around, wiggle and peek back over the shoulder
    styled(HANDS_ON_HIPS_BACK, { move: 'shimmy', face: 'wink' }),
    // Self hug, swaying
    styled(pose(28, 40, -28, 46, 4, 1, 0, 0.16, 0.3, 'hug'), { face: 'blush' }),
    // Double finger hearts popping in turn
    styled(pose(-34, 22, 34, 22, 7, 0.6, 0, 0, 0.5, 'flick'), {
      leftHand: 'finger_heart', rightHand: 'finger_heart', face: 'wink',
    }),
    // Flower pose: open palms under the chin, knees a little bent
    styled(pose(-22, -2, 22, -2, 5, 0.6, 0, 0.14, 0.3, 'cheeks', false, 6), {
      leftHand: 'palm', rightHand: 'palm', face: 'blush',
    }),
    // Mid-show transition curtsy
    styled(pose(-42, 56, 22, 4, 12, 0.5, 0.5, 0.14, 0.6, 'point', false, 8), {
      rightHand: 'finger_heart', face: 'wink',
    }),
    // Act 3 (counts 24..39): Concert Encore & Lightstick Finale (30.00 s full choreography!)
    styled(IDOL_V_WINK, { hipLean: -0.5, tilt: -0.14 }),
    styled(pose(-32, 24, 32, 24, 7, 0.7, 0, 0, 0.5, 'flick'), {
      leftHand: 'finger_heart', rightHand: 'finger_heart', face: 'idol',
    }),
    IDOL_WOTA_SWEEP,
    styled(pose(22, -28, -22, -28, 9, 0.4, 0, 0, 0.7, 'stack'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'happy',
    }),
    styled(pose(-24, -66, 24, -66, 9, 0.6, 0, 0, 0.6, 'clap'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'idol',
    }),
    styled(pose(-62, -12, 62, -12, 5, 0, 0, 0, 0.7, 'spin'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'wink',
    }),
    styled(pose(-54, -10, 40, 56, 7, 0.5, -0.5, -0.1, 0.5, 'point'), {
      leftHand: 'v_sign', face: 'idol',
    }),
    styled(pose(-40, 56, 54, -10, 7, 0.5, 0.5, 0.1, 0.5, 'point'), {
      rightHand: 'v_sign', face: 'wink',
    }),
    styled(pose(-46, -68, 46, -68, 12, 0.5, 0, 0.06, 0.9, 'pump'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'happy',
    }),
    styled(HANDS_ON_HIPS_BACK, { move: 'shimmy', face: 'wink' }),
    styled(pose(-30, -18, 30, -18, 6, 0.8, 0, 0.12, 0.4, 'cheeks'), {
      leftHand: 'point', rightHand: 'point', face: 'blush',
    }),
    styled(CUPID_OVERHEAD_HEART, { hipLean: -0.5, tilt: -0.1, face: 'idol', bounce: 9 }),
    styled(CUPID_OVERHEAD_HEART, { hipLean: 0.5, tilt: 0.1, face: 'idol', bounce: 9 }),
    styled(pose(-30, -22, 40, 56, 6, 0.6, -0.5, -0.12, 0.4, 'point'), { leftHand: 'palm', face: 'wink' }),
    styled(pose(-54, -72, 54, -72, 15, 0, 0, 0, 1, 'punch'), {
      leftHand: 'lightstick', rightHand: 'lightstick', face: 'happy',
    }),
    styled(pose(-44, -14, 24, 4, 14, 0.5, 0.45, 0.14, 0.6, 'point', false, 8), {
      leftHand: 'v_sign', rightHand: 'finger_heart', face: 'idol',
    }),
  ],
  // Cưỡi Ngựa (Gangnam Style): 32 unique counts (64 beats = 29.01s), zero repeated loops!
  cuoi_ngua: [
    HORSE_REINS,
    styled(HORSE_REINS, { hipLean: 0.45, tilt: 0.08 }),
    HORSE_LASSO,
    styled(HORSE_REINS, { hipLean: -0.45, tilt: -0.08 }),
    styled(pose(-42, 56, 30, -26, 4, 0.6, 0.5, 0.08, 0.3), { rightHand: 'fist', face: 'shades' }),
    styled(HORSE_REINS, { face: 'shades' }),
    styled(HORSE_LASSO, { face: 'shades' }),
    styled(pose(-58, -68, 58, -68, 14, 0, 0, 0, 1, 'punch'), { ...FISTS, face: 'shades' }),
    // Club / Runway / Elevator Section (counts 8..19)
    styled(pose(-42, 56, 56, 4, 6, 0.6, 0.6, 0.14, 0.7, 'wag'), { face: 'shades' }),
    styled(pose(-56, 4, 42, 56, 6, 0.6, -0.6, -0.14, 0.7, 'wag'), { face: 'shades' }),
    styled(pose(14, 52, -14, 56, 8, 0.4, 0, 0, 0.9, 'gallop', false, 9), { ...FISTS, face: 'happy' }),
    styled(pose(-14, 34, 14, 34, 5, 0.9, 0, 0.06, 0.4, 'shimmy'), { ...FISTS, face: 'shades' }),
    styled(pose(-42, 56, 42, 56, 5, 1, 0, 0, 0.4, 'none', true), { ...FISTS, face: 'wink' }),
    styled(pose(-52, 8, 52, 8, 6, 0, 0, 0, 0.8, 'spin'), { ...FISTS, face: 'shades' }),
    styled(pose(22, 34, -22, 46, 7, 0.5, 0.3, 0.06, 1, 'gallop'), { ...FISTS, face: 'shades' }),
    styled(pose(-26, -80, 8, 42, 7, 0.3, -0.3, 0.06, 1, 'lasso'), { ...FISTS, face: 'wink' }),
    styled(pose(-50, -10, 50, -10, 6, 0.5, 0, 0, 0.5, 'point'), {
      leftHand: 'v_sign', rightHand: 'v_sign', face: 'shades',
    }),
    styled(HORSE_REINS, { bounce: 11, face: 'shades' }),
    styled(HORSE_LASSO, { bounce: 10, face: 'shades' }),
    styled(pose(-60, -70, 60, -70, 14, 0, 0, 0, 1, 'punch'), { ...FISTS, face: 'shades' }),
    // Encore Rodeo & Disco Breakdown (counts 20..31 — fills full 29.01s cleanly!)
    styled(pose(14, 48, -14, 54, 9, 0.4, 0, 0, 1, 'gallop', false, 8), { ...FISTS, face: 'shades' }),
    styled(HORSE_LASSO, { bounce: 9, face: 'shades' }),
    styled(pose(-26, -80, 8, 42, 9, 0.3, -0.45, -0.06, 1, 'lasso'), { ...FISTS, face: 'wink' }),
    styled(pose(-18, 30, 18, 30, 6, 1, 0, 0.08, 0.5, 'shimmy'), { ...FISTS, face: 'shades' }),
    styled(pose(-40, 56, 48, -74, 7, 0.5, 0.55, 0.12, 0.7, 'wag'), { rightHand: 'point', face: 'shades' }),
    styled(pose(-48, -74, 40, 56, 7, 0.5, -0.55, -0.12, 0.7, 'wag'), { leftHand: 'point', face: 'shades' }),
    styled(HANDS_ON_HIPS_BACK, { bounce: 6, move: 'shimmy', face: 'wink' }),
    styled(pose(26, 30, -26, 36, 8, 0.4, 0, 0.06, 1, 'gallop'), { ...FISTS, face: 'shades' }),
    styled(pose(-56, 4, 56, 4, 7, 0, 0, 0, 0.85, 'spin'), { ...FISTS, face: 'shades' }),
    styled(HORSE_REINS, { bounce: 11, hipLean: 0.55, tilt: 0.1, face: 'wink' }),
    styled(pose(-52, -12, 52, -12, 7, 0.6, 0, 0, 0.5, 'point'), {
      leftHand: 'v_sign', rightHand: 'v_sign', face: 'shades',
    }),
    styled(pose(-62, -74, 62, -74, 16, 0, 0, 0, 1, 'punch'), { ...FISTS, face: 'shades' }),
  ],
  // Chống Tay APT: 24 unique counts (48 beats = 19.5s), zero repeated loops!
  apt: [
    APT_STACK_LOW,
    APT_STACK_HIGH,
    APT_SHOUT,
    APT_HEAD_SHAKE,
    APT_CROSS,
    APT_POINT,
    // Chorus Party Groove (counts 6..11 — fresh moves!)
    styled(pose(-18, -58, 42, -58, 7, 0.7, 0.5, 0.1, 0.6, 'clap'), { face: 'wink' }),
    styled(pose(-16, 28, 16, 28, 5, 0.8, 0, 0, 0.5, 'roll'), { ...FISTS, face: 'happy' }),
    styled(HANDS_ON_HIPS_BACK, { bounce: 6, face: 'wink' }),
    styled(pose(-54, -10, 54, -10, 6, 0, 0, 0, 0.7, 'spin'), { ...FISTS, face: 'happy' }),
    styled(pose(-36, -64, 36, 34, 8, 0.5, -0.4, -0.08, 0.6, 'punch'), { ...FISTS, face: 'blush' }),
    styled(pose(-32, 26, 32, 26, 6, 0.7, 0, 0, 0.5, 'flick'), {
      leftHand: 'finger_heart', rightHand: 'finger_heart', face: 'wink',
    }),
    // Second Verse Climber & Crowd Sway (counts 12..17)
    styled(pose(3, 52, -3, 36, 6, 0.5, -0.3, 0, 0.6, 'stack'), FISTS),
    styled(pose(3, 20, -3, 4, 9, 0.5, 0.3, 0, 0.7, 'stack'), FISTS),
    styled(APT_SHOUT, { bounce: 15, face: 'happy' }),
    styled(pose(-40, -64, 40, -64, 6, 0.9, 0, 0, 0.5, 'wiper'), {
      leftHand: 'palm', rightHand: 'palm', face: 'happy',
    }),
    styled(pose(-26, 28, 26, 32, 6, 0.4, -0.3, -0.08, 0.5), FISTS),
    styled(pose(-52, -8, 52, -8, 7, 0.5, 0, 0, 0.6, 'point'), {
      leftHand: 'v_sign', rightHand: 'v_sign', face: 'blush',
    }),
    // Grand Finale Bridge (counts 18..23)
    styled(pose(-24, 36, 24, 36, 5, 0.9, 0, 0, 0.4, 'shimmy', false, 6), { ...FISTS, face: 'wink' }),
    styled(pose(-26, -72, 26, -72, 8, 0.6, 0, 0, 0.6, 'clap'), {
      leftHand: 'palm', rightHand: 'palm', face: 'happy',
    }),
    styled(APT_SHOUT, { bounce: 16, face: 'wink' }),
    styled(APT_HEAD_SHAKE, { bounce: 6, hipLean: 0.4 }),
    APT_CROSS,
    styled(pose(-44, -76, 44, -76, 14, 0.3, 0, 0, 1, 'pump'), {
      leftHand: 'palm', rightHand: 'palm', face: 'wink',
    }),
  ],
  // Mèo Meo (parked): cat paws by the cheeks, paw swipes, cat ears wiggle, booty wiggle, paws under the chin
  meo_meo: [
    pose(-52, -22, 52, -22, 5, 0.5, -0.4, -0.18, 0.3),
    pose(-52, -22, 52, -22, 5, 0.5, 0.4, 0.18, 0.3),
    pose(-28, 10, 52, -22, 5, 0.4, -0.3, -0.12, 0.3),
    pose(-52, -22, 28, 10, 5, 0.4, 0.3, 0.12, 0.3),
    pose(-26, -84, 26, -84, 6, 1, 0, 0, 0.5, 'shake'),
    pose(-26, -84, 26, -84, 6, 1, 0, 0.15, 0.5, 'shake'),
    HANDS_ON_HIPS_BACK,
    pose(-22, 18, 22, 18, 4, 0.4, 0, 0.2, 0.2),
  ],
  // Rửa Tay (parked): rub palms, scrub the backs of the hands, interlace, spread, shake water off, hands up
  rua_tay: [
    pose(-10, 42, 10, 42, 4, 0.4, 0, 0, 0.3, 'rub'),
    pose(-10, 42, 10, 42, 4, 0.4, 0.4, 0.06, 0.3, 'rub'),
    pose(-4, 48, 4, 34, 4, 0.3, -0.3, 0, 0.3, 'scrub'),
    pose(-4, 34, 4, 48, 4, 0.3, 0.3, 0, 0.3, 'scrub'),
    pose(-14, 22, 14, 22, 5, 0.3, 0, 0.1, 0.3, 'rub'),
    pose(-40, 50, 40, 50, 5, 0.6, 0, 0, 0.4),
    pose(-54, 64, 54, 64, 4, 1, 0, 0, 0.5, 'shake'),
    pose(-52, -52, 52, -52, 11, 0, 0, 0, 1, 'pump'),
  ],
  // Chặt Thịt (parked): chop on the palm (both sides), crossed shimmy, open arms, booty shake, hands up
  chat_thit: [
    pose(-14, 52, 18, 16, 5, 0.4, 0, 0, 0.4, 'chop'),
    pose(-14, 52, 18, 16, 5, 0.4, 0.4, 0.06, 0.4, 'chop'),
    pose(-18, 16, 14, 52, 5, 0.4, -0.4, -0.06, 0.4, 'chop'),
    pose(-18, 16, 14, 52, 5, 0.4, 0, 0, 0.4, 'chop'),
    pose(-6, 30, 6, 30, 5, 0.6, 0, 0, 0.3, 'shimmy'),
    pose(-50, 30, 50, 30, 6, 0.5, 0, 0.1, 0.4),
    HANDS_ON_HIPS_BACK,
    pose(-44, -54, 44, -54, 10, 0, 0, 0, 1, 'pump'),
  ],
  // Tình Tang (parked): frame the face swaying, finger wags, hand rolls, open arms, booty shake, cute pose
  tinh_tang: [
    pose(-52, -24, 52, -24, 4, 0.6, -0.8, -0.16, 0.3),
    pose(-52, -24, 52, -24, 4, 0.6, 0.8, 0.16, 0.3),
    pose(-46, 58, 44, -58, 5, 0.5, 0.4, -0.08, 0.3, 'wag'),
    pose(-44, -58, 46, 58, 5, 0.5, -0.4, 0.08, 0.3, 'wag'),
    pose(-14, 30, 14, 30, 4, 0.8, 0, 0, 0.3, 'roll'),
    pose(-66, 8, 66, 8, 6, 0.5, 0, 0.1, 0.4),
    HANDS_ON_HIPS_BACK,
    pose(-46, 58, 48, -34, 5, 0.5, 0.5, 0.14, 0.3),
  ],
};

export const DANCE_KEY_POSE_TIMING = {
  BEATS_PER_COUNT: DANCE_BEATS_PER_COUNT,
  /** Share of a count spent gliding into the next pose (the rest holds it). */
  GLIDE_SHARE: 0.4,
  /** Hand shape / face switch to the new pose this far into the glide. */
  SHAPE_SWITCH_GLIDE: 0.5,
  HIP_SWAY_PX: 10,
  BOOTY_SHAKE_PX: 14,
  HIP_LEAN_PX: 8,
  BODY_LEAN_PX: 6,
  LEG_KICK_PX: 8,
} as const;

/** Per-move tuning of the signature moves. */
export const DANCE_MOVE_TUNING = {
  /** Pikki Pikki: how high the raised thumb pumps on the beat, and the hip lean toward it. */
  PIKKI_PUMP_PX: 7,
  PIKKI_HIP_LEAN: 0.7,
  /** APT.: one fist height (the lower fist lands this far above the other). */
  STACK_STEP_PX: 16,
  HEAD_SHAKE_RAD: 0.2,
  LASSO_RX: 16,
  LASSO_RY: 8,
  GALLOP_REIN_PX: 6,
  WOTA_SWEEP_PX: 34,
  WOTA_CIRCLE_RX: 24,
  WOTA_CIRCLE_RY: 18,
  DRAW_TREMBLE_PX: 1.4,
  /** Cupid release: how far the drawing hand snaps back when the arrow flies (DANCE_CUES.CUPID.RELEASE_AT). */
  RELEASE_SNAP_PX: 16,
  FLICK_PX: 7,
  POINT_JAB_PX: 6,
  /** Smallest body width while spinning (the body never collapses into a thin line). */
  SPIN_MIN_SCALE_X: 0.5,
  SPIN_HOP_PX: 12,
} as const;

export interface HeartArchCubic {
  enabled: boolean;
  cp1Lx: number;
  cp1Ly: number;
  cp2Lx: number;
  cp2Ly: number;
  endLx: number;
  endLy: number;
  cp1Rx: number;
  cp1Ry: number;
  cp2Rx: number;
  cp2Ry: number;
  endRx: number;
  endRy: number;
}

export interface DanceMotion {
  isDancing: boolean;
  style: DanceStyle;
  blend: number;
  swayX: number;
  bounceY: number;
  headTiltRad: number;
  beatPhase: number;
  beatPulse: number;
  beatIndex: number;
  leftHandX: number;
  leftHandY: number;
  rightHandX: number;
  rightHandY: number;
  leftElbowBiasX: number;
  leftElbowBiasY: number;
  rightElbowBiasX: number;
  rightElbowBiasY: number;
  showCenterHeart: boolean;
  heartPulseScale: number;
  heartArchCubic: HeartArchCubic;
  leftHandShape: DanceHandShape;
  rightHandShape: DanceHandShape;
  face: DanceFace;
  /** 0..1 per hand — beat-locked flick (finger heart pop, thumb pump). */
  leftHandPop: number;
  rightHandPop: number;
  /** Key-pose dances: current count (0-based, looped over the pose table) and progress through it (0..1). */
  poseCount: number;
  countFrac: number;
  /** Progress through the current beat (0..1). */
  beatFrac: number;
  /** Spin progress (0..1) while a 'spin' count plays, else -1. */
  spinProgress: number;
  turnScaleX: number;
  isBackFacing: boolean;
  hipShakeX: number;
  hipTiltRad: number;
  legBeatOffset: number;
  peekDir: number;
  /** Whole-body forward lean (rad) around the hips (Làng Lá ninja run). */
  bodyLeanRad: number;
  /** Làng Lá phase: 0 = not this dance, 1 = hand seals, 2 = ninja run, 3 = poof + clones. */
  ninjaPhase: number;
  /** 0..1 while the shadow-clone "+" seal is held right before the poof (end of phase 2), else 0. */
  ninjaCloneSeal: number;
  /** Phase-3 smoke poof progress (0..1); >= 1 once the headband and clones are out. */
  ninjaPoof: number;
  /** Seconds since phase 3 started (smoke linger / clone fade-in). */
  ninjaPhase3Sec: number;
  /** This dance's variant plays the routine left/right mirrored (see shared/danceVariant.ts). */
  isMirrored: boolean;
  /** This dance's stage accent colors (variant palette of the catalog colors). */
  accentColors: readonly string[];
  /** Speed of the sweeping stage beams for this dance's variant (1 = default). */
  fxSpeedScale: number;
}
