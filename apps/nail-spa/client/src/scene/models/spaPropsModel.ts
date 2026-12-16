import * as THREE from 'three';
import { MODEL_NODE_NAMES } from '@shared/constants/scene';
import { capsule, createGroup, createMesh, cylinder, metalMaterial, roundedBox, sphere, toonMaterial } from './modelKit';

const COLORS = {
  CUCUMBER_SKIN: '#5FA35A',
  CUCUMBER_FLESH: '#D7F0C2',
  CUCUMBER_SEEDS: '#B9DFA0',
  MASK_GOLD: '#E8C26A',
  DRYER_BODY: '#F6B8CB',
  DRYER_NOZZLE: '#FFFFFF',
  PETAL: '#F7A8C4',
  CHROME: '#D9DEE6',
  SHOWER_FACE: '#FFFFFF',
  FILE_EMERY: '#F2A7BE',
  FILE_CORE: '#FFF3E4',
  BRUSH_HANDLE: '#3B2B33',
  BRUSH_FERRULE: '#E8C26A',
  BRUSH_TIP: '#F7A1C4',
} as const;

/** Spacing of the props row in the exported file (each prop keeps its own origin). */
const ROW_SPACING = 0.18;

function buildCucumberSlice(): THREE.Group {
  const slice = createGroup(MODEL_NODE_NAMES.CUCUMBER_SLICE);
  slice.add(createMesh('cucumber_rim', cylinder(0.035, 0.035, 0.008, 16), toonMaterial(COLORS.CUCUMBER_SKIN, 0.6), { position: [0, 0.004, 0] }));
  slice.add(createMesh('cucumber_flesh', cylinder(0.03, 0.03, 0.0085, 16), toonMaterial(COLORS.CUCUMBER_FLESH, 0.5), { position: [0, 0.0045, 0] }));
  slice.add(createMesh('cucumber_core', cylinder(0.012, 0.012, 0.009, 10), toonMaterial(COLORS.CUCUMBER_SEEDS, 0.5), { position: [0, 0.0048, 0] }));
  return slice;
}

/**
 * Face-mask shell: a spherical cap slightly larger than the guest's head, so it wraps the face.
 * Origin at the centre of its rim (bottom centre); the sphere it was cut from is centred
 * FACE_MASK_CENTER_OFFSET below the origin. The facial station retints and fades it per service.
 */
export const FACE_MASK_SHELL = {
  RADIUS: 0.137,
  CAP_ANGLE: 0.95,
} as const;
const FACE_MASK_RIM_Y = FACE_MASK_SHELL.RADIUS * Math.cos(FACE_MASK_SHELL.CAP_ANGLE);

function buildFaceMask(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(FACE_MASK_SHELL.RADIUS, 20, 8, 0, Math.PI * 2, 0, FACE_MASK_SHELL.CAP_ANGLE);
  geometry.translate(0, -FACE_MASK_RIM_Y, 0);
  return createMesh(MODEL_NODE_NAMES.FACE_MASK_GOLD, geometry, metalMaterial(COLORS.MASK_GOLD, 0.32));
}

/** Distance from the mask origin (rim centre) down to the sphere centre it was cut from. */
export const FACE_MASK_CENTER_OFFSET = FACE_MASK_RIM_Y;

function buildFlowerPetal(): THREE.Mesh {
  return createMesh(MODEL_NODE_NAMES.FLOWER_PETAL, sphere(0.03, 8), toonMaterial(COLORS.PETAL, 0.5), { position: [0, 0.004, 0], scale: [1, 0.14, 0.62] });
}

/*
 * Hand tools: origin at the grip, working end towards -Z, top side +Y. The technician's
 * Socket_Hand.R has an identity rest rotation, so with the forearm raised to work the
 * -Z axis points down/forward onto the guest.
 */

function buildHairDryer(): THREE.Group {
  const dryer = createGroup(MODEL_NODE_NAMES.HAIR_DRYER);
  const body = toonMaterial(COLORS.DRYER_BODY, 0.45);
  dryer.add(createMesh('dryer_handle', capsule(0.018, 0.09), body));
  dryer.add(createMesh('dryer_body', capsule(0.036, 0.08), body, { position: [0, 0.085, 0.01], rotation: [Math.PI / 2, 0, 0] }));
  dryer.add(createMesh('dryer_nozzle', cylinder(0.024, 0.03, 0.04, 12), toonMaterial(COLORS.DRYER_NOZZLE), { position: [0, 0.085, -0.07], rotation: [Math.PI / 2, 0, 0] }));
  return dryer;
}

function buildShowerHead(): THREE.Group {
  const shower = createGroup(MODEL_NODE_NAMES.SHOWER_HEAD);
  const chrome = metalMaterial(COLORS.CHROME, 0.2);
  shower.add(createMesh('shower_handle', cylinder(0.011, 0.013, 0.11, 10), chrome, { position: [0, 0, -0.01], rotation: [Math.PI / 2, 0, 0] }));
  shower.add(createMesh('shower_head', cylinder(0.032, 0.026, 0.018, 16), chrome, { position: [0, -0.004, -0.08] }));
  shower.add(createMesh('shower_face', cylinder(0.026, 0.026, 0.004, 16), toonMaterial(COLORS.SHOWER_FACE, 0.3), { position: [0, -0.014, -0.08] }));
  return shower;
}

function buildNailFile(): THREE.Group {
  const file = createGroup(MODEL_NODE_NAMES.NAIL_FILE);
  file.add(createMesh('file_core', roundedBox(0.014, 0.002, 0.11, 0.006), toonMaterial(COLORS.FILE_CORE, 0.8), { position: [0, 0, -0.03] }));
  file.add(createMesh('file_emery', roundedBox(0.013, 0.0035, 0.07, 0.006), toonMaterial(COLORS.FILE_EMERY, 0.95), { position: [0, 0, -0.045] }));
  return file;
}

function buildNailBrush(): THREE.Group {
  const brush = createGroup(MODEL_NODE_NAMES.NAIL_BRUSH);
  brush.add(createMesh('brush_handle', cylinder(0.0045, 0.006, 0.08, 8), toonMaterial(COLORS.BRUSH_HANDLE, 0.4), { position: [0, 0, -0.005], rotation: [Math.PI / 2, 0, 0] }));
  brush.add(createMesh('brush_ferrule', cylinder(0.0042, 0.0045, 0.012, 8), metalMaterial(COLORS.BRUSH_FERRULE, 0.3), { position: [0, 0, -0.051], rotation: [Math.PI / 2, 0, 0] }));
  brush.add(createMesh('brush_tip', new THREE.ConeGeometry(0.004, 0.014, 8), toonMaterial(COLORS.BRUSH_TIP, 0.2), { position: [0, 0, -0.064], rotation: [-Math.PI / 2, 0, 0] }));
  return brush;
}

/**
 * Phụ kiện Spa (spa_tools): face props + hand tools, laid out in a row so the export keeps
 * every origin; consumers clone a prop by name and reset its position (useSpaPropClone).
 */
export function buildSpaTools(): THREE.Group {
  const root = createGroup(MODEL_NODE_NAMES.TOOLS_ROOT);
  const props: THREE.Object3D[] = [
    buildCucumberSlice(),
    buildFaceMask(),
    buildFlowerPetal(),
    buildHairDryer(),
    buildShowerHead(),
    buildNailFile(),
    buildNailBrush(),
  ];
  props.forEach((prop, index) => {
    prop.position.x += index * ROW_SPACING;
    root.add(prop);
  });
  return root;
}
