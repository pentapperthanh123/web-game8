import * as THREE from 'three';
import type { CustomerAnchors } from '../../../core/customerModel';
import { dropOntoBody } from '../../characters/bodySurface';
import { computeHeadFrame, headPoint, type HeadFrame } from '../../characters/headFrame';

/** Where the face props go on the reclined customer (station space = her body space). */

export interface PropPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

export interface FacePlacement {
  /** Middle of the face, just in front of the skin. */
  center: THREE.Vector3;
  forward: THREE.Vector3;
  slices: PropPose[];
  mask: PropPose & { scale: number };
}

const PROP_UP = new THREE.Vector3(0, 1, 0);
/** Slice spots as (side, up) metres in the head frame: both eyes, both cheeks, chin, brow. */
const SLICE_SPOTS: [number, number][] = [
  [0.063, 0.09],
  [-0.063, 0.09],
  [0.088, 0.045],
  [-0.088, 0.045],
  [0, 0.005],
  [0, 0.14],
];
/** Clear Chibi nose tip by +0.022m along face normal so mask & cucumbers never clip. */
const SLICE_LIFT = 0.022;
/** Cheek slices lean outwards with the face's curve. */
const SLICE_SIDE_LEAN = 3;
/** Face centre: between the eyes and the mouth, this far up from the neck. */
const FACE_CENTER_UP = 0.075;
/** Skin is about this far in front of the neck axis at the face centre. */
const FACE_DEPTH = 0.155;
const MASK_RADIUS = 0.15;
const MASK_GAP = 0.022;

function slicePose(frame: HeadFrame, body: THREE.Object3D | null, side: number, up: number): PropPose {
  const seed = headPoint(frame, side, up, FACE_DEPTH);
  const position = dropOntoBody(seed, body, frame.forward).addScaledVector(frame.forward, SLICE_LIFT);
  const normal = frame.forward.clone().addScaledVector(frame.side, side * SLICE_SIDE_LEAN).normalize();
  return { position, quaternion: new THREE.Quaternion().setFromUnitVectors(PROP_UP, normal) };
}

/**
 * Six cucumber slices landed on the skin (cast along the face normal onto the posed body), and
 * the mask shell's pose and scale for a sphere of radius `maskShellRadius` whose rim centre is
 * `maskCenterOffset` above its sphere centre (spaPropsModel.ts FACE_MASK_SHELL).
 */
export function computeFacePlacement(anchors: CustomerAnchors | null, body: THREE.Object3D | null, maskShellRadius: number, maskCenterOffset: number): FacePlacement {
  const frame = computeHeadFrame(anchors);
  const slices = SLICE_SPOTS.map(([side, up]) => slicePose(frame, body, side, up));
  const center = dropOntoBody(headPoint(frame, 0, FACE_CENTER_UP, FACE_DEPTH), body, frame.forward).addScaledVector(frame.forward, SLICE_LIFT);
  const scale = MASK_RADIUS / maskShellRadius;
  // Sphere centre behind the face so the cap's apex floats MASK_GAP in front of the skin
  const sphereCenter = center.clone().addScaledVector(frame.forward, MASK_GAP - MASK_RADIUS);
  const mask = {
    position: sphereCenter.addScaledVector(frame.forward, maskCenterOffset * scale),
    quaternion: new THREE.Quaternion().setFromUnitVectors(PROP_UP, frame.forward),
    scale,
  };
  return { center, forward: frame.forward.clone(), slices, mask };
}
