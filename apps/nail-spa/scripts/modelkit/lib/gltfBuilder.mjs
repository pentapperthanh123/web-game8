// Thin wrapper over @gltf-transform/core for building rigged characters and prop sets.
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMaterialsClearcoat, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export class GltfBuilder {
  constructor(sceneName) {
    this.doc = new Document();
    this.buffer = this.doc.createBuffer();
    this.scene = this.doc.createScene(sceneName);
    this.clearcoatExt = this.doc.createExtension(KHRMaterialsClearcoat);
    this.emissiveExt = this.doc.createExtension(KHRMaterialsEmissiveStrength);
  }

  accessor(array, type) {
    return this.doc.createAccessor().setArray(array).setType(type).setBuffer(this.buffer);
  }

  texture(name, jpgBuffer) {
    return this.doc.createTexture(name).setImage(jpgBuffer).setMimeType('image/jpeg');
  }

  /** opts: color [r,g,b,a] linear, roughness, metalness, emissive, emissiveStrength, clearcoat, maps, doubleSided, alpha */
  material(name, opts = {}) {
    const m = this.doc.createMaterial(name)
      .setBaseColorFactor(opts.color ?? [1, 1, 1, 1])
      .setRoughnessFactor(opts.roughness ?? 0.6)
      .setMetallicFactor(opts.metalness ?? 0)
      .setDoubleSided(opts.doubleSided ?? false);
    if (opts.baseColorTexture) m.setBaseColorTexture(opts.baseColorTexture);
    if (opts.metalRoughTexture) m.setMetallicRoughnessTexture(opts.metalRoughTexture);
    if (opts.normalTexture) m.setNormalTexture(opts.normalTexture).setNormalScale(opts.normalScale ?? 1);
    if (opts.emissive) m.setEmissiveFactor(opts.emissive);
    if (opts.emissiveStrength) m.setExtension('KHR_materials_emissive_strength', this.emissiveExt.createEmissiveStrength().setEmissiveStrength(opts.emissiveStrength));
    if (opts.alpha !== undefined) m.setAlphaMode('BLEND');
    if (opts.clearcoat) {
      m.setExtension('KHR_materials_clearcoat', this.clearcoatExt.createClearcoat().setClearcoatFactor(opts.clearcoat).setClearcoatRoughnessFactor(opts.clearcoatRoughness ?? 0.03));
    }
    return m;
  }

  /** geo: { pos, nor, uv?, idx, joints?, weights?, targets?: [{name, pos, nor?}] } */
  mesh(name, geo, material) {
    const prim = this.doc.createPrimitive()
      .setAttribute('POSITION', this.accessor(geo.pos, 'VEC3'))
      .setAttribute('NORMAL', this.accessor(geo.nor, 'VEC3'))
      .setIndices(this.accessor(geo.idx.length > 65535 || geo.pos.length / 3 > 65535 ? Uint32Array.from(geo.idx) : Uint16Array.from(geo.idx), 'SCALAR'))
      .setMaterial(material);
    if (geo.uv) prim.setAttribute('TEXCOORD_0', this.accessor(geo.uv, 'VEC2'));
    if (geo.color) prim.setAttribute('COLOR_0', this.accessor(geo.color, 'VEC3'));
    if (geo.joints) {
      prim.setAttribute('JOINTS_0', this.accessor(geo.joints, 'VEC4'));
      prim.setAttribute('WEIGHTS_0', this.accessor(geo.weights, 'VEC4'));
    }
    const mesh = this.doc.createMesh(name).addPrimitive(prim);
    if (geo.targets?.length) {
      for (const target of geo.targets) {
        const t = this.doc.createPrimitiveTarget(target.name).setAttribute('POSITION', this.accessor(target.pos, 'VEC3'));
        if (target.nor) t.setAttribute('NORMAL', this.accessor(target.nor, 'VEC3'));
        prim.addTarget(t);
      }
      mesh.setWeights(geo.targets.map(() => 0)).setExtras({ targetNames: geo.targets.map((t) => t.name) });
    }
    return mesh;
  }

  node(name, opts = {}) {
    const n = this.doc.createNode(name);
    if (opts.translation) n.setTranslation(opts.translation);
    if (opts.rotation) n.setRotation(opts.rotation);
    if (opts.scale) n.setScale(opts.scale);
    if (opts.mesh) n.setMesh(opts.mesh);
    if (opts.extras) n.setExtras(opts.extras);
    if (opts.parent) opts.parent.addChild(n);
    else this.scene.addChild(n);
    return n;
  }

  /** joints: ordered node list; bindWorld: [x,y,z] world head per joint (rest rotations are identity). */
  skin(name, jointNodes, bindWorld, skeletonRoot) {
    const ibm = new Float32Array(jointNodes.length * 16);
    jointNodes.forEach((_, i) => {
      const [x, y, z] = bindWorld[i];
      ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16);
    });
    const skin = this.doc.createSkin(name).setInverseBindMatrices(this.accessor(ibm, 'MAT4')).setSkeleton(skeletonRoot);
    for (const j of jointNodes) skin.addJoint(j);
    return skin;
  }

  /** tracks: [{ node, path: 'rotation'|'translation'|'scale'|'weights', times: number[], values: number[] }] */
  animation(name, tracks) {
    const anim = this.doc.createAnimation(name);
    for (const track of tracks) {
      const sampler = this.doc.createAnimationSampler()
        .setInput(this.accessor(Float32Array.from(track.times), 'SCALAR'))
        .setOutput(this.accessor(Float32Array.from(track.values), track.path === 'rotation' ? 'VEC4' : track.path === 'weights' ? 'SCALAR' : 'VEC3'))
        .setInterpolation(track.interpolation ?? 'LINEAR');
      anim.addSampler(sampler).addChannel(this.doc.createAnimationChannel().setTargetNode(track.node).setTargetPath(track.path).setSampler(sampler));
    }
    return anim;
  }

  async write(file) {
    mkdirSync(path.dirname(file), { recursive: true });
    await new NodeIO().registerExtensions([KHRMaterialsClearcoat, KHRMaterialsEmissiveStrength]).write(file, this.doc);
  }
}
