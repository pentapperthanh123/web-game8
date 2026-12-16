// Raw triangle-mesh helpers shared by the character builders.
import { readFileSync } from 'node:fs';

export function loadWorkGeometry(name) {
  const g = JSON.parse(readFileSync(new URL(`../work/${name}/geometry.json`, import.meta.url)));
  return {
    pos: Float32Array.from(g.pos),
    nor: Float32Array.from(g.nor),
    uv: Float32Array.from(g.uv),
    idx: Uint32Array.from(g.idx),
  };
}

export function readWorkTexture(name, key) {
  return readFileSync(new URL(`../work/${name}/${key}.jpg`, import.meta.url));
}

export function bbox(pos) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], pos[i + k]);
      max[k] = Math.max(max[k], pos[i + k]);
    }
  }
  return { min, max };
}

/** Feet on y=0, centred on x/z, uniformly scaled to `height` (origin at the heels). */
export function normalizeToHeight(mesh, height) {
  const { min, max } = bbox(mesh.pos);
  const scale = height / (max[1] - min[1]);
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  for (let i = 0; i < mesh.pos.length; i += 3) {
    mesh.pos[i] = (mesh.pos[i] - cx) * scale;
    mesh.pos[i + 1] = (mesh.pos[i + 1] - min[1]) * scale;
    mesh.pos[i + 2] = (mesh.pos[i + 2] - cz) * scale;
  }
  return scale;
}

/** Map each vertex to a shared id for vertices at the same position (UV seams split them). */
export function weldIds(pos) {
  const ids = new Int32Array(pos.length / 3);
  const map = new Map();
  for (let i = 0; i < ids.length; i++) {
    const k = `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;
    let id = map.get(k);
    if (id === undefined) {
      id = map.size;
      map.set(k, id);
    }
    ids[i] = id;
  }
  return { ids, count: map.size };
}

/** Adjacency over welded ids: Map-free CSR arrays with edge lengths. */
export function buildAdjacency(pos, idx, weld) {
  const sets = Array.from({ length: weld.count }, () => new Set());
  const rep = new Int32Array(weld.count).fill(-1);
  for (let v = 0; v < weld.ids.length; v++) if (rep[weld.ids[v]] < 0) rep[weld.ids[v]] = v;
  for (let t = 0; t < idx.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = weld.ids[idx[t + k]];
      const b = weld.ids[idx[t + ((k + 1) % 3)]];
      if (a !== b) {
        sets[a].add(b);
        sets[b].add(a);
      }
    }
  }
  const neighbors = sets.map((s) => [...s]);
  const lengths = neighbors.map((list, a) => list.map((b) => dist3(pos, rep[a], rep[b])));
  return { neighbors, lengths, rep };
}

export function dist3(pos, a, b) {
  const dx = pos[a * 3] - pos[b * 3];
  const dy = pos[a * 3 + 1] - pos[b * 3 + 1];
  const dz = pos[a * 3 + 2] - pos[b * 3 + 2];
  return Math.hypot(dx, dy, dz);
}

export function recomputeNormals(pos, idx, weld) {
  // Area-weighted, accumulated over welded positions so UV seams stay smooth.
  const acc = new Float32Array(weld.count * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const e1 = [pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]];
    const e2 = [pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) acc[weld.ids[v] * 3 + k] += n[k];
  }
  const nor = new Float32Array(pos.length);
  for (let v = 0; v < pos.length / 3; v++) {
    const w = weld.ids[v];
    const l = Math.hypot(acc[w * 3], acc[w * 3 + 1], acc[w * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) nor[v * 3 + k] = acc[w * 3 + k] / l;
  }
  return nor;
}

/** Keep only triangles passing `keep(t)`; drops unreferenced vertices. Returns old->new vertex map. */
export function filterTriangles(mesh, keep, extraPerVertex = []) {
  const n = mesh.pos.length / 3;
  const remap = new Int32Array(n).fill(-1);
  const idx = [];
  let next = 0;
  for (let t = 0; t < mesh.idx.length; t += 3) {
    if (!keep(t / 3)) continue;
    for (let k = 0; k < 3; k++) {
      const v = mesh.idx[t + k];
      if (remap[v] < 0) remap[v] = next++;
      idx.push(remap[v]);
    }
  }
  const pick = (arr, size) => {
    const out = new arr.constructor(next * size);
    for (let v = 0; v < n; v++) if (remap[v] >= 0) for (let k = 0; k < size; k++) out[remap[v] * size + k] = arr[v * size + k];
    return out;
  };
  mesh.pos = pick(mesh.pos, 3);
  mesh.nor = pick(mesh.nor, 3);
  mesh.uv = pick(mesh.uv, 2);
  for (const [key, size] of extraPerVertex) mesh[key] = pick(mesh[key], size);
  mesh.idx = Uint32Array.from(idx);
  return remap;
}
