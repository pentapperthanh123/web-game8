// The three furniture GLBs from the app's procedural builders (same object names as the fallbacks):
//   nail_station.glb, hair_wash_station.glb, spa_station_props.glb (facial_station + spa_tools).
// node buildProps.mjs [outDir]
import { build } from 'esbuild';
import { APP_ROOT, MODELS_DIR } from './lib/paths.mjs';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMaterialsClearcoat, KHRMaterialsEmissiveStrength, KHRMaterialsSheen } from '@gltf-transform/extensions';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const APP = `${APP_ROOT}client/src/scene/models`;
const OUT_DIR = process.argv[2] ?? MODELS_DIR;
const MAX_TRIS_PER_FILE = 8000;
/** Groups of one file are laid side by side; the app re-centres each group on load. */
const GROUP_SPACING_X = 1.2;
const FILES = [
  { file: 'nail_station.glb', builders: ['buildNailStation'] },
  { file: 'hair_wash_station.glb', builders: ['buildHairWashStation'] },
  { file: 'spa_station_props.glb', builders: ['buildFacialStation', 'buildSpaTools'] },
];

const entry = `
export { buildHairWashStation } from '${APP}/hairWashStationModel.ts';
export { buildNailStation } from '${APP}/nailStationModel.ts';
export { buildFacialStation } from '${APP}/facialBedModel.ts';
export { buildSpaTools } from '${APP}/spaPropsModel.ts';
`;
mkdirSync('work', { recursive: true });
await build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', external: ['three'], outfile: 'work/propBuilders.mjs', logLevel: 'error' });
const builders = await import(`./work/propBuilders.mjs?${Date.now()}`);

async function writeFile({ file, builders: names }) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(file.replace('.glb', ''));
  const groups = {};
  const clearcoatExt = doc.createExtension(KHRMaterialsClearcoat);
  const sheenExt = doc.createExtension(KHRMaterialsSheen);
  const emissiveExt = doc.createExtension(KHRMaterialsEmissiveStrength);
  const materials = new Map();
  let tris = 0;

  const acc = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);

  // Identical materials (one per createMesh call in the builders) collapse into one.
  const materialKey = (m) => JSON.stringify([m.type, m.color.getHex(), m.roughness, m.metalness, m.side, m.emissive?.getHex(), m.emissiveIntensity, m.clearcoat, m.sheen, m.sheenColor?.getHex()]);

  function convertMaterial(m) {
    const key = materialKey(m);
    if (materials.has(key)) return materials.get(key);
    const out = doc.createMaterial(m.name || `mat_${materials.size}`)
      .setBaseColorFactor([m.color.r, m.color.g, m.color.b, 1])
      .setRoughnessFactor(m.roughness ?? 0.6)
      .setMetallicFactor(m.metalness ?? 0)
      .setDoubleSided(m.side === 2);
    if (m.emissive && m.emissiveIntensity > 0 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0) {
      out.setEmissiveFactor([m.emissive.r, m.emissive.g, m.emissive.b]);
      if (m.emissiveIntensity !== 1) out.setExtension('KHR_materials_emissive_strength', emissiveExt.createEmissiveStrength().setEmissiveStrength(m.emissiveIntensity));
    }
    if (m.clearcoat) out.setExtension('KHR_materials_clearcoat', clearcoatExt.createClearcoat().setClearcoatFactor(m.clearcoat).setClearcoatRoughnessFactor(m.clearcoatRoughness ?? 0.05));
    if (m.sheen) out.setExtension('KHR_materials_sheen', sheenExt.createSheen().setSheenColorFactor([m.sheenColor.r, m.sheenColor.g, m.sheenColor.b]).setSheenRoughnessFactor(m.sheenRoughness ?? 0.4));
    materials.set(key, out);
    return out;
  }

  function convertMesh(mesh) {
    const g = mesh.geometry;
    const count = g.attributes.position.count;
    const idx = g.index ? Array.from(g.index.array) : Array.from({ length: count }, (_, i) => i);
    tris += idx.length / 3;
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', acc(Float32Array.from(g.attributes.position.array), 'VEC3'))
      .setAttribute('NORMAL', acc(Float32Array.from(g.attributes.normal.array), 'VEC3'))
      .setIndices(acc(count > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 'SCALAR'))
      .setMaterial(convertMaterial(mesh.material));
    if (g.attributes.uv) prim.setAttribute('TEXCOORD_0', acc(Float32Array.from(g.attributes.uv.array), 'VEC2'));
    return doc.createMesh(mesh.name).addPrimitive(prim);
  }

  function convertNode(object) {
    const node = doc.createNode(object.name)
      .setTranslation(object.position.toArray())
      .setRotation(object.quaternion.toArray())
      .setScale(object.scale.toArray());
    if (object.isMesh) node.setMesh(convertMesh(object));
    for (const child of object.children) node.addChild(convertNode(child));
    return node;
  }

  names.forEach((builderName, index) => {
    const group = builders[builderName]();
    const before = tris;
    group.position.x = index * GROUP_SPACING_X;
    scene.addChild(convertNode(group));
    groups[group.name] = tris - before;
  });
  const out = path.join(OUT_DIR, file);
  await new NodeIO().registerExtensions([KHRMaterialsClearcoat, KHRMaterialsSheen, KHRMaterialsEmissiveStrength]).write(out, doc);
  return { out, tris, groups, materials: materials.size };
}

mkdirSync(OUT_DIR, { recursive: true });
let isOverBudget = false;
for (const spec of FILES) {
  const result = await writeFile(spec);
  console.log(JSON.stringify(result));
  if (result.tris > MAX_TRIS_PER_FILE) {
    console.error(`over budget: ${spec.file} ${result.tris} > ${MAX_TRIS_PER_FILE}`);
    isOverBudget = true;
  }
}
if (isOverBudget) process.exit(1);
