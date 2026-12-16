import { SPA_SERVICE_BY_ID, DEFAULT_SERVICE_ID } from '../constants/services';
import type { ActiveSession, ServiceStepId, SpaService } from './types';

export interface StepProgress {
  stepId: ServiceStepId;
  stepIndex: number;
  /** 0..1 inside the current step. */
  stepProgress: number;
  /** 0..1 over the whole service. */
  totalProgress: number;
}

export function getService(serviceId: string): SpaService {
  return SPA_SERVICE_BY_ID[serviceId] ?? SPA_SERVICE_BY_ID[DEFAULT_SERVICE_ID];
}

export function getSessionProgress(session: ActiveSession, nowMs: number): number {
  if (session.durationMs <= 0) return 1;
  const ratio = (nowMs - session.startedAt) / session.durationMs;
  return Math.min(1, Math.max(0, ratio));
}

/** Maps overall progress onto the weighted step list. Allocation-free for per-frame callers. */
export function resolveStep(service: SpaService, totalProgress: number, out?: StepProgress): StepProgress {
  const target = out ?? { stepId: service.steps[0].id, stepIndex: 0, stepProgress: 0, totalProgress: 0 };
  let totalWeight = 0;
  for (const step of service.steps) totalWeight += step.weight;

  let cursor = 0;
  const lastIndex = service.steps.length - 1;
  for (let index = 0; index <= lastIndex; index += 1) {
    const step = service.steps[index];
    const span = step.weight / totalWeight;
    const isLast = index === lastIndex;
    if (totalProgress < cursor + span || isLast) {
      target.stepId = step.id;
      target.stepIndex = index;
      target.stepProgress = Math.min(1, Math.max(0, (totalProgress - cursor) / span));
      target.totalProgress = totalProgress;
      return target;
    }
    cursor += span;
  }
  return target;
}

/** Normalised start offsets of every step, used for the progress-bar tick marks. */
export function getStepBoundaries(service: SpaService): number[] {
  const totalWeight = service.steps.reduce((sum, step) => sum + step.weight, 0);
  let cursor = 0;
  return service.steps.map((step) => {
    const start = cursor;
    cursor += step.weight / totalWeight;
    return start;
  });
}
