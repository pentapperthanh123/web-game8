import * as THREE from 'three';
import { MODEL_NODE_NAMES, STATION_ANCHORS } from '@shared/constants/scene';
import { capsule, createGroup, createMarker, createMesh, cylinder, metalMaterial, roundedBox, sphere, toonMaterial, velvetMaterial } from './modelKit';
import { buildReclineBed } from './reclineBedModel';

const COLORS = {
  BED_BASE: '#EBD9C6',
  LEATHER: '#FFF5F8',
  PILLOW: '#F6C2D3',
  TOWEL: '#BFE3D8',
  STEAMER_BODY: '#FFFFFF',
  STEAMER_POLE: '#D9DEE6',
} as const;

/** Steamer behind the guest's head; its nozzle leans over the face (station-local). */
const STEAMER = { POSITION: [0.16, 0, -0.95] as [number, number, number], TANK_Y: 0.92 } as const;
export const STEAM_NOZZLE_LOCAL = new THREE.Vector3(0.06, 1.0, -0.42);
/** Fallback face point for the reclined customer (matches customer_rigged.glb `pose_recline`). */
export const FACIAL_FACE_LOCAL = new THREE.Vector3(0, 0.72, -0.2);

function buildHeadrest(): THREE.Group {
  const headrest = createGroup('facial_headrest');
  headrest.add(createMesh('headrest_post', roundedBox(0.22, 0.16, 0.2, 0.05), toonMaterial(COLORS.BED_BASE), { position: [0, 0.27, -0.45] }));
  headrest.add(createMesh('headrest_pillow', capsule(0.065, 0.2), velvetMaterial(COLORS.PILLOW, '#FFE6EE'), {
    position: [0, 0.37, -0.45],
    rotation: [0, 0, Math.PI / 2],
    scale: [0.75, 1, 1.4],
  }));
  headrest.add(createMesh('bed_towel', roundedBox(0.4, 0.025, 0.24, 0.012), toonMaterial(COLORS.TOWEL, 0.95), { position: [0, 0.39, 0.64], rotation: [-0.35, 0, 0] }));
  return headrest;
}

function buildSteamer(): THREE.Group {
  const steamer = createGroup('face_steamer', { position: STEAMER.POSITION });
  const pole = metalMaterial(COLORS.STEAMER_POLE, 0.3);
  const body = toonMaterial(COLORS.STEAMER_BODY, 0.3);
  steamer.add(createMesh('steamer_foot', cylinder(0.14, 0.16, 0.03, 16), pole, { position: [0, 0.015, 0] }));
  steamer.add(createMesh('steamer_pole', cylinder(0.015, 0.015, STEAMER.TANK_Y, 8), pole, { position: [0, STEAMER.TANK_Y / 2, 0] }));
  steamer.add(createMesh('steamer_tank', sphere(0.08, 14), body, { position: [0, STEAMER.TANK_Y, 0], scale: [1, 1.15, 1] }));
  const nozzle = STEAM_NOZZLE_LOCAL.clone().sub(new THREE.Vector3(...STEAMER.POSITION));
  const arm = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, STEAMER.TANK_Y + 0.06, 0),
    new THREE.Vector3(nozzle.x * 0.5, STEAMER.TANK_Y + 0.14, nozzle.z * 0.45),
    nozzle.clone(),
  ]);
  steamer.add(createMesh('steamer_arm', new THREE.TubeGeometry(arm, 12, 0.016, 8, false), body));
  steamer.add(createMesh('steamer_head', cylinder(0.03, 0.022, 0.05, 12), body, { position: nozzle.toArray() as [number, number, number], rotation: [-0.6, 0, 0] }));
  steamer.add(createMarker(MODEL_NODE_NAMES.STEAMER_NOZZLE, nozzle.toArray() as [number, number, number]));
  return steamer;
}

/** Trạm Spa Mặt: reclined facial bed (headrest instead of a basin) + steamer. */
export function buildFacialStation(): THREE.Group {
  const root = createGroup(MODEL_NODE_NAMES.FACIAL_ROOT);
  root.add(buildReclineBed('facial_bed', { base: COLORS.BED_BASE, leather: COLORS.LEATHER }));
  root.add(buildHeadrest());
  root.add(buildSteamer());
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_CUSTOMER_LIE, [0, 0, 0]));
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_TECH_STAND, STATION_ANCHORS.facial.technician));
  return root;
}
