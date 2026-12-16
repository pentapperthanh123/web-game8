import * as THREE from 'three';
import type { ServiceStepId, StationId } from '@shared/core/types';

export interface LiveServiceTargetState {
  isActive: boolean;
  station: StationId | null;
  stepId: ServiceStepId;
  stepProgress: number;
  primaryTargetWorld: THREE.Vector3;
  secondaryTargetWorld: THREE.Vector3;
  targetNormalWorld: THREE.Vector3;
  updatedAtMs: number;
}

/**
 * Live world-space anchor coordinates written every frame by the active station
 * (reading Anchor_Nail_1..5, Anchor_HeadTop/temples, or Anchor_Face/cheeks)
 * and consumed by ServiceActionSolver on the technician.
 */
export const liveServiceTargets: LiveServiceTargetState = {
  isActive: false,
  station: null,
  stepId: 'nailPrep',
  stepProgress: 0,
  primaryTargetWorld: new THREE.Vector3(),
  secondaryTargetWorld: new THREE.Vector3(),
  targetNormalWorld: new THREE.Vector3(0, 1, 0),
  updatedAtMs: 0,
};

export function publishLiveServiceTarget(
  station: StationId,
  stepId: ServiceStepId,
  stepProgress: number,
  primaryWorld: THREE.Vector3,
  normalWorld: THREE.Vector3,
  secondaryWorld?: THREE.Vector3
): void {
  liveServiceTargets.isActive = true;
  liveServiceTargets.station = station;
  liveServiceTargets.stepId = stepId;
  liveServiceTargets.stepProgress = stepProgress;
  liveServiceTargets.primaryTargetWorld.copy(primaryWorld);
  liveServiceTargets.targetNormalWorld.copy(normalWorld).normalize();
  if (secondaryWorld) {
    liveServiceTargets.secondaryTargetWorld.copy(secondaryWorld);
  } else {
    liveServiceTargets.secondaryTargetWorld.copy(primaryWorld);
  }
  liveServiceTargets.updatedAtMs = performance.now();
}

export function clearLiveServiceTarget(station: StationId): void {
  if (liveServiceTargets.station !== station) return;
  liveServiceTargets.isActive = false;
  liveServiceTargets.station = null;
}
