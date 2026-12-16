import * as THREE from 'three';
import { MODEL_NODE_NAMES, STATION_ANCHORS } from '@shared/constants/scene';
import type { HerbBottleId } from '@shared/core/types';
import {
  capsule,
  createGroup,
  createMarker,
  createMesh,
  cylinder,
  glossyMaterial,
  latheBowl,
  metalMaterial,
  roundedBox,
  sphere,
  toonMaterial,
  velvetMaterial,
} from './modelKit';
import { buildReclineBed, RECLINE_BED } from './reclineBedModel';

const COLORS = {
  LEATHER_CREAM: '#F4E4CF',
  BED_BASE: '#E8D3BC',
  CERAMIC: '#FBFBFA',
  NECK_PILLOW: '#F7BFD0',
  ROSE_GOLD: '#E8B4A0',
  WATER: '#BFE8FF',
  WOOD: '#C89B6D',
  WOOD_DARK: '#9C7148',
  HERB_PASTE: '#8DA65A',
  BASKET: '#D2A774',
  CAP: '#FFFFFF',
  TOWEL_A: '#FFFFFF',
  TOWEL_B: '#BFE3D8',
  WARM_TOWEL: '#FFF1E2',
  CHROME: '#D9DEE6',
} as const;

/** Herbal shampoo bottles on the top shelf: bồ kết (amber), sả chanh (yellow-green), hoa hồng (pastel pink). */
export const HERB_BOTTLE_COLORS: Record<HerbBottleId, string> = {
  boket: '#B9772F',
  sachanh: '#C8D65A',
  hoahong: '#F5A9C4',
};
const HERB_BOTTLE_ORDER: HerbBottleId[] = ['boket', 'sachanh', 'hoahong'];

/**
 * Porcelain basin built into the bed, under the guest's head. Diameter 0.62 m across (X),
 * 0.28 m deep; slightly shorter front-to-back so the near rim clears the guest's shoulders.
 */
export const BASIN = {
  CENTER_Z: STATION_ANCHORS.hairWash.basinCenter[2],
  RIM_Y: STATION_ANCHORS.hairWash.basinCenter[1],
  RADIUS: 0.31,
  DEPTH: 0.28,
  LIP: 0.022,
  SCALE_Z: 0.85,
  /** Water level below the rim. */
  WATER_DROP: 0.12,
} as const;
/** Water-fall halo ring hanging over the guest's hair. */
export const WATER_HALO = { Y: 0.93, Z: BASIN.CENTER_Z, RADIUS: 0.17, TUBE: 0.011 } as const;
const BACK_POST_Z = BASIN.CENTER_Z - BASIN.RADIUS * BASIN.SCALE_Z - 0.07;
const POST_TOP_Y = WATER_HALO.Y + 0.08;
const GUEST_HEAD_CENTER: [number, number, number] = [-0.03, 0.61, -0.37];
const SHELF = {
  POSITION: [0.62, 0, 0] as [number, number, number],
  WIDTH: 0.42,
  DEPTH: 0.18,
  TIER_Y: [0.16, 0.4, 0.64],
  BOARD: 0.024,
} as const;

/** Radius of the bowl's inner wall at a given depth below the rim (matches latheBowl's profile). */
function bowlRadiusAtDepth(depthBelowRim: number): number {
  const ratio = THREE.MathUtils.clamp(depthBelowRim / BASIN.DEPTH, 0, 1);
  return Math.sin(Math.acos(ratio)) * BASIN.RADIUS;
}

function buildBasin(): THREE.Group {
  const basin = createGroup('hair_wash_basin', { position: [0, 0, BASIN.CENTER_Z] });
  const ceramic = glossyMaterial(COLORS.CERAMIC, 0.15, 0.8);
  const bottomY = BASIN.RIM_Y - BASIN.DEPTH - BASIN.LIP;
  basin.add(createMesh('basin_pedestal', cylinder(0.14, 0.18, bottomY - RECLINE_BED.BASE_HEIGHT + 0.02, 18), ceramic, {
    position: [0, (bottomY + RECLINE_BED.BASE_HEIGHT) / 2, 0],
  }));
  const bowlMaterial = ceramic.clone();
  // The bowl interior is seen from above: render both faces of the open lathe
  bowlMaterial.side = THREE.DoubleSide;
  basin.add(createMesh('basin_bowl', latheBowl(BASIN.RADIUS, BASIN.DEPTH, BASIN.LIP), bowlMaterial, {
    position: [0, BASIN.RIM_Y, 0],
    scale: [1, 1, BASIN.SCALE_Z],
  }));
  const waterRadius = bowlRadiusAtDepth(BASIN.WATER_DROP) - 0.008;
  basin.add(createMesh(MODEL_NODE_NAMES.WATER_SURFACE, new THREE.CircleGeometry(waterRadius, 24).rotateX(-Math.PI / 2), glossyMaterial(COLORS.WATER, 0.05, 1), {
    position: [0, BASIN.RIM_Y - BASIN.WATER_DROP, 0],
    scale: [1, 1, BASIN.SCALE_Z],
  }));
  basin.add(createMesh(MODEL_NODE_NAMES.NECK_PILLOW, capsule(0.04, 0.2), velvetMaterial(COLORS.NECK_PILLOW, '#FFE3EC'), {
    position: [0, BASIN.RIM_Y + 0.02, BASIN.RADIUS * BASIN.SCALE_Z - 0.01],
    rotation: [0, 0, Math.PI / 2],
  }));
  return basin;
}

/** Back post with the rose-gold halo ring on an arm, and the hand shower docked on its side. */
function buildHaloRig(): THREE.Group {
  const rig = createGroup('water_halo_rig');
  // Half-metal so the rose gold stays warm without an environment map
  const roseGold = toonMaterial(COLORS.ROSE_GOLD, 0.3, 0.55);
  rig.add(createMesh('halo_post', cylinder(0.022, 0.03, POST_TOP_Y, 12), roseGold, { position: [0, POST_TOP_Y / 2, BACK_POST_Z] }));
  const ringBackZ = WATER_HALO.Z - WATER_HALO.RADIUS;
  const armLength = ringBackZ - BACK_POST_Z;
  rig.add(createMesh('halo_arm', cylinder(0.012, 0.012, armLength, 8), roseGold, {
    position: [0, POST_TOP_Y - 0.03, BACK_POST_Z + armLength / 2],
    rotation: [Math.PI / 2, 0, 0],
  }));
  rig.add(createMesh(MODEL_NODE_NAMES.WATER_HALO_RING, new THREE.TorusGeometry(WATER_HALO.RADIUS, WATER_HALO.TUBE, 8, 40).rotateX(Math.PI / 2), roseGold, {
    position: [0, WATER_HALO.Y, WATER_HALO.Z],
  }));
  rig.add(buildDockedShower(roseGold));
  return rig;
}

/** tool_shower_head resting in its holder; the station hides it while the technician holds hers. */
function buildDockedShower(roseGold: THREE.Material): THREE.Group {
  const dockY = 0.74;
  const dock = createGroup('shower_dock', { position: [0.05, dockY, BACK_POST_Z + 0.02] });
  dock.add(createMesh('shower_holder', roundedBox(0.04, 0.03, 0.03, 0.01), roseGold, { position: [-0.015, 0, 0] }));
  const chrome = metalMaterial(COLORS.CHROME, 0.2);
  const shower = createGroup(MODEL_NODE_NAMES.SHOWER_HEAD, { position: [0.02, 0.02, 0], rotation: [-Math.PI / 2, 0, 0] });
  shower.add(createMesh('dock_shower_handle', cylinder(0.011, 0.013, 0.11, 10), chrome, { position: [0, 0, -0.01], rotation: [Math.PI / 2, 0, 0] }));
  shower.add(createMesh('dock_shower_face', cylinder(0.032, 0.026, 0.02, 16), chrome, { position: [0, -0.004, -0.08] }));
  dock.add(shower);
  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, -0.04, 0),
    new THREE.Vector3(0.05, -0.25, 0.02),
    new THREE.Vector3(0.02, -0.5, 0),
    new THREE.Vector3(-0.03, -dockY + 0.24, 0),
  ]);
  dock.add(createMesh('shower_hose', new THREE.TubeGeometry(hose, 14, 0.007, 6, false), chrome));
  dock.add(createMarker(MODEL_NODE_NAMES.FAUCET_TIP, [0.02, 0.12, 0]));
  return dock;
}

function buildHerbBottle(id: HerbBottleId, x: number, topY: number): THREE.Group {
  const bottle = createGroup(MODEL_NODE_NAMES.HERB_BOTTLES[id], { position: [x, topY, 0] });
  const glass = glossyMaterial(HERB_BOTTLE_COLORS[id], 0.12, 1);
  bottle.add(createMesh(`${id}_body`, cylinder(0.03, 0.032, 0.11, 14), glass, { position: [0, 0.055, 0] }));
  bottle.add(createMesh(`${id}_shoulder`, sphere(0.03, 12), glass, { position: [0, 0.11, 0], scale: [1, 0.45, 1] }));
  bottle.add(createMesh(`${id}_cap`, cylinder(0.012, 0.014, 0.035, 10), toonMaterial(COLORS.CAP), { position: [0, 0.135, 0] }));
  return bottle;
}

function buildShelf(): THREE.Group {
  const shelf = createGroup(MODEL_NODE_NAMES.HAIR_WASH_SHELF, { position: SHELF.POSITION, rotation: [0, -Math.PI / 2, 0] });
  const wood = toonMaterial(COLORS.WOOD, 0.8);
  const postHeight = SHELF.TIER_Y[2] + SHELF.BOARD;
  const halfW = SHELF.WIDTH / 2 - 0.015;
  const halfD = SHELF.DEPTH / 2 - 0.015;
  for (const [x, z] of [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]]) {
    shelf.add(createMesh(`shelf_post_${x > 0 ? 'r' : 'l'}${z > 0 ? 'f' : 'b'}`, cylinder(0.011, 0.011, postHeight, 8), wood, { position: [x, postHeight / 2, z] }));
  }
  SHELF.TIER_Y.forEach((y, index) => {
    shelf.add(createMesh(`shelf_board_${index + 1}`, roundedBox(SHELF.WIDTH, SHELF.BOARD, SHELF.DEPTH, 0.02), wood, { position: [0, y, 0] }));
  });
  const [lowY, midY, topY] = SHELF.TIER_Y.map((y) => y + SHELF.BOARD / 2);
  HERB_BOTTLE_ORDER.forEach((id, index) => shelf.add(buildHerbBottle(id, (index - 1) * 0.12, topY)));
  shelf.add(buildHerbBowl(-0.1, midY));
  shelf.add(buildLadle(0.02, midY));
  shelf.add(createMesh(MODEL_NODE_NAMES.WARM_TOWEL, roundedBox(0.12, 0.034, 0.085, 0.016), toonMaterial(COLORS.WARM_TOWEL, 0.95), { position: [0.12, midY + 0.017, 0] }));
  shelf.add(createMesh('towel_roll_1', cylinder(0.032, 0.032, 0.13, 12), toonMaterial(COLORS.TOWEL_A, 0.95), { position: [-0.11, lowY + 0.032, 0], rotation: [Math.PI / 2, 0, 0] }));
  shelf.add(createMesh('towel_roll_2', cylinder(0.032, 0.032, 0.13, 12), toonMaterial(COLORS.TOWEL_B, 0.95), { position: [-0.04, lowY + 0.032, 0], rotation: [Math.PI / 2, 0, 0] }));
  shelf.add(createMesh('herb_basket', latheBowl(0.06, 0.05, 0.008), toonMaterial(COLORS.BASKET, 0.9), { position: [0.1, lowY + 0.055, 0], scale: [1.2, 1, 0.9] }));
  return shelf;
}

function buildHerbBowl(x: number, y: number): THREE.Group {
  const bowl = createGroup('herbal_bowl', { position: [x, y, 0] });
  const bowlMaterial = glossyMaterial(COLORS.CERAMIC, 0.2, 0.5);
  bowlMaterial.side = THREE.DoubleSide;
  bowl.add(createMesh('herbal_bowl_shell', latheBowl(0.05, 0.035, 0.007), bowlMaterial, { position: [0, 0.042, 0] }));
  bowl.add(createMesh('herbal_paste', new THREE.CircleGeometry(0.046, 16).rotateX(-Math.PI / 2), toonMaterial(COLORS.HERB_PASTE, 0.7), { position: [0, 0.03, 0] }));
  return bowl;
}

function buildLadle(x: number, y: number): THREE.Group {
  const ladle = createGroup('wooden_ladle', { position: [x, y, 0], rotation: [0, 0.5, 0] });
  const wood = toonMaterial(COLORS.WOOD_DARK, 0.7);
  ladle.add(createMesh('ladle_handle', capsule(0.006, 0.1), wood, { position: [0.05, 0.008, 0], rotation: [0, 0, Math.PI / 2] }));
  const cupMaterial = wood.clone();
  cupMaterial.side = THREE.DoubleSide;
  ladle.add(createMesh('ladle_cup', latheBowl(0.022, 0.018, 0.004), cupMaterial, { position: [-0.02, 0.024, 0] }));
  return ladle;
}

/** Trạm Gội Đầu Dưỡng Sinh — origin at the bottom centre, guest lies facing up with her feet towards +Z. */
export function buildHairWashStation(): THREE.Group {
  const root = createGroup(MODEL_NODE_NAMES.HAIR_WASH_ROOT);
  const bed = buildReclineBed(MODEL_NODE_NAMES.HAIR_WASH_BED, { base: COLORS.BED_BASE, leather: COLORS.LEATHER_CREAM });
  bed.add(buildBasin());
  root.add(bed);
  root.add(buildHaloRig());
  root.add(buildShelf());
  root.add(createMarker(MODEL_NODE_NAMES.GUEST_HEAD_ANCHOR, GUEST_HEAD_CENTER));
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_CUSTOMER_LIE, [0, 0, 0]));
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_TECH_STAND, STATION_ANCHORS.hairWash.technician));
  root.add(createMarker(MODEL_NODE_NAMES.ANCHOR_BASIN_CENTER, STATION_ANCHORS.hairWash.basinCenter));
  return root;
}
