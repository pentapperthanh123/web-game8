import * as THREE from 'three';

const MIN_EXTENT = 0.001;
const TARGET_CHIBI_HEIGHT_M = 1.15;

export interface NormalizationResult {
  wrapper: THREE.Group;
  minFootOffsetY: number;
}

function measureSkinnedOrMeshBox(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) return box;
  return new THREE.Box3(new THREE.Vector3(-0.2, 0, -0.2), new THREE.Vector3(0.2, TARGET_CHIBI_HEIGHT_M, 0.2));
}

function detectNeedsFlipY(root: THREE.Object3D): boolean {
  const faceAnchor = root.getObjectByName('Anchor_Face') ?? root.getObjectByName('face_expressions');
  if (!faceAnchor) return false;
  root.updateWorldMatrix(true, true);
  const faceWorld = faceAnchor.getWorldPosition(new THREE.Vector3());
  const rootWorld = root.getWorldPosition(new THREE.Vector3());
  return faceWorld.z - rootWorld.z < -0.01;
}

/**
 * Normalizes any loaded Chibi GLB inside a wrapper group:
 * 1) Anchors bottom of feet (Box3 min.y) at exact localY = 0 and horizontal center at (0, 0).
 * 2) Enforces unified +Z forward orientation when wrapper.rotation.y === 0.
 */
export function normalizeModelRoot(
  object: THREE.Object3D,
  mixer?: THREE.AnimationMixer,
  neutralClip?: THREE.AnimationClip | null
): NormalizationResult {
  let prevAction: THREE.AnimationAction | null = null;
  if (mixer && neutralClip) {
    prevAction = mixer.clipAction(neutralClip);
    prevAction.reset().play();
    mixer.update(0);
  }

  const innerPivot = new THREE.Group();
  innerPivot.name = 'model_normalized_pivot';
  innerPivot.add(object);

  if (detectNeedsFlipY(object)) {
    object.rotation.y += Math.PI;
  }

  const box = measureSkinnedOrMeshBox(object);
  const height = box.max.y - box.min.y;
  if (height > MIN_EXTENT) {
    const centerX = (box.min.x + box.max.x) * 0.5;
    const centerZ = (box.min.z + box.max.z) * 0.5;
    object.position.x -= centerX;
    object.position.z -= centerZ;
    object.position.y -= box.min.y;
  }

  innerPivot.updateWorldMatrix(true, true);
  const verified = measureSkinnedOrMeshBox(innerPivot);

  return {
    wrapper: innerPivot,
    minFootOffsetY: verified.min.y,
  };
}
