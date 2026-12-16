import type * as THREE from 'three';
import { capsule, createGroup, createMesh, glossyMaterial, roundedBox, toonMaterial } from './modelKit';

/**
 * Chibi-scale reclined spa bed, fitted to customer_rigged.glb in `pose_recline` placed at the
 * station origin: pelvis ~(0, 0.37, 0.09), face up at ~(0, 0.72, -0.2), head lying along -Z
 * down to ~z -0.65. Shared by the hair-wash bed (basin under the head) and the facial bed
 * (headrest under the head).
 */
export const RECLINE_BED = {
  SEAT_TOP_Y: 0.3,
  /** Gentle backrest tilt from horizontal so the reclined customer rests cleanly on top without clipping. */
  BACK_ANGLE: 0.15,
  BASE_HEIGHT: 0.2,
  /** Base runs from under the head (-Z) to under the feet (+Z). */
  BASE_FROM_Z: -0.86,
  BASE_TO_Z: 0.62,
  WIDTH: 0.56,
} as const;

export interface ReclineBedColors {
  base: string;
  leather: string;
}

/** Seat, tilted back, arm rests and leg rest on one long base. */
export function buildReclineBed(name: string, colors: ReclineBedColors): THREE.Group {
  const bed = createGroup(name);
  const { SEAT_TOP_Y, BACK_ANGLE, BASE_HEIGHT, BASE_FROM_Z, BASE_TO_Z, WIDTH } = RECLINE_BED;
  const leather = glossyMaterial(colors.leather, 0.45, 0.4);
  const baseLength = BASE_TO_Z - BASE_FROM_Z;
  bed.add(createMesh(`${name}_base`, roundedBox(WIDTH, BASE_HEIGHT, baseLength, 0.07), toonMaterial(colors.base), {
    position: [0, BASE_HEIGHT / 2, (BASE_FROM_Z + BASE_TO_Z) / 2],
  }));
  bed.add(createMesh(`${name}_seat`, roundedBox(0.5, SEAT_TOP_Y - BASE_HEIGHT + 0.02, 0.45, 0.05), leather, {
    position: [0, (SEAT_TOP_Y + BASE_HEIGHT) / 2 - 0.01, 0.12],
  }));
  // Positive X tilt lifts the -Z end gently under the guest's spine
  bed.add(createMesh(`${name}_back`, roundedBox(0.48, 0.08, 0.36, 0.05), leather, { position: [0, 0.305, -0.114], rotation: [BACK_ANGLE, 0, 0] }));
  bed.add(createMesh(`${name}_arm_l`, capsule(0.035, 0.26), leather, { position: [-0.26, SEAT_TOP_Y + 0.08, 0.12], rotation: [Math.PI / 2, 0, 0] }));
  bed.add(createMesh(`${name}_arm_r`, capsule(0.035, 0.26), leather, { position: [0.26, SEAT_TOP_Y + 0.08, 0.12], rotation: [Math.PI / 2, 0, 0] }));
  bed.add(createMesh(`${name}_legrest`, roundedBox(0.44, 0.08, 0.3, 0.04), leather, { position: [0, 0.2, 0.47], rotation: [-0.35, 0, 0] }));
  return bed;
}
