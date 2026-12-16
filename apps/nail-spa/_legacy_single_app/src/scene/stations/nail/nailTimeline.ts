import * as THREE from 'three';
import type { ServiceStepId } from '../../../core/types';
import type { StationFrameState } from '../stationFrame';

/**
 * Nail flow (32 s): hand onto the cushion 0–3, file 3–9, paint nail by nail 9–18,
 * charms + sparkle 18–24, UV cure 24–29, showcase 29–32 (the card then lands on the shelf).
 */

export const NAIL_COUNT = 5;
/** Index and ring finger get a charm, one after the other. */
export const CHARM_NAIL_INDICES = [1, 3] as const;
const CHARM_START_SHARE = 0.4;
const CHARM_POP_SHARE = 0.15;
const RESTING_NAIL_INDEX = 2;
const IK_STEPS = new Set<ServiceStepId>(['nailFile', 'nailPaint', 'nailCharm']);
const AFTER_CHARM_STEPS = new Set<ServiceStepId>(['nailCure', 'nailShowcase']);

/** Stroke of the tool along the finger while working (station-local amplitude in metres, Hz). */
export const TOOL_STROKE: Partial<Record<ServiceStepId, { amplitude: number; speed: number }>> = {
  nailFile: { amplitude: 0.007, speed: 7.8 },
  nailPaint: { amplitude: 0.004, speed: 3.9 },
};

/** Nail the technician is working on now (thumb = 0). */
export function currentNailIndex(frame: StationFrameState): number {
  const { stepId, stepProgress } = frame.step;
  if (stepId === 'nailFile' || stepId === 'nailPaint') return Math.min(NAIL_COUNT - 1, Math.floor(stepProgress * NAIL_COUNT));
  if (stepId === 'nailCharm') return stepProgress < CHARM_START_SHARE ? CHARM_NAIL_INDICES[0] : CHARM_NAIL_INDICES[1];
  return RESTING_NAIL_INDEX;
}

/** 0..1 polish coverage of one nail: bare until painting, painted in order, then kept. */
export function nailCoverage(frame: StationFrameState, nailIndex: number): number {
  const { stepId, stepProgress } = frame.step;
  if (stepId === 'nailPrep' || stepId === 'nailFile') return 0;
  if (stepId !== 'nailPaint') return 1;
  return THREE.MathUtils.clamp(stepProgress * NAIL_COUNT - nailIndex, 0, 1);
}

/** 0..1 size of one charm: pops in during the charm step, then stays until the end. */
export function charmScale(frame: StationFrameState, charmOrder: number): number {
  if (!frame.isActive) return 0;
  const { stepId, stepProgress } = frame.step;
  if (AFTER_CHARM_STEPS.has(stepId)) return 1;
  if (stepId !== 'nailCharm') return 0;
  return THREE.MathUtils.clamp((stepProgress - charmOrder * CHARM_START_SHARE) / CHARM_POP_SHARE, 0, 1);
}

export function dustTarget(frame: StationFrameState): number {
  return frame.isActive && frame.step.stepId === 'nailFile' ? 1 : 0;
}

export function sparkleTarget(frame: StationFrameState): number {
  if (!frame.isActive) return 0;
  if (frame.step.stepId === 'nailShowcase') return 1;
  return frame.step.stepId === 'nailCharm' ? 0.7 : 0;
}

export function isCuring(frame: StationFrameState): boolean {
  return frame.isActive && frame.step.stepId === 'nailCure';
}

export function isShowcase(frame: StationFrameState): boolean {
  return frame.isActive && frame.step.stepId === 'nailShowcase';
}

export function wantsHandIk(frame: StationFrameState): boolean {
  return frame.isActive && IK_STEPS.has(frame.step.stepId);
}
