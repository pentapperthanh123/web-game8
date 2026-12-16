import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MODEL_NODE_NAMES, STATION_LAYOUT } from '@shared/constants/scene';
import { getSalonMetrics, subscribeSalonMetrics } from '../environment/salonAnchors';
import { STEP_EXPRESSION } from '@shared/constants/technicianAnimation';
import { readCustomerAnchors } from '../../core/customerModel';
import { clearLiveServiceTarget, publishLiveServiceTarget } from '../../core/liveTargets';
import { findMesh } from '../../core/modelLoader';
import { useCustomerInstance } from '../characters/useCustomerInstance';
import { buildFallbackHand, CUSTOMER_PLACEMENT, NAIL_MATERIAL_SPEC } from '../models/nailStationModel';
import { NailBrush } from './NailBrush';
import { NailSparkles } from './nail/NailSparkles';
import {
  CHARM_NAIL_INDICES,
  charmScale,
  currentNailIndex,
  dustTarget,
  isCuring,
  isShowcase,
  NAIL_COUNT,
  nailCoverage,
  sparkleTarget,
  wantsHandIk,
} from './nail/nailTimeline';
import { approach, createStationFrameState, readStationFrame } from './stationFrame';

const LAYOUT = STATION_LAYOUT.nail;
const NUDE_COLOR = '#F8D9D2';
const UV_COLOR = '#B38CFF';
const UV_IDLE_EMISSIVE = 0.35;
const UV_ACTIVE_EMISSIVE = 2.6;
const UV_LIGHT_MAX = 0.3;
/** Under the UV dome on the salon's manicure table (station space, see build_nail_station.py). */
const UV_LIGHT_POSITION: [number, number, number] = [-0.06, 0.8, -0.34];
const NAIL_MATERIAL_FLAG = 'isNailRigMaterial';
const UV_PULSE_SPEED = 5;
const SHOWCASE_SHINE = 0.45;
const FADE_SPEED = 5;
const EXPRESSION_SPEED = 3;
const CHARM_SIZE = 0.0045;
const CHARM_LIFT = 0.006;
const CHARM_SPIN_SPEED = 1.5;
const SPARKLE_LIFT = 0.03;
const DUST_LIFT = 0.004;
const UP = new THREE.Vector3(0, 1, 0);

interface NailRig {
  meshes: THREE.Mesh[];
  materials: THREE.MeshStandardMaterial[];
  lampMaterial: THREE.MeshStandardMaterial | null;
  /** Nail centres in station space (the pose is static, so computed once). */
  nailPoints: THREE.Vector3[];
}

/** Nail position in the hand root's frame (preferring Anchor_Nail_1..5), transformed into station space. */
function readNailPoints(
  meshes: THREE.Mesh[],
  handRoot: THREE.Object3D,
  placement: THREE.Matrix4,
  anchorPoints?: (THREE.Vector3 | null)[]
): THREE.Vector3[] {
  handRoot.updateWorldMatrix(true, true);
  return meshes.map((mesh, index) => {
    const anchor = anchorPoints?.[index];
    const base = anchor ? anchor.clone() : handRoot.worldToLocal(mesh.getWorldPosition(new THREE.Vector3()));
    return base.applyMatrix4(placement);
  });
}

/**
 * Gives every nail its own glossy material so the five nails can be painted one by one.
 * Nails live on the guest (customer GLB or fallback hand); the UV lamp is salon_interior's.
 */
function createNailRig(
  handRoot: THREE.Object3D,
  lampMesh: THREE.Mesh | null,
  placement: THREE.Matrix4,
  anchorPoints?: (THREE.Vector3 | null)[]
): NailRig {
  const meshes: THREE.Mesh[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];
  MODEL_NODE_NAMES.NAILS.forEach((name) => {
    const mesh = findMesh(handRoot, name);
    if (!mesh) return;
    // Idempotent: StrictMode runs useMemo twice and the model is cached across remounts,
    // so clone only once and always drive the material that is actually rendered
    if (!mesh.userData[NAIL_MATERIAL_FLAG]) {
      const cloned = (mesh.material as THREE.MeshStandardMaterial).clone();
      cloned.roughness = NAIL_MATERIAL_SPEC.roughness;
      if ((cloned as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) (cloned as THREE.MeshPhysicalMaterial).clearcoat = NAIL_MATERIAL_SPEC.clearcoat;
      mesh.material = cloned;
      mesh.userData[NAIL_MATERIAL_FLAG] = true;
    }
    meshes.push(mesh);
    materials.push(mesh.material as THREE.MeshStandardMaterial);
  });
  const lampMaterial = lampMesh ? (lampMesh.material as THREE.MeshStandardMaterial) : null;
  return { meshes, materials, lampMaterial, nailPoints: readNailPoints(meshes, handRoot, placement, anchorPoints) };
}

function customerPlacementMatrix(): THREE.Matrix4 {
  const rotation = new THREE.Quaternion().setFromAxisAngle(UP, CUSTOMER_PLACEMENT.rotationY);
  return new THREE.Matrix4().compose(new THREE.Vector3(...CUSTOMER_PLACEMENT.position), rotation, new THREE.Vector3(1, 1, 1));
}

/** The salon's UV lamp glow mesh, once salon_interior.glb has loaded (null before). */
function useSalonUvLamp(): THREE.Mesh | null {
  const [lamp, setLamp] = useState<THREE.Mesh | null>(() => getSalonMetrics().uvLampMesh);
  useEffect(() => subscribeSalonMetrics(() => setLamp(getSalonMetrics().uvLampMesh)), []);
  return lamp;
}

/** Trạm Làm Nail: file, paint nail by nail, charms, UV cure and a sparkling showcase. */
export const NailStation: React.FC = () => {
  const lampMesh = useSalonUvLamp();
  const customer = useCustomerInstance('pose_nail_sit');
  const fallbackHand = useMemo(() => (customer.isMissing ? buildFallbackHand() : null), [customer.isMissing]);
  const handRoot = customer.instance?.root ?? fallbackHand;
  const rig = useMemo(() => {
    if (!handRoot) return null;
    // The fallback hand carries its own placement; the GLB customer gets CUSTOMER_PLACEMENT via props
    const placement = customer.instance ? customerPlacementMatrix() : new THREE.Matrix4();
    const anchors = customer.instance ? readCustomerAnchors(customer.instance) : null;
    return createNailRig(handRoot, lampMesh, placement, anchors?.nails);
  }, [lampMesh, handRoot, customer.instance]);
  const fade = useRef({ guest: 0, smile: 0, happy: 0, uv: 0 });
  const dustAmount = useRef(0);
  const sparkleAmount = useRef(0);
  const rootRef = useRef<THREE.Group>(null);
  const guestRef = useRef<THREE.Group>(null);
  const charmRefs = useRef<(THREE.Mesh | null)[]>([]);
  const uvLightRef = useRef<THREE.PointLight>(null);
  const frameState = useMemo(() => createStationFrameState(), []);
  const colors = useMemo(() => ({ nude: new THREE.Color(NUDE_COLOR), targets: Array.from({ length: NAIL_COUNT }, () => new THREE.Color(NUDE_COLOR)) }), []);
  const emitters = useMemo(
    () => ({
      dust: new THREE.Vector3(),
      sparkle: new THREE.Vector3(),
      ikLocal: new THREE.Vector3(),
      worldTarget: new THREE.Vector3(),
      worldNormal: new THREE.Vector3(0, 1, 0),
    }),
    []
  );
  const lastTicketRef = useRef<string | null>(null);


  useFrame((state, delta) => {
    const frame = readStationFrame('nail', Date.now(), frameState);
    const fades = fade.current;
    const elapsed = state.clock.elapsedTime;
    // The guest only sits at the table during her service
    fades.guest = approach(fades.guest, frame.isActive ? 1 : 0, FADE_SPEED, delta);
    if (guestRef.current) {
      guestRef.current.visible = fades.guest > 0.02;
      guestRef.current.scale.setScalar(Math.max(0.001, fades.guest));
    }
    if (frame.isActive && frame.ticketId !== lastTicketRef.current && frame.service) {
      // New customer: remember her polish colours and start from bare nails
      lastTicketRef.current = frame.ticketId;
      frame.service.colors.forEach((hex, index) => colors.targets[index]?.set(hex));
    }
    updateExpression(delta);
    if (!rig) {
      clearLiveServiceTarget('nail');
      return;
    }
    const pulse = 0.75 + Math.sin(elapsed * UV_PULSE_SPEED) * 0.25;
    fades.uv = approach(fades.uv, isCuring(frame) ? 1 : 0, FADE_SPEED, delta);
    const shine = isShowcase(frame) ? SHOWCASE_SHINE * pulse : 0;
    rig.materials.forEach((material, index) => {
      if (frame.isActive) material.color.copy(colors.nude).lerp(colors.targets[index], nailCoverage(frame, index));
      material.emissive.copy(material.color);
      material.emissiveIntensity = shine;
    });
    if (rig.lampMaterial) rig.lampMaterial.emissiveIntensity = UV_IDLE_EMISSIVE + fades.uv * (UV_ACTIVE_EMISSIVE - UV_IDLE_EMISSIVE) * pulse;
    if (uvLightRef.current) uvLightRef.current.intensity = fades.uv * UV_LIGHT_MAX * pulse;
    updateCharms(elapsed);
    updateEffects(delta);
    updateHandIk(elapsed);
  });

  function updateExpression(delta: number): void {
    const fades = fade.current;
    const expression = frameState.isActive ? STEP_EXPRESSION[frameState.step.stepId] : undefined;
    fades.smile = approach(fades.smile, expression === 'face_smile' ? 1 : 0, EXPRESSION_SPEED, delta);
    fades.happy = approach(fades.happy, expression === 'face_happy' ? 1 : 0, EXPRESSION_SPEED, delta);
    customer.instance?.setExpression('face_smile', fades.smile);
    customer.instance?.setExpression('face_happy', fades.happy);
  }

  function updateCharms(elapsed: number): void {
    if (!rig) return;
    CHARM_NAIL_INDICES.forEach((nailIndex, order) => {
      const charm = charmRefs.current[order];
      const point = rig.nailPoints[nailIndex];
      if (!charm || !point) return;
      const size = charmScale(frameState, order);
      charm.visible = size > 0.02;
      charm.position.copy(point);
      charm.position.y += CHARM_LIFT;
      charm.rotation.y = elapsed * CHARM_SPIN_SPEED;
      charm.scale.setScalar(Math.max(0.0001, size * CHARM_SIZE));
    });
  }

  function updateEffects(delta: number): void {
    if (!rig) return;
    const point = rig.nailPoints[currentNailIndex(frameState)];
    if (point) {
      emitters.dust.copy(point);
      emitters.dust.y += DUST_LIFT;
      emitters.sparkle.copy(point);
      emitters.sparkle.y += SPARKLE_LIFT;
    }
    dustAmount.current = approach(dustAmount.current, dustTarget(frameState), FADE_SPEED, delta);
    sparkleAmount.current = approach(sparkleAmount.current, sparkleTarget(frameState), FADE_SPEED, delta);
  }

  /** Publishes the live Anchor_Nail_i / nail_i world coordinates for ServiceActionSolver each frame. */
  function updateHandIk(_elapsed: number): void {
    const root = rootRef.current;
    const nailIdx = currentNailIndex(frameState);
    const nailMesh = rig?.meshes[nailIdx];
    const point = rig?.nailPoints[nailIdx];
    const isWorkingHand = Boolean(root && (nailMesh || point)) && frameState.isActive && wantsHandIk(frameState);
    if (!isWorkingHand || !root) {
      clearLiveServiceTarget('nail');
      return;
    }
    if (nailMesh) {
      nailMesh.getWorldPosition(emitters.worldTarget);
    } else if (point) {
      root.localToWorld(emitters.worldTarget.copy(point));
    }
    emitters.worldNormal.copy(UP).transformDirection(root.matrixWorld).normalize();
    publishLiveServiceTarget('nail', frameState.step.stepId, frameState.step.stepProgress, emitters.worldTarget, emitters.worldNormal);
  }

  return (
    <group ref={rootRef} position={LAYOUT.position} rotation={[0, LAYOUT.rotationY, 0]}>
      <group ref={guestRef} visible={false}>
        {customer.instance && (
          <group position={CUSTOMER_PLACEMENT.position} rotation={[0, CUSTOMER_PLACEMENT.rotationY, 0]}>
            <primitive object={customer.instance.root} />
          </group>
        )}
        {fallbackHand && <primitive object={fallbackHand} />}
      </group>
      {CHARM_NAIL_INDICES.map((nailIndex, order) => (
        <mesh
          key={nailIndex}
          ref={(mesh) => {
            charmRefs.current[order] = mesh;
          }}
          visible={false}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshPhysicalMaterial color="#FFF6FB" emissive="#FFD9EC" emissiveIntensity={0.5} roughness={0.05} clearcoat={1} />
        </mesh>
      ))}
      <NailSparkles kind="dust" emitter={emitters.dust} amountRef={dustAmount} />
      <NailSparkles kind="sparkle" emitter={emitters.sparkle} amountRef={sparkleAmount} />
      <pointLight ref={uvLightRef} color={UV_COLOR} intensity={0} distance={0.9} decay={2} position={UV_LIGHT_POSITION} />
      {rig && <NailBrush nails={rig.meshes} frameState={frameState} />}
    </group>
  );
};
