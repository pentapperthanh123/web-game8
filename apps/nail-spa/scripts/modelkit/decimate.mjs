// Stage 1: clean + decimate a Sketchfab chibi into one primitive, save raw arrays + 1024px textures.
// Usage: node decimate.mjs <src.glb> <outName> <targetTris>
import { NodeIO } from '@gltf-transform/core';
import { join, weld, flatten, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const [src, outName, targetArg] = process.argv.slice(2);
const targetTris = Number(targetArg);
const outDir = new URL(`./work/${outName}/`, import.meta.url);
mkdirSync(outDir, { recursive: true });

const io = new NodeIO();
const doc = await io.read(src);
const root = doc.getRoot();
const material = root.listMaterials()[0];
const textures = {
  baseColor: material.getBaseColorTexture(),
  metalRough: material.getMetallicRoughnessTexture(),
  normal: material.getNormalTexture(),
};
material.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    for (const sem of prim.listSemantics()) {
      if (sem !== 'POSITION' && sem !== 'NORMAL' && sem !== 'TEXCOORD_0') prim.setAttribute(sem, null);
    }
  }
}
await doc.transform(flatten(), join({ keepMeshes: false, keepNamed: false }), prune(), dedup());
const countTris = () => root.listMeshes().reduce((sum, m) => sum + m.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0), 0);
console.log('meshes after join', root.listMeshes().length, 'tris', countTris());
await doc.transform(weld());
await MeshoptSimplifier.ready;
// Permissive mode lets edges collapse across the ~500-800 UV seams of these AI meshes; the
// UV/normal attribute weights keep texture distortion at those seams small.
const prim = root.listMeshes()[0].listPrimitives()[0];
const srcPos = prim.getAttribute('POSITION').getArray();
const srcNor = prim.getAttribute('NORMAL').getArray();
const srcUv = prim.getAttribute('TEXCOORD_0').getArray();
const vertexCount = srcPos.length / 3;
const attrs = new Float32Array(vertexCount * 5);
for (let i = 0; i < vertexCount; i++) {
  attrs.set([srcUv[i * 2], srcUv[i * 2 + 1], srcNor[i * 3], srcNor[i * 3 + 1], srcNor[i * 3 + 2]], i * 5);
}
const UV_WEIGHT = Number(process.env.UV_WEIGHT ?? 150);
const ATTRIBUTE_WEIGHTS = [UV_WEIGHT, UV_WEIGHT, 0.4, 0.4, 0.4];
const [simplified, simplifyError] = MeshoptSimplifier.simplifyWithAttributes(
  new Uint32Array(prim.getIndices().getArray()), srcPos, 3, attrs, 5, ATTRIBUTE_WEIGHTS, null,
  targetTris * 3, 0.2, ['Permissive', 'Prune'],
);
// Compact to the vertices still referenced.
const remap = new Int32Array(vertexCount).fill(-1);
const pos = [];
const nor = [];
const uv = [];
const idx = [];
for (const v of simplified) {
  if (remap[v] < 0) {
    remap[v] = pos.length / 3;
    pos.push(srcPos[v * 3], srcPos[v * 3 + 1], srcPos[v * 3 + 2]);
    nor.push(srcNor[v * 3], srcNor[v * 3 + 1], srcNor[v * 3 + 2]);
    uv.push(srcUv[v * 2], srcUv[v * 2 + 1]);
  }
  idx.push(remap[v]);
}
writeFileSync(new URL('geometry.json', outDir), JSON.stringify({ pos, nor, uv, idx }));
console.log('saved', pos.length / 3, 'verts', idx.length / 3, 'tris', 'error', simplifyError.toFixed(4));
const SIZES = { baseColor: 1024, metalRough: 512, normal: 1024 };
for (const [key, tex] of Object.entries(textures)) {
  const buf = await sharp(Buffer.from(tex.getImage())).resize(SIZES[key], SIZES[key]).removeAlpha().jpeg({ quality: key === 'baseColor' ? 88 : 85 }).toBuffer();
  writeFileSync(new URL(`${key}.jpg`, outDir), buf);
  console.log(key, buf.length, 'bytes');
}
// Full-size base colour copy is kept for texture-space fixes (forehead patch).
writeFileSync(new URL('baseColor_src.png', outDir), await sharp(Buffer.from(textures.baseColor.getImage())).resize(2048, 2048).png().toBuffer());
