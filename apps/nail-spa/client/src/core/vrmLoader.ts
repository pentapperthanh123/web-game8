import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import { CHARACTER_TUNING, MODEL_URLS, RIG_NODE_NAMES, TECHNICIAN_SEATED_CLIP } from '@shared/constants/scene';
import { buildChibiTechnician, buildOutfitAccessory, type ChibiRig } from '../scene/models/chibiTechnician';
import { assetExists, loadGltf } from './modelLoader';
import { disableSkinnedCulling, enableShadows, findRigNode, sanitizeChibiMaterials } from './rigNames';
import { normalizeModelRoot } from '../scene/ModelNormalizer';
import type { CharacterModelId, OutfitId } from '@shared/core/types';

type ResolvedOutfit = Exclude<OutfitId, 'concept'>;

/** technician_rigged.glb instance: clips are cross-faded by characterPose.ts. */
export interface RiggedCharacter {
  kind: 'rigged';
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  /** Clip currently faded in (mutated by the animator, never re-rendered). */
  currentClip: string | null;
  toolSocket: THREE.Object3D | null;
}

export type LoadedCharacter =
  | { kind: 'procedural'; rig: ChibiRig }
  | { kind: 'vrm'; root: THREE.Group; vrm: VRM }
  | { kind: 'gltf'; root: THREE.Group }
  | RiggedCharacter;

const DEFAULT_VRM_HEAD_RADIUS = 0.13;

function createVrmLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  return loader;
}

/** Scale a loaded model to chibi height with its feet on y = 0. */
function normalizeHeight(object: THREE.Object3D, targetHeight: number): void {
  const box = new THREE.Box3().setFromObject(object);
  const height = box.max.y - box.min.y;
  if (height <= 0) return;
  object.scale.multiplyScalar(targetHeight / height);
  const scaledBox = new THREE.Box3().setFromObject(object);
  object.position.y -= scaledBox.min.y;
}

function wrap(object: THREE.Object3D): THREE.Group {
  const root = new THREE.Group();
  root.name = 'character_root';
  root.add(object);
  return root;
}

async function loadModelFile(url: string, outfit: ResolvedOutfit): Promise<LoadedCharacter> {
  const gltf = await createVrmLoader().loadAsync(url);
  const vrm = gltf.userData.vrm as VRM | undefined;
  if (!vrm) {
    normalizeHeight(gltf.scene, CHARACTER_TUNING.VRM_TARGET_HEIGHT);
    return { kind: 'gltf', root: wrap(gltf.scene) };
  }
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((object) => {
    object.frustumCulled = false;
  });
  normalizeHeight(vrm.scene, CHARACTER_TUNING.VRM_TARGET_HEIGHT);
  const headBone = vrm.humanoid?.getNormalizedBoneNode('head');
  if (headBone) {
    // Accessory lives in bone space: undo the normalisation scale so it keeps a chibi size
    const accessory = buildOutfitAccessory(outfit, DEFAULT_VRM_HEAD_RADIUS / vrm.scene.scale.x);
    headBone.add(accessory);
  }
  return { kind: 'vrm', root: wrap(vrm.scene), vrm };
}

const PELVIS_BONE_NAME = 'Pelvis';
const SPINE_BONE_NAME = 'Spine';
const CLOTH_ARM_CLEANUP_MAX_Y = 0.515;
const CLOTH_PELVIS_CUTOFF_Y = 0.455;
const ARM_BONE_PATTERN = /(UpperArm|Forearm|Hand)\.(L|R)/;

/** Removes stray arm/hand skinning weights from skirt/waist cloth below chest height so reaching never pulls skirt triangles. */
function sanitizeTechnicianClothWeights(instance: THREE.Object3D): void {
  instance.traverse((node) => {
    const skinned = node as THREE.SkinnedMesh;
    if (!skinned.isSkinnedMesh || !skinned.skeleton) return;
    const matName = Array.isArray(skinned.material)
      ? skinned.material.map((m) => m.name).join(',')
      : skinned.material?.name ?? '';
    if (!matName.includes('cloth')) return;

    const bones = skinned.skeleton.bones;
    const pelvisIdx = bones.findIndex((b) => b.name === PELVIS_BONE_NAME);
    const spineIdx = bones.findIndex((b) => b.name === SPINE_BONE_NAME);
    if (pelvisIdx < 0 && spineIdx < 0) return;

    const badIndices = new Set<number>();
    bones.forEach((b, idx) => {
      if (ARM_BONE_PATTERN.test(b.name)) badIndices.add(idx);
    });
    if (badIndices.size === 0) return;

    const geo = skinned.geometry.clone();
    skinned.geometry = geo;
    const posAttr = geo.getAttribute('position');
    const idxAttr = geo.getAttribute('skinIndex');
    const wtAttr = geo.getAttribute('skinWeight');
    if (!posAttr || !idxAttr || !wtAttr) return;

    for (let v = 0; v < posAttr.count; v += 1) {
      const y = posAttr.getY(v);
      if (y >= CLOTH_ARM_CLEANUP_MAX_Y) continue;
      let hasArmWeight = false;
      for (let k = 0; k < 4; k += 1) {
        if (wtAttr.getComponent(v, k) > 0.001 && badIndices.has(idxAttr.getComponent(v, k))) {
          hasArmWeight = true;
          break;
        }
      }
      if (!hasArmWeight) continue;

      const fallbackIdx = y < CLOTH_PELVIS_CUTOFF_Y && pelvisIdx >= 0 ? pelvisIdx : Math.max(0, spineIdx >= 0 ? spineIdx : pelvisIdx);
      idxAttr.setXYZW(v, fallbackIdx, 0, 0, 0);
      wtAttr.setXYZW(v, 1, 0, 0, 0);
    }
    idxAttr.needsUpdate = true;
    wtAttr.needsUpdate = true;
  });
}

const TECH_CLIP_FALLBACKS: Record<string, string> = {
  idle: 'idle_welcome',
  walk: 'walk_cycle',
  nail_prep: 'nail_work',
  nail_file: 'nail_work',
  nail_paint: 'nail_work',
  nail_detail: 'nail_work',
  nail_cure: 'nail_work',
  nail_showcase: 'nail_work',
  wash_rinse: 'wash_work',
  wash_massage: 'wash_work',
  wash_acupressure: 'wash_work',
  wash_halo_rinse: 'wash_work',
  wash_warm_towel: 'wash_work',
  wash_dry: 'wash_work',
  spa_steam: 'spa_work',
  spa_mask: 'spa_work',
  spa_massage: 'spa_work',
  spa_finish: 'spa_work',
};

const CUSTOMER_SEATED_CLIP_NAMES = ['sit_nail', 'pose_nail_sit'] as const;
const ROTATION_TRACK_SUFFIX = '.quaternion';

/**
 * technician_rigged.glb has no seated clip, so the customer's sit_nail is borrowed. Both rigs share
 * bone names; only rotation tracks are kept, so the customer's bone offsets never reshape the technician.
 */
async function loadSeatedClip(): Promise<THREE.AnimationClip | null> {
  const customer = await loadGltf(MODEL_URLS.CUSTOMER);
  if (!customer) return null;
  const source = CUSTOMER_SEATED_CLIP_NAMES.map((name) => THREE.AnimationClip.findByName(customer.animations, name)).find(Boolean);
  if (!source) return null;
  const tracks = source.tracks.filter((track) => track.name.endsWith(ROTATION_TRACK_SUFFIX)).map((track) => track.clone());
  return new THREE.AnimationClip(TECHNICIAN_SEATED_CLIP, source.duration, tracks);
}

/** Fresh skinned copy of the cached technician GLB (null when the file is missing). */
async function loadRiggedTechnician(): Promise<RiggedCharacter | null> {
  const gltf = await loadGltf(MODEL_URLS.TECHNICIAN);
  if (!gltf) return null;
  const instance = cloneSkinned(gltf.scene);
  sanitizeTechnicianClothWeights(instance);
  disableSkinnedCulling(instance);
  enableShadows(instance, false);
  sanitizeChibiMaterials(instance);
  const mixer = new THREE.AnimationMixer(instance);
  const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  Object.entries(TECH_CLIP_FALLBACKS).forEach(([alias, target]) => {
    if (actions.has(alias)) return;
    const action = actions.get(target);
    if (action) actions.set(alias, action);
  });
  if (!actions.has(TECHNICIAN_SEATED_CLIP)) {
    const seated = await loadSeatedClip();
    if (seated) actions.set(TECHNICIAN_SEATED_CLIP, mixer.clipAction(seated));
  }
  const idleClip =
    THREE.AnimationClip.findByName(gltf.animations, 'idle_welcome') ??
    THREE.AnimationClip.findByName(gltf.animations, 'idle') ??
    gltf.animations[0] ??
    null;
  const normalized = normalizeModelRoot(instance, mixer, idleClip);
  return {
    kind: 'rigged',
    root: wrap(normalized.wrapper),
    mixer,
    actions,
    currentClip: null,
    toolSocket: findRigNode(instance, RIG_NODE_NAMES.SOCKET_HAND_R),
  };
}

function buildProcedural(outfit: ResolvedOutfit): LoadedCharacter {
  return { kind: 'procedural', rig: buildChibiTechnician(outfit) };
}

/**
 * Character source by model id. Any failure (missing default VRM, broken upload)
 * falls back to the procedural chibi in a modest spa robe.
 */
export async function loadCharacter(
  modelId: CharacterModelId,
  outfit: ResolvedOutfit,
  customModelUrl: string | null
): Promise<LoadedCharacter> {
  try {
    if (modelId === 'chibiRigged') {
      const rigged = await loadRiggedTechnician();
      if (rigged) return rigged;
    }
    if (modelId === 'customUpload' && customModelUrl) return await loadModelFile(customModelUrl, outfit);
    if (modelId === 'chibiVrm' && (await assetExists(MODEL_URLS.DEFAULT_VRM))) return await loadModelFile(MODEL_URLS.DEFAULT_VRM, outfit);
  } catch (error) {
    console.warn('[nail-spa] Character model failed to load, using procedural chibi', error);
  }
  return buildProcedural(outfit);
}

export function disposeCharacter(character: LoadedCharacter): void {
  if (character.kind === 'rigged') {
    // Geometry and materials are shared with the cached GLB: release only the animation state
    character.mixer.stopAllAction();
    character.mixer.uncacheRoot(character.mixer.getRoot());
    return;
  }
  if (character.kind === 'vrm') {
    VRMUtils.deepDispose(character.root);
    return;
  }
  const root = character.kind === 'procedural' ? character.rig.root : character.root;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material.dispose());
  });
}
