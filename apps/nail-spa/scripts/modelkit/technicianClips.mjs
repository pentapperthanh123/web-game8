// Technician animation clips, authored as aim directions (model space: +Z forward, +X = character left).
import { clipFromPoses, cyclicKeys } from './lib/pose.mjs';

const TAU = Math.PI * 2;
const sin = (p, k = 1) => Math.sin(p * TAU * k);
const cos = (p, k = 1) => Math.cos(p * TAU * k);

/** Mirror a left-side spec to the right side (flip X, swap .L/.R, negate twist). */
export function mirror(spec) {
  const out = {};
  for (const [bone, s] of Object.entries(spec)) {
    const name = bone.endsWith('.L') ? bone.replace('.L', '.R') : bone.replace('.R', '.L');
    out[name] = {
      ...s,
      aim: s.aim ? [-s.aim[0], s.aim[1], s.aim[2]] : undefined,
      twist: s.twist ? -s.twist : undefined,
      euler: s.euler ? [s.euler[0], -s.euler[1], -s.euler[2]] : undefined,
    };
  }
  return out;
}

const both = (leftSpec) => ({ ...leftSpec, ...mirror(leftSpec) });

/** Relaxed arms hanging at the sides. */
export const ARMS_DOWN_L = {
  'UpperArm.L': { aim: [0.2, -1, -0.03] },
  'Forearm.L': { aim: [0.06, -1, 0.16] },
  'Hand.L': { aim: [0.0, -1, 0.12], twist: 0.6 },
};
const ARMS_DOWN = both(ARMS_DOWN_L);
const ARM_BONES = ['UpperArm.L', 'Forearm.L', 'Hand.L', 'UpperArm.R', 'Forearm.R', 'Hand.R'];
/** Rest (akimbo) arms, expressed as an empty spec for every arm bone. */
const AKIMBO = Object.fromEntries(ARM_BONES.map((b) => [b, {}]));

/** Working stance: slight forward lean towards the guest. */
const lean = (amount, extra = {}) => ({
  Spine: { euler: [amount * 0.6, 0, 0] },
  Chest: { euler: [amount * 0.4, 0, 0] },
  Head: { euler: [amount * 0.8, 0, 0] },
  ...extra,
});

export function technicianClips(skel) {
  const clips = [];

  // idle_welcome: akimbo -> arms down -> right-hand wave -> back to akimbo (loops seamlessly).
  const wave = (side) => ({
    'UpperArm.R': { aim: [-0.9, 0.05, 0.4] },
    'Forearm.R': { aim: [-0.1 + side * 0.35, 1, 0.25] },
    'Hand.R': { aim: [side * 0.45, 1, 0.15], twist: -1.3 },
    'UpperArm.L': ARMS_DOWN['UpperArm.L'],
    'Forearm.L': ARMS_DOWN['Forearm.L'],
    'Hand.L': ARMS_DOWN['Hand.L'],
    Head: { euler: [0, 0, side * 0.08 - 0.05] },
  });
  clips.push(clipFromPoses(skel, 'idle_welcome', [
    [0, { ...AKIMBO, Head: { euler: [0, 0, 0] } }],
    [0.6, { ...ARMS_DOWN, Head: { euler: [0, 0, 0] } }],
    [1.0, wave(0)],
    [1.3, wave(-1)],
    [1.6, wave(1)],
    [1.9, wave(-1)],
    [2.2, wave(1)],
    [2.5, wave(0)],
    [2.9, { ...ARMS_DOWN, Head: { euler: [0, 0, 0] } }],
    [3.6, { ...ARMS_DOWN, Head: { euler: [0, 0, 0] } }],
  ], { duration: 4.2 }));

  // idle: arms down, gentle breathing sway.
  clips.push(clipFromPoses(skel, 'idle', cyclicKeys(3, 6, (p) => ({
    ...ARMS_DOWN,
    Chest: { euler: [0.02 * sin(p), 0, 0] },
    Head: { euler: [0.03 * sin(p), 0.05 * sin(p, 1), 0.02 * cos(p)] },
  })), { duration: 3 }));

  // walk: short steps (pencil skirt), counter-swinging arms.
  clips.push(clipFromPoses(skel, 'walk', cyclicKeys(0.9, 8, (p) => ({
    'Thigh.L': { euler: [-0.32 * sin(p), 0, 0] },
    'Thigh.R': { euler: [0.32 * sin(p), 0, 0] },
    'Shin.L': { euler: [Math.max(0, 0.55 * sin(p + 0.25)), 0, 0] },
    'Shin.R': { euler: [Math.max(0, -0.55 * sin(p + 0.25)), 0, 0] },
    'UpperArm.L': { aim: [0.2, -1, 0.3 * sin(p)] },
    'UpperArm.R': { aim: [-0.2, -1, -0.3 * sin(p)] },
    'Forearm.L': { aim: [0.06, -1, 0.25 + 0.25 * sin(p)] },
    'Forearm.R': { aim: [-0.06, -1, 0.25 - 0.25 * sin(p)] },
    'Hand.L': ARMS_DOWN['Hand.L'],
    'Hand.R': ARMS_DOWN['Hand.R'],
    Spine: { euler: [0.04, 0.06 * sin(p), 0] },
  })), { duration: 0.9 }));

  // wash_massage: both hands forward over the guest's head, circling out of phase (foam).
  clips.push(clipFromPoses(skel, 'wash_massage', cyclicKeys(2, 12, (p) => lean(0.22, {
    'UpperArm.L': { aim: [0.3, -0.55, 0.8] },
    'UpperArm.R': { aim: [-0.3, -0.55, 0.8] },
    'Forearm.L': { aim: [-0.25 + 0.22 * cos(p), -0.35 + 0.22 * sin(p), 1] },
    'Forearm.R': { aim: [0.25 - 0.22 * cos(p + 0.5), -0.35 + 0.22 * sin(p + 0.5), 1] },
    'Hand.L': { aim: [-0.2, -0.7, 1], twist: -1.2 },
    'Hand.R': { aim: [0.2, -0.7, 1], twist: 1.2 },
  })), { duration: 2 }));

  // wash_rinse: right hand holds the shower head and sweeps side to side, left hand cups.
  clips.push(clipFromPoses(skel, 'wash_rinse', cyclicKeys(2.4, 12, (p) => lean(0.2, {
    'UpperArm.R': { aim: [-0.35, -0.35, 1] },
    'Forearm.R': { aim: [-0.1 + 0.45 * sin(p), -0.2, 1] },
    'Hand.R': { aim: [0.45 * sin(p), -0.85, 1], twist: 1.4 },
    'UpperArm.L': { aim: [0.3, -0.6, 0.8] },
    'Forearm.L': { aim: [-0.35, -0.3, 1] },
    'Hand.L': { aim: [-0.3, -0.6, 1], twist: -1.3 },
    Spine: { euler: [0.13, 0.12 * sin(p), 0] },
  })), { duration: 2.4 }));

  // wash_dry: right hand raises the dryer and wobbles it, left hand fluffs the hair.
  clips.push(clipFromPoses(skel, 'wash_dry', cyclicKeys(1.2, 12, (p) => lean(0.12, {
    'UpperArm.R': { aim: [-0.45, 0.05, 1] },
    'Forearm.R': { aim: [0.05 + 0.12 * sin(p, 2), 0.55 + 0.08 * cos(p, 2), 1] },
    'Hand.R': { aim: [0.1 * sin(p, 2), -0.35, 1], twist: 1.5 },
    'UpperArm.L': { aim: [0.32, -0.5, 0.85] },
    'Forearm.L': { aim: [-0.3 + 0.2 * sin(p, 2), -0.2 + 0.15 * cos(p, 2), 1] },
    'Hand.L': { aim: [-0.2, -0.6, 1], twist: -1.2 },
  })), { duration: 1.2 }));

  // nail_file: hands at table height, right hand files back and forth quickly.
  clips.push(clipFromPoses(skel, 'nail_file', cyclicKeys(0.8, 8, (p) => lean(0.28, {
    'UpperArm.L': { aim: [0.15, -0.8, 0.6] },
    'Forearm.L': { aim: [-0.35, -0.2, 1] },
    'Hand.L': { aim: [-0.5, -0.3, 1], twist: -1.5 },
    'UpperArm.R': { aim: [-0.18, -0.8, 0.6] },
    'Forearm.R': { aim: [0.15 + 0.22 * sin(p), -0.18, 1] },
    'Hand.R': { aim: [0.35 + 0.25 * sin(p), -0.25, 1], twist: 1.5 },
  })), { duration: 0.8 }));

  // nail_paint: slow brush strokes forward along each nail, lifting between strokes.
  clips.push(clipFromPoses(skel, 'nail_paint', cyclicKeys(1.6, 12, (p) => {
    const stroke = p < 0.6 ? p / 0.6 : 1 - (p - 0.6) / 0.4;
    const lift = p < 0.6 ? 0 : Math.sin(((p - 0.6) / 0.4) * Math.PI) * 0.18;
    return lean(0.3, {
      'UpperArm.L': { aim: [0.15, -0.8, 0.6] },
      'Forearm.L': { aim: [-0.35, -0.2, 1] },
      'Hand.L': { aim: [-0.5, -0.3, 1], twist: -1.5 },
      'UpperArm.R': { aim: [-0.2, -0.75, 0.65] },
      'Forearm.R': { aim: [0.2, -0.25 + lift, 0.8 + 0.35 * stroke] },
      'Hand.R': { aim: [0.3, -0.55 + lift, 1], twist: 1.2 },
    });
  }), { duration: 1.6 }));

  // spa_mask: palms smooth the mask and massage the cheeks in small circles.
  clips.push(clipFromPoses(skel, 'spa_mask', cyclicKeys(2.4, 12, (p) => lean(0.25, {
    'UpperArm.L': { aim: [0.25, -0.55, 0.85] },
    'UpperArm.R': { aim: [-0.25, -0.55, 0.85] },
    'Forearm.L': { aim: [-0.18 + 0.12 * cos(p), -0.45 + 0.12 * sin(p), 1] },
    'Forearm.R': { aim: [0.18 - 0.12 * cos(p), -0.45 + 0.12 * sin(p), 1] },
    'Hand.L': { aim: [-0.1, -0.9, 0.6], twist: -1.6 },
    'Hand.R': { aim: [0.1, -0.9, 0.6], twist: 1.6 },
    Head: { euler: [0.3 + 0.04 * sin(p), 0.06 * sin(p), 0] },
  })), { duration: 2.4 }));

  // --- Nail flow extras ----------------------------------------------------------------------
  const NAIL_LEFT_HOLD = {
    'UpperArm.L': { aim: [0.15, -0.8, 0.6] },
    'Forearm.L': { aim: [-0.35, -0.2, 1] },
    'Hand.L': { aim: [-0.5, -0.3, 1], twist: -1.5 },
  };

  // nail_prep: both hands reach forward and guide the guest's hand onto the cushion.
  clips.push(clipFromPoses(skel, 'nail_prep', cyclicKeys(2.4, 12, (p) => lean(0.22 + 0.06 * sin(p), {
    'UpperArm.L': { aim: [0.12, -0.7, 0.75] },
    'UpperArm.R': { aim: [-0.12, -0.7, 0.75] },
    'Forearm.L': { aim: [-0.3, -0.25 - 0.1 * sin(p), 1] },
    'Forearm.R': { aim: [0.3, -0.25 - 0.1 * sin(p), 1] },
    'Hand.L': { aim: [-0.35, -0.6, 1], twist: -1.6 },
    'Hand.R': { aim: [0.35, -0.6, 1], twist: 1.6 },
  })), { duration: 2.4 }));

  // nail_detail: tweezers in the right hand, quick small dabs placing charms.
  clips.push(clipFromPoses(skel, 'nail_detail', cyclicKeys(1.0, 10, (p) => {
    const dab = Math.max(0, sin(p, 2)) * 0.12;
    return lean(0.34, {
      ...NAIL_LEFT_HOLD,
      'UpperArm.R': { aim: [-0.16, -0.78, 0.62] },
      'Forearm.R': { aim: [0.22, -0.3 - dab, 1] },
      'Hand.R': { aim: [0.25, -0.8 - dab, 0.9], twist: 1.3 },
    });
  }), { duration: 1.0 }));

  // nail_cure: steps back a little, left hand shows the UV lamp, right hand rests; head nods.
  clips.push(clipFromPoses(skel, 'nail_cure', cyclicKeys(2.0, 8, (p) => lean(0.08, {
    'UpperArm.L': { aim: [0.35, -0.55, 0.7] },
    'Forearm.L': { aim: [-0.15, 0.1, 1] },
    'Hand.L': { aim: [-0.25, 0.1, 1], twist: -0.4 },
    'UpperArm.R': ARMS_DOWN['UpperArm.R'],
    'Forearm.R': { aim: [-0.2, -0.4, 1] },
    'Hand.R': ARMS_DOWN['Hand.R'],
    Head: { euler: [0.12 + 0.05 * sin(p), 0.1, 0] },
  })), { duration: 2.0 }));

  // nail_showcase: both palms open towards the camera, a happy bounce.
  clips.push(clipFromPoses(skel, 'nail_showcase', cyclicKeys(1.2, 8, (p) => ({
    'UpperArm.L': { aim: [0.6, -0.35, 0.5] },
    'UpperArm.R': { aim: [-0.6, -0.35, 0.5] },
    'Forearm.L': { aim: [0.35, 0.45 + 0.12 * sin(p), 1] },
    'Forearm.R': { aim: [-0.35, 0.45 + 0.12 * sin(p), 1] },
    'Hand.L': { aim: [0.3, 0.8, 0.6], twist: 0.6 },
    'Hand.R': { aim: [-0.3, 0.8, 0.6], twist: -0.6 },
    Spine: { euler: [-0.04, 0, 0.05 * sin(p)] },
    Head: { euler: [-0.05, 0, 0.1 * sin(p)] },
  })), { duration: 1.2 }));

  // --- Herbal head-spa extras ------------------------------------------------------------------
  // wash_acupressure: thumbs press the temples / nape in slow rhythmic pulses.
  clips.push(clipFromPoses(skel, 'wash_acupressure', cyclicKeys(1.6, 8, (p) => {
    const press = Math.max(0, sin(p)) * 0.1;
    return lean(0.24 + press * 0.4, {
      'UpperArm.L': { aim: [0.28, -0.5, 0.82] },
      'UpperArm.R': { aim: [-0.28, -0.5, 0.82] },
      'Forearm.L': { aim: [-0.32, -0.4 - press, 1] },
      'Forearm.R': { aim: [0.32, -0.4 - press, 1] },
      'Hand.L': { aim: [-0.4, -0.85, 0.7], twist: -1.8 },
      'Hand.R': { aim: [0.4, -0.85, 0.7], twist: 1.8 },
    });
  }), { duration: 1.6 }));

  // wash_halo_rinse: palms comb the hair back under the halo ring's falling water.
  clips.push(clipFromPoses(skel, 'wash_halo_rinse', cyclicKeys(2.8, 12, (p) => lean(0.2, {
    'UpperArm.L': { aim: [0.32, -0.45, 0.85] },
    'UpperArm.R': { aim: [-0.32, -0.45, 0.85] },
    'Forearm.L': { aim: [-0.2 + 0.15 * sin(p), -0.3, 0.7 + 0.3 * cos(p)] },
    'Forearm.R': { aim: [0.2 - 0.15 * sin(p), -0.3, 0.7 + 0.3 * cos(p)] },
    'Hand.L': { aim: [-0.2, -0.75, 1], twist: -1.0 },
    'Hand.R': { aim: [0.2, -0.75, 1], twist: 1.0 },
  })), { duration: 2.8 }));

  // wash_warm_towel: lays the folded towel on the forehead, then holds it gently.
  clips.push(clipFromPoses(skel, 'wash_warm_towel', cyclicKeys(3.0, 8, (p) => lean(0.26 + 0.04 * sin(p), {
    'UpperArm.L': { aim: [0.22, -0.6, 0.78] },
    'UpperArm.R': { aim: [-0.22, -0.6, 0.78] },
    'Forearm.L': { aim: [-0.25, -0.5, 1] },
    'Forearm.R': { aim: [0.25, -0.5, 1] },
    'Hand.L': { aim: [-0.15, -1, 0.5], twist: -1.6 },
    'Hand.R': { aim: [0.15, -1, 0.5], twist: 1.6 },
  })), { duration: 3.0 }));

  // --- Facial extras -----------------------------------------------------------------------------
  // spa_steam: right hand aims the steamer arm, left hand fans the mist towards the face.
  clips.push(clipFromPoses(skel, 'spa_steam', cyclicKeys(2.4, 10, (p) => lean(0.12, {
    'UpperArm.R': { aim: [-0.75, -0.2, 0.6] },
    'Forearm.R': { aim: [-0.4, 0.25, 1] },
    'Hand.R': { aim: [-0.3, 0.1, 1], twist: 0.4 },
    'UpperArm.L': { aim: [0.3, -0.55, 0.75] },
    'Forearm.L': { aim: [-0.1 + 0.3 * sin(p, 2), -0.1, 1] },
    'Hand.L': { aim: [0.2 * sin(p, 2), -0.3, 1], twist: -0.8 },
  })), { duration: 2.4 }));

  // spa_massage: lifting strokes from the chin up to the temples, both hands mirrored.
  clips.push(clipFromPoses(skel, 'spa_massage', cyclicKeys(1.8, 12, (p) => {
    const stroke = p < 0.65 ? p / 0.65 : 1 - (p - 0.65) / 0.35;
    return lean(0.28, {
      'UpperArm.L': { aim: [0.25, -0.6 + 0.15 * stroke, 0.8] },
      'UpperArm.R': { aim: [-0.25, -0.6 + 0.15 * stroke, 0.8] },
      'Forearm.L': { aim: [-0.3 + 0.2 * stroke, -0.55 + 0.25 * stroke, 1] },
      'Forearm.R': { aim: [0.3 - 0.2 * stroke, -0.55 + 0.25 * stroke, 1] },
      'Hand.L': { aim: [-0.1, -0.9, 0.5], twist: -1.6 },
      'Hand.R': { aim: [0.1, -0.9, 0.5], twist: 1.6 },
    });
  }), { duration: 1.8 }));

  // spa_finish: lifts the mask away, then a soft happy clap.
  clips.push(clipFromPoses(skel, 'spa_finish', cyclicKeys(1.4, 10, (p) => {
    const clap = Math.max(0, sin(p, 2));
    return {
      'UpperArm.L': { aim: [0.35, -0.5, 0.7] },
      'UpperArm.R': { aim: [-0.35, -0.5, 0.7] },
      'Forearm.L': { aim: [-0.05 - 0.25 * clap, 0.5, 1] },
      'Forearm.R': { aim: [0.05 + 0.25 * clap, 0.5, 1] },
      'Hand.L': { aim: [-0.6, 0.6, 0.4], twist: -0.2 },
      'Hand.R': { aim: [0.6, 0.6, 0.4], twist: 0.2 },
      Head: { euler: [0, 0, 0.06 * sin(p)] },
    };
  }), { duration: 1.4 }));

  return clips;
}
