// three.js geometry -> raw arrays (optionally rigidly skinned) for the glTF builder.
import * as THREE from 'three';

export function geometryArrays(geometry, matrix = null) {
  const g = geometry.index ? geometry : geometry.toNonIndexed();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: count }, (_, i) => i);
  return {
    pos: Float32Array.from(g.attributes.position.array),
    nor: Float32Array.from(g.attributes.normal.array),
    uv: g.attributes.uv ? Float32Array.from(g.attributes.uv.array) : new Float32Array(count * 2),
    idx,
  };
}

/** Give every vertex a single joint with weight 1 (rigid attachment inside a skinned mesh). */
export function rigidSkin(arrays, jointIndex) {
  const n = arrays.pos.length / 3;
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    joints[v * 4] = jointIndex;
    weights[v * 4] = 1;
  }
  return { ...arrays, joints, weights };
}

export function composeMatrix(position, euler = [0, 0, 0], scale = [1, 1, 1]) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)),
    new THREE.Vector3(...scale),
  );
}

export function countTriangles(arrays) {
  return arrays.idx.length / 3;
}
