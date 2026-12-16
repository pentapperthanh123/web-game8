// Shared character assembly: skeleton nodes + skinned body + extra meshes + clips -> GLB.
import * as THREE from 'three';
import { GltfBuilder } from './gltfBuilder.mjs';

const LABEL_PALETTE = [
  [0.9, 0.2, 0.2], [0.2, 0.7, 0.2], [0.2, 0.3, 0.9], [0.9, 0.8, 0.1], [0.8, 0.2, 0.8], [0.1, 0.8, 0.8],
  [1, 0.5, 0.1], [0.5, 0.3, 0.1], [0.6, 0.6, 0.6], [0.3, 0.9, 0.5], [0.9, 0.5, 0.7], [0.4, 0.2, 0.7],
];

export function labelColors(mesh) {
  const color = new Float32Array((mesh.pos.length / 3) * 3);
  const c = new THREE.Color();
  for (let v = 0; v < mesh.pos.length / 3; v++) {
    c.setHSL((mesh.label[v] * 0.618034) % 1, 0.75, mesh.label[v] % 2 ? 0.45 : 0.62);
    color.set([c.r, c.g, c.b], v * 3);
  }
  return color;
}

/**
 * parts: { skel, body: { mesh, material }, skinnedExtras: [{name, mesh, material}],
 *          attachments: [{ name, bone, position, quaternion?, mesh?, material?, children? }],
 *          clips: [{ name, tracks: [{bone, times, values(quats flat) | path, node}] }] }
 */
export function assembleCharacter(builder, rootName, parts) {
  const { skel } = parts;
  const rootNode = builder.node(rootName);
  const jointNodes = [];
  const nodeByBone = new Map();
  for (const b of skel.bones) {
    const parent = b.parent ? skel.byName.get(b.parent) : null;
    const t = parent ? b.head.map((v, k) => v - parent.head[k]) : b.head;
    const node = builder.node(b.name, { translation: t, parent: parent ? nodeByBone.get(parent.name) : rootNode });
    nodeByBone.set(b.name, node);
    jointNodes.push(node);
  }
  const skin = builder.skin(`${rootName}_skin`, jointNodes, skel.bones.map((b) => b.head), jointNodes[0]);
  const addSkinned = (name, mesh, material) => {
    const node = builder.node(name, { mesh: builder.mesh(name, mesh, material), parent: rootNode });
    node.setSkin(skin);
    return node;
  };
  addSkinned(parts.body.name ?? 'body', parts.body.mesh, parts.body.material);
  for (const extra of parts.skinnedExtras ?? []) addSkinned(extra.name, extra.mesh, extra.material);
  const attach = (spec, parentNode, parentWorldPos) => {
    const local = spec.position.map((v, k) => v - parentWorldPos[k]);
    const node = builder.node(spec.name, {
      translation: local,
      rotation: spec.quaternion,
      mesh: spec.mesh ? builder.mesh(spec.name, spec.mesh, spec.material) : undefined,
      parent: parentNode,
      extras: spec.extras,
    });
    for (const child of spec.children ?? []) attach(child, node, spec.position);
    return node;
  };
  for (const a of parts.attachments ?? []) attach(a, nodeByBone.get(a.bone), skel.byName.get(a.bone).head);
  for (const clip of parts.clips ?? []) {
    builder.animation(clip.name, clip.tracks.map((t) => ({ node: nodeByBone.get(t.bone), path: t.path ?? 'rotation', times: t.times, values: t.values })));
  }
  return { rootNode, nodeByBone };
}

/**
 * Author a clip from keyframes of local Euler rotations (radians).
 * keys: { boneName: [[t, [x,y,z]], ...] } ; loop: repeat first key at duration.
 */
export function clipFromEuler(name, duration, keys, { loop = true, rootTranslation } = {}) {
  const tracks = [];
  for (const [bone, frames] of Object.entries(keys)) {
    const list = loop ? [...frames, [duration, frames[0][1]]] : frames;
    const times = [];
    const values = [];
    for (const [t, e] of list) {
      times.push(t);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'XYZ'));
      values.push(q.x, q.y, q.z, q.w);
    }
    tracks.push({ bone, times, values });
  }
  if (rootTranslation) {
    const list = loop ? [...rootTranslation.frames, [duration, rootTranslation.frames[0][1]]] : rootTranslation.frames;
    tracks.push({ bone: rootTranslation.bone, path: 'translation', times: list.map((f) => f[0]), values: list.flatMap((f) => f[1]) });
  }
  return { name, duration, tracks };
}

export { GltfBuilder };
