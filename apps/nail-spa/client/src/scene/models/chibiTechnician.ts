import * as THREE from 'three';
import type { OutfitId } from '@shared/core/types';
import { capsule, createGroup, createMesh, cylinder, sphere, toonMaterial } from './modelKit';

type ResolvedOutfit = Exclude<OutfitId, 'concept'>;

interface OutfitPalette {
  robe: string;
  trim: string;
  sash: string;
  hair: string;
}

const OUTFIT_PALETTES: Record<ResolvedOutfit, OutfitPalette> = {
  spaRobe: { robe: '#F4FBF8', trim: '#F7B6CF', sash: '#9ED8DB', hair: '#5B3A33' },
  noel: { robe: '#D3394C', trim: '#FFFFFF', sash: '#2F8F5B', hair: '#4A2C26' },
  tet: { robe: '#D7263D', trim: '#F2C14E', sash: '#F2C14E', hair: '#2E1F1C' },
};

const SKIN = '#FFDCC8';
const EYE = '#3A2A2E';
const BLUSH = '#F7A1B5';
const HEAD_RADIUS = 0.2;
const HEAD_Y = 0.86;
const SHOULDER_Y = 0.6;

export interface ChibiRig {
  root: THREE.Group;
  head: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  body: THREE.Object3D;
}

/** Outfit accessory shared by the procedural chibi and loaded VRM heads. */
export function buildOutfitAccessory(outfit: ResolvedOutfit, headRadius: number): THREE.Group {
  const accessory = createGroup(`accessory_${outfit}`);
  const palette = OUTFIT_PALETTES[outfit];
  if (outfit === 'noel') {
    accessory.add(createMesh('santa_hat', new THREE.ConeGeometry(headRadius * 0.85, headRadius * 1.3, 14), toonMaterial(palette.robe), {
      position: [0, headRadius * 1.15, -headRadius * 0.1],
      rotation: [-0.35, 0, 0.15],
    }));
    accessory.add(createMesh('santa_trim', new THREE.TorusGeometry(headRadius * 0.82, headRadius * 0.12, 6, 18), toonMaterial(palette.trim, 0.95), {
      position: [0, headRadius * 0.6, 0],
      rotation: [Math.PI / 2 - 0.2, 0, 0],
    }));
    accessory.add(createMesh('santa_pompom', sphere(headRadius * 0.16, 8), toonMaterial(palette.trim, 0.95), { position: [headRadius * 0.3, headRadius * 1.72, -headRadius * 0.5] }));
    return accessory;
  }
  if (outfit === 'tet') {
    const petal = toonMaterial('#F7A8B8', 0.5);
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2;
      accessory.add(createMesh(`peach_petal_${index}`, sphere(headRadius * 0.12, 8), petal, {
        position: [headRadius * 0.75 + Math.cos(angle) * headRadius * 0.12, headRadius * 0.7 + Math.sin(angle) * headRadius * 0.12, headRadius * 0.3],
      }));
    }
    accessory.add(createMesh('peach_center', sphere(headRadius * 0.07, 6), toonMaterial(palette.trim), { position: [headRadius * 0.75, headRadius * 0.7, headRadius * 0.36] }));
    return accessory;
  }
  // Spa robe: soft towel headband
  accessory.add(createMesh('towel_band', new THREE.TorusGeometry(headRadius * 0.98, headRadius * 0.14, 6, 20), toonMaterial(palette.sash, 0.95), {
    position: [0, headRadius * 0.35, 0],
    rotation: [Math.PI / 2 - 0.35, 0, 0],
  }));
  return accessory;
}

function buildHead(palette: OutfitPalette, outfit: ResolvedOutfit): THREE.Group {
  const head = createGroup('head', { position: [0, HEAD_Y, 0] });
  head.add(createMesh('face', sphere(HEAD_RADIUS, 18), toonMaterial(SKIN, 0.6)));
  const hair = toonMaterial(palette.hair, 0.7);
  const hairCap = new THREE.SphereGeometry(HEAD_RADIUS * 1.06, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  head.add(createMesh('hair_cap', hairCap, hair, { rotation: [-0.35, 0, 0] }));
  head.add(createMesh('hair_bun', sphere(HEAD_RADIUS * 0.42, 12), hair, { position: [0, HEAD_RADIUS * 0.95, -HEAD_RADIUS * 0.55] }));
  const eye = toonMaterial(EYE, 0.3);
  head.add(createMesh('eye_l', sphere(HEAD_RADIUS * 0.1, 8), eye, { position: [-HEAD_RADIUS * 0.36, -HEAD_RADIUS * 0.05, HEAD_RADIUS * 0.92], scale: [1, 1.3, 0.6] }));
  head.add(createMesh('eye_r', sphere(HEAD_RADIUS * 0.1, 8), eye, { position: [HEAD_RADIUS * 0.36, -HEAD_RADIUS * 0.05, HEAD_RADIUS * 0.92], scale: [1, 1.3, 0.6] }));
  const blush = toonMaterial(BLUSH, 0.8);
  head.add(createMesh('blush_l', sphere(HEAD_RADIUS * 0.12, 8), blush, { position: [-HEAD_RADIUS * 0.58, -HEAD_RADIUS * 0.3, HEAD_RADIUS * 0.75], scale: [1, 0.5, 0.4] }));
  head.add(createMesh('blush_r', sphere(HEAD_RADIUS * 0.12, 8), blush, { position: [HEAD_RADIUS * 0.58, -HEAD_RADIUS * 0.3, HEAD_RADIUS * 0.75], scale: [1, 0.5, 0.4] }));
  head.add(createMesh('mouth', new THREE.TorusGeometry(HEAD_RADIUS * 0.08, HEAD_RADIUS * 0.02, 4, 8, Math.PI), eye, {
    position: [0, -HEAD_RADIUS * 0.33, HEAD_RADIUS * 0.94],
    rotation: [0, 0, Math.PI],
  }));
  head.add(buildOutfitAccessory(outfit, HEAD_RADIUS));
  return head;
}

function buildArm(name: string, side: 1 | -1, palette: OutfitPalette): THREE.Group {
  const arm = createGroup(name, { position: [side * 0.17, SHOULDER_Y, 0] });
  arm.add(createMesh(`${name}_sleeve`, capsule(0.055, 0.16), toonMaterial(palette.robe, 0.85), { position: [0, -0.12, 0] }));
  arm.add(createMesh(`${name}_cuff`, cylinder(0.058, 0.058, 0.03, 10), toonMaterial(palette.trim, 0.85), { position: [0, -0.23, 0] }));
  arm.add(createMesh(`${name}_hand`, sphere(0.045, 10), toonMaterial(SKIN, 0.6), { position: [0, -0.27, 0] }));
  return arm;
}

/**
 * Default technician: a 3D chibi in a modest, fully covering spa robe
 * (long sleeves, knee-length hem). Used whenever no VRM is loaded.
 */
export function buildChibiTechnician(outfit: ResolvedOutfit): ChibiRig {
  const palette = OUTFIT_PALETTES[outfit];
  const root = createGroup('chibi_technician');
  const body = createGroup('body');
  const robe = toonMaterial(palette.robe, 0.85);
  body.add(createMesh('leg_l', capsule(0.045, 0.12), toonMaterial(SKIN), { position: [-0.06, 0.1, 0] }));
  body.add(createMesh('leg_r', capsule(0.045, 0.12), toonMaterial(SKIN), { position: [0.06, 0.1, 0] }));
  body.add(createMesh('slipper_l', sphere(0.05, 8), toonMaterial(palette.trim), { position: [-0.06, 0.025, 0.02], scale: [1, 0.5, 1.4] }));
  body.add(createMesh('slipper_r', sphere(0.05, 8), toonMaterial(palette.trim), { position: [0.06, 0.025, 0.02], scale: [1, 0.5, 1.4] }));
  body.add(createMesh('robe', cylinder(0.13, 0.22, 0.48, 16), robe, { position: [0, 0.42, 0] }));
  body.add(createMesh('robe_hem', cylinder(0.225, 0.225, 0.03, 16), toonMaterial(palette.trim, 0.85), { position: [0, 0.19, 0] }));
  body.add(createMesh('collar', new THREE.TorusGeometry(0.11, 0.025, 6, 14), toonMaterial(palette.trim, 0.85), { position: [0, 0.65, 0], rotation: [Math.PI / 2, 0, 0] }));
  body.add(createMesh('sash', cylinder(0.175, 0.175, 0.05, 16), toonMaterial(palette.sash, 0.8), { position: [0, 0.42, 0] }));
  body.add(createMesh('sash_bow', sphere(0.04, 8), toonMaterial(palette.sash, 0.8), { position: [0, 0.42, -0.18], scale: [1.6, 1, 0.6] }));
  root.add(body);
  const head = buildHead(palette, outfit);
  root.add(head);
  const leftArm = buildArm('arm_l', -1, palette);
  const rightArm = buildArm('arm_r', 1, palette);
  root.add(leftArm);
  root.add(rightArm);
  return { root, head, leftArm, rightArm, body };
}
