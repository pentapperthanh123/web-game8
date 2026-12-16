import * as THREE from 'three';
import { MODEL_NODE_NAMES, NAIL_SEATING, STATION_ANCHORS } from '@shared/constants/scene';
import {
  capsule,
  createGroup,
  createMarker,
  createMesh,
  cylinder,
  emissiveMaterial,
  glossyMaterial,
  roundedBox,
  sphere,
  toonMaterial,
  velvetMaterial,
} from './modelKit';

const COLORS = {
  TABLE_IVORY: '#FFF8EC',
  TABLE_LEG: '#F1E2CF',
  CUSHION_PINK: '#F6B8CB',
  CUSHION_SHEEN: '#FFE6EE',
  SKIN: '#FFD9C4',
  NAIL_NUDE: '#F8D9D2',
  LAMP_SHELL: '#FFFFFF',
  UV_GLOW: '#B38CFF',
  BOTTLE_CAP: '#3B2B33',
} as const;

/**
 * Chibi-scale manicure table. customer_rigged.glb sits on the stool in `pose_nail_sit`
 * (CUSTOMER_PLACEMENT) and her right-hand nails land on the cushion at ~(0.06..0.1, 0.6, 0);
 * the technician stands across the table (+X) where the work clips put both hands.
 */
const TABLE_TOP_Y = 0.5;
const TABLE = { WIDTH: 0.3, DEPTH: 0.56, THICKNESS: 0.04 } as const;
const NAIL_RADIUS = 0.0145;
const POLISH_COLORS = ['#F7A1C4', '#E0344B', '#B79CED', '#8FD8C0'];
/** Polish bottles at 40% size, tucked into the far-left back corner behind the cushion. */
const POLISH_CLUSTER = { POSITION_X: -0.112, POSITION_Z: -0.235, SCALE: 0.4, SPACING: 0.055 } as const;

/** Where the seated customer GLB goes (station-local): facing +X, towards the technician. */
export const CUSTOMER_PLACEMENT = {
  /** Lifted onto the salon's 0.44 m shell armchair (the anchor itself is on the floor). */
  position: [STATION_ANCHORS.nail.customer[0], NAIL_SEATING.CUSTOMER_LIFT_M, STATION_ANCHORS.nail.customer[2]] as [number, number, number],
  rotationY: Math.PI / 2,
} as const;

/** Nail polish spec from the brief: glossy gel, Roughness 0.08, Clearcoat 1.0. */
export const NAIL_MATERIAL_SPEC = { roughness: 0.08, clearcoat: 1 } as const;

function buildTable(): THREE.Group {
  const table = createGroup('nail_table');
  const ivory = glossyMaterial(COLORS.TABLE_IVORY, 0.35, 0.5);
  table.add(createMesh('table_top', roundedBox(TABLE.WIDTH, TABLE.THICKNESS, TABLE.DEPTH, 0.05), ivory, { position: [0, TABLE_TOP_Y, 0] }));
  const legHeight = TABLE_TOP_Y - TABLE.THICKNESS;
  table.add(createMesh('table_leg', cylinder(0.04, 0.055, legHeight, 12), toonMaterial(COLORS.TABLE_LEG), { position: [0, legHeight / 2, 0] }));
  table.add(createMesh('table_foot', cylinder(0.16, 0.18, 0.03, 20), toonMaterial(COLORS.TABLE_LEG), { position: [0, 0.015, 0] }));
  return table;
}

function buildCustomerStool(): THREE.Group {
  const [x, , z] = CUSTOMER_PLACEMENT.position;
  const stool = createGroup('customer_stool', { position: [x, 0, z] });
  const seatTop = 0.29;
  stool.add(createMesh('stool_cushion', cylinder(0.13, 0.12, 0.05, 20), velvetMaterial(COLORS.CUSHION_PINK, COLORS.CUSHION_SHEEN), { position: [0, seatTop - 0.025, 0] }));
  stool.add(createMesh('stool_leg', cylinder(0.03, 0.04, seatTop - 0.05, 10), toonMaterial(COLORS.TABLE_LEG), { position: [0, (seatTop - 0.05) / 2, 0] }));
  stool.add(createMesh('stool_foot', cylinder(0.12, 0.13, 0.025, 18), toonMaterial(COLORS.TABLE_LEG), { position: [0, 0.0125, 0] }));
  return stool;
}

interface FingerSpec {
  x: number;
  z: number;
  length: number;
  yaw: number;
}

// Right hand, palm down, fingers toward the camera (+Z); thumb is nail_1
const FINGERS: FingerSpec[] = [
  { x: -0.075, z: 0.035, length: 0.045, yaw: -0.65 },
  { x: -0.038, z: 0.09, length: 0.06, yaw: -0.08 },
  { x: -0.012, z: 0.1, length: 0.068, yaw: 0 },
  { x: 0.014, z: 0.095, length: 0.062, yaw: 0.06 },
  { x: 0.038, z: 0.08, length: 0.048, yaw: 0.16 },
];

/**
 * Procedural hand with nail_1..nail_5, used only when customer_rigged.glb is missing.
 * Fingers point along +X (across the table) and rest on the cushion.
 */
export function buildFallbackHand(): THREE.Group {
  const hand = createGroup('chibi_hand', { position: [-0.066, TABLE_TOP_Y + 0.084, -0.012], rotation: [0, Math.PI / 2, 0] });
  const skin = toonMaterial(COLORS.SKIN, 0.55);
  hand.add(createMesh('palm', sphere(0.06, 14), skin, { position: [-0.012, 0, 0.02], scale: [1.15, 0.5, 1.05] }));
  hand.add(createMesh('wrist', capsule(0.04, 0.12), skin, { position: [-0.012, -0.004, -0.09], rotation: [Math.PI / 2, 0, 0] }));
  FINGERS.forEach((finger, index) => {
    const fingerGroup = createGroup(`finger_${index + 1}`, { position: [finger.x, 0.004, finger.z], rotation: [0, finger.yaw, 0] });
    fingerGroup.add(createMesh(`finger_${index + 1}_mesh`, capsule(0.015, finger.length), skin, {
      position: [0, 0, finger.length / 2],
      rotation: [Math.PI / 2, 0, 0],
    }));
    const nail = createMesh(
      MODEL_NODE_NAMES.NAILS[index],
      sphere(NAIL_RADIUS, 10),
      glossyMaterial(COLORS.NAIL_NUDE, NAIL_MATERIAL_SPEC.roughness, NAIL_MATERIAL_SPEC.clearcoat),
      { position: [0, 0.012, finger.length * 0.9], scale: [1, 0.38, 1.3] }
    );
    fingerGroup.add(nail);
    hand.add(fingerGroup);
  });
  return hand;
}

function buildCushion(): THREE.Mesh {
  // Capsule laid along X (the forearm direction), flattened to a soft velvet pad
  return createMesh('hand_cushion', capsule(0.05, 0.14), velvetMaterial(COLORS.CUSHION_PINK, COLORS.CUSHION_SHEEN), {
    // Raised so the customer's resting hand touches the velvet
    position: [0.02, TABLE_TOP_Y + TABLE.THICKNESS / 2 + 0.042, 0],
    rotation: [0, 0, Math.PI / 2],
    scale: [0.6, 1, 1.3],
  });
}

function buildUvLamp(): THREE.Group {
  const lamp = createGroup('uv_lamp', { position: [0, TABLE_TOP_Y + TABLE.THICKNESS / 2, -0.19], scale: 0.75 });
  const shell = new THREE.CylinderGeometry(0.1, 0.1, 0.18, 18, 1, true, 0, Math.PI);
  const shellMaterial = glossyMaterial(COLORS.LAMP_SHELL, 0.3, 0.6);
  shellMaterial.side = THREE.DoubleSide;
  lamp.add(createMesh('uv_lamp_shell', shell, shellMaterial, { position: [0, 0, 0], rotation: [0, 0, Math.PI / 2] }));
  lamp.add(createMesh('uv_lamp_base', roundedBox(0.2, 0.012, 0.18, 0.02), toonMaterial(COLORS.LAMP_SHELL), { position: [0, 0.006, 0] }));
  lamp.add(createMesh(MODEL_NODE_NAMES.UV_LAMP_LIGHT, roundedBox(0.14, 0.01, 0.12, 0.02), emissiveMaterial(COLORS.UV_GLOW, 0.6), {
    position: [0, 0.085, 0],
  }));
  return lamp;
}

function buildPolishBottles(): THREE.Group {
  const bottles = createGroup('polish_bottles', {
    position: [POLISH_CLUSTER.POSITION_X, TABLE_TOP_Y + TABLE.THICKNESS / 2, POLISH_CLUSTER.POSITION_Z],
    scale: POLISH_CLUSTER.SCALE,
  });
  POLISH_COLORS.forEach((color, index) => {
    // 2 x 2 cluster (spacing in the unscaled bottle frame)
    const column = index % 2;
    const row = Math.floor(index / 2);
    const bottle = createGroup(MODEL_NODE_NAMES.POLISH_BOTTLES[index], { position: [(column - 0.5) * POLISH_CLUSTER.SPACING, 0, (row - 0.5) * POLISH_CLUSTER.SPACING] });
    bottle.add(createMesh(`polish_${index + 1}_body`, cylinder(0.022, 0.026, 0.05, 12), glossyMaterial(color, 0.1, 1), { position: [0, 0.025, 0] }));
    bottle.add(createMesh(`polish_${index + 1}_cap`, cylinder(0.009, 0.012, 0.05, 8), toonMaterial(COLORS.BOTTLE_CAP, 0.4), { position: [0, 0.075, 0] }));
    bottles.add(bottle);
  });
  return bottles;
}

/** Trạm Làm Nail Cận Cảnh — furniture only; the nails nail_1..nail_5 belong to the customer model. */
export function buildNailStation(): THREE.Group {
  const root = createGroup(MODEL_NODE_NAMES.NAIL_ROOT);
  root.add(buildTable());
  root.add(buildCustomerStool());
  root.add(buildCushion());
  root.add(buildUvLamp());
  root.add(buildPolishBottles());
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_NAIL_HAND_TARGET, STATION_ANCHORS.nail.handTarget));
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_CUSTOMER_NAIL_SIT, STATION_ANCHORS.nail.customer));
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_TECH_NAIL_STAND, STATION_ANCHORS.nail.technician));
  return root;
}

