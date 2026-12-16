import * as THREE from 'three';

export interface SalonMetrics {
  isReady: boolean;
  spaMattressTopY: number;
  washMattressTopY: number;
  spaPillowPos: THREE.Vector3;
  washPillowPos: THREE.Vector3;
  waypoints: Map<string, { position: THREE.Vector3; rotationY: number }>;
  /** Glow strip under the manicure station's UV dome (pulsed by NailStation while curing). */
  uvLampMesh: THREE.Mesh | null;
}

const DEFAULT_SPA_MATTRESS_TOP_Y = 0.38;
const DEFAULT_WASH_MATTRESS_TOP_Y = 0.38;

const metrics: SalonMetrics = {
  isReady: false,
  spaMattressTopY: DEFAULT_SPA_MATTRESS_TOP_Y,
  washMattressTopY: DEFAULT_WASH_MATTRESS_TOP_Y,
  spaPillowPos: new THREE.Vector3(-2.2, 0.42, -3.28),
  washPillowPos: new THREE.Vector3(2.0, 0.56, -2.82),
  waypoints: new Map(),
  uvLampMesh: null,
};

const UV_LAMP_LIGHT_NAME = 'uv_lamp_light';

const listeners = new Set<() => void>();

function measureTopY(root: THREE.Object3D, objectName: string, fallbackY: number): number {
  const node = root.getObjectByName(objectName);
  if (!node) return fallbackY;
  const box = new THREE.Box3().setFromObject(node);
  if (box.isEmpty() || !Number.isFinite(box.max.y)) return fallbackY;
  return box.max.y;
}

function measureCenter(root: THREE.Object3D, objectName: string, fallback: THREE.Vector3): THREE.Vector3 {
  const node = root.getObjectByName(objectName);
  if (!node) return fallback.clone();
  const box = new THREE.Box3().setFromObject(node);
  if (box.isEmpty()) return fallback.clone();
  return box.getCenter(new THREE.Vector3());
}

/** Measures real Box3 mattress heights, neck pillows, and Waypoint empties when salon_interior.glb loads. */
export function measureSalonMetrics(root: THREE.Object3D): SalonMetrics {
  root.updateWorldMatrix(true, true);
  metrics.spaMattressTopY = measureTopY(root, 'spa_bed_cushion', DEFAULT_SPA_MATTRESS_TOP_Y);
  metrics.washMattressTopY = measureTopY(root, 'hair_wash_bed_cushion', DEFAULT_WASH_MATTRESS_TOP_Y);
  metrics.spaPillowPos = measureCenter(root, 'neck_pillow', metrics.spaPillowPos);
  metrics.washPillowPos = measureCenter(root, 'neck_pillow_wash', metrics.washPillowPos);

  const lamp = root.getObjectByName(UV_LAMP_LIGHT_NAME) as THREE.Mesh | undefined;
  metrics.uvLampMesh = lamp?.isMesh ? lamp : null;

  metrics.waypoints.clear();
  root.traverse((obj) => {
    if (!obj.name.startsWith('Waypoint_') && !obj.name.startsWith('Approach_') && !obj.name.startsWith('Anchor_')) return;
    const position = obj.getWorldPosition(new THREE.Vector3());
    const worldQuat = obj.getWorldQuaternion(new THREE.Quaternion());
    const euler = new THREE.Euler().setFromQuaternion(worldQuat, 'YXZ');
    metrics.waypoints.set(obj.name, { position, rotationY: euler.y });
  });

  metrics.isReady = true;
  listeners.forEach((cb) => cb());
  return metrics;
}

export function getSalonMetrics(): SalonMetrics {
  return metrics;
}

export function subscribeSalonMetrics(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
