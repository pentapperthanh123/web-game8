import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableShadows } from './rigNames';

export type ModelSource = 'glb' | 'procedural';

export interface LoadedModel {
  root: THREE.Group;
  source: ModelSource;
}

/** One top-level group of a (possibly multi-object) GLB, with the procedural builder that mirrors it. */
export interface StationModelSource {
  url: string;
  nodeName: string;
  buildFallback: () => THREE.Group;
}

const HTML_CONTENT_TYPE = 'text/html';
const gltfCache = new Map<string, Promise<GLTF | null>>();
const modelCache = new Map<string, Promise<LoadedModel>>();
const existenceCache = new Map<string, Promise<boolean>>();

/**
 * True only for a real binary asset. Vite's dev server answers unknown paths with
 * index.html (200), so the content type is checked too.
 */
export function assetExists(url: string): Promise<boolean> {
  const cached = existenceCache.get(url);
  if (cached) return cached;
  const probe = fetch(url, { method: 'HEAD' })
    .then((response) => response.ok && !(response.headers.get('content-type') ?? '').includes(HTML_CONTENT_TYPE))
    .catch(() => false);
  existenceCache.set(url, probe);
  return probe;
}

/** Parsed GLB shared by every caller (null when the file is missing or broken). */
export function loadGltf(url: string): Promise<GLTF | null> {
  const cached = gltfCache.get(url);
  if (cached) return cached;
  const pending = assetExists(url).then(async (exists) => {
    if (!exists) return null;
    try {
      return await new GLTFLoader().loadAsync(url);
    } catch (error) {
      console.warn(`[nail-spa] ${url} failed to parse, using procedural models`, error);
      return null;
    }
  });
  gltfCache.set(url, pending);
  return pending;
}

function asGroup(object: THREE.Object3D): THREE.Group {
  if (object instanceof THREE.Group) return object;
  const group = new THREE.Group();
  group.name = object.name;
  group.add(object);
  return group;
}

async function loadOrBuild(source: StationModelSource): Promise<LoadedModel> {
  const gltf = await loadGltf(source.url);
  const node = gltf?.scene.getObjectByName(source.nodeName);
  if (!node) {
    if (gltf) console.warn(`[nail-spa] ${source.url} has no "${source.nodeName}", using the procedural model`);
    const fallback = source.buildFallback();
    enableShadows(fallback, true);
    return { root: fallback, source: 'procedural' };
  }
  // Groups are laid out side by side in the file; each consumer uses its own station frame
  node.removeFromParent();
  node.position.set(0, 0, 0);
  enableShadows(node, true);
  return { root: asGroup(node), source: 'glb' };
}

/**
 * GLB group when the file provides it, otherwise the procedural stylized fallback with the
 * same object names. Cached per url + group for the page lifetime (each group is used once).
 */
export function loadStationModel(source: StationModelSource): Promise<LoadedModel> {
  const key = `${source.url}#${source.nodeName}`;
  const cached = modelCache.get(key);
  if (cached) return cached;
  const pending = loadOrBuild(source);
  modelCache.set(key, pending);
  return pending;
}

/** Collects named meshes; GLB exporters sometimes wrap meshes in a same-named group. */
export function findMesh(root: THREE.Object3D, name: string): THREE.Mesh | null {
  const node = root.getObjectByName(name);
  if (!node) return null;
  if ((node as THREE.Mesh).isMesh) return node as THREE.Mesh;
  let found: THREE.Mesh | null = null;
  node.traverse((child) => {
    if (!found && (child as THREE.Mesh).isMesh) found = child as THREE.Mesh;
  });
  return found;
}

/** Deep copy with cloned materials, so the copy can be retinted without touching the source. */
export function cloneWithMaterials(source: THREE.Object3D): THREE.Object3D {
  const copy = source.clone(true);
  copy.position.set(0, 0, 0);
  copy.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((material) => material.clone()) : mesh.material.clone();
  });
  return copy;
}
