// Build technician_rigged.glb from the decimated chibi_blonde_office_boss work mesh.
import { MODELS_DIR } from './lib/paths.mjs';
import * as THREE from 'three';
import { loadWorkGeometry, readWorkTexture, normalizeToHeight, filterTriangles } from './lib/mesh.mjs';
import { buildSkeleton, skinMesh, mirrorLimb } from './lib/rig.mjs';
import { assembleCharacter, GltfBuilder, labelColors } from './lib/characterRig.mjs';
import { buildRaycastBody, castOnto, conformSheet, conformRadial, mergeSheets, solidifySheet } from './lib/garment.mjs';
import { geometryArrays, rigidSkin, composeMatrix, countTriangles } from './lib/primitives.mjs';
import { linear } from './lib/color.mjs';
import { technicianSkeleton } from './skeletons.mjs';
import { technicianClips } from './technicianClips.mjs';
import { textureSampler } from './lib/texture.mjs';

const OUT = process.argv[2] ?? `${MODELS_DIR}/technician_rigged.glb`;
const HEIGHT = 1.15;
// Apron cloth: Solidify thickness 0.008 m, inner shell 0.006 m off the body (art brief);
// pocket, waistband and bow sit on top of the outer shell.
const APRON = {
  BOTTOM_Y: 0.3,
  WAIST_Y: 0.565,
  BIB_TOP_Y: 0.715,
  OFFSET: 0.006,
  THICKNESS: 0.008,
  POCKET_OFFSET: 0.0165,
  BAND_OFFSET: 0.0175,
};
const COLORS = { apron: '#F7B9CB', trim: '#FFF3E4', pocket: '#EE9AB2' };
const TORSO_BONES = new Set(['Pelvis', 'Spine', 'Chest', 'Neck', 'Thigh.L', 'Thigh.R', 'Shoulder.L', 'Shoulder.R']);

const mesh = loadWorkGeometry('boss');
normalizeToHeight(mesh, HEIGHT);
const skel = buildSkeleton(technicianSkeleton());
const sampleBase = await textureSampler(readWorkTexture('boss', 'baseColor'));
skinMesh(mesh, skel, {
  uvLuminance: (u, v) => sampleBase.luminance(u, v),
  bridgeMode: 'delete',
  fillHoles: process.env.NO_FILL ? false : true,
  claimGap: 2,
  normalCheck: {
    limbBones: ['UpperArm.L', 'UpperArm.R', 'Forearm.L', 'Forearm.R', 'Hand.L', 'Hand.R'],
    torsoBones: ['Pelvis', 'Spine', 'Chest'],
    threshold: -0.2,
  },
  darkCheck: {
    limbBones: ['Forearm.L', 'Forearm.R', 'Hand.L', 'Hand.R'],
    torsoBones: ['Pelvis', 'Spine'],
    maxLuminance: 45,
  },
  contactClearance: {
    torsoBones: ['Pelvis', 'Spine', 'Chest'],
    contactBones: ['Forearm.L', 'Forearm.R', 'Hand.L', 'Hand.R'],
    clearance: 0.032,
    yMin: 0.46,
    yMax: 0.64,
  },

  // The right forearm is fused into the waist in the source scan (its inner half does not exist),
  // so it is rebuilt from a mirrored copy of the intact left forearm + hand.
  editLabeled: (m, sk) => {
    mirrorLimb(m, sk, [['Forearm.L', 'Forearm.R'], ['Hand.L', 'Hand.R']], { extraBones: [['Socket_Hand.L', 'Socket_Hand.R']] });
    filterTriangles(m, () => true, [['label', 1]]);
  },
});
console.log('dark', mesh.darkRelabelled, 'islands', mesh.islandTrisRemoved, 'normal relabelled', mesh.normalRelabelled, 'holes filled', mesh.holesFilled, 'split', mesh.splitCount, 'mirrored tris', mesh.mirroredTriangles, 'remnants', mesh.remnantsRemoved);
const torso = buildRaycastBody(mesh, (v) => TORSO_BONES.has(skel.bones[mesh.label[v]].name));

const frontRay = (x, y, offset) => ({ origin: [x, y, 0.8], dir: [0, 0, -1], offset });
// Wrap skirt (full 360 degrees, smooth radius) from just below the pencil-skirt hem up to the waist.
const wrapSkirt = conformRadial(torso, mesh, {
  axis: [0, 0.04],
  yMin: APRON.BOTTOM_Y,
  yMax: APRON.WAIST_Y + 0.004,
  // Lighter grid than before: Solidify doubles it and adds the hem rims (15k tri budget)
  rows: 10,
  cols: 36,
  offset: APRON.OFFSET,
  flare: 0.012,
  smooth: 2,
});
/** Bib angular half-width around the torso axis: narrows from the waist up to the chest. */
function bibHalfAngle(y) {
  const k = Math.min(1, Math.max(0, (y - APRON.WAIST_Y) / 0.07));
  return THREE.MathUtils.lerp(0.95, 0.62, k * k * (3 - 2 * k));
}
const bib = conformRadial(torso, mesh, {
  axis: [0, 0.04],
  yMin: APRON.WAIST_Y - 0.014,
  yMax: APRON.BIB_TOP_Y,
  rows: 10,
  cols: 12,
  arc: [-0.95, 0.95],
  arcAt: (y) => [-bibHalfAngle(y), bibHalfAngle(y)],
  offset: APRON.OFFSET + 0.002,
  smooth: 1,
});
const strap = (side) => conformSheet(torso, mesh, 6, 1, (u, v) => {
  const y = THREE.MathUtils.lerp(APRON.BIB_TOP_Y - 0.01, 0.765, v);
  const x = side * (THREE.MathUtils.lerp(0.058, 0.04, v) + (u - 0.5) * 0.014);
  return frontRay(x, y, APRON.OFFSET);
});
const pocket = conformRadial(torso, mesh, {
  axis: [0, 0.04],
  yMin: 0.4,
  yMax: 0.465,
  rows: 3,
  cols: 8,
  arc: [-0.62, 0.62],
  offset: APRON.POCKET_OFFSET,
  flare: 0.012,
  flareRange: [APRON.BOTTOM_Y, APRON.WAIST_Y + 0.004],
  smooth: 2,
});

// Waistband: same smoothed radius model as the wrap, pushed slightly further out.
const band = conformRadial(torso, mesh, {
  axis: [0, 0.04],
  yMin: APRON.WAIST_Y - 0.012,
  yMax: APRON.WAIST_Y + 0.012,
  rows: 1,
  cols: 44,
  offset: APRON.BAND_OFFSET,
  flare: 0.012,
  flareRange: [APRON.BOTTOM_Y, APRON.WAIST_Y + 0.004],
  smooth: 2,
});
const WAIST_AXIS_Z = 0.04;
// Bow at the back of the waist: two loops + knot, rigid on the Spine bone.
const back = castOnto(torso, mesh, [0, APRON.WAIST_Y, -0.8], [0, 0, 1]);
const spineIndex = skel.byName.get('Spine').index;
const bowParts = [
  { pos: [0.026, 0, -0.008], euler: [0, 0, 0.35], scale: [0.026, 0.016, 0.008] },
  { pos: [-0.026, 0, -0.008], euler: [0, 0, -0.35], scale: [0.026, 0.016, 0.008] },
  { pos: [0, 0, -0.01], euler: [0, 0, 0], scale: [0.011, 0.012, 0.009] },
  { pos: [0.012, -0.028, -0.006], euler: [0, 0, 0.25], scale: [0.007, 0.024, 0.004] },
  { pos: [-0.012, -0.028, -0.006], euler: [0, 0, -0.25], scale: [0.007, 0.024, 0.004] },
].map((p) => {
  // Pushed back by the cloth thickness so the bow sits on the solidified apron, not inside it
  const at = back.point.clone().add(new THREE.Vector3(...p.pos)).add(new THREE.Vector3(0, 0, -APRON.THICKNESS));
  return rigidSkin(geometryArrays(new THREE.SphereGeometry(1, 10, 6), composeMatrix(at.toArray(), p.euler, p.scale)), spineIndex);
});

const b = new GltfBuilder('technician');
const bodyMaterial = b.material('technician_body', {
  baseColorTexture: b.texture('technician_base', readWorkTexture('boss', 'baseColor')),
  metalRoughTexture: b.texture('technician_mr', readWorkTexture('boss', 'metalRough')),
  normalTexture: b.texture('technician_normal', readWorkTexture('boss', 'normal')),
  roughness: 1,
  metalness: 1,
});
const fabric = (name, hex, doubleSided = true) => b.material(name, { color: linear(hex), roughness: 0.85, doubleSided });
const apronMesh = mergeSheets([wrapSkirt, bib, strap(1), strap(-1)].map((sheet) => solidifySheet(sheet, APRON.THICKNESS)));
const trimMesh = mergeSheets([band, ...bowParts]);
const clips = technicianClips(skel);
assembleCharacter(b, 'technician', {
  skel,
  body: process.env.DEBUG_LABELS
    ? { name: 'technician_body', mesh: { ...mesh, uv: undefined, color: labelColors(mesh) }, material: b.material('debug') }
    : { name: 'technician_body', mesh, material: bodyMaterial },
  skinnedExtras: [
    // Solidified: both shells face outwards, so single-sided is enough (and cheaper)
    { name: 'apron', mesh: apronMesh, material: fabric('apron_pink', COLORS.apron, false) },
    { name: 'apron_trim', mesh: trimMesh, material: fabric('apron_cream', COLORS.trim) },
    { name: 'apron_pocket', mesh: pocket, material: fabric('apron_pocket', COLORS.pocket) },
  ],
  clips,
});
await b.write(OUT);
const tris = countTriangles(mesh) + countTriangles(apronMesh) + countTriangles(trimMesh) + countTriangles(pocket);
console.log(JSON.stringify({ out: OUT, tris, bones: skel.bones.length, clips: clips.map((c) => `${c.name}:${c.duration}`), splitVerts: mesh.splitCount }));
