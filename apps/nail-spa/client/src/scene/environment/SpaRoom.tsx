import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLOOR_LAYER_Y, MODEL_URLS, ROOM_SIZE } from '@shared/constants/scene';
import { qaTelemetry } from '../../core/qaTelemetry';
import { isAnyAgentInDoorway, registerFurnitureColliders, unregisterFurnitureColliders } from '../../core/salonNavigation';
import { AMBIANCE_LIGHTING, THEMES } from '@shared/constants/themes';
import { cloneWithMaterials, loadGltf } from '../../core/modelLoader';
import { useResolvedAmbiance } from '../../hooks/useResolvedAmbiance';
import { useSpaStore } from '../../store/spaStore';
import { createRainTexture } from '../stations/waterTexture';
import { PENDANT_POSITIONS } from './AmbianceLights';
import { measureSalonMetrics } from './salonAnchors';
import { computeRoomInnerBounds } from '../RoomBoundsLock';
import { WallShelves } from './WallShelves';

const WALL_Z = ROOM_SIZE.BACK_WALL_Z;
const WINDOW = { WIDTH: 2.1, HEIGHT: 1.25, Y: 1.85, FRAME: 0.06 } as const;
const FRONT_RAIN_WINDOW = { WIDTH: 6.1, HEIGHT: 2.66, Y: 1.38, Z: 4.78 } as const;
const DOOR_HINGE = { X: -1.72, Z: 4.82, WIDTH: 1.04, HEIGHT: 2.66, OPEN_RAD: (75 * Math.PI) / 180, DAMP_SPEED: 7 } as const;
const RAIN_SCROLL_SPEED = 1.4;
const FRAME_COLOR = '#FFFFFF';
const PENDANT_SHADE_COLOR = '#FFF4E6';
const PENDANT_GLOW_COLOR = '#FFD7A8';

/**
 * Static bay furniture meshes in salon_interior.glb that duplicate the interactive station GLBs
 * (HairWashStation, FacialSpaStation) placed at matching world coordinates. The manicure station
 * is not listed: NailStation uses the salon's own table, chairs and UV lamp.
 */
const INTERACTIVE_STATION_DUPLICATES = new Set([
  'hair_wash_bed',
  'wash_basin_porcelain',
  'water_halo_ring',
  'water_surface',
  'herbal_trolley',
  'bottle_boket',
  'bottle_sachanh',
  'bottle_hoahong',
  'tool_shower_head',
  'prop_warm_towel',
  'spa_bed',
  'spa_bed_cushion',
  'hair_wash_bed_cushion',
  'spa_blanket_drape',
  'wash_blanket_drape',
  'neck_pillow',
  'neck_pillow_wash',
  'facial_steamer',
  'steamer_nozzle',
  'spa_tool_tray',
  'tool_hair_dryer',
  'tool_nail_brush',
  'tool_nail_file',
  'prop_cucumber',
  'prop_gold_mask',
  'door_glass_panel',
]);

const RUG_MATERIAL_NAMES = new Set(['mat_rug_pastel', 'mat_ms_rug', 'mat_nook_rug']);
const ZONE_FLOOR_MATERIAL_NAMES = new Set(['mat_floor_terrazzo', 'mat_floor_grout']);

function applyPolygonOffset(material: THREE.Material): void {
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -1;
}

/** Flattens a floor-standing mesh so its top sits at `topY` (bottom stays on the floor). */
function flattenToFloorLayer(mesh: THREE.Mesh, topY: number): void {
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.min.y < -0.001 || box.max.y <= topY) return;
  mesh.scale.y *= topY / box.max.y;
}

function configureFloorLayer(mesh: THREE.Mesh, material: THREE.Material): void {
  if (RUG_MATERIAL_NAMES.has(material.name)) {
    flattenToFloorLayer(mesh, FLOOR_LAYER_Y.RUG);
    applyPolygonOffset(material);
  } else if (ZONE_FLOOR_MATERIAL_NAMES.has(material.name)) {
    applyPolygonOffset(material);
  }
}

function configureSalonScene(root: THREE.Object3D): THREE.MeshStandardMaterial | null {
  let glassMat: THREE.MeshStandardMaterial | null = null;
  root.traverse((obj) => {
    if (obj.name.startsWith('Collider_') || INTERACTIVE_STATION_DUPLICATES.has(obj.name)) {
      obj.visible = false;
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.receiveShadow = true;
    mesh.castShadow = obj.name !== 'salon_floor' && obj.name !== 'salon_walls' && obj.name !== 'window_glass';

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std) return;
      configureFloorLayer(mesh, std);
      if (obj.name === 'salon_walls') {
        std.side = THREE.DoubleSide;
      }
      if (obj.name === 'window_glass') {
        std.transparent = true;
        std.opacity = 0.22;
        std.depthWrite = false;
        glassMat = std;
      }
    });
  });
  return glassMat;
}

/** Room shell: 8m x 10m 5-zone salon interior GLB (with procedural fallback), window rain overlay, pendant lamps. */
export const SpaRoom: React.FC = () => {
  const themeId = useSpaStore((state) => state.snapshot.settings.themeId);
  const theme = THEMES[themeId];
  const ambiance = AMBIANCE_LIGHTING[useResolvedAmbiance()];
  const rainTexture = useMemo(() => createRainTexture(), []);
  const rainRef = useRef<THREE.Mesh>(null);
  const doorPivotRef = useRef<THREE.Group>(null);
  const [interiorRoot, setInteriorRoot] = useState<THREE.Group | null>(null);
  const glassMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => () => rainTexture.dispose(), [rainTexture]);

  useEffect(() => {
    let isCancelled = false;
    loadGltf(MODEL_URLS.SALON_INTERIOR).then((gltf) => {
      if (isCancelled || !gltf) return;
      const cloned = cloneWithMaterials(gltf.scene) as THREE.Group;
      measureSalonMetrics(cloned);
      computeRoomInnerBounds(cloned);
      glassMatRef.current = configureSalonScene(cloned);
      setInteriorRoot(cloned);
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  // Colliders are scanned once the room is mounted with its final transform and the bay duplicates
  // the station GLBs replace are hidden (configureSalonScene)
  useEffect(() => {
    if (!interiorRoot) return undefined;
    const raf = requestAnimationFrame(() => {
      interiorRoot.updateMatrixWorld(true);
      registerFurnitureColliders('salon_interior', interiorRoot);
    });
    return () => {
      cancelAnimationFrame(raf);
      unregisterFurnitureColliders('salon_interior');
    };
  }, [interiorRoot]);

  useEffect(() => {
    const glassMat = glassMatRef.current;
    if (!glassMat) return;
    glassMat.color.set(ambiance.windowColor);
    glassMat.emissive.set(ambiance.windowColor);
    glassMat.emissiveIntensity = ambiance.windowGlow * 0.25;
  }, [ambiance.windowColor, ambiance.windowGlow]);

  useFrame((state, delta) => {
    if (rainRef.current?.visible) {
      rainTexture.offset.y = state.clock.elapsedTime * RAIN_SCROLL_SPEED;
    }
    const doorPivot = doorPivotRef.current;
    if (doorPivot) {
      const targetAngle = isAnyAgentInDoorway() ? -DOOR_HINGE.OPEN_RAD : 0;
      const blend = 1 - Math.exp(-DOOR_HINGE.DAMP_SPEED * delta);
      doorPivot.rotation.y += (targetAngle - doorPivot.rotation.y) * blend;
      qaTelemetry.updateDoorAngle(doorPivot.rotation.y);
    }
  });

  if (interiorRoot) {
    return (
      <group>
        <primitive object={interiorRoot} />
        <PastelCourtyard />
        <group ref={doorPivotRef} position={[DOOR_HINGE.X, 0, DOOR_HINGE.Z]}>
          <mesh position={[DOOR_HINGE.WIDTH / 2, DOOR_HINGE.HEIGHT / 2, 0]}>
            <boxGeometry args={[DOOR_HINGE.WIDTH, DOOR_HINGE.HEIGHT, 0.03]} />
            <meshStandardMaterial color={ambiance.windowColor} transparent opacity={0.32} roughness={0.08} depthWrite={false} />
          </mesh>
          <mesh position={[DOOR_HINGE.WIDTH - 0.1, DOOR_HINGE.HEIGHT * 0.45, 0.03]}>
            <cylinderGeometry args={[0.014, 0.014, 0.34, 8]} />
            <meshStandardMaterial color="#DDA498" metalness={0.85} roughness={0.25} />
          </mesh>
        </group>
        <mesh
          ref={rainRef}
          position={[0, FRONT_RAIN_WINDOW.Y, FRONT_RAIN_WINDOW.Z]}
          rotation={[0, Math.PI, 0]}
          visible={ambiance.isRaining}
        >
          <planeGeometry args={[FRONT_RAIN_WINDOW.WIDTH, FRONT_RAIN_WINDOW.HEIGHT]} />
          <meshBasicMaterial map={rainTexture} transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.6]} receiveShadow>
        <planeGeometry args={[ROOM_SIZE.WIDTH, ROOM_SIZE.DEPTH]} />
        <meshStandardMaterial color={theme.floor} roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_LAYER_Y.RUG, -0.7]} receiveShadow>
        <circleGeometry args={[2.1, 40]} />
        <meshStandardMaterial color={theme.floorAccent} roughness={0.95} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh position={[0, ROOM_SIZE.HEIGHT / 2, WALL_Z]}>
        <planeGeometry args={[ROOM_SIZE.WIDTH, ROOM_SIZE.HEIGHT]} />
        <meshStandardMaterial color={theme.wall} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.32, WALL_Z + 0.02]}>
        <boxGeometry args={[ROOM_SIZE.WIDTH, 0.64, 0.04]} />
        <meshStandardMaterial color={theme.wallTrim} roughness={0.8} />
      </mesh>

      <group position={[0, WINDOW.Y, WALL_Z + 0.03]}>
        <mesh>
          <planeGeometry args={[WINDOW.WIDTH, WINDOW.HEIGHT]} />
          <meshStandardMaterial color={ambiance.windowColor} emissive={ambiance.windowColor} emissiveIntensity={ambiance.windowGlow} />
        </mesh>
        <mesh ref={rainRef} position={[0, 0, 0.01]} visible={ambiance.isRaining}>
          <planeGeometry args={[WINDOW.WIDTH, WINDOW.HEIGHT]} />
          <meshBasicMaterial map={rainTexture} transparent opacity={0.8} depthWrite={false} />
        </mesh>
        <WindowFrame />
      </group>

      <WallShelves themeId={themeId} />

      {PENDANT_POSITIONS.map((position) => (
        <group key={position.join(',')} position={position}>
          <mesh position={[0, 0.4, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.8, 6]} />
            <meshStandardMaterial color="#B9A7A0" />
          </mesh>
          <mesh>
            <coneGeometry args={[0.2, 0.2, 18, 1, true]} />
            <meshStandardMaterial color={PENDANT_SHADE_COLOR} side={THREE.DoubleSide} roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.08, 0]}>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshStandardMaterial color={PENDANT_GLOW_COLOR} emissive={PENDANT_GLOW_COLOR} emissiveIntensity={0.4 + ambiance.lampIntensity} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const WindowFrame: React.FC = () => {
  const half = { w: WINDOW.WIDTH / 2, h: WINDOW.HEIGHT / 2 };
  const bars: { position: [number, number, number]; size: [number, number, number] }[] = [
    { position: [0, half.h, 0.02], size: [WINDOW.WIDTH + WINDOW.FRAME, WINDOW.FRAME, 0.05] },
    { position: [0, -half.h, 0.02], size: [WINDOW.WIDTH + WINDOW.FRAME, WINDOW.FRAME, 0.05] },
    { position: [-half.w, 0, 0.02], size: [WINDOW.FRAME, WINDOW.HEIGHT, 0.05] },
    { position: [half.w, 0, 0.02], size: [WINDOW.FRAME, WINDOW.HEIGHT, 0.05] },
    { position: [0, 0, 0.02], size: [WINDOW.FRAME * 0.6, WINDOW.HEIGHT, 0.04] },
    { position: [0, -half.h - 0.06, 0.06], size: [WINDOW.WIDTH + 0.2, 0.05, 0.16] },
  ];
  return (
    <>
      {bars.map((bar) => (
        <mesh key={bar.position.join(',')} position={bar.position}>
          <boxGeometry args={bar.size} />
          <meshStandardMaterial color={FRAME_COLOR} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
};

const COURTYARD_PLANTER_X = [-3.2, -2.3, 2.3, 3.2] as const;

/** Soft pastel storefront patio and stylized planters outside Z > 5.0m so street views never show empty void. */
const PastelCourtyard: React.FC = () => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 7.4]} receiveShadow>
      <planeGeometry args={[12, 5.2]} />
      <meshStandardMaterial color="#F5EAE1" roughness={0.88} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.2, -0.002, 7.2]}>
      <planeGeometry args={[2.1, 4.6]} />
      <meshStandardMaterial color="#FCE5EE" roughness={0.85} />
    </mesh>
    {COURTYARD_PLANTER_X.map((px) => (
      <group key={px} position={[px, 0, 5.55]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.2, 0.16, 0.32, 10]} />
          <meshStandardMaterial color="#FAF3EC" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <sphereGeometry args={[0.24, 10, 8]} />
          <meshStandardMaterial color="#A8DDB5" roughness={0.8} />
        </mesh>
      </group>
    ))}
  </group>
);
