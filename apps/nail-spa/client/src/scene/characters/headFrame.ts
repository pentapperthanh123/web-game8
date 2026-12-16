import * as THREE from 'three';
import type { CustomerAnchors } from '../../core/customerModel';

/**
 * Orthonormal frame of a posed customer's head, built from her anchors (body space):
 * `side` points to her left eye, `up` from the neck to the crown, `forward` out of the face.
 * Lets face props be placed by "how far up the face / how far to the side" whatever the pose.
 */
export interface HeadFrame {
  neck: THREE.Vector3;
  side: THREE.Vector3;
  up: THREE.Vector3;
  forward: THREE.Vector3;
}

/** customer_rigged.glb in `pose_recline`: face up, tipped ~20° towards the feet. */
const RECLINE_FALLBACK: HeadFrame = {
  neck: new THREE.Vector3(0, 0.543, -0.192),
  side: new THREE.Vector3(1, 0, 0),
  up: new THREE.Vector3(0, 0.338, -0.941),
  forward: new THREE.Vector3(0, 0.941, 0.338),
};

export function computeHeadFrame(anchors: CustomerAnchors | null): HeadFrame {
  const { head, headTop, eyeL, eyeR } = anchors ?? {};
  if (!head || !headTop || !eyeL || !eyeR) return RECLINE_FALLBACK;
  const side = new THREE.Vector3().subVectors(eyeL, eyeR).normalize();
  const rawUp = new THREE.Vector3().subVectors(headTop, head);
  // Keep only the part of the crown direction that is perpendicular to the eye line
  const up = rawUp.addScaledVector(side, -rawUp.dot(side)).normalize();
  const forward = new THREE.Vector3().crossVectors(side, up).normalize();
  return { neck: head.clone(), side, up, forward };
}

/** A point at (side, up, forward) metres from the neck, in body space. */
export function headPoint(frame: HeadFrame, side: number, up: number, forward: number): THREE.Vector3 {
  return frame.neck.clone().addScaledVector(frame.side, side).addScaledVector(frame.up, up).addScaledVector(frame.forward, forward);
}
