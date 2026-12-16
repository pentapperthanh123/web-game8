// Build customer_rigged.glb from the decimated chibi_spa_day work mesh.
import { MODELS_DIR } from './lib/paths.mjs';
import * as THREE from 'three';
import { loadWorkGeometry, readWorkTexture, normalizeToHeight, weldIds, buildAdjacency } from './lib/mesh.mjs';
import { buildSkeleton, skinMesh, bakePoseAsRest } from './lib/rig.mjs';
import { solvePose } from './lib/pose.mjs';
import { assembleCharacter, GltfBuilder, labelColors } from './lib/characterRig.mjs';
import { buildRaycastBody, castOnto, conformRadial, mergeSheets } from './lib/garment.mjs';
import { countTriangles } from './lib/primitives.mjs';
import { linear } from './lib/color.mjs';
import { textureSampler } from './lib/texture.mjs';
import { paintUvTriangles } from './lib/texturePaint.mjs';
import { customerSkeleton } from './skeletons.mjs';
import { armsDownBake, customerClips } from './customerPoses.mjs';
import { buildNails } from './customerNails.mjs';
import { buildEyelids } from './customerFace.mjs';

const OUT = process.argv[2] ?? `${MODELS_DIR}/customer_rigged.glb`;
const HEIGHT = 1.15;
/** The scan's dark diamond poking through the forehead under the towel edge. */
const FOREHEAD_SPIKE = { maxAbsX: 0.035, minY: 0.925, maxY: 0.99, minZ: 0.08, maxLuminance: 70, pushBack: 0.0015 };
/** Forehead skin just below the spike: its texel repaints the flattened spike. */
const SKIN_SAMPLE = { x: 0, y: 0.905 };
const ROBE = { BOTTOM_Y: 0.47, TOP_Y: 0.684, OFFSET: 0.007, FLARE: 0.004 };
/** Torso skin fully inside the robe band is deleted, so it can never poke through the fabric. */
const HIDDEN_SKIN = { BONES: ['Pelvis', 'Spine', 'Chest', 'Shoulder.L', 'Shoulder.R'], Y_MIN: ROBE.BOTTOM_Y + 0.015, Y_MAX: ROBE.TOP_Y - 0.03 };
const COLORS = { robe: '#F4C6D7', robeTrim: '#FFF4EC' };

const mesh = loadWorkGeometry('spa');
normalizeToHeight(mesh, HEIGHT);
let baseColorJpg = readWorkTexture('spa', 'baseColor');
const sampler = await textureSampler(baseColorJpg);
const uvAt = (v) => [mesh.uv[v * 2], mesh.uv[v * 2 + 1]];

// ---- 1. Forehead spike: flatten the dark vertices into their neighbourhood, push them under the
// towel edge, and repaint their texels with forehead skin.
{
  const weld = weldIds(mesh.pos);
  const graph = buildAdjacency(mesh.pos, mesh.idx, weld);
  const spike = new Uint8Array(weld.count);
  for (let v = 0; v < mesh.pos.length / 3; v++) {
    const [x, y, z] = [mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]];
    const s = FOREHEAD_SPIKE;
    if (Math.abs(x) > s.maxAbsX || y < s.minY || y > s.maxY || z < s.minZ) continue;
    if (sampler.luminance(...uvAt(v)) <= s.maxLuminance) spike[weld.ids[v]] = 1;
  }
  const target = new Map();
  for (let iter = 0; iter < 6; iter++) {
    for (let w = 0; w < weld.count; w++) {
      if (!spike[w]) continue;
      const acc = [0, 0, 0];
      let n = 0;
      for (const nb of graph.neighbors[w]) {
        const p = target.get(nb) ?? [...mesh.pos.slice(graph.rep[nb] * 3, graph.rep[nb] * 3 + 3)];
        for (let k = 0; k < 3; k++) acc[k] += p[k];
        n++;
      }
      if (n) target.set(w, acc.map((a) => a / n));
    }
  }
  const skinUv = (() => {
    let best = null;
    for (let v = 0; v < mesh.pos.length / 3; v++) {
      if (mesh.pos[v * 3 + 2] < 0.12) continue;
      const d = Math.hypot(mesh.pos[v * 3] - SKIN_SAMPLE.x, mesh.pos[v * 3 + 1] - SKIN_SAMPLE.y);
      if (!best || d < best.d) best = { d, v };
    }
    return uvAt(best.v);
  })();
  const paint = [];
  for (let v = 0; v < mesh.pos.length / 3; v++) {
    const w = weld.ids[v];
    if (!spike[w]) continue;
    const t = target.get(w);
    const n = [mesh.nor[v * 3], mesh.nor[v * 3 + 1], mesh.nor[v * 3 + 2]];
    for (let k = 0; k < 3; k++) mesh.pos[v * 3 + k] = t[k] - n[k] * FOREHEAD_SPIKE.pushBack;
  }
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const vs = [mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]];
    if (vs.some((v) => spike[weld.ids[v]])) paint.push(vs.map(uvAt));
  }
  baseColorJpg = await paintUvTriangles(baseColorJpg, paint, sampler.rgb(...skinUv));
  console.log('forehead spike verts', spike.reduce((a, b) => a + b, 0), 'painted tris', paint.length);
}

// ---- 2. Rig, then bake relaxed arms into the rest shape.
const skel = buildSkeleton(customerSkeleton());
const paintedSampler = await textureSampler(baseColorJpg);
skinMesh(mesh, skel, {
  bridgeMode: 'delete',
  claimGap: 2,
  uvLuminance: (u, v) => paintedSampler.luminance(u, v),
});
console.log('islands', mesh.islandTrisRemoved, 'holes', mesh.holesFilled, 'bridges', mesh.splitCount);
bakePoseAsRest(mesh, skel, solvePose(skel, armsDownBake(skel)));
// Feet back on the floor after the bake (arms do not move them, but keep the invariant explicit).
const torso = buildRaycastBody(mesh, (v) => ['Pelvis', 'Spine', 'Chest', 'Neck', 'Shoulder.L', 'Shoulder.R', 'UpperArm.L', 'UpperArm.R'].includes(skel.bones[mesh.label[v]].name));

// ---- 3. Spa robe: smooth shell over shoulders, upper arms and upper chest, plus a collar trim.
const robe = conformRadial(torso, mesh, {
  axis: [0, 0.1],
  yMin: ROBE.BOTTOM_Y,
  yMax: ROBE.TOP_Y,
  rows: 12,
  cols: 48,
  offset: ROBE.OFFSET,
  flare: ROBE.FLARE,
  smooth: 2,
});
const collar = conformRadial(torso, mesh, {
  axis: [0, 0.1],
  yMin: ROBE.TOP_Y - 0.012,
  yMax: ROBE.TOP_Y + 0.004,
  rows: 1,
  cols: 48,
  offset: ROBE.OFFSET + 0.004,
  smooth: 2,
});
const hem = conformRadial(torso, mesh, {
  axis: [0, 0.1],
  yMin: ROBE.BOTTOM_Y - 0.004,
  yMax: ROBE.BOTTOM_Y + 0.01,
  rows: 1,
  cols: 48,
  offset: ROBE.OFFSET + 0.004,
  flare: ROBE.FLARE,
  flareRange: [ROBE.BOTTOM_Y, ROBE.TOP_Y],
  smooth: 2,
});

// ---- 4. Drop the torso skin hidden under the robe (vertices stay; only triangles go).
const hiddenBoneIndices = new Set(HIDDEN_SKIN.BONES.map((name) => skel.byName.get(name).index));
const isHiddenVertex = (v) => hiddenBoneIndices.has(mesh.label[v]) && mesh.pos[v * 3 + 1] > HIDDEN_SKIN.Y_MIN && mesh.pos[v * 3 + 1] < HIDDEN_SKIN.Y_MAX;
const keptIdx = [];
for (let t = 0; t < mesh.idx.length; t += 3) {
  const tri = [mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]];
  if (!tri.every(isHiddenVertex)) keptIdx.push(...tri);
}
console.log('hidden torso tris removed', (mesh.idx.length - keptIdx.length) / 3);
mesh.idx = Uint32Array.from(keptIdx);

const b = new GltfBuilder('customer');
const bodyMaterial = b.material('customer_body', {
  baseColorTexture: b.texture('customer_base', baseColorJpg),
  metalRoughTexture: b.texture('customer_mr', readWorkTexture('spa', 'metalRough')),
  normalTexture: b.texture('customer_normal', readWorkTexture('spa', 'normal')),
  roughness: 1,
  metalness: 1,
});
const fabric = (name, hex, roughness = 0.75) => b.material(name, { color: linear(hex), roughness, doubleSided: true });
const nails = buildNails(mesh, skel, b);
const eyelids = buildEyelids(mesh, skel, paintedSampler);
const clips = customerClips(skel);
const trim = mergeSheets([collar, hem]);
assembleCharacter(b, 'customer', {
  skel,
  body: process.env.DEBUG_LABELS
    ? { name: 'customer_body', mesh: { ...mesh, uv: undefined, color: labelColors(mesh) }, material: b.material('debug') }
    : { name: 'customer_body', mesh, material: bodyMaterial },
  skinnedExtras: [
    { name: 'spa_robe', mesh: robe, material: fabric('robe_pink', COLORS.robe) },
    { name: 'spa_robe_trim', mesh: trim, material: fabric('robe_cream', COLORS.robeTrim) },
    { name: 'face_expressions', mesh: eyelids.mesh, material: b.material('eyelids', { roughness: 0.7 }) },
  ],
  attachments: [...nails.attachments, ...eyelids.anchors],
  clips,
});
await b.write(OUT);
const tris = countTriangles(mesh) + countTriangles(robe) + countTriangles(trim) + nails.triangles + countTriangles(eyelids.mesh);
console.log(JSON.stringify({ out: OUT, tris, bodyTris: countTriangles(mesh), clips: clips.map((c) => c.name), nails: nails.attachments.length }));
