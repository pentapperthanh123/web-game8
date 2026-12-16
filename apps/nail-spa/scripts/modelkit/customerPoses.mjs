// Customer poses (authored on the arms-down rest skeleton) and the arms-down bake itself.
import * as THREE from 'three';
import { clipFromPoses, cyclicKeys } from './lib/pose.mjs';

/** Wrist roll for the nail pose; verified with red debug nails: 0 keeps the nails facing up (palm down). */
const NAIL_HAND_TWIST = 0;

const vec = (a, b) => new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();

/**
 * Raised scan arms -> relaxed arms. The elbow is unbent about its real hinge axis (so the palm keeps
 * a consistent orientation), the upper arm is lowered, then the forearm twists the palm inwards.
 */
export function armsDownBake(skel) {
  const spec = {};
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1;
    const upper = skel.byName.get(`UpperArm.${side}`);
    const fore = skel.byName.get(`Forearm.${side}`);
    const u = vec(upper.head, fore.head);
    const f = vec(fore.head, fore.tail);
    const hinge = new THREE.Vector3().crossVectors(f, u).normalize();
    const bend = f.angleTo(u);
    const KEEP_BEND = 0.22;
    const unbend = new THREE.Quaternion().setFromAxisAngle(hinge, bend - KEEP_BEND);
    const PALM_IN = -1.35 * s;
    const twist = new THREE.Quaternion().setFromAxisAngle(u, PALM_IN);
    const local = twist.multiply(unbend);
    spec[`UpperArm.${side}`] = { aim: [0.2 * s, -1, 0.03] };
    spec[`Forearm.${side}`] = { quat: [local.x, local.y, local.z, local.w] };
  }
  return spec;
}

const TAU = Math.PI * 2;
const sin = (p) => Math.sin(p * TAU);
/** Seated on the waiting sofa: nail-sit legs (same 0.29 m seat), both hands resting on the lap. */
const SOFA_ARMS = {
  'UpperArm.L': { aim: [0.12, -1, 0.25] },
  'Forearm.L': { aim: [-0.35, -0.25, 1] },
  'UpperArm.R': { aim: [-0.12, -1, 0.25] },
  'Forearm.R': { aim: [0.35, -0.25, 1] },
};
const WALK = { DURATION_S: 0.8, STRIDE: 0.34, KNEE: 0.55, ARM_SWING: 0.28 };
const IDLE = { DURATION_S: 3.2, BREATH: 0.025, HEAD_SWAY: 0.05 };

const hold = (skel, name, spec) => clipFromPoses(skel, name, [[0, spec], [1, spec]], { loop: false });

export function customerClips(skel) {
  // Reclined on the wash chair / facial bed: torso back, thighs forward, knees bent, hands on lap.
  const recline = {
    Pelvis: { euler: [-1.05, 0, 0] },
    Spine: { euler: [0.05, 0, 0] },
    Chest: { euler: [0.05, 0, 0] },
    Head: { euler: [0.1, 0, 0] },
    'Thigh.L': { euler: [-0.55, 0, 0.04] },
    'Thigh.R': { euler: [-0.55, 0, -0.04] },
    'Shin.L': { euler: [0.6, 0, 0] },
    'Shin.R': { euler: [0.6, 0, 0] },
    'UpperArm.L': { euler: [-0.18, 0, -0.08] },
    'UpperArm.R': { euler: [-0.18, 0, 0.08] },
    'Forearm.L': { euler: [-0.7, 0, -0.3] },
    'Forearm.R': { euler: [-0.7, 0, 0.3] },
  };
  // Seated at the nail table: upright, knees at 90 degrees, right hand forward palm-down on the cushion.
  const nailSit = {
    'Thigh.L': { euler: [-1.5, 0, 0.03] },
    'Thigh.R': { euler: [-1.5, 0, -0.03] },
    'Shin.L': { euler: [1.5, 0, 0] },
    'Shin.R': { euler: [1.5, 0, 0] },
    'UpperArm.R': { aim: [-0.12, -0.45, 1] },
    'Forearm.R': { aim: [0.1, -0.08, 1] },
    'Hand.R': { aim: [0.05, -0.12, 1], twist: NAIL_HAND_TWIST },
    'UpperArm.L': { aim: [0.12, -1, 0.25] },
    'Forearm.L': { aim: [-0.35, -0.25, 1] },
    Head: { euler: [0.18, 0, 0] },
  };
  return [
    hold(skel, 'pose_recline', recline),
    hold(skel, 'pose_nail_sit', nailSit),
    hold(skel, 'pose_stand', {}),
    hold(skel, 'pose_sofa_sit', {
      'Thigh.L': nailSit['Thigh.L'],
      'Thigh.R': nailSit['Thigh.R'],
      'Shin.L': nailSit['Shin.L'],
      'Shin.R': nailSit['Shin.R'],
      ...SOFA_ARMS,
      Spine: { euler: [-0.05, 0, 0] },
      Head: { euler: [0.05, 0, 0.06] },
    }),
    // walk: short steps under the towel wrap, arms (already relaxed in the rest pose) counter-swing.
    clipFromPoses(skel, 'walk', cyclicKeys(WALK.DURATION_S, 8, (p) => ({
      'Thigh.L': { euler: [-WALK.STRIDE * sin(p), 0, 0.03] },
      'Thigh.R': { euler: [WALK.STRIDE * sin(p), 0, -0.03] },
      'Shin.L': { euler: [Math.max(0, WALK.KNEE * sin(p + 0.25)), 0, 0] },
      'Shin.R': { euler: [Math.max(0, -WALK.KNEE * sin(p + 0.25)), 0, 0] },
      'UpperArm.L': { euler: [WALK.ARM_SWING * sin(p), 0, 0] },
      'UpperArm.R': { euler: [-WALK.ARM_SWING * sin(p), 0, 0] },
      Spine: { euler: [0.03, 0.05 * sin(p), 0] },
    })), { duration: WALK.DURATION_S }),
    // idle_stand: breathing and a slow look around while standing in line.
    clipFromPoses(skel, 'idle_stand', cyclicKeys(IDLE.DURATION_S, 6, (p) => ({
      Chest: { euler: [IDLE.BREATH * sin(p), 0, 0] },
      Head: { euler: [IDLE.BREATH * sin(p), IDLE.HEAD_SWAY * sin(p), 0] },
    })), { duration: IDLE.DURATION_S }),
  ];
}
