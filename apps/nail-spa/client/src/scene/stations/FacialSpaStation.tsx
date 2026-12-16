import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CUCUMBER_SERVICE_IDS, GOLD_MASK_SERVICE_ID } from '@shared/constants/services';
import { MODEL_NODE_NAMES, RECLINE_FIT, STATION_ANCHORS, STATION_LAYOUT } from '@shared/constants/scene';
import { STEP_EXPRESSION } from '@shared/constants/technicianAnimation';
import { readCustomerAnchors } from '../../core/customerModel';
import { clearLiveServiceTarget, publishLiveServiceTarget } from '../../core/liveTargets';
import { registerFurnitureColliders, unregisterFurnitureColliders } from '../../core/salonNavigation';
import { BedBlanketDrape } from '../characters/BedBlanketDrape';
import { CustomerAvatar } from '../characters/CustomerAvatar';
import { useCustomerInstance } from '../characters/useCustomerInstance';
import { FACIAL_FACE_LOCAL, STEAM_NOZZLE_LOCAL } from '../models/facialBedModel';
import { buildGuestFigure } from '../models/guestFigure';
import { RECLINE_BED } from '../models/reclineBedModel';
import { FACE_MASK_CENTER_OFFSET, FACE_MASK_SHELL } from '../models/spaPropsModel';
import { FACIAL_STATION_MODEL, useSpaPropClone, useStationModel } from '../models/useStationModel';
import { computeFacePlacement } from './facial/facePlacement';
import { CUCUMBER_SLICE_COUNT, glowTarget, propCoverage, sliceScale, steamTarget } from './facial/facialTimeline';
import { NailSparkles } from './nail/NailSparkles';
import { SteamPuffs } from './SteamPuffs';
import { approach, createStationFrameState, readStationFrame } from './stationFrame';

const LAYOUT = STATION_LAYOUT.facial;
const SPA_GUEST_OFFSET: [number, number, number] = [0, 0, RECLINE_FIT.spa.BASE_Z];
const FADE_SPEED = 4;
const GLOW_PULSE_SPEED = 4;
const GLOW_RADIUS = 0.17;
const GLOW_LIFT = 0.035;
const SLICE_SCALE = 0.7;
const SLICE_INDICES = Array.from({ length: CUCUMBER_SLICE_COUNT }, (_, index) => index);
/** The procedural fallback guest's head sits this far below its face point. */
const FALLBACK_HEAD_DROP = 0.13;
/** Side of the bed the technician works from (-1 = -X): her hands go to the cheek on that side. */
const TECH_SIDE = Math.sign(STATION_ANCHORS.facial.technician[0]) || -1;
/** Cheek / temple points from Anchor_Face (front of the face-up chibi head), station space. */
const CHEEK_SIDE_M = 0.12;
const CHEEK_DROP_M = 0.07;
/** Surface normal at the near cheek: out of the head side, tipped up. */
const NEAR_CHEEK_NORMAL = new THREE.Vector3(TECH_SIDE * 0.6, 0.8, 0).normalize();

/** Mask materials switched to transparent once, so the mask can fade in/out by opacity. */
function collectFadeMaterials(root: THREE.Object3D | null): THREE.MeshStandardMaterial[] {
  const materials: THREE.MeshStandardMaterial[] = [];
  root?.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.transparent = true;
    material.opacity = 0;
    materials.push(material);
  });
  return materials;
}

/** Retint the mask copy once per customer: metallic gold or a creamy clay mask. */
function tintMask(materials: THREE.MeshStandardMaterial[], color: string, isGold: boolean): void {
  for (const material of materials) {
    material.color.set(color);
    material.metalness = isGold ? 0.85 : 0.05;
    material.roughness = isGold ? 0.3 : 0.6;
  }
}

function applyFade(object: THREE.Object3D | null, amount: number, baseScale = 1): void {
  if (!object) return;
  object.visible = amount > 0.02;
  object.scale.setScalar(Math.max(0.001, amount * baseScale));
}

/** Trạm Spa Mặt: steam, cucumbers or a (gold) mask, lifting massage, then a fresh glow. */
export const FacialSpaStation: React.FC = () => {
  const model = useStationModel(FACIAL_STATION_MODEL);
  const customer = useCustomerInstance('pose_recline');
  const fallbackGuest = useMemo(() => (customer.isMissing ? buildGuestFigure(RECLINE_BED.BACK_ANGLE) : null), [customer.isMissing]);
  const mask = useSpaPropClone(MODEL_NODE_NAMES.FACE_MASK_GOLD);
  const sliceSource = useSpaPropClone(MODEL_NODE_NAMES.CUCUMBER_SLICE);
  const slices = useMemo(() => (sliceSource ? SLICE_INDICES.map(() => sliceSource.clone()) : []), [sliceSource]);
  const maskMaterials = useMemo(() => collectFadeMaterials(mask), [mask]);
  const placement = useMemo(() => {
    const anchors = customer.instance ? readCustomerAnchors(customer.instance) : null;
    return computeFacePlacement(anchors, customer.instance?.root ?? null, FACE_MASK_SHELL.RADIUS, FACE_MASK_CENTER_OFFSET);
  }, [customer.instance]);
  const steamFrom = useMemo(() => {
    const nozzle = model?.root.getObjectByName(MODEL_NODE_NAMES.STEAMER_NOZZLE);
    if (!nozzle || !model) return STEAM_NOZZLE_LOCAL.clone();
    model.root.updateWorldMatrix(true, true);
    return model.root.worldToLocal(nozzle.getWorldPosition(new THREE.Vector3()));
  }, [model]);
  const frameState = useMemo(() => createStationFrameState(), []);
  const fade = useRef({ guest: 0, steam: 0, mask: 0, slices: 0, glow: 0, smile: 0 });
  const sparkleAmount = useRef(0);
  const cache = useMemo(() => ({ usesCucumbers: false }), []);
  const lastTicketRef = useRef<string | null>(null);
  const rootRef = useRef<THREE.Group>(null);
  const guestRef = useRef<THREE.Group>(null);
  const maskRef = useRef<THREE.Group>(null);
  const liveVectors = useMemo(
    () => ({
      faceWorld: new THREE.Vector3(),
      faceLocal: new THREE.Vector3(),
      nearCheekWorld: new THREE.Vector3(),
      farCheekWorld: new THREE.Vector3(),
      normalWorld: new THREE.Vector3(0, 1, 0),
    }),
    []
  );
  const sliceRefs = useRef<(THREE.Group | null)[]>([]);
  const glowRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!model || !root) return undefined;
    const raf = requestAnimationFrame(() => registerFurnitureColliders('station_facial', model.root));
    return () => {
      cancelAnimationFrame(raf);
      unregisterFurnitureColliders('station_facial');
    };
  }, [model]);

  useFrame((state, delta) => {
    const frame = readStationFrame('facial', Date.now(), frameState);
    // Wait for the mask clone: tinting before it loads would leave the default gold
    if (mask && frame.isActive && frame.ticketId !== lastTicketRef.current && frame.service) {
      lastTicketRef.current = frame.ticketId;
      cache.usesCucumbers = CUCUMBER_SERVICE_IDS.has(frame.service.id);
      tintMask(maskMaterials, frame.service.colors[0], frame.service.id === GOLD_MASK_SERVICE_ID);
    }
    const fades = fade.current;
    const coverage = propCoverage(frame);
    fades.guest = approach(fades.guest, frame.isActive ? 1 : 0, FADE_SPEED, delta);
    fades.steam = approach(fades.steam, steamTarget(frame), FADE_SPEED, delta);
    fades.mask = approach(fades.mask, cache.usesCucumbers ? 0 : coverage, FADE_SPEED, delta);
    fades.slices = cache.usesCucumbers ? coverage : 0;
    fades.glow = approach(fades.glow, glowTarget(frame), FADE_SPEED, delta);
    sparkleAmount.current = fades.glow;
    const isSmiling = frame.isActive && STEP_EXPRESSION[frame.step.stepId] === 'face_smile';
    fades.smile = approach(fades.smile, isSmiling ? 1 : 0, FADE_SPEED, delta);

    applyFade(guestRef.current, fades.guest);
    customer.instance?.setExpression('face_relax', 1 - fades.smile);
    customer.instance?.setExpression('face_smile', fades.smile);
    if (maskRef.current) maskRef.current.visible = fades.mask > 0.02;

    const root = rootRef.current;
    if (!frame.isActive || !root) {
      clearLiveServiceTarget('facial');
    } else {
      const faceAnchor = customer.instance?.root.getObjectByName('Anchor_Face') ?? customer.instance?.root.getObjectByName('AnchorFace');
      const { faceLocal } = liveVectors;
      if (faceAnchor) {
        faceAnchor.getWorldPosition(liveVectors.faceWorld);
        root.worldToLocal(faceLocal.copy(liveVectors.faceWorld));
      } else {
        faceLocal.copy(placement.center);
      }
      steamToVec.copy(faceLocal);
      // Hands on the cheeks / temples: the near one is within the chibi arm's reach from beside the bed
      liveVectors.nearCheekWorld.set(faceLocal.x + TECH_SIDE * CHEEK_SIDE_M, faceLocal.y - CHEEK_DROP_M, faceLocal.z);
      liveVectors.farCheekWorld.set(faceLocal.x - TECH_SIDE * CHEEK_SIDE_M, faceLocal.y - CHEEK_DROP_M, faceLocal.z);
      root.localToWorld(liveVectors.nearCheekWorld);
      root.localToWorld(liveVectors.farCheekWorld);
      liveVectors.normalWorld.copy(NEAR_CHEEK_NORMAL).transformDirection(root.matrixWorld);
      publishLiveServiceTarget('facial', frame.step.stepId, frame.step.stepProgress, liveVectors.nearCheekWorld, liveVectors.normalWorld, liveVectors.farCheekWorld);
    }
    // Opacity fade: the shell hugs the face, so scaling it would sink it into the skin
    for (const material of maskMaterials) material.opacity = fades.mask;
    SLICE_INDICES.forEach((index) => applyFade(sliceRefs.current[index], sliceScale(fades.slices, index), SLICE_SCALE));
    if (glowRef.current) applyFade(glowRef.current, fades.glow * (1 + Math.sin(state.clock.elapsedTime * GLOW_PULSE_SPEED) * 0.08));
  });

  const glowPosition = useMemo(() => placement.center.clone().addScaledVector(placement.forward, GLOW_LIFT), [placement]);
  const fallbackHead = useMemo(() => FACIAL_FACE_LOCAL.clone().setY(FACIAL_FACE_LOCAL.y - FALLBACK_HEAD_DROP), []);
  const steamToVec = useMemo(() => placement.center.clone(), [placement]);

  const facialOverlay = (
    <>
      <group
        ref={maskRef}
        position={[placement.mask.position.x, placement.mask.position.y, placement.mask.position.z]}
        quaternion={[placement.mask.quaternion.x, placement.mask.quaternion.y, placement.mask.quaternion.z, placement.mask.quaternion.w]}
        scale={placement.mask.scale}
        visible={false}
      >
        {mask && <primitive object={mask} />}
      </group>
      {slices.map((slice, index) => (
        <group
          key={index}
          ref={(group) => {
            sliceRefs.current[index] = group;
          }}
          position={[placement.slices[index].position.x, placement.slices[index].position.y, placement.slices[index].position.z]}
          quaternion={[placement.slices[index].quaternion.x, placement.slices[index].quaternion.y, placement.slices[index].quaternion.z, placement.slices[index].quaternion.w]}
          visible={false}
        >
          <primitive object={slice} />
        </group>
      ))}
      {/* The group aims +Y out of the face; the torus (built in its XY plane) is tipped onto that axis */}
      <group
        position={[glowPosition.x, glowPosition.y, glowPosition.z]}
        quaternion={[placement.mask.quaternion.x, placement.mask.quaternion.y, placement.mask.quaternion.z, placement.mask.quaternion.w]}
      >
        <mesh ref={glowRef} rotation={[Math.PI / 2, 0, 0]} visible={false}>
          <torusGeometry args={[GLOW_RADIUS, 0.0035, 6, 36]} />
          <meshStandardMaterial color="#FFE6A8" emissive="#FFD27A" emissiveIntensity={0.8} transparent opacity={0.65} />
        </mesh>
      </group>
    </>
  );

  return (
    <group ref={rootRef} position={LAYOUT.position} rotation={[0, LAYOUT.rotationY, 0]}>
      {model && <primitive object={model.root} />}
      <group ref={guestRef} visible={false}>
        {customer.instance && (
          <>
            <CustomerAvatar object={customer.instance.root} mattressKind="spa" baseOffset={SPA_GUEST_OFFSET}>
              {facialOverlay}
            </CustomerAvatar>
            <BedBlanketDrape mattressKind="spa" />
          </>
        )}
        {fallbackGuest && (
          <group position={[fallbackHead.x, fallbackHead.y, fallbackHead.z]}>
            <primitive object={fallbackGuest} />
            {facialOverlay}
          </group>
        )}
      </group>
      <NailSparkles kind="sparkle" emitter={steamToVec} amountRef={sparkleAmount} />
      <SteamPuffs from={steamFrom} to={steamToVec} amountRef={fade} />
    </group>
  );
};
