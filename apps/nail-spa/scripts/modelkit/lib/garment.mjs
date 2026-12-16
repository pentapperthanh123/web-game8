// Garments conformed to a body by ray casting; vertices inherit skin weights from the hit triangle.
import * as THREE from 'three';

/** Build a raycastable three.js mesh from the triangles whose three vertices pass `keepVertex`. */
export function buildRaycastBody(mesh, keepVertex) {
  const idx = [];
  const triMap = [];
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const a = mesh.idx[t];
    const b = mesh.idx[t + 1];
    const c = mesh.idx[t + 2];
    if (keepVertex(a) && keepVertex(b) && keepVertex(c)) {
      idx.push(a, b, c);
      triMap.push(t);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.userData.triMap = triMap;
  return m;
}

const raycaster = new THREE.Raycaster();

/** Cast from `origin` along `dir`; returns { point, normal, weights } or null. */
export function castOnto(target, sourceMesh, origin, dir) {
  raycaster.set(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize());
  const hit = raycaster.intersectObject(target, false)[0];
  if (!hit) return null;
  const t = target.userData.triMap[hit.faceIndex];
  const verts = [sourceMesh.idx[t], sourceMesh.idx[t + 1], sourceMesh.idx[t + 2]];
  const bary = new THREE.Vector3();
  THREE.Triangle.getBarycoord(hit.point, ...verts.map((v) => new THREE.Vector3().fromArray(sourceMesh.pos, v * 3)), bary);
  const normal = new THREE.Vector3();
  verts.forEach((v, k) => normal.addScaledVector(new THREE.Vector3().fromArray(sourceMesh.nor, v * 3), bary.getComponent(k)));
  normal.normalize();
  if (normal.dot(raycaster.ray.direction) > 0) normal.negate();
  return { point: hit.point.clone(), normal, verts, bary: [bary.x, bary.y, bary.z] };
}

/** Blend joints/weights of the hit triangle's vertices (top-4). */
export function blendSkin(sourceMesh, verts, bary) {
  const acc = new Map();
  verts.forEach((v, k) => {
    for (let j = 0; j < 4; j++) {
      const w = sourceMesh.weights[v * 4 + j] * bary[k];
      if (w > 0) acc.set(sourceMesh.joints[v * 4 + j], (acc.get(sourceMesh.joints[v * 4 + j]) ?? 0) + w);
    }
  });
  const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
  const joints = [0, 0, 0, 0];
  const weights = [0, 0, 0, 0];
  top.forEach(([j, w], k) => {
    joints[k] = j;
    weights[k] = w / sum;
  });
  return { joints, weights };
}

/**
 * Grid sheet: rows x cols samples, sampleFn(u, v) -> { origin, dir, offset } (ray in model space).
 * Missing hits reuse the nearest valid sample in the row. Returns a skinned mesh (double-sided sheet).
 */
export function conformSheet(target, sourceMesh, rows, cols, sampleFn) {
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const { origin, dir, offset } = sampleFn(c / cols, r / rows);
      const hit = castOnto(target, sourceMesh, origin, dir);
      row.push(hit ? { ...hit, offset, hitDepth: hit.point.distanceTo(new THREE.Vector3(...origin)) } : null);
    }
    // Misses keep their own ray but borrow the hit depth of the nearest valid sample, so the
    // sheet edge stays smooth instead of stair-stepping onto a neighbour's point.
    for (let c = 0; c <= cols; c++) {
      if (row[c]) continue;
      let k = 1;
      let near = null;
      while (!near && k <= cols) {
        near = row[c - k]?.hitDepth !== undefined ? row[c - k] : row[c + k]?.hitDepth !== undefined ? row[c + k] : null;
        k++;
      }
      if (!near) continue;
      const { origin, dir, offset } = sampleFn(c / cols, r / rows);
      const d = new THREE.Vector3(...dir).normalize();
      row[c] = { ...near, point: new THREE.Vector3(...origin).addScaledVector(d, near.hitDepth), offset, borrowed: true };
    }
    grid.push(row);
  }
  // Rows that missed entirely borrow the nearest valid row.
  for (let r = 0; r <= rows; r++) {
    if (grid[r][0]) continue;
    for (let k = 1; k <= rows; k++) {
      const src = grid[r - k]?.[0] ? grid[r - k] : grid[r + k]?.[0] ? grid[r + k] : null;
      if (src) {
        grid[r] = src;
        break;
      }
    }
  }
  const pos = [];
  const nor = [];
  const uv = [];
  const joints = [];
  const weights = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const s = grid[r][c];
      const p = s.point.clone().addScaledVector(s.normal, s.offset);
      pos.push(p.x, p.y, p.z);
      nor.push(s.normal.x, s.normal.y, s.normal.z);
      uv.push(c / cols, r / rows);
      const skin = blendSkin(sourceMesh, s.verts, s.bary);
      joints.push(...skin.joints);
      weights.push(...skin.weights);
    }
  }
  const idx = [];
  const at = (r, c) => r * (cols + 1) + c;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) idx.push(at(r, c), at(r + 1, c), at(r, c + 1), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1));
  }
  return finalizeSheet({ pos, nor, uv, idx, joints, weights });
}

/** Orient triangle winding to the averaged vertex normals and pack typed arrays. */
export function finalizeSheet(sheet) {
  const pos = Float32Array.from(sheet.pos);
  const nor = Float32Array.from(sheet.nor);
  const idx = Uint32Array.from(sheet.idx);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    a.fromArray(pos, idx[t] * 3);
    b.fromArray(pos, idx[t + 1] * 3);
    c.fromArray(pos, idx[t + 2] * 3);
    const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    n.fromArray(nor, idx[t] * 3).add(new THREE.Vector3().fromArray(nor, idx[t + 1] * 3)).add(new THREE.Vector3().fromArray(nor, idx[t + 2] * 3));
    if (face.dot(n) < 0) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  }
  return {
    pos,
    nor,
    uv: sheet.uv ? Float32Array.from(sheet.uv) : undefined,
    idx,
    joints: Uint16Array.from(sheet.joints),
    weights: Float32Array.from(sheet.weights),
  };
}

/** Merge several sheets into one geometry (same material). */
export function mergeSheets(sheets) {
  const out = { pos: [], nor: [], uv: [], idx: [], joints: [], weights: [] };
  for (const s of sheets) {
    const base = out.pos.length / 3;
    out.pos.push(...s.pos);
    out.nor.push(...s.nor);
    out.uv.push(...(s.uv ?? new Float32Array((s.pos.length / 3) * 2)));
    out.joints.push(...s.joints);
    out.weights.push(...s.weights);
    for (const i of s.idx) out.idx.push(i + base);
  }
  return {
    pos: Float32Array.from(out.pos),
    nor: Float32Array.from(out.nor),
    uv: Float32Array.from(out.uv),
    idx: Uint32Array.from(out.idx),
    joints: Uint16Array.from(out.joints),
    weights: Float32Array.from(out.weights),
  };
}

/**
 * Closed tube around a vertical axis whose radius follows the body, smoothed (max filter + blur) so
 * bumps such as fused fingers are covered smoothly. cfg: { axis:[x,z], yMin, yMax, rows, cols,
 * offset, flare (extra radius at yMin), smooth (blur passes) }.
 */
export function conformRadial(target, sourceMesh, cfg) {
  const { rows, cols } = cfg;
  const closed = !cfg.arc;
  const width = closed ? cols : cols + 1;
  const arcFor = (y) => (cfg.arcAt ? cfg.arcAt(y) : cfg.arc);
  const angleOf = (c, y) => {
    if (closed) return (c / cols) * Math.PI * 2;
    const [a0, a1] = arcFor(y);
    return a0 + ((a1 - a0) * c) / cols;
  };
  const [flareY0, flareY1] = cfg.flareRange ?? [cfg.yMin, cfg.yMax];
  const samples = [];
  for (let r = 0; r <= rows; r++) {
    const row = [];
    const y = cfg.yMin + ((cfg.yMax - cfg.yMin) * r) / rows;
    for (let c = 0; c < width; c++) {
      const a = angleOf(c, y);
      const dir = [Math.sin(a), 0, Math.cos(a)];
      const origin = [cfg.axis[0] + dir[0] * 0.6, y, cfg.axis[1] + dir[2] * 0.6];
      const hit = castOnto(target, sourceMesh, origin, [-dir[0], 0, -dir[2]]);
      row.push({ y, dir, hit, r: hit ? Math.hypot(hit.point.x - cfg.axis[0], hit.point.z - cfg.axis[1]) : NaN });
    }
    samples.push(row);
  }
  const R = samples.map((row) => row.map((s) => s.r));
  // Fill misses from the nearest valid sample in the same column, then the row.
  for (let c = 0; c < width; c++) {
    for (let r = 0; r <= rows; r++) {
      if (!Number.isNaN(R[r][c])) continue;
      for (let k = 1; k <= rows && Number.isNaN(R[r][c]); k++) R[r][c] = R[r - k]?.[c] ?? R[r + k]?.[c] ?? NaN;
    }
  }
  const wrap = (c) => (closed ? (c + cols) % cols : Math.max(0, Math.min(cols, c)));
  const filter = (grid, fn) => grid.map((row, r) => row.map((_, c) => {
    const vals = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const v = grid[r + dr]?.[wrap(c + dc)];
      if (v !== undefined && !Number.isNaN(v)) vals.push(v);
    }
    return fn(vals);
  }));
  let S = filter(R, (v) => Math.max(...v));
  for (let i = 0; i < (cfg.smooth ?? 2); i++) S = filter(S, (v) => v.reduce((a, b) => a + b, 0) / v.length);
  const nearestHit = (r, c) => {
    for (let k = 0; k <= cols; k++) {
      const s = samples[r][wrap(c + k)].hit ?? samples[r][wrap(c - k)].hit;
      if (s) return s;
    }
    for (let k = 1; k <= rows; k++) {
      for (let dc = 0; dc <= cols; dc++) {
        const s = samples[r - k]?.[wrap(c + dc)]?.hit ?? samples[r + k]?.[wrap(c + dc)]?.hit ?? samples[r - k]?.[wrap(c - dc)]?.hit ?? samples[r + k]?.[wrap(c - dc)]?.hit;
        if (s) return s;
      }
    }
    return null;
  };
  const pos = [];
  const nor = [];
  const uv = [];
  const joints = [];
  const weights = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const cc = wrap(c);
      const s = samples[r][cc];
      const flare = (cfg.flare ?? 0) * Math.max(0, 1 - (s.y - flareY0) / (flareY1 - flareY0));
      const rad = S[r][cc] + cfg.offset + flare;
      pos.push(cfg.axis[0] + s.dir[0] * rad, s.y, cfg.axis[1] + s.dir[2] * rad);
      nor.push(s.dir[0], 0, s.dir[2]);
      uv.push(c / cols, r / rows);
      const hit = s.hit ?? nearestHit(r, cc);
      const skin = blendSkin(sourceMesh, hit.verts, hit.bary);
      joints.push(...skin.joints);
      weights.push(...skin.weights);
    }
  }
  const idx = [];
  const at = (r, c) => r * (cols + 1) + c;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) idx.push(at(r, c), at(r + 1, c), at(r, c + 1), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1));
  }
  return finalizeSheet({ pos, nor, uv, idx, joints, weights });
}

/**
 * Blender-style Solidify for a garment sheet: the sheet becomes the inner shell (flipped), a
 * copy pushed `thickness` outward along its normals is the outer shell, and every open edge
 * gets a rim quad, so hems read as real cloth edges instead of paper-thin cut-outs.
 */
export function solidifySheet(sheet, thickness) {
  const count = sheet.pos.length / 3;
  const pos = new Float32Array(count * 6);
  const nor = new Float32Array(count * 6);
  const uv = new Float32Array(count * 4);
  const joints = new Uint16Array(count * 8);
  const weights = new Float32Array(count * 8);
  for (let v = 0; v < count; v++) {
    for (let k = 0; k < 3; k++) {
      const n = sheet.nor[v * 3 + k];
      pos[v * 3 + k] = sheet.pos[v * 3 + k] + n * thickness;
      nor[v * 3 + k] = n;
      pos[(count + v) * 3 + k] = sheet.pos[v * 3 + k];
      nor[(count + v) * 3 + k] = -n;
    }
    for (let k = 0; k < 2; k++) {
      const value = sheet.uv ? sheet.uv[v * 2 + k] : 0;
      uv[v * 2 + k] = value;
      uv[(count + v) * 2 + k] = value;
    }
    for (let k = 0; k < 4; k++) {
      joints[v * 4 + k] = joints[(count + v) * 4 + k] = sheet.joints[v * 4 + k];
      weights[v * 4 + k] = weights[(count + v) * 4 + k] = sheet.weights[v * 4 + k];
    }
  }
  // Boundary edges are used by exactly one triangle; keep their winding for the rim
  const edgeUse = new Map();
  const tris = sheet.idx.length / 3;
  for (let t = 0; t < tris; t++) {
    for (let e = 0; e < 3; e++) {
      const a = sheet.idx[t * 3 + e];
      const b = sheet.idx[t * 3 + ((e + 1) % 3)];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const entry = edgeUse.get(key);
      if (entry) entry.uses += 1;
      else edgeUse.set(key, { a, b, uses: 1 });
    }
  }
  const idx = [];
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [sheet.idx[t * 3], sheet.idx[t * 3 + 1], sheet.idx[t * 3 + 2]];
    idx.push(a, b, c, count + a, count + c, count + b);
  }
  for (const { a, b, uses } of edgeUse.values()) {
    if (uses !== 1) continue;
    idx.push(a, count + a, b, b, count + a, count + b);
  }
  return { pos, nor, uv, idx: Uint32Array.from(idx), joints, weights };
}
