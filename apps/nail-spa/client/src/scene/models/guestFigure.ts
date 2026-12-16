import * as THREE from 'three';
import { capsule, createGroup, createMesh, sphere, toonMaterial } from './modelKit';

const GUEST_COLORS = {
  SKIN: '#FFE1CF',
  HAIR: '#3F2A2A',
  BLANKET: '#FFFFFF',
  BLANKET_TRIM: '#F7B6CF',
  CLOSED_EYE: '#5A3A40',
} as const;

export const GUEST_HEAD_RADIUS = 0.13;

/** Closed-eye placement on the face-up head, as fractions of the head radius (shared with the facial props). */
export const GUEST_EYE = { SIDE: 0.38, UP: 0.87, FORWARD: 0.32 } as const;
const HAIR_TILT_BACK = 0.55;

/**
 * Relaxing guest: head at the local origin facing +Y (face up), body under a blanket
 * running along +Z. `tilt` lifts the body for a reclined wash chair.
 */
export function buildGuestFigure(tilt: number): THREE.Group {
  const guest = createGroup('guest');
  guest.add(createMesh('guest_face', sphere(GUEST_HEAD_RADIUS, 14), toonMaterial(GUEST_COLORS.SKIN, 0.6)));
  const hairCap = new THREE.SphereGeometry(GUEST_HEAD_RADIUS * 1.05, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  guest.add(createMesh('guest_hair', hairCap, toonMaterial(GUEST_COLORS.HAIR, 0.7), { rotation: [-Math.PI / 2 - HAIR_TILT_BACK, 0, 0] }));
  const closedEye = new THREE.TorusGeometry(GUEST_HEAD_RADIUS * 0.12, GUEST_HEAD_RADIUS * 0.025, 4, 8, Math.PI);
  const eyeMaterial = toonMaterial(GUEST_COLORS.CLOSED_EYE, 0.4);
  guest.add(createMesh('guest_eye_l', closedEye, eyeMaterial, { position: [-GUEST_HEAD_RADIUS * GUEST_EYE.SIDE, GUEST_HEAD_RADIUS * GUEST_EYE.UP, GUEST_HEAD_RADIUS * GUEST_EYE.FORWARD], rotation: [-Math.PI / 2, 0, Math.PI] }));
  guest.add(createMesh('guest_eye_r', closedEye, eyeMaterial, { position: [GUEST_HEAD_RADIUS * GUEST_EYE.SIDE, GUEST_HEAD_RADIUS * GUEST_EYE.UP, GUEST_HEAD_RADIUS * GUEST_EYE.FORWARD], rotation: [-Math.PI / 2, 0, Math.PI] }));
  // Positive X rotation sends +Z downwards: the body slopes from the head down to the seat
  const body = createGroup('guest_body', { rotation: [tilt, 0, 0] });
  body.add(createMesh('guest_blanket', capsule(0.15, 0.42), toonMaterial(GUEST_COLORS.BLANKET, 0.95), {
    position: [0, -0.04, 0.42],
    rotation: [Math.PI / 2, 0, 0],
    scale: [1.15, 1, 0.7],
  }));
  body.add(createMesh('guest_blanket_trim', capsule(0.152, 0.02), toonMaterial(GUEST_COLORS.BLANKET_TRIM, 0.9), {
    position: [0, -0.04, 0.2],
    rotation: [Math.PI / 2, 0, 0],
    scale: [1.16, 1, 0.71],
  }));
  guest.add(body);
  return guest;
}
