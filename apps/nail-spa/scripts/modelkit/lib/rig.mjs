// Procedural rigging: bone segments, geodesic region labels, blended skin weights, FK + skinning.
import * as THREE from 'three';
import { weldIds, buildAdjacency } from './mesh.mjs';

/**
 * Bone spec: { name, parent, head:[x,y,z], tail?:[x,y,z], deform?:bool, seed?:number, blend?:number }
 * tail defaults to the first child's head. Rest rotations are identity (bone frames are model-aligned).
 */
export function buildSkeleton(specs) {
  const byName = new Map(specs.map((s, i) => [s.name, { ...s, index: i, children: [] }]));
  for (const b of byName.values()) if (b.parent) byName.get(b.parent).children.push(b.name);
  for (const b of byName.values()) {
    if (!b.tail) {
      const first = b.children.find((c) => byName.get(c).deform !== false);
      b.tail = first ? byName.get(first).head : [b.head[0], b.head[1] + 0.05, b.head[2]];
    }
    b.deform = b.deform !== false;
  }
  const bones = [...byName.values()];
  return { bones, byName };
}

export function hierarchyDistance(skel, a, b) {
  const chain = (n) => {
    const out = [];
    for (let cur = n; cur; cur = skel.byName.get(cur).parent) out.push(cur);
    return out;
  };
  const ca = chain(a);
  const cb = chain(b);
  for (let i = 0; i < ca.length; i++) {
    const j = cb.indexOf(ca[i]);
    if (j >= 0) return i + j;
  }
  return 99;
}

function segmentDistance(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1e-9;
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}

class MinHeap {
  constructor() { this.items = []; }
  push(d, v) {
    const a = this.items;
    a.push([d, v]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() { return this.items.length; }
}

/** Multi-source Dijkstra over a CSR-like graph. sources: Map(node -> label). Returns {dist, label}. */
function dijkstra(graph, count, sources, allow = null) {
  const dist = new Float64Array(count).fill(Infinity);
  const label = new Int32Array(count).fill(-1);
  const heap = new MinHeap();
  for (const [v, l] of sources) {
    dist[v] = 0;
    label[v] = l;
    heap.push(0, v);
  }
  while (heap.size) {
    const [d, v] = heap.pop();
    if (d > dist[v]) continue;
    const nb = graph.neighbors[v];
    const len = graph.lengths[v];
    for (let k = 0; k < nb.length; k++) {
      const nd = d + len[k];
      if (nd < dist[nb[k]] && (!allow || allow(label[v], nb[k]))) {
        dist[nb[k]] = nd;
        label[nb[k]] = label[v];
        heap.push(nd, nb[k]);
      }
    }
  }
  return { dist, label };
}

/**
 * Label every vertex with its geodesically nearest bone, split triangles that bridge bones far apart
 * in the hierarchy (e.g. a hand fused to a hip), then blend weights to hierarchy neighbours.
 * Mutates mesh (may add vertices). Adds mesh.joints (Uint16 x4), mesh.weights (Float32 x4), mesh.label.
 */
export function skinMesh(mesh, skel, opts = {}) {
  const maxHierarchyGap = opts.maxHierarchyGap ?? 3;
  const deformBones = skel.bones.filter((b) => b.deform);
  mesh.label = labelVertices(mesh, skel, deformBones, maxHierarchyGap, opts);
  if (opts.normalCheck) relabelByNormal(mesh, skel, opts.normalCheck);
  if (opts.darkCheck) relabelDark(mesh, skel, opts.darkCheck, opts.uvLuminance);
  if (opts.contactClearance) removeContactRemnants(mesh, skel, opts.contactClearance);
  if (opts.editLabeled) opts.editLabeled(mesh, skel);
  if (opts.bridgeMode === 'delete') deleteBridges(mesh, skel, maxHierarchyGap);
  else splitBridges(mesh, skel, mesh.label, maxHierarchyGap);
  removeSmallIslands(mesh, opts.minIslandTris ?? 30);
  if (opts.fillHoles !== false) fillHoles(mesh, opts.maxHoleLoop ?? 160, opts.uvLuminance);
  const n = mesh.pos.length / 3;
  const label = mesh.label;
  // Graph over welded positions, but split copies keep their own ids (welded per label).
  const weld = weldIdsByLabel(mesh.pos, label);
  const graph = buildAdjacency(mesh.pos, mesh.idx, weld);
  const weldLabel = new Int32Array(weld.count);
  for (let v = 0; v < n; v++) weldLabel[weld.ids[v]] = label[v];
  // Geodesic distance from every weld node to each bone region.
  const distTo = new Map();
  for (const bone of deformBones) {
    const sources = new Map();
    for (let w = 0; w < weld.count; w++) if (weldLabel[w] === bone.index) sources.set(w, 0);
    if (sources.size) distTo.set(bone.index, dijkstra(graph, weld.count, sources).dist);
  }
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const own = skel.bones[label[v]];
    const raw = new Map([[own.index, 1]]);
    const neighbours = [own.parent, ...own.children].filter(Boolean).map((nm) => skel.byName.get(nm)).filter((b) => b.deform);
    let maxN = 0;
    for (const nb of neighbours) {
      const d = distTo.get(nb.index)?.[weld.ids[v]] ?? Infinity;
      // The child's blend radius governs its joint (elbow uses the forearm's radius).
      const radius = (nb.parent === own.name ? nb.blend : own.blend) ?? 0.03;
      if (d < radius) {
        const f = 0.5 * (1 - d / radius);
        raw.set(nb.index, f);
        maxN = Math.max(maxN, f);
      }
    }
    raw.set(own.index, 1 - maxN);
    const top = [...raw].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0);
    top.forEach(([j, w], k) => {
      joints[v * 4 + k] = j;
      weights[v * 4 + k] = w / sum;
    });
  }
  mesh.joints = joints;
  mesh.weights = weights;
}

function labelVertices(mesh, skel, deformBones, maxGap, opts = {}) {
  const weld = weldIds(mesh.pos);
  const graph = buildAdjacency(mesh.pos, mesh.idx, weld);
  const count = weld.count;
  const closest = new Int32Array(count);
  const closestDist = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    const r = graph.rep[w];
    const p = [mesh.pos[r * 3], mesh.pos[r * 3 + 1], mesh.pos[r * 3 + 2]];
    let best = -1;
    let bestD = Infinity;
    for (const b of deformBones) {
      const d = segmentDistance(p, b.head, b.tail) / (b.radiusScale ?? 1);
      if (d < bestD) {
        bestD = d;
        best = b.index;
      }
    }
    closest[w] = best;
    closestDist[w] = bestD;
  }
  if (opts.torsoContact) applyTorsoProfile(mesh, skel, graph, closest, closestDist, opts.torsoContact);
  // Seeds: vertices Euclidean-closest to a bone within its seed radius (real metres), optionally
  // limited to a height band so e.g. the head never seeds the collar.
  const sources = new Map();
  for (const b of deformBones) {
    const cap = (b.seed ?? 0.04) / (b.radiusScale ?? 1);
    for (let w = 0; w < count; w++) {
      if (closest[w] !== b.index || closestDist[w] > cap) continue;
      const y = mesh.pos[graph.rep[w] * 3 + 1];
      if (b.seedMinY !== undefined && y < b.seedMinY) continue;
      if (b.seedMaxY !== undefined && y > b.seedMaxY) continue;
      sources.set(w, b.index);
    }
  }
  mesh.seedCount = sources.size;
  // A region may not claim a vertex whose closest bone is far away in the hierarchy: a hand
  // resting on a hip must not drag hip skin along when it moves.
  const gap = new Map();
  const gapOf = (a, b) => {
    const key = a * 1000 + b;
    if (!gap.has(key)) gap.set(key, hierarchyDistance(skel, skel.bones[a].name, skel.bones[b].name));
    return gap.get(key);
  };
  const claimGap = opts.claimGap ?? maxGap;
  const { label } = dijkstra(graph, count, sources, (l, w) => gapOf(l, closest[w]) <= claimGap);
  // Unreached islands fall back to the Euclidean-closest bone.
  for (let w = 0; w < count; w++) if (label[w] < 0) label[w] = closest[w];
  const out = new Int32Array(mesh.pos.length / 3);
  for (let v = 0; v < out.length; v++) out[v] = label[weld.ids[v]];
  return out;
}

function splitBridges(mesh, skel, labelOfVertex, maxGap) {
  const depth = (b) => {
    let d = 0;
    for (let cur = b.parent; cur; cur = skel.byName.get(cur).parent) d++;
    return d;
  };
  const pos = [...mesh.pos];
  const nor = [...mesh.nor];
  const uv = [...mesh.uv];
  const label = [...labelOfVertex];
  const copies = new Map();
  let split = 0;
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const vs = [mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]];
    const ls = vs.map((v) => label[v]);
    const names = ls.map((l) => skel.bones[l].name);
    let bad = false;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (hierarchyDistance(skel, names[i], names[j]) > maxGap) bad = true;
    if (!bad) continue;
    // The bone closest to the root owns the bridging triangle (the body keeps its surface).
    const owner = ls.reduce((best, l) => (depth(skel.bones[l]) < depth(skel.bones[best]) ? l : best), ls[0]);
    for (let k = 0; k < 3; k++) {
      if (ls[k] === owner || hierarchyDistance(skel, names[k], skel.bones[owner].name) <= maxGap) continue;
      const key = `${vs[k]}_${owner}`;
      let copy = copies.get(key);
      if (copy === undefined) {
        copy = pos.length / 3;
        pos.push(mesh.pos[vs[k] * 3], mesh.pos[vs[k] * 3 + 1], mesh.pos[vs[k] * 3 + 2]);
        nor.push(mesh.nor[vs[k] * 3], mesh.nor[vs[k] * 3 + 1], mesh.nor[vs[k] * 3 + 2]);
        uv.push(mesh.uv[vs[k] * 2], mesh.uv[vs[k] * 2 + 1]);
        label.push(owner);
        copies.set(key, copy);
      }
      mesh.idx[t + k] = copy;
      split++;
    }
  }
  mesh.pos = Float32Array.from(pos);
  mesh.nor = Float32Array.from(nor);
  mesh.uv = Float32Array.from(uv);
  mesh.label = Int32Array.from(label);
  mesh.splitCount = split;
}

/** Weld by position *and* label so split copies stay disconnected from the other side. */
function weldIdsByLabel(pos, label) {
  const ids = new Int32Array(pos.length / 3);
  const map = new Map();
  for (let i = 0; i < ids.length; i++) {
    const k = `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}|${label[i]}`;
    let id = map.get(k);
    if (id === undefined) {
      id = map.size;
      map.set(k, id);
    }
    ids[i] = id;
  }
  return { ids, count: map.size };
}

// ---------- FK / skinning ----------

export function eulerQuat([x, y, z], order = 'XYZ') {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));
}

/** pose: Map/obj boneName -> THREE.Quaternion (local). Returns world matrices per bone index. */
export function computeWorldMatrices(skel, pose = {}, rootOffset = null) {
  const world = new Array(skel.bones.length);
  const done = new Set();
  const visit = (b) => {
    if (done.has(b.index)) return;
    const local = new THREE.Matrix4();
    const parent = b.parent ? skel.byName.get(b.parent) : null;
    const offset = parent ? new THREE.Vector3(b.head[0] - parent.head[0], b.head[1] - parent.head[1], b.head[2] - parent.head[2]) : new THREE.Vector3(...b.head);
    if (!parent && rootOffset) offset.add(rootOffset);
    const q = pose[b.name] ?? new THREE.Quaternion();
    local.compose(offset, q, new THREE.Vector3(1, 1, 1));
    if (parent) {
      visit(parent);
      world[b.index] = new THREE.Matrix4().multiplyMatrices(world[parent.index], local);
    } else world[b.index] = local;
    done.add(b.index);
  };
  skel.bones.forEach(visit);
  return world;
}

/** Linear-blend skin positions/normals of `mesh` under world matrices; returns new arrays. */
export function skinPositions(mesh, skel, world) {
  const skinMats = skel.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(world[i], new THREE.Matrix4().makeTranslation(-b.head[0], -b.head[1], -b.head[2])));
  const n = mesh.pos.length / 3;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const acc = new THREE.Vector3();
  const nacc = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (let v = 0; v < n; v++) {
    acc.set(0, 0, 0);
    nacc.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = mesh.weights[v * 4 + k];
      if (!w) continue;
      const m = skinMats[mesh.joints[v * 4 + k]];
      p.fromArray(mesh.pos, v * 3).applyMatrix4(m);
      acc.addScaledVector(p, w);
      q.fromArray(mesh.nor, v * 3).applyMatrix3(nm.setFromMatrix4(m));
      nacc.addScaledVector(q, w);
    }
    acc.toArray(pos, v * 3);
    nacc.normalize().toArray(nor, v * 3);
  }
  return { pos, nor };
}

/** Bake a pose into the rest shape: deform the mesh and move bone heads to their posed positions. */
export function bakePoseAsRest(mesh, skel, pose) {
  const world = computeWorldMatrices(skel, pose);
  const { pos, nor } = skinPositions(mesh, skel, world);
  mesh.pos = pos;
  mesh.nor = nor;
  const moveTail = new Map();
  for (const b of skel.bones) {
    const head = new THREE.Vector3().setFromMatrixPosition(world[b.index]);
    // tail moves rigidly with the bone
    const tailLocal = new THREE.Vector3(b.tail[0] - b.head[0], b.tail[1] - b.head[1], b.tail[2] - b.head[2]);
    const tail = tailLocal.applyMatrix4(new THREE.Matrix4().extractRotation(world[b.index])).add(head);
    moveTail.set(b.name, { head: head.toArray(), tail: tail.toArray() });
  }
  for (const b of skel.bones) Object.assign(b, moveTail.get(b.name));
  return world;
}

/**
 * Hands resting on hips are fused to the hip surface, so Euclidean "closest bone" is ambiguous there.
 * Build a star-shaped torso profile r(theta) per height slice from clean torso vertices (slices hidden
 * by a hand are interpolated from the slices above/below); contact-bone vertices lying on or inside
 * that profile are reassigned to the nearest torso bone.
 * cfg: { torsoBones, contactBones, axisZ, yMin, yMax, margin, slice?, sectors? }
 */
function applyTorsoProfile(mesh, skel, graph, closest, closestDist, cfg) {
  const slice = cfg.slice ?? 0.02;
  const sectors = cfg.sectors ?? 24;
  const torso = cfg.torsoBones.map((n) => skel.byName.get(n));
  const contact = new Set(cfg.contactBones.map((n) => skel.byName.get(n).index));
  const torsoSet = new Set(torso.map((b) => b.index));
  const contactBones = cfg.contactBones.map((n) => skel.byName.get(n));
  const binCount = Math.ceil((cfg.yMax - cfg.yMin) / slice) + 1;
  const profile = Array.from({ length: binCount }, () => new Float64Array(sectors).fill(NaN));
  const polar = (p) => {
    const dz = p[2] - cfg.axisZ;
    const theta = Math.atan2(p[0], dz);
    const sector = Math.floor(((theta + Math.PI) / (2 * Math.PI)) * sectors) % sectors;
    return { r: Math.hypot(p[0], dz), sector, bin: Math.round((p[1] - cfg.yMin) / slice) };
  };
  const posOf = (w) => {
    const r = graph.rep[w];
    return [mesh.pos[r * 3], mesh.pos[r * 3 + 1], mesh.pos[r * 3 + 2]];
  };
  for (let w = 0; w < closest.length; w++) {
    if (!torsoSet.has(closest[w])) continue;
    const p = posOf(w);
    if (p[1] < cfg.yMin || p[1] > cfg.yMax) continue;
    if (contactBones.some((b) => segmentDistance(p, b.head, b.tail) < (cfg.clearance ?? 0.05))) continue;
    const { r, sector, bin } = polar(p);
    const cur = profile[bin][sector];
    if (Number.isNaN(cur) || r > cur) profile[bin][sector] = r;
  }
  for (let s = 0; s < sectors; s++) {
    for (let b = 0; b < binCount; b++) {
      if (!Number.isNaN(profile[b][s])) continue;
      let lo = b - 1;
      let hi = b + 1;
      while (lo >= 0 && Number.isNaN(profile[lo][s])) lo--;
      while (hi < binCount && Number.isNaN(profile[hi][s])) hi++;
      const vlo = lo >= 0 ? profile[lo][s] : NaN;
      const vhi = hi < binCount ? profile[hi][s] : NaN;
      if (Number.isNaN(vlo)) profile[b][s] = vhi;
      else if (Number.isNaN(vhi)) profile[b][s] = vlo;
      else profile[b][s] = vlo + ((vhi - vlo) * (b - lo)) / (hi - lo);
    }
  }
  let moved = 0;
  for (let w = 0; w < closest.length; w++) {
    if (!contact.has(closest[w])) continue;
    const p = posOf(w);
    if (p[1] < cfg.yMin || p[1] > cfg.yMax) continue;
    const { r, sector, bin } = polar(p);
    const limit = profile[bin]?.[sector];
    if (Number.isNaN(limit) || limit === undefined || r > limit + cfg.margin) continue;
    let best = torso[0];
    let bestD = Infinity;
    for (const b of torso) {
      const d = segmentDistance(p, b.head, b.tail);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    closest[w] = best.index;
    closestDist[w] = bestD / (best.radiusScale ?? 1);
    moved++;
  }
  mesh.torsoProfileMoved = moved;
  mesh.torsoProfile = { profile, polar, cfg, torsoSet, contactBones };
}

/** Close boundary loops (cuts left by splitBridges) with centroid fans. */
function fillHoles(mesh, maxLoop, uvLuminance = null) {
  const n = mesh.pos.length / 3;
  const weld = weldIdsByLabel(mesh.pos, mesh.label);
  const edgeKey = (a, b) => `${a}_${b}`;
  const directed = new Map();
  for (let t = 0; t < mesh.idx.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = mesh.idx[t + k];
      const b = mesh.idx[t + ((k + 1) % 3)];
      directed.set(edgeKey(weld.ids[a], weld.ids[b]), [a, b]);
    }
  }
  // Boundary edges: directed edge whose reverse does not exist.
  const next = new Map();
  for (const [key, [a, b]] of directed) {
    const [wa, wb] = key.split('_');
    if (directed.has(edgeKey(wb, wa))) continue;
    next.set(Number(wb), { from: a, to: b, wa: Number(wa) });
  }
  // Walk loops backwards: hole triangles use reversed boundary edges.
  const byStart = new Map();
  for (const [wb, e] of next) byStart.set(e.wa, { ...e, wb });
  const visited = new Set();
  const pos = [...mesh.pos];
  const nor = [...mesh.nor];
  const uv = [...mesh.uv];
  const label = [...mesh.label];
  const idx = [...mesh.idx];
  let filled = 0;
  for (const start of byStart.keys()) {
    if (visited.has(start)) continue;
    const loop = [];
    let cur = start;
    while (!visited.has(cur) && byStart.has(cur) && loop.length <= maxLoop) {
      visited.add(cur);
      const e = byStart.get(cur);
      loop.push(e);
      cur = e.wb;
    }
    if (cur !== start || loop.length < 3 || loop.length > maxLoop) continue;
    const c = [0, 0, 0];
    for (const e of loop) for (let k = 0; k < 3; k++) c[k] += mesh.pos[e.from * 3 + k] / loop.length;
    const counts = new Map();
    for (const e of loop) counts.set(mesh.label[e.from], (counts.get(mesh.label[e.from]) ?? 0) + 1);
    const major = [...counts].sort((x, y) => y[1] - x[1])[0][0];
    const nearest = loop.reduce((best, e) => (Math.hypot(...[0, 1, 2].map((k) => mesh.pos[e.from * 3 + k] - c[k])) < best.d ? { d: Math.hypot(...[0, 1, 2].map((k) => mesh.pos[e.from * 3 + k] - c[k])), v: e.from } : best), { d: Infinity, v: loop[0].from });
    // Each fan triangle gets its own centroid copy carrying its boundary vertex's UV, so the cap
    // never interpolates across distant UV islands.
    const ci = pos.length / 3;
    pos.push(...c);
    // Normal from the loop polygon (Newell), pointing like the hole's reversed winding.
    const nn = [0, 0, 0];
    for (const e of loop) {
      const p = [0, 1, 2].map((k) => mesh.pos[e.to * 3 + k]);
      const q = [0, 1, 2].map((k) => mesh.pos[e.from * 3 + k]);
      nn[0] += (p[1] - q[1]) * (p[2] + q[2]);
      nn[1] += (p[2] - q[2]) * (p[0] + q[0]);
      nn[2] += (p[0] - q[0]) * (p[1] + q[1]);
    }
    const len = Math.hypot(...nn) || 1;
    nor.push(nn[0] / len, nn[1] / len, nn[2] / len);
    uv.push(mesh.uv[nearest.v * 2], mesh.uv[nearest.v * 2 + 1]);
    label.push(major);
    // Caps take one UV: the brightest boundary texel (skin/shirt) rather than a dark texel of the
    // surface the limb was fused to.
    const capUv = uvLuminance
      ? loop.reduce((best, e) => {
        const lum = uvLuminance(mesh.uv[e.from * 2], mesh.uv[e.from * 2 + 1]);
        return lum > best.lum ? { lum, u: mesh.uv[e.from * 2], v: mesh.uv[e.from * 2 + 1] } : best;
      }, { lum: -1, u: 0, v: 0 })
      : null;
    for (const e of loop) {
      const copy = pos.length / 3;
      pos.push(...c);
      nor.push(nn[0] / len, nn[1] / len, nn[2] / len);
      if (capUv) uv.push(capUv.u, capUv.v);
      else uv.push(mesh.uv[e.from * 2], mesh.uv[e.from * 2 + 1]);
      label.push(major);
      idx.push(e.to, e.from, copy);
    }
    filled++;
  }
  mesh.pos = Float32Array.from(pos);
  mesh.nor = Float32Array.from(nor);
  mesh.uv = Float32Array.from(uv);
  mesh.label = Int32Array.from(label);
  mesh.idx = Uint32Array.from(idx);
  mesh.holesFilled = filled;
  mesh.addedVerts = mesh.pos.length / 3 - n;
}

/**
 * Replace a damaged limb with a mirrored copy of its healthy counterpart.
 * pairs: [['Forearm.L','Forearm.R'], ['Hand.L','Hand.R'], ...] (source -> target, chain order),
 * extraBones: target bones (e.g. sockets) moved along with the copy. Mutates mesh (+label) and skel.
 */
export function mirrorLimb(mesh, skel, pairs, { extraBones = [] } = {}) {
  const src = new Map(pairs.map(([a, b]) => [skel.byName.get(a).index, skel.byName.get(b).index]));
  const dst = new Set(src.values());
  const anchorFrom = skel.byName.get(pairs[0][0]);
  const anchorTo = skel.byName.get(pairs[0][1]);
  const offset = [anchorTo.head[0] + anchorFrom.head[0], anchorTo.head[1] - anchorFrom.head[1], anchorTo.head[2] - anchorFrom.head[2]];
  const mirrorPoint = (p) => [-p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]];
  const sideSwap = (name) => (name.endsWith('.L') ? name.replace('.L', '.R') : name.replace('.R', '.L'));
  const pos = [...mesh.pos];
  const nor = [...mesh.nor];
  const uv = [...mesh.uv];
  const label = [...mesh.label];
  const keepIdx = [];
  const copyIdx = [];
  const copyOf = new Map();
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const vs = [mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]];
    const ls = vs.map((v) => mesh.label[v]);
    if (!ls.some((l) => dst.has(l))) keepIdx.push(...vs);
    if (ls.filter((l) => src.has(l)).length < 2) continue;
    const mapped = vs.map((v) => {
      if (!copyOf.has(v)) {
        copyOf.set(v, pos.length / 3);
        pos.push(...mirrorPoint([mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]]));
        nor.push(-mesh.nor[v * 3], mesh.nor[v * 3 + 1], mesh.nor[v * 3 + 2]);
        uv.push(mesh.uv[v * 2], mesh.uv[v * 2 + 1]);
        const l = mesh.label[v];
        label.push(src.get(l) ?? skel.byName.get(sideSwap(skel.bones[l].name))?.index ?? l);
      }
      return copyOf.get(v);
    });
    // Mirroring flips handedness: swap winding.
    copyIdx.push(mapped[0], mapped[2], mapped[1]);
  }
  mesh.pos = Float32Array.from(pos);
  mesh.nor = Float32Array.from(nor);
  mesh.uv = Float32Array.from(uv);
  mesh.label = Int32Array.from(label);
  mesh.idx = Uint32Array.from([...keepIdx, ...copyIdx]);
  for (const [a, b] of [...pairs, ...extraBones]) {
    const from = skel.byName.get(a);
    const to = skel.byName.get(b);
    to.head = mirrorPoint(from.head);
    to.tail = mirrorPoint(from.tail);
  }
  mesh.mirroredTriangles = copyIdx.length / 3;
}

/** Drop triangles spanning bones far apart in the hierarchy; fillHoles then caps both sides. */
function deleteBridges(mesh, skel, maxGap) {
  const label = mesh.label;
  let removed = 0;
  const keep = [];
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const names = [0, 1, 2].map((k) => skel.bones[label[mesh.idx[t + k]]].name);
    let bad = false;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (hierarchyDistance(skel, names[i], names[j]) > maxGap) bad = true;
    if (bad) removed++;
    else keep.push(mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]);
  }
  mesh.idx = Uint32Array.from(keep);
  mesh.splitCount = removed;
}

/** Delete torso-labelled triangles left sticking out of the torso profile near the arms (scan remnants). */
function removeRemnants(mesh, margin) {
  const { profile, polar, cfg, torsoSet, contactBones } = mesh.torsoProfile;
  const outside = new Uint8Array(mesh.pos.length / 3);
  for (let v = 0; v < outside.length; v++) {
    if (!torsoSet.has(mesh.label[v])) continue;
    const p = [mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]];
    if (p[1] < cfg.yMin || p[1] > cfg.yMax) continue;
    if (!contactBones.some((b) => segmentDistance(p, b.head, b.tail) < (cfg.clearance ?? 0.05))) continue;
    const { r, sector, bin } = polar(p);
    const limit = profile[bin]?.[sector];
    if (limit !== undefined && !Number.isNaN(limit) && r > limit + margin) outside[v] = 1;
  }
  const keep = [];
  let removed = 0;
  for (let t = 0; t < mesh.idx.length; t += 3) {
    if (outside[mesh.idx[t]] || outside[mesh.idx[t + 1]] || outside[mesh.idx[t + 2]]) removed++;
    else keep.push(mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]);
  }
  mesh.idx = Uint32Array.from(keep);
  mesh.remnantsRemoved = removed;
}

/**
 * Scans of hands-on-hips poses fuse the forearm/hand into the waist. Torso-labelled triangles hugging
 * those bones inside a height band are scan remnants: delete them (garments cover the band and
 * fillHoles caps what remains). cfg: { torsoBones, contactBones, clearance, yMin, yMax }
 */
function removeContactRemnants(mesh, skel, cfg) {
  const torso = new Set(cfg.torsoBones.map((n) => skel.byName.get(n).index));
  const bones = cfg.contactBones.map((n) => skel.byName.get(n));
  const bad = new Uint8Array(mesh.pos.length / 3);
  for (let v = 0; v < bad.length; v++) {
    if (!torso.has(mesh.label[v])) continue;
    const p = [mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]];
    if (p[1] < cfg.yMin || p[1] > cfg.yMax) continue;
    if (bones.some((b) => segmentDistance(p, b.head, b.tail) < cfg.clearance)) bad[v] = 1;
  }
  const keep = [];
  let removed = 0;
  for (let t = 0; t < mesh.idx.length; t += 3) {
    if (bad[mesh.idx[t]] || bad[mesh.idx[t + 1]] || bad[mesh.idx[t + 2]]) removed++;
    else keep.push(mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]);
  }
  mesh.idx = Uint32Array.from(keep);
  mesh.remnantsRemoved = removed;
}

/**
 * A real limb surface faces away from its bone axis. Torso skin lying under a limb that was fused to
 * it faces the other way (towards the limb axis): hand those vertices back to the nearest torso bone.
 * cfg: { limbBones, torsoBones, threshold }
 */
function relabelByNormal(mesh, skel, cfg) {
  const limbs = new Set(cfg.limbBones.map((n) => skel.byName.get(n).index));
  const torso = cfg.torsoBones.map((n) => skel.byName.get(n));
  let moved = 0;
  for (let v = 0; v < mesh.pos.length / 3; v++) {
    if (!limbs.has(mesh.label[v])) continue;
    const b = skel.bones[mesh.label[v]];
    const p = [mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]];
    const ab = b.tail.map((x, k) => x - b.head[k]);
    const len2 = ab.reduce((s2, x) => s2 + x * x, 0) || 1e-9;
    const t = Math.max(0, Math.min(1, ab.reduce((s2, x, k) => s2 + x * (p[k] - b.head[k]), 0) / len2));
    const d = p.map((x, k) => x - (b.head[k] + ab[k] * t));
    const dl = Math.hypot(...d) || 1;
    const dot = (d[0] * mesh.nor[v * 3] + d[1] * mesh.nor[v * 3 + 1] + d[2] * mesh.nor[v * 3 + 2]) / dl;
    if (dot >= cfg.threshold) continue;
    let best = torso[0];
    let bestD = Infinity;
    for (const tb of torso) {
      const dd = segmentDistance(p, tb.head, tb.tail);
      if (dd < bestD) {
        bestD = dd;
        best = tb;
      }
    }
    mesh.label[v] = best.index;
    moved++;
  }
  mesh.normalRelabelled = moved;
}

/** Drop connected pieces (by welded position) smaller than `minTris` triangles. */
function removeSmallIslands(mesh, minTris) {
  const weld = weldIds(mesh.pos);
  const parent = Int32Array.from({ length: weld.count }, (_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const a = find(weld.ids[mesh.idx[t]]);
    parent[find(weld.ids[mesh.idx[t + 1]])] = a;
    parent[find(weld.ids[mesh.idx[t + 2]])] = a;
  }
  const size = new Map();
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const r = find(weld.ids[mesh.idx[t]]);
    size.set(r, (size.get(r) ?? 0) + 1);
  }
  const keep = [];
  let removed = 0;
  for (let t = 0; t < mesh.idx.length; t += 3) {
    if (size.get(find(weld.ids[mesh.idx[t]])) < minTris) removed++;
    else keep.push(mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]);
  }
  mesh.idx = Uint32Array.from(keep);
  mesh.islandTrisRemoved = removed;
}

/** Limb-labelled vertices textured like the (dark) garment they were fused to go back to the torso. */
function relabelDark(mesh, skel, cfg, uvLuminance) {
  const limbs = new Set(cfg.limbBones.map((n) => skel.byName.get(n).index));
  const torso = cfg.torsoBones.map((n) => skel.byName.get(n));
  let moved = 0;
  for (let v = 0; v < mesh.pos.length / 3; v++) {
    if (!limbs.has(mesh.label[v])) continue;
    if (uvLuminance(mesh.uv[v * 2], mesh.uv[v * 2 + 1]) > cfg.maxLuminance) continue;
    const p = [mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]];
    let best = torso[0];
    let bestD = Infinity;
    for (const tb of torso) {
      const d = segmentDistance(p, tb.head, tb.tail);
      if (d < bestD) {
        bestD = d;
        best = tb;
      }
    }
    mesh.label[v] = best.index;
    moved++;
  }
  mesh.darkRelabelled = moved;
}
