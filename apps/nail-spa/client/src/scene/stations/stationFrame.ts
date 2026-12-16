import { getService, getSessionProgress, resolveStep, type StepProgress } from '@shared/core/serviceProgress';
import type { SpaService, StationId } from '@shared/core/types';
import { isGuestSeated } from '../../core/stationArrival';
import { useSpaStore } from '../../store/spaStore';

export interface StationFrameState {
  isActive: boolean;
  service: SpaService | null;
  ticketId: string | null;
  step: StepProgress;
}

export function createStationFrameState(): StationFrameState {
  return {
    isActive: false,
    service: null,
    ticketId: null,
    step: { stepId: 'nailPrep', stepIndex: 0, stepProgress: 0, totalProgress: 0 },
  };
}

/**
 * Per-frame read of the session at one station, written into a cached object
 * (no allocations, no store subscription — see Performance rules).
 */
export function readStationFrame(stationId: StationId, nowMs: number, out: StationFrameState): StationFrameState {
  const { active } = useSpaStore.getState().snapshot;
  if (!active) {
    out.isActive = false;
    return out;
  }
  const service = getService(active.customer.serviceId);
  // The seated guest appears only once her walker has reached the station (no popping into the chair)
  if (service.station !== stationId || !isGuestSeated(active, nowMs)) {
    out.isActive = false;
    return out;
  }
  out.isActive = true;
  out.service = service;
  out.ticketId = active.customer.ticketId;
  resolveStep(service, getSessionProgress(active, nowMs), out.step);
  return out;
}

/** Smooth 0..1 approach used for fades (frame-rate independent). */
export function approach(current: number, target: number, speed: number, delta: number): number {
  const blend = 1 - Math.exp(-speed * delta);
  return current + (target - current) * blend;
}
