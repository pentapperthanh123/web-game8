import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MODEL_NODE_NAMES, RECLINE_FIT, RIG_NODE_NAMES, STATION_ANCHORS, STATION_LAYOUT } from '@shared/constants/scene';
import { findRigNode } from '../../core/rigNames';
import { STEP_EXPRESSION } from '@shared/constants/technicianAnimation';
import { readCustomerAnchors } from '../../core/customerModel';
import { clearLiveServiceTarget, publishLiveServiceTarget } from '../../core/liveTargets';
import { registerFurnitureColliders, unregisterFurnitureColliders } from '../../core/salonNavigation';
import { cloneWithMaterials, findMesh } from '../../core/modelLoader';
import type { HerbBottleId } from '@shared/core/types';
import { dropOntoBody } from '../characters/bodySurface';
import { computeHeadFrame, headPoint } from '../characters/headFrame';
import { handToolState } from '../characters/handTools';
import { BedBlanketDrape } from '../characters/BedBlanketDrape';
import { CustomerAvatar } from '../characters/CustomerAvatar';
import { useCustomerInstance } from '../characters/useCustomerInstance';
import { buildGuestFigure } from '../models/guestFigure';
import { BASIN, WATER_HALO } from '../models/hairWashStationModel';
import { RECLINE_BED } from '../models/reclineBedModel';
import { HAIR_WASH_MODEL, useStationModel } from '../models/useStationModel';
import { FloatingPetals } from './hairWash/FloatingPetals';
import { HaloWater } from './hairWash/HaloWater';
import { CUSTOMER_FOAM, FALLBACK_FOAM, HeadFoam } from './hairWash/HeadFoam';
import {
  bottleTarget,
  foamTarget,
  glowTarget,
  haloTarget,
  HERB_PETAL_COLORS,
  herbalWaterTarget,
  showerTarget,
  steamTarget,
  towelTarget,
} from './hairWash/hairWashTimeline';
import { SteamPuffs } from './SteamPuffs';
import { approach, createStationFrameState, readStationFrame } from './stationFrame';
import { createWaterTexture } from './waterTexture';

const LAYOUT = STATION_LAYOUT.hairWash;
/** Lifts the reclined guest onto the measured wash mattress (see RECLINE_FIT / audit_salon.py). */
const WASH_GUEST_OFFSET: [number, number, number] = [0, 0, RECLINE_FIT.wash.BASE_Z];
/** Head centre ≈ this fraction of the way from the crown anchor to the face anchor. */
const HEAD_CENTRE_BLEND = 0.5;
const TEMPLE_HALF_WIDTH = 0.085;
/** Side of the basin the technician works from (+1 = +X): single-hand work aims at that half of the head. */
const TECH_SIDE = Math.sign(STATION_ANCHORS.hairWash.technician[0]) || 1;
/** Shower / towel aim point: this far from the head centre towards the technician, within the chibi arm's reach. */
const NEAR_HEAD_SIDE_M = 0.09;
const FADE_SPEED = 4;
const WATER_SCROLL_SPEED = 2.2;
const WATER_CLEAR = '#BFE8FF';
const FOAM_WHITE_HEX = '#FFFFFF';
const WATER_OPACITY = 0.82;
const HALO_GLOW_EMISSIVE = 0.9;
const BOTTLE_BOUNCE_HEIGHT = 0.035;
const BOTTLE_BOUNCE_SPEED = 7;
const BOTTLE_GLOW_EMISSIVE = 0.8;
const GLOW_PULSE_SPEED = 4;
const GLOW_RING_RADIUS = 0.26;
const TOWEL_SCALE = 1.6;
/** Warm towel lies across the forehead (head-frame metres up from the neck), just above the skin / turban edge. */
const TOWEL_UP = 0.15;
const TOWEL_FACE_DEPTH = 0.16;
const TOWEL_LIFT = 0.01;
const STEAM_RISE = 0.32;
/** Working face of the hand shower in its own frame (see spaPropsModel.ts buildShowerHead). */
const SHOWER_FACE_LOCAL = new THREE.Vector3(0, -0.014, -0.08);
const FAUCET_FALL = 0.2;
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const HERB_BOTTLE_IDS: HerbBottleId[] = ['boket', 'sachanh', 'hoahong'];
/** Fallback anchors before the model loads (matches hairWashStationModel.ts). */
const DEFAULT_HEAD = new THREE.Vector3(-0.03, 0.61, -0.37);
const DEFAULT_FAUCET = new THREE.Vector3(0.07, 0.86, -0.83);
const DEFAULT_TOWEL = new THREE.Vector3(-0.02, 0.79, -0.33);

interface HerbBottleRig {
  group: THREE.Object3D;
  baseY: number;
  materials: THREE.MeshStandardMaterial[];
}

interface StationParts {
  head: THREE.Vector3;
  faucet: THREE.Vector3;
  waterMaterial: THREE.MeshStandardMaterial | null;
  haloMaterial: THREE.MeshStandardMaterial | null;
  bottles: Map<HerbBottleId, HerbBottleRig>;
  dockedShower: THREE.Object3D | null;
  shelfTowel: THREE.Object3D | null;
}

/** Clones a mesh's material once so this station can tint / light it without touching shared ones. */
function ownMaterial(mesh: THREE.Mesh | null): THREE.MeshStandardMaterial | null {
  if (!mesh) return null;
  const material = (mesh.material as THREE.MeshStandardMaterial).clone();
  mesh.material = material;
  return material;
}

function collectHerbBottles(root: THREE.Object3D): Map<HerbBottleId, HerbBottleRig> {
  const bottles = new Map<HerbBottleId, HerbBottleRig>();
  for (const id of HERB_BOTTLE_IDS) {
    const group = root.getObjectByName(MODEL_NODE_NAMES.HERB_BOTTLES[id]);
    if (!group) continue;
    const materials: THREE.MeshStandardMaterial[] = [];
    group.traverse((object) => {
      const material = ownMaterial((object as THREE.Mesh).isMesh ? (object as THREE.Mesh) : null);
      if (!material) return;
      material.emissive.copy(material.color);
      material.emissiveIntensity = 0;
      materials.push(material);
    });
    bottles.set(id, { group, baseY: group.position.y, materials });
  }
  return bottles;
}

function collectStationParts(root: THREE.Object3D | null): StationParts {
  const parts: StationParts = {
    head: DEFAULT_HEAD.clone(),
    faucet: DEFAULT_FAUCET.clone(),
    waterMaterial: null,
    haloMaterial: null,
    bottles: new Map(),
    dockedShower: null,
    shelfTowel: null,
  };
  if (!root) return parts;
  root.updateWorldMatrix(true, true);
  const headNode = root.getObjectByName(MODEL_NODE_NAMES.GUEST_HEAD_ANCHOR);
  if (headNode) parts.head.copy(headNode.position);
  const faucetNode = root.getObjectByName(MODEL_NODE_NAMES.FAUCET_TIP);
  if (faucetNode) root.worldToLocal(faucetNode.getWorldPosition(parts.faucet));
  const waterSurface = findMesh(root, MODEL_NODE_NAMES.WATER_SURFACE);
  // Transparent water must not throw an opaque shadow into its own basin
  if (waterSurface) waterSurface.castShadow = false;
  parts.waterMaterial = ownMaterial(waterSurface);
  if (parts.waterMaterial) {
    parts.waterMaterial.transparent = true;
    parts.waterMaterial.opacity = WATER_OPACITY;
  }
  parts.haloMaterial = ownMaterial(findMesh(root, MODEL_NODE_NAMES.WATER_HALO_RING));
  parts.haloMaterial?.emissive.set(WATER_CLEAR);
  parts.bottles = collectHerbBottles(root);
  parts.dockedShower = root.getObjectByName(MODEL_NODE_NAMES.SHOWER_HEAD) ?? null;
  parts.shelfTowel = root.getObjectByName(MODEL_NODE_NAMES.WARM_TOWEL) ?? null;
  return parts;
}

function applyFade(object: THREE.Object3D | null, amount: number): void {
  if (!object) return;
  object.visible = amount > 0.02;
  object.scale.setScalar(Math.max(0.001, amount));
}

/** Trạm Gội Đầu Dưỡng Sinh: regular wash and the herbal (dưỡng sinh) ritual. */
export const HairWashStation: React.FC = () => {
  const model = useStationModel(HAIR_WASH_MODEL);
  const customer = useCustomerInstance('pose_recline');
  const fallbackGuest = useMemo(() => (customer.isMissing ? buildGuestFigure(RECLINE_BED.BACK_ANGLE) : null), [customer.isMissing]);
  const parts = useMemo(() => collectStationParts(model?.root ?? null), [model]);
  const warmTowel = useMemo(() => (parts.shelfTowel ? cloneWithMaterials(parts.shelfTowel) : null), [parts]);
  const customerAnchors = useMemo(() => (customer.instance ? readCustomerAnchors(customer.instance) : null), [customer.instance]);
  const foamShape = customer.instance ? CUSTOMER_FOAM : FALLBACK_FOAM;
  const waterTexture = useMemo(() => createWaterTexture(), []);
  const frameState = useMemo(() => createStationFrameState(), []);
  const fade = useRef({ guest: 0, foam: 0, shower: 0, halo: 0, herbal: 0, petals: 0, bottle: 0, towel: 0, steam: 0, glow: 0, smile: 0 });
  const lastTicketRef = useRef<string | null>(null);
  const rootRef = useRef<THREE.Group>(null);
  const guestRef = useRef<THREE.Group>(null);
  const showerRef = useRef<THREE.Mesh>(null);
  const towelRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const foamMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  const petalMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  const cache = useMemo(
    () => ({
      start: new THREE.Vector3(),
      end: new THREE.Vector3(),
      direction: new THREE.Vector3(),
      clearWater: new THREE.Color(WATER_CLEAR),
      herbWater: new THREE.Color(WATER_CLEAR),
      herbBottle: null as HerbBottleId | null,
      headWorld: new THREE.Vector3(),
      nearHeadWorld: new THREE.Vector3(),
      templeNearWorld: new THREE.Vector3(),
      templeFarWorld: new THREE.Vector3(),
      targetNormal: new THREE.Vector3(0, 1, 0),
      faceWorld: new THREE.Vector3(),
      bodyQuat: new THREE.Quaternion(),
      rootQuat: new THREE.Quaternion(),
    }),
    []
  );
  const haloCenter = useMemo(() => new THREE.Vector3(0, WATER_HALO.Y, WATER_HALO.Z), []);
  const waterCenter = useMemo(() => new THREE.Vector3(0, BASIN.RIM_Y - BASIN.WATER_DROP + 0.004, BASIN.CENTER_Z), []);
  /** Live head centre in station space; HeadFoam / shower / glow read it every frame. */
  const liveHead = useMemo(() => parts.head.clone(), [parts]);
  const foamCenter = useMemo(() => new THREE.Vector3(), []);
  const steamFrom = useMemo(() => new THREE.Vector3(), []);
  const steamTo = useMemo(() => new THREE.Vector3(), []);
  const headNodes = useMemo(() => {
    const body = customer.instance?.root;
    if (!body) return null;
    const crown = findRigNode(body, RIG_NODE_NAMES.ANCHOR_HEAD_TOP);
    const face = findRigNode(body, RIG_NODE_NAMES.ANCHOR_FACE);
    return crown && face ? { body, crown, face } : null;
  }, [customer.instance]);
  const towelPose = useMemo(() => {
    if (!customer.instance) return { position: DEFAULT_TOWEL.clone(), quaternion: new THREE.Quaternion(), steamTo: DEFAULT_TOWEL.clone().setY(DEFAULT_TOWEL.y + STEAM_RISE) };
    const frame = computeHeadFrame(customerAnchors);
    const seed = headPoint(frame, 0, TOWEL_UP, TOWEL_FACE_DEPTH);
    const position = dropOntoBody(seed, customer.instance.root, frame.forward).addScaledVector(frame.forward, TOWEL_LIFT);
    // Towel's thin axis (+Y) along the face normal, long side across the forehead
    const quaternion = new THREE.Quaternion().setFromUnitVectors(WORLD_UP, frame.forward);
    return { position, quaternion, steamTo: position.clone().add(new THREE.Vector3(0, STEAM_RISE, 0)) };
  }, [customerAnchors, customer.instance]);

  useEffect(() => {
    const root = rootRef.current;
    if (!model || !root) return undefined;
    const raf = requestAnimationFrame(() => registerFurnitureColliders('station_hairWash', model.root));
    return () => {
      cancelAnimationFrame(raf);
      unregisterFurnitureColliders('station_hairWash');
    };
  }, [model]);

  useEffect(() => () => waterTexture.dispose(), [waterTexture]);

  useFrame((state, delta) => {
    const frame = readStationFrame('hairWash', Date.now(), frameState);
    const fades = fade.current;
    const elapsed = state.clock.elapsedTime;
    if (frame.isActive && frame.ticketId !== lastTicketRef.current && frame.service) {
      // New customer: keep shampoo lather silky pure white (#FFFFFF); tint water & floating petals per herbal recipe
      lastTicketRef.current = frame.ticketId;
      const isHerbal = frame.service.category === 'herbal';
      foamMaterialRef.current?.color.set(FOAM_WHITE_HEX);
      cache.herbWater.set(isHerbal ? frame.service.colors[0] : WATER_CLEAR);
      cache.herbBottle = frame.service.herbBottle ?? null;
      petalMaterialRef.current?.color.set(HERB_PETAL_COLORS[frame.service.herbBottle ?? 'classic']);
    }
    fades.guest = approach(fades.guest, frame.isActive ? 1 : 0, FADE_SPEED, delta);
    fades.foam = approach(fades.foam, foamTarget(frame), FADE_SPEED, delta);
    fades.shower = approach(fades.shower, showerTarget(frame), FADE_SPEED * 2, delta);
    fades.halo = approach(fades.halo, haloTarget(frame), FADE_SPEED * 1.5, delta);
    fades.herbal = approach(fades.herbal, herbalWaterTarget(frame), FADE_SPEED * 0.5, delta);
    fades.petals = approach(fades.petals, herbalWaterTarget(frame), FADE_SPEED * 0.5, delta);
    fades.bottle = approach(fades.bottle, bottleTarget(frame), FADE_SPEED, delta);
    fades.towel = approach(fades.towel, towelTarget(frame), FADE_SPEED, delta);
    fades.steam = approach(fades.steam, steamTarget(frame), FADE_SPEED, delta);
    fades.glow = approach(fades.glow, glowTarget(frame), FADE_SPEED, delta);
    const isSmiling = frame.isActive && STEP_EXPRESSION[frame.step.stepId] === 'face_smile';
    fades.smile = approach(fades.smile, isSmiling ? 1 : 0, FADE_SPEED, delta);

    applyFade(guestRef.current, fades.guest);
    trackLiveHead();
    customer.instance?.setExpression('face_relax', 1 - fades.smile);
    customer.instance?.setExpression('face_smile', fades.smile);
    updateWater(elapsed);
    updateBottles(elapsed);
    updateShower();
    applyFade(towelRef.current, fades.towel);
    if (parts.shelfTowel) parts.shelfTowel.visible = fades.towel < 0.02;
    if (glowRef.current) applyFade(glowRef.current, fades.glow * (1 + Math.sin(elapsed * GLOW_PULSE_SPEED) * 0.08));

    const root = rootRef.current;
    if (!frame.isActive || !root) {
      clearLiveServiceTarget('hairWash');
      return;
    }
    const headLocal = liveHead;
    root.localToWorld(cache.nearHeadWorld.set(headLocal.x + TECH_SIDE * NEAR_HEAD_SIDE_M, headLocal.y, headLocal.z));
    root.localToWorld(cache.templeNearWorld.set(headLocal.x + TECH_SIDE * TEMPLE_HALF_WIDTH, headLocal.y + 0.015, headLocal.z - 0.02));
    root.localToWorld(cache.templeFarWorld.set(headLocal.x - TECH_SIDE * TEMPLE_HALF_WIDTH, headLocal.y + 0.015, headLocal.z - 0.02));
    cache.targetNormal.copy(WORLD_UP).transformDirection(root.matrixWorld).normalize();
    const isDualTempleStep =
      frame.step.stepId === 'hairFoam' ||
      frame.step.stepId === 'herbalOpen' ||
      frame.step.stepId === 'herbalAcupressure' ||
      frame.step.stepId === 'herbalTowel';
    const primaryTarget = isDualTempleStep ? cache.templeNearWorld : cache.nearHeadWorld;
    publishLiveServiceTarget('hairWash', frame.step.stepId, frame.step.stepProgress, primaryTarget, cache.targetNormal, cache.templeFarWorld);
  });

  /** Follows the posed customer's head and moves the towel (authored in body space) into station space. */
  function trackLiveHead(): void {
    const root = rootRef.current;
    if (!root) return;
    if (headNodes) {
      root.updateWorldMatrix(true, false);
      headNodes.crown.getWorldPosition(cache.headWorld);
      headNodes.face.getWorldPosition(cache.faceWorld);
      cache.headWorld.lerp(cache.faceWorld, HEAD_CENTRE_BLEND);
      root.worldToLocal(liveHead.copy(cache.headWorld));
      const towel = towelRef.current;
      if (towel) {
        root.worldToLocal(headNodes.body.localToWorld(towel.position.copy(towelPose.position)));
        headNodes.body.getWorldQuaternion(cache.bodyQuat);
        root.getWorldQuaternion(cache.rootQuat).invert();
        towel.quaternion.copy(cache.rootQuat).multiply(cache.bodyQuat).multiply(towelPose.quaternion);
        steamFrom.copy(towel.position);
        steamTo.copy(towel.position).y += STEAM_RISE;
      }
    } else {
      steamFrom.copy(towelPose.position);
      steamTo.copy(towelPose.steamTo);
    }
    const [x, y, z] = foamShape.CENTER_OFFSET;
    foamCenter.set(liveHead.x + x, liveHead.y + y, liveHead.z + z);
    glowRef.current?.position.set(liveHead.x, liveHead.y + 0.12, liveHead.z - 0.06);
  }

  function updateWater(elapsed: number): void {
    const fades = fade.current;
    waterTexture.offset.y = -elapsed * WATER_SCROLL_SPEED;
    parts.waterMaterial?.color.copy(cache.clearWater).lerp(cache.herbWater, fades.herbal);
    if (parts.haloMaterial) parts.haloMaterial.emissiveIntensity = fades.halo * HALO_GLOW_EMISSIVE;
  }

  function updateBottles(elapsed: number): void {
    const amount = fade.current.bottle;
    parts.bottles.forEach((bottle, id) => {
      const level = id === cache.herbBottle ? amount : 0;
      bottle.group.position.y = bottle.baseY + Math.abs(Math.sin(elapsed * BOTTLE_BOUNCE_SPEED)) * BOTTLE_BOUNCE_HEIGHT * level;
      for (const material of bottle.materials) material.emissiveIntensity = level * BOTTLE_GLOW_EMISSIVE;
    });
  }

  /** Stream from the shower head in the technician's hand onto the hair (dock / faucet as fallback). */
  function updateShower(): void {
    const stream = showerRef.current;
    const root = rootRef.current;
    const amount = fade.current.shower;
    const heldShower = handToolState.shownTool === MODEL_NODE_NAMES.SHOWER_HEAD ? handToolState.shownObject : null;
    if (parts.dockedShower) parts.dockedShower.visible = heldShower === null;
    if (!stream || !root) return;
    stream.visible = amount > 0.02;
    if (!stream.visible) return;
    const { start, end, direction } = cache;
    if (heldShower) {
      root.worldToLocal(heldShower.localToWorld(start.copy(SHOWER_FACE_LOCAL)));
      end.copy(foamCenter);
    } else {
      start.copy(parts.faucet);
      end.copy(start);
      end.y -= FAUCET_FALL;
    }
    direction.subVectors(end, start);
    const length = Math.max(0.001, direction.length());
    stream.position.addVectors(start, end).multiplyScalar(0.5);
    stream.quaternion.setFromUnitVectors(WORLD_UP, direction.multiplyScalar(-1 / length));
    stream.scale.set(amount, length, amount);
  }

  return (
    <group ref={rootRef} position={LAYOUT.position} rotation={[0, LAYOUT.rotationY, 0]}>
      {model && <primitive object={model.root} />}
      <group ref={guestRef} visible={false}>
        {customer.instance && (
          <>
            <CustomerAvatar object={customer.instance.root} mattressKind="wash" baseOffset={WASH_GUEST_OFFSET} />
            <BedBlanketDrape mattressKind="wash" />
          </>
        )}
        {fallbackGuest && (
          <group position={[parts.head.x, parts.head.y, parts.head.z]}>
            <primitive object={fallbackGuest} />
          </group>
        )}
      </group>
      <mesh ref={showerRef} visible={false}>
        <cylinderGeometry args={[0.012, 0.022, 1, 8, 1, true]} />
        <meshStandardMaterial map={waterTexture} color="#BFE8FF" transparent opacity={0.75} depthWrite={false} roughness={0.1} />
      </mesh>
      <HaloWater center={haloCenter} radius={WATER_HALO.RADIUS} fallLength={WATER_HALO.Y - waterCenter.y} amountRef={fade} />
      <HeadFoam head={liveHead} shape={foamShape} amountRef={fade} materialRef={foamMaterialRef} />
      <FloatingPetals center={waterCenter} radius={BASIN.RADIUS * 0.8} scaleZ={BASIN.SCALE_Z} amountRef={fade} materialRef={petalMaterialRef} />
      <group ref={towelRef} visible={false}>
        {warmTowel && (
          <group scale={TOWEL_SCALE}>
            <primitive object={warmTowel} />
          </group>
        )}
      </group>
      <SteamPuffs from={steamFrom} to={steamTo} amountRef={fade} size={0.05} />
      <mesh ref={glowRef} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[GLOW_RING_RADIUS, 0.004, 6, 40]} />
        <meshStandardMaterial color="#FFE6A8" emissive="#FFD27A" emissiveIntensity={0.9} transparent opacity={0.7} />
      </mesh>
    </group>
  );
};
