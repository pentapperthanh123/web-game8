import type { HerbBottleId, ServiceStepId } from '../../../core/types';
import type { StationFrameState } from '../stationFrame';

/**
 * What the hair-wash station shows at each moment of the two flows it hosts:
 * - Gội thường (22 s): shower → foam + massage → rinse → dry
 * - Gội dưỡng sinh (35 s): open points → halo water → herbal foam + acupressure → warm towel + steam → rinse + dry glow
 * Every function returns a 0..1 target that the station eases towards.
 */

/** Where the herbal rinse hands over to the dryer inside `herbalFinish` (matches STEP_ACTIONS). */
export const HERBAL_DRY_FROM = 0.45;
const FOAM_GROW_SHARE = 0.3;
const TOWEL_FADE_SHARE = 0.15;

/** Petals / leaves floating on the herbal water. */
export const HERB_PETAL_COLORS: Record<HerbBottleId | 'classic', string> = {
  boket: '#9C6B2F',
  sachanh: '#A8C94A',
  hoahong: '#F7A8C4',
  classic: '#F2C46B',
};

const HERBAL_WATER_STEPS = new Set<ServiceStepId>(['herbalHalo', 'herbalAcupressure', 'herbalTowel', 'herbalFinish']);

function isRinsing(stepId: ServiceStepId, stepProgress: number): boolean {
  return stepId === 'herbalFinish' && stepProgress < HERBAL_DRY_FROM;
}

export function foamTarget(frame: StationFrameState): number {
  if (!frame.isActive) return 0;
  const { stepId, stepProgress } = frame.step;
  if (stepId === 'hairFoam') return Math.min(1, stepProgress / FOAM_GROW_SHARE);
  if (stepId === 'hairRinse') return 1 - stepProgress;
  if (stepId === 'herbalAcupressure') return Math.min(1, stepProgress / FOAM_GROW_SHARE);
  if (stepId === 'herbalTowel') return 1;
  if (stepId === 'herbalFinish') return Math.max(0, 1 - stepProgress / HERBAL_DRY_FROM);
  return 0;
}

/** Hand-shower stream (from the technician's shower head, or the dock when she has none). */
export function showerTarget(frame: StationFrameState): number {
  if (!frame.isActive) return 0;
  const { stepId, stepProgress } = frame.step;
  return stepId === 'hairWet' || stepId === 'hairRinse' || isRinsing(stepId, stepProgress) ? 1 : 0;
}

/** Water curtain from the rose-gold halo ring. */
export function haloTarget(frame: StationFrameState): number {
  if (!frame.isActive) return 0;
  const { stepId, stepProgress } = frame.step;
  return stepId === 'herbalHalo' || isRinsing(stepId, stepProgress) ? 1 : 0;
}

/** Herbal tint of the basin water and the floating petals (from the halo step to the end). */
export function herbalWaterTarget(frame: StationFrameState): number {
  return frame.isActive && HERBAL_WATER_STEPS.has(frame.step.stepId) ? 1 : 0;
}

/** The herb bottle of the service bounces and glows while its water is poured (halo step). */
export function bottleTarget(frame: StationFrameState): number {
  return frame.isActive && frame.step.stepId === 'herbalHalo' && frame.service?.herbBottle ? 1 : 0;
}

/** Warm towel on the forehead, fading in / out at the edges of its step. */
export function towelTarget(frame: StationFrameState): number {
  if (!frame.isActive || frame.step.stepId !== 'herbalTowel') return 0;
  const { stepProgress } = frame.step;
  return Math.min(1, stepProgress / TOWEL_FADE_SHARE, (1 - stepProgress) / TOWEL_FADE_SHARE);
}

export function steamTarget(frame: StationFrameState): number {
  return frame.isActive && frame.step.stepId === 'herbalTowel' ? 1 : 0;
}

/** Soft glow around the freshly dried hair at the end of the herbal wash. */
export function glowTarget(frame: StationFrameState): number {
  if (!frame.isActive) return 0;
  const { stepId, stepProgress } = frame.step;
  return stepId === 'herbalFinish' && stepProgress >= HERBAL_DRY_FROM ? 1 : 0;
}
