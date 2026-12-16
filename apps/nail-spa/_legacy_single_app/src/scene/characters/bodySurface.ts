import * as THREE from 'three';

const DEFAULT_RAY_LENGTH = 0.4;
const raycaster = new THREE.Raycaster();

/**
 * Casts from `point + outward * rayLength` back along -outward onto the posed body and returns
 * the first hit (body space); the point itself when nothing is hit. Works whatever the body's
 * parent transform is. Meant for one-off placement, not per-frame use.
 */
export function dropOntoBody(point: THREE.Vector3, body: THREE.Object3D | null, outward: THREE.Vector3, rayLength: number = DEFAULT_RAY_LENGTH): THREE.Vector3 {
  if (!body) return point.clone();
  body.updateWorldMatrix(true, true);
  const origin = body.localToWorld(point.clone().addScaledVector(outward, rayLength));
  const direction = outward.clone().negate().transformDirection(body.matrixWorld);
  raycaster.set(origin, direction);
  raycaster.far = rayLength * 2;
  const hit = raycaster.intersectObject(body, true)[0];
  return hit ? body.worldToLocal(hit.point.clone()) : point.clone();
}
