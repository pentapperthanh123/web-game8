import * as THREE from 'three';
import {
  INTERIOR_CAMERA_BOUNDS,
  OVERVIEW_FRAMING,
  WAITING_LOUNGE_CAMERA,
} from '@shared/constants/scene';
import type { CameraMode } from '@shared/core/types';
import { STATION_WORLD_POSES } from './stationPoses';

export interface RoomInnerBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const WALL_INSET_M = 0.35;
const CEILING_INSET_M = 0.3;
const CAMERA_FLOOR_Y_M = 0.45;
const CAMERA_MAX_CEILING_Y_M = 3.0;
const TARGET_MIN_Y_M = 0.55;
const TARGET_MAX_Y_M = 1.95;
const ENTITY_WALL_MARGIN_M = 0.4;
const RAY_EPSILON = 1e-5;

/**
 * Inner room bounds derived from `salon_interior.glb` (fallback to `INTERIOR_CAMERA_BOUNDS`
 * until the GLB finishes loading). All camera positions and entities stay inside this box.
 */
export const ROOM_INNER_BOUNDS: RoomInnerBounds = {
  minX: INTERIOR_CAMERA_BOUNDS.MIN_X,
  maxX: INTERIOR_CAMERA_BOUNDS.MAX_X,
  minY: CAMERA_FLOOR_Y_M,
  maxY: INTERIOR_CAMERA_BOUNDS.MAX_Y,
  minZ: INTERIOR_CAMERA_BOUNDS.MIN_Z,
  maxZ: INTERIOR_CAMERA_BOUNDS.MAX_Z,
};

/**
 * Measures `salon_interior.glb` via `THREE.Box3` and shrinks X/Z inward by 0.35m
 * so the camera and characters never clip through exterior walls.
 */
export function computeRoomInnerBounds(interiorRoot: THREE.Object3D): RoomInnerBounds {
  interiorRoot.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(interiorRoot);
  if (box.isEmpty()) return ROOM_INNER_BOUNDS;

  ROOM_INNER_BOUNDS.minX = Math.max(box.min.x + WALL_INSET_M, INTERIOR_CAMERA_BOUNDS.MIN_X);
  ROOM_INNER_BOUNDS.maxX = Math.min(box.max.x - WALL_INSET_M, INTERIOR_CAMERA_BOUNDS.MAX_X);
  ROOM_INNER_BOUNDS.minY = CAMERA_FLOOR_Y_M;
  ROOM_INNER_BOUNDS.maxY = Math.max(CAMERA_FLOOR_Y_M + 0.5, Math.min(box.max.y - CEILING_INSET_M, CAMERA_MAX_CEILING_Y_M));
  ROOM_INNER_BOUNDS.minZ = Math.max(box.min.z + WALL_INSET_M, INTERIOR_CAMERA_BOUNDS.MIN_Z);
  ROOM_INNER_BOUNDS.maxZ = Math.min(box.max.z - WALL_INSET_M, INTERIOR_CAMERA_BOUNDS.MAX_Z);
  return ROOM_INNER_BOUNDS;
}

/** Clamps a character or prop position inside the room with a 0.40m wall margin. */
export function clampEntityToRoom(pos: THREE.Vector3, margin = ENTITY_WALL_MARGIN_M): THREE.Vector3 {
  const extraInset = Math.max(0, margin - WALL_INSET_M);
  pos.x = THREE.MathUtils.clamp(pos.x, ROOM_INNER_BOUNDS.minX + extraInset, ROOM_INNER_BOUNDS.maxX - extraInset);
  pos.z = THREE.MathUtils.clamp(pos.z, ROOM_INNER_BOUNDS.minZ + extraInset, ROOM_INNER_BOUNDS.maxZ - extraInset);
  return pos;
}

/**
 * Clamps `target` inside `ROOM_INNER_BOUNDS` (Y in [0.55m, 1.95m]) and shortens
 * `cameraPos` along the ray from `target` if it crosses any room wall, floor, or ceiling.
 */
export function clampCameraInsideRoom(cameraPos: THREE.Vector3, target: THREE.Vector3): void {
  target.x = THREE.MathUtils.clamp(target.x, ROOM_INNER_BOUNDS.minX, ROOM_INNER_BOUNDS.maxX);
  target.y = THREE.MathUtils.clamp(target.y, TARGET_MIN_Y_M, TARGET_MAX_Y_M);
  target.z = THREE.MathUtils.clamp(target.z, ROOM_INNER_BOUNDS.minZ, ROOM_INNER_BOUNDS.maxZ);

  const dx = cameraPos.x - target.x;
  const dy = cameraPos.y - target.y;
  const dz = cameraPos.z - target.z;
  let t = 1;

  if (dx > RAY_EPSILON && cameraPos.x > ROOM_INNER_BOUNDS.maxX) {
    t = Math.min(t, (ROOM_INNER_BOUNDS.maxX - target.x) / dx);
  } else if (dx < -RAY_EPSILON && cameraPos.x < ROOM_INNER_BOUNDS.minX) {
    t = Math.min(t, (ROOM_INNER_BOUNDS.minX - target.x) / dx);
  }

  if (dy > RAY_EPSILON && cameraPos.y > ROOM_INNER_BOUNDS.maxY) {
    t = Math.min(t, (ROOM_INNER_BOUNDS.maxY - target.y) / dy);
  } else if (dy < -RAY_EPSILON && cameraPos.y < ROOM_INNER_BOUNDS.minY) {
    t = Math.min(t, (ROOM_INNER_BOUNDS.minY - target.y) / dy);
  }

  if (dz > RAY_EPSILON && cameraPos.z > ROOM_INNER_BOUNDS.maxZ) {
    t = Math.min(t, (ROOM_INNER_BOUNDS.maxZ - target.z) / dz);
  } else if (dz < -RAY_EPSILON && cameraPos.z < ROOM_INNER_BOUNDS.minZ) {
    t = Math.min(t, (ROOM_INNER_BOUNDS.minZ - target.z) / dz);
  }

  if (t < 1) {
    const safeT = Math.max(0, t);
    cameraPos.set(target.x + dx * safeT, target.y + dy * safeT, target.z + dz * safeT);
  }

  cameraPos.x = THREE.MathUtils.clamp(cameraPos.x, ROOM_INNER_BOUNDS.minX, ROOM_INNER_BOUNDS.maxX);
  cameraPos.y = THREE.MathUtils.clamp(cameraPos.y, ROOM_INNER_BOUNDS.minY, ROOM_INNER_BOUNDS.maxY);
  cameraPos.z = THREE.MathUtils.clamp(cameraPos.z, ROOM_INNER_BOUNDS.minZ, ROOM_INNER_BOUNDS.maxZ);
}

export interface RoomCameraPreset {
  position: [number, number, number];
  target: [number, number, number];
}

/** Computes interior-safe camera presets from `ROOM_INNER_BOUNDS` and station world poses. */
export function getRoomCameraPreset(mode: Exclude<CameraMode, 'auto'>): RoomCameraPreset {
  if (mode === 'overview') {
    const [insetX, insetY, insetZ] = OVERVIEW_FRAMING.INSET;
    const pos = new THREE.Vector3(ROOM_INNER_BOUNDS.maxX - insetX, ROOM_INNER_BOUNDS.maxY - insetY, ROOM_INNER_BOUNDS.maxZ - insetZ);
    // Pitch down by half the FOV (+ margin) so the frame's top edge stays under the open wall tops
    const pitchRad = THREE.MathUtils.degToRad(OVERVIEW_FRAMING.FOV_DEG / 2 + OVERVIEW_FRAMING.PITCH_MARGIN_DEG);
    const reach = (pos.y - OVERVIEW_FRAMING.TARGET_Y) / Math.tan(pitchRad);
    const [towardX, towardZ] = OVERVIEW_FRAMING.LOOK_TOWARD_XZ;
    const yawLength = Math.hypot(towardX - pos.x, towardZ - pos.z) || 1;
    const target = new THREE.Vector3(
      pos.x + ((towardX - pos.x) / yawLength) * reach,
      OVERVIEW_FRAMING.TARGET_Y,
      pos.z + ((towardZ - pos.z) / yawLength) * reach
    );
    clampCameraInsideRoom(pos, target);
    return { position: [pos.x, pos.y, pos.z], target: [target.x, target.y, target.z] };
  }

  const rawPos = new THREE.Vector3();
  const rawTarget = new THREE.Vector3();
  if (mode === 'waitingLounge') {
    rawPos.set(...WAITING_LOUNGE_CAMERA.position);
    rawTarget.set(...WAITING_LOUNGE_CAMERA.target);
  } else {
    const pose = STATION_WORLD_POSES[mode];
    rawPos.copy(pose.cameraPosition);
    rawTarget.copy(pose.cameraTarget);
  }
  clampCameraInsideRoom(rawPos, rawTarget);
  return {
    position: [rawPos.x, rawPos.y, rawPos.z],
    target: [rawTarget.x, rawTarget.y, rawTarget.z],
  };
}
