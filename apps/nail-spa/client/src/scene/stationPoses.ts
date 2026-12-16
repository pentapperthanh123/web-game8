import * as THREE from 'three';
import { STATION_LAYOUT } from '@shared/constants/scene';
import { STATION_ORDER } from '@shared/constants/services';
import type { StationId } from '@shared/core/types';

export interface StationWorldPose {
  technicianSpot: THREE.Vector3;
  technicianFacingY: number;
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
}

function toWorld(stationId: StationId, local: [number, number, number]): THREE.Vector3 {
  const layout = STATION_LAYOUT[stationId];
  return new THREE.Vector3(...local)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), layout.rotationY)
    .add(new THREE.Vector3(...layout.position));
}

/** World-space poses derived once from the station-local layout (read every frame, never rebuilt). */
export const STATION_WORLD_POSES: Record<StationId, StationWorldPose> = Object.fromEntries(
  STATION_ORDER.map((stationId) => {
    const layout = STATION_LAYOUT[stationId];
    const pose: StationWorldPose = {
      technicianSpot: toWorld(stationId, layout.technicianLocal),
      technicianFacingY: layout.rotationY + layout.technicianFacingLocal,
      cameraPosition: layout.worldCameraPosition ? new THREE.Vector3(...layout.worldCameraPosition) : toWorld(stationId, layout.cameraLocal),
      cameraTarget: layout.worldCameraTarget ? new THREE.Vector3(...layout.worldCameraTarget) : toWorld(stationId, layout.targetLocal),
    };
    return [stationId, pose];
  })
) as Record<StationId, StationWorldPose>;
