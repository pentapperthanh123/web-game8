import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODEL_URLS, RIG_NODE_NAMES, type CustomerExpression, type CustomerPoseName } from '@shared/constants/scene';
import { loadGltf } from './modelLoader';
import { disableSkinnedCulling, enableShadows, findRigNode, sanitizeChibiMaterials } from './rigNames';
import { normalizeModelRoot } from '../scene/ModelNormalizer';

export interface CustomerInstance {
  root: THREE.Group;
  /** Morph weight 0..1 of one expression (cheap: a single number write). */
  setExpression: (name: CustomerExpression, weight: number) => void;
}

export interface AnimatedCustomerInstance extends CustomerInstance {
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  dispose: () => void;
}

function findExpressionMesh(root: THREE.Object3D): THREE.Mesh | null {
  const node = findRigNode(root, RIG_NODE_NAMES.EXPRESSION_MESH);
  let found: THREE.Mesh | null = null;
  node?.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!found && mesh.isMesh && mesh.morphTargetDictionary) found = mesh;
  });
  return found;
}

const CUSTOMER_CLIP_ALIASES: Record<CustomerPoseName, readonly string[]> = {
  pose_recline: ['pose_recline', 'recline_bed'],
  pose_nail_sit: ['pose_nail_sit', 'sit_nail'],
  pose_wait_sit: ['pose_wait_sit', 'sit_wait'],
  pose_sofa_sit: ['pose_sofa_sit', 'sit_wait'],
  pose_stand: ['pose_stand', 'idle_stand'],
  idle_stand: ['idle_stand', 'pose_stand'],
  walk: ['walk', 'walk_cycle'],
};

function findCustomerClip(animations: THREE.AnimationClip[], pose: CustomerPoseName): THREE.AnimationClip | null {
  const candidates = CUSTOMER_CLIP_ALIASES[pose] ?? [pose];
  for (const name of candidates) {
    const found = THREE.AnimationClip.findByName(animations, name);
    if (found) return found;
  }
  return null;
}

/**
 * A skinned copy of customer_rigged.glb frozen in one hold pose (pose clips are static,
 * so the mixer is evaluated once and then dropped). Null when the file is missing.
 */
export async function createCustomerInstance(pose: CustomerPoseName): Promise<CustomerInstance | null> {
  const gltf = await loadGltf(MODEL_URLS.CUSTOMER);
  if (!gltf) return null;
  const instance = cloneSkinned(gltf.scene);
  disableSkinnedCulling(instance);
  enableShadows(instance, false);
  sanitizeChibiMaterials(instance);
  const idleClip = findCustomerClip(gltf.animations, 'idle_stand');
  const normalized = normalizeModelRoot(instance, undefined, idleClip);
  const clip = findCustomerClip(gltf.animations, pose);
  if (clip) {
    const mixer = new THREE.AnimationMixer(instance);
    mixer.clipAction(clip).play();
    // Evaluate once and let the mixer go: stopping it would restore the rest pose
    mixer.update(0);
  } else {
    console.warn(`[nail-spa] ${MODEL_URLS.CUSTOMER} has no clip "${pose}", keeping the rest pose`);
  }
  const root = new THREE.Group();
  root.name = `customer_${pose}`;
  root.add(normalized.wrapper);
  const expressionMesh = findExpressionMesh(instance);
  const setExpression = (name: CustomerExpression, weight: number) => {
    const index = expressionMesh?.morphTargetDictionary?.[name];
    if (index === undefined || !expressionMesh?.morphTargetInfluences) return;
    expressionMesh.morphTargetInfluences[index] = weight;
  };
  return { root, setExpression };
}

export interface AnimatedCustomerOptions {
  towelTintHex?: string;
  castShadow?: boolean;
}

function applyPastelTowelTint(root: THREE.Object3D, hex: string): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = mats.map((mat) => {
      if (!mat || (!mat.name.includes('towel_pastel_pink') && !mat.name.includes('mat_customer_towel'))) return mat;
      const next = (mat as THREE.MeshStandardMaterial).clone();
      next.color.set(hex);
      return next;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
  });
}

/**
 * Animated copy of customer_rigged.glb for waiting-area guests who walk from entrance
 * via reception to the 6-seat waiting lounge and sit while waiting for their turn.
 */
export async function createAnimatedCustomerInstance(
  initialClip: CustomerPoseName,
  options: AnimatedCustomerOptions = {}
): Promise<AnimatedCustomerInstance | null> {
  const gltf = await loadGltf(MODEL_URLS.CUSTOMER);
  if (!gltf) return null;
  const instance = cloneSkinned(gltf.scene);
  disableSkinnedCulling(instance);
  enableShadows(instance, options.castShadow ?? false);
  sanitizeChibiMaterials(instance);
  if (options.towelTintHex) {
    applyPastelTowelTint(instance, options.towelTintHex);
  }
  const mixer = new THREE.AnimationMixer(instance);
  const idleClip = findCustomerClip(gltf.animations, 'idle_stand');
  const normalized = normalizeModelRoot(instance, mixer, idleClip);
  const actions = new Map<string, THREE.AnimationAction>();
  gltf.animations.forEach((clip) => {
    actions.set(clip.name, mixer.clipAction(clip));
  });
  // Register canonical aliases so callers can play 'walk' / 'pose_wait_sit' / 'idle_stand' seamlessly
  (Object.keys(CUSTOMER_CLIP_ALIASES) as CustomerPoseName[]).forEach((alias) => {
    if (actions.has(alias)) return;
    const clip = findCustomerClip(gltf.animations, alias);
    if (clip) actions.set(alias, mixer.clipAction(clip));
  });
  const startAction = actions.get(initialClip) ?? actions.get('pose_wait_sit') ?? actions.get('pose_sofa_sit') ?? actions.get('idle_stand');
  startAction?.play();
  mixer.update(0);

  const root = new THREE.Group();
  root.name = 'customer_waiting';
  root.add(normalized.wrapper);
  const expressionMesh = findExpressionMesh(instance);
  const setExpression = (name: CustomerExpression, weight: number) => {
    const index = expressionMesh?.morphTargetDictionary?.[name];
    if (index === undefined || !expressionMesh?.morphTargetInfluences) return;
    expressionMesh.morphTargetInfluences[index] = weight;
  };
  const dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(instance);
  };
  return { root, setExpression, mixer, actions, dispose };
}

/** Anchor points of a posed customer, in her root's space (= station space at the origin). */
export interface CustomerAnchors {
  head: THREE.Vector3 | null;
  headTop: THREE.Vector3 | null;
  face: THREE.Vector3 | null;
  eyeL: THREE.Vector3 | null;
  eyeR: THREE.Vector3 | null;
  nails: (THREE.Vector3 | null)[];
}

function readAnchor(root: THREE.Object3D, authoredName: string): THREE.Vector3 | null {
  const node = findRigNode(root, authoredName);
  if (!node) return null;
  return root.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
}

/** Reads the Anchor_* empties once (the pose is static, so they never move afterwards). */
export function readCustomerAnchors(instance: CustomerInstance): CustomerAnchors {
  const { root } = instance;
  root.updateWorldMatrix(true, true);
  return {
    head: readAnchor(root, RIG_NODE_NAMES.HEAD),
    headTop: readAnchor(root, RIG_NODE_NAMES.ANCHOR_HEAD_TOP),
    face: readAnchor(root, RIG_NODE_NAMES.ANCHOR_FACE),
    eyeL: readAnchor(root, RIG_NODE_NAMES.ANCHOR_EYE_L),
    eyeR: readAnchor(root, RIG_NODE_NAMES.ANCHOR_EYE_R),
    nails: RIG_NODE_NAMES.ANCHOR_NAILS.map((name) => readAnchor(root, name)),
  };
}
