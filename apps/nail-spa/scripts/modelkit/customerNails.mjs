// Five separate glossy nail meshes (nail_1 = thumb ... nail_5 = pinky) on the customer's right hand.
import * as THREE from 'three';
import { weldIds, buildAdjacency } from './lib/mesh.mjs';
import { buildRaycastBody, castOnto } from './lib/garment.mjs';
import { geometryArrays } from './lib/primitives.mjs';
import { linear } from './lib/color.mjs';

const NAIL_HAND = 'Hand.R';
const NAIL = {
  TIP_SEARCH_RADIUS: 0.011,
  MIN_TIP_SEPARATION: 0.007,
  BACK_FROM_TIP: 0.0055,
  LIFT: 0.0009,
  LENGTH: 0.0085,
  WIDTH: 0.0068,
  THUMB_SCALE: 1.18,
  THICKNESS: 0.0016,
  ROUGHNESS: 0.08,
  CLEARCOAT: 1,
  BASE_COLOR: process.env.NAIL_DEBUG_COLOR ?? '#F6D9D5',
};

export function buildNails(mesh, skel, builder) {
  const hand = skel.byName.get(NAIL_HAND);
  const handIndex = hand.index;
  const isHand = (v) => mesh.label[v] === handIndex;
  const weld = weldIds(mesh.pos);
  const graph = buildAdjacency(mesh.pos, mesh.idx, weld);
  const wrist = new THREE.Vector3(...hand.head);
  const posOf = (w) => new THREE.Vector3().fromArray(mesh.pos, graph.rep[w] * 3);
  const handNodes = [];
  for (let w = 0; w < weld.count; w++) if (isHand(graph.rep[w])) handNodes.push(w);
  const reach = new Map(handNodes.map((w) => [w, posOf(w).distanceTo(wrist)]));

  // Fingertips: local maxima of wrist distance within a geodesic neighbourhood.
  const isLocalMax = (w) => {
    const seen = new Map([[w, 0]]);
    const queue = [w];
    while (queue.length) {
      const cur = queue.shift();
      graph.neighbors[cur].forEach((nb, k) => {
        if (!reach.has(nb)) return;
        const d = seen.get(cur) + graph.lengths[cur][k];
        if (d > NAIL.TIP_SEARCH_RADIUS || (seen.has(nb) && seen.get(nb) <= d)) return;
        seen.set(nb, d);
        queue.push(nb);
      });
    }
    for (const nb of seen.keys()) if (reach.get(nb) > reach.get(w)) return false;
    return true;
  };
  const tips = [];
  for (const w of [...handNodes].sort((a, b) => reach.get(b) - reach.get(a))) {
    if (tips.length === 5) break;
    if (!isLocalMax(w)) continue;
    const p = posOf(w);
    if (tips.some((t) => t.p.distanceTo(p) < NAIL.MIN_TIP_SEPARATION)) continue;
    tips.push({ w, p });
  }
  if (tips.length < 5) throw new Error(`only ${tips.length} fingertips found`);

  // Palm plane via PCA of the hand vertices; the dorsal side faces away from the body (outward in x).
  const pts = handNodes.map(posOf);
  const center = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const cov = new THREE.Matrix3();
  const c = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of pts) {
    const d = p.clone().sub(center).toArray();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] += d[i] * d[j];
  }
  cov.fromArray(c);
  const dorsal = smallestEigenvector(c);
  if (dorsal.x * Math.sign(center.x) < 0) dorsal.negate();

  // Thumb: the tip whose direction from the wrist deviates most from the mean finger direction.
  const handAxis = tips.reduce((a, t) => a.add(t.p.clone().sub(wrist).normalize()), new THREE.Vector3()).normalize();
  const thumb = tips.reduce((best, t) => (t.p.clone().sub(wrist).normalize().dot(handAxis) < best.p.clone().sub(wrist).normalize().dot(handAxis) ? t : best));
  const others = tips.filter((t) => t !== thumb).sort((a, b) => a.p.distanceTo(thumb.p) - b.p.distanceTo(thumb.p));
  const ordered = [thumb, ...others];

  const handBody = buildRaycastBody(mesh, isHand);
  const material = builder.material('nail_gel', {
    color: linear(NAIL.BASE_COLOR),
    roughness: NAIL.ROUGHNESS,
    clearcoat: NAIL.CLEARCOAT,
    clearcoatRoughness: 0.03,
  });
  const attachments = [];
  let triangles = 0;
  ordered.forEach((tip, i) => {
    // Finger axis: from the centroid of nearby finger vertices towards the tip.
    const near = pts.filter((p) => p.distanceTo(tip.p) < 0.016);
    const fingerBase = near.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / near.length);
    const axis = tip.p.clone().sub(fingerBase).normalize();
    const probe = tip.p.clone().addScaledVector(axis, -NAIL.BACK_FROM_TIP);
    const hit = castOnto(handBody, mesh, probe.clone().addScaledVector(dorsal, 0.03).toArray(), dorsal.clone().negate().toArray());
    const surface = hit ? hit.point : probe;
    const normal = hit ? hit.normal.clone() : dorsal.clone();
    const forward = axis.clone().addScaledVector(normal, -axis.dot(normal)).normalize();
    const side = new THREE.Vector3().crossVectors(normal, forward).normalize();
    const basis = new THREE.Matrix4().makeBasis(side, normal, forward);
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(basis);
    const scale = i === 0 ? NAIL.THUMB_SCALE : 1;
    const geo = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const arrays = geometryArrays(geo, new THREE.Matrix4().makeScale((NAIL.WIDTH / 2) * scale, NAIL.THICKNESS, (NAIL.LENGTH / 2) * scale));
    triangles += arrays.idx.length / 3;
    const anchorPos = surface.clone().addScaledVector(normal, NAIL.LIFT).toArray();
    attachments.push({
      name: `Anchor_Nail_${i + 1}`,
      bone: NAIL_HAND,
      position: anchorPos,
      quaternion: quaternion.toArray(),
      children: [{ name: `nail_${i + 1}`, position: anchorPos, mesh: arrays, material }],
    });
  });
  return { attachments, triangles, dorsal: dorsal.toArray(), tips: ordered.map((t) => t.p.toArray()) };
}

/** Smallest-eigenvalue eigenvector of a symmetric 3x3 (row-major array) by inverse power iteration. */
function smallestEigenvector(c) {
  const m = new THREE.Matrix3().fromArray(c).transpose();
  const trace = c[0] + c[4] + c[8];
  // Shift so the smallest eigenvalue becomes the dominant one of (trace*I - C).
  const shifted = new THREE.Matrix3().fromArray([trace - c[0], -c[1], -c[2], -c[3], trace - c[4], -c[5], -c[6], -c[7], trace - c[8]]).transpose();
  let v = new THREE.Vector3(1, 0.3, 0.2).normalize();
  for (let i = 0; i < 64; i++) v = v.applyMatrix3(shifted).normalize();
  void m;
  return v;
}
