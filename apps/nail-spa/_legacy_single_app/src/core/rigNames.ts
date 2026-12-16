import * as THREE from 'three';

/**
 * Finds a rig node by its authored (Blender) name. GLTFLoader sanitizes node names
 * ("Socket_Hand.R" -> "Socket_HandR"), so both spellings are tried.
 */
export function findRigNode(root: THREE.Object3D, authoredName: string): THREE.Object3D | null {
  return root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(authoredName)) ?? root.getObjectByName(authoredName) ?? null;
}

/** Posed skinned meshes leave their rest-pose bounds: never frustum-cull them. */
export function disableSkinnedCulling(root: THREE.Object3D): void {
  root.traverse((object) => {
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) object.frustumCulled = false;
  });
}

/** Turns real-time shadows on for every mesh under `root` (characters cast, furniture casts + receives). */
export function enableShadows(root: THREE.Object3D, isReceiving: boolean): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = isReceiving;
  });
}

/** Forces smooth shading and disables vertex colors on character materials to prevent blotchy artifacts / shadow acne. */
export function sanitizeChibiMaterials(root: THREE.Object3D): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      if (!material) return;
      material.vertexColors = false;
      if ('flatShading' in material) {
        (material as THREE.MeshStandardMaterial).flatShading = false;
      }
      material.needsUpdate = true;
    });
  });
}
