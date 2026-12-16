import * as THREE from 'three';
import type { StationFrameState } from '../stationFrame';

/**
 * Facial flow (26 s): steam 0–6, cucumbers / mask 6–13, lifting massage 13–21,
 * remove + glow 21–26. Every function returns a 0..1 target the station eases towards.
 */

export const CUCUMBER_SLICE_COUNT = 6;
/** Share of the glow step spent peeling the mask / lifting the slices off. */
const REMOVE_SHARE = 0.4;

export function steamTarget(frame: StationFrameState): number {
  return frame.isActive && frame.step.stepId === 'faceSteam' ? 1 : 0;
}

/** Mask (or all slices) coverage: applied during faceMask, kept for the massage, removed at the start of faceGlow. */
export function propCoverage(frame: StationFrameState): number {
  if (!frame.isActive) return 0;
  const { stepId, stepProgress } = frame.step;
  if (stepId === 'faceMask') return stepProgress;
  if (stepId === 'faceMassage') return 1;
  if (stepId === 'faceGlow') return Math.max(0, 1 - stepProgress / REMOVE_SHARE);
  return 0;
}

/** Slices are laid one by one while the coverage grows (and lifted off together). */
export function sliceScale(coverage: number, sliceIndex: number): number {
  return THREE.MathUtils.clamp(coverage * CUCUMBER_SLICE_COUNT - sliceIndex, 0, 1);
}

export function glowTarget(frame: StationFrameState): number {
  if (!frame.isActive || frame.step.stepId !== 'faceGlow') return 0;
  return frame.step.stepProgress >= REMOVE_SHARE ? 1 : 0;
}
