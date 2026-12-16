import * as THREE from 'three';
import { RECLINE_FIT, STATION_ANCHORS, STATION_LAYOUT, WAITING_SPOTS } from '../constants/scene';
import { getSalonMetrics } from '../scene/environment/salonAnchors';
import { qaTelemetry } from './qaTelemetry';
import type { StationId } from './types';

export type NavNodeId =
  | 'Waypoint_Outside'
  | 'Waypoint_Entrance'
  | 'Waypoint_Reception'
  | 'Approach_ReceptionStaff'
  | 'Waypoint_LoungeHub'
  | 'Waypoint_Hallway_Front'
  | 'Waypoint_Hallway_Back'
  | 'Waypoint_WashCorridor_Side'
  | 'Waypoint_WashCorridor_Rear'
  | 'Waypoint_Wait_1'
  | 'Waypoint_Wait_2'
  | 'Waypoint_Wait_3'
  | 'Waypoint_Wait_4'
  | 'Waypoint_Wait_5'
  | 'Waypoint_Wait_6'
  | 'Approach_NailCustomer'
  | 'Approach_NailTech'
  | 'Approach_WashCustomer'
  | 'Approach_WashTech'
  | 'Approach_SpaCustomer'
  | 'Approach_SpaTech'
  | 'Approach_PedicureCustomer'
  | 'Approach_PedicureTech'
  | 'Anchor_NailCustomer'
  | 'Anchor_NailTech'
  | 'Anchor_WashCustomer'
  | 'Anchor_WashTech'
  | 'Anchor_SpaCustomer'
  | 'Anchor_SpaTech'
  | 'Anchor_PedicureCustomer'
  | 'Anchor_PedicureTech';

export interface ColliderBox2D {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * A* plans around furniture inflated by 0.34 m, wider than the 0.26 m body push-out radius, so routes
 * already swing clear of armrests, table corners and trolleys: the per-frame push-out then never has
 * to fight the path (that tug-of-war made characters step back and forth).
 */
export const ASTAR_BODY_INFLATE_M = 0.34;
/** Narrow passages (e.g. behind the reception counter) fall back to a grid inflated just past the body. */
const ASTAR_TIGHT_INFLATE_M = 0.27;
/** Per-frame Circle-vs-Box3 collision push-out radius. */
export const CHARACTER_COLLISION_RADIUS_M = 0.26;

const GRID_MIN_X = -3.85;
const GRID_MAX_X = 3.85;
const GRID_MIN_Z = -4.85;
const GRID_MAX_Z = 6.05;
const GRID_CELL_M = 0.15;
const GRID_COLS = Math.ceil((GRID_MAX_X - GRID_MIN_X) / GRID_CELL_M);
const GRID_ROWS = Math.ceil((GRID_MAX_Z - GRID_MIN_Z) / GRID_CELL_M);

const NON_COLLIDER_MESH_NAMES = new Set([
  'salon_floor',
  'salon_walls',
  'exterior_patio',
  'welcome_mat',
  'window_glass',
  'window_frame',
  'door_glass_panel',
  'wall_polish_rack',
  'water_surface',
  'water_halo_ring',
  'neck_pillow',
  'neck_pillow_wash',
  'hand_cushion',
  'uv_lamp',
  'uv_lamp_light',
  'uv_lamp_shell',
  'uv_lamp_base',
  'nail_bottles_corner',
  'bottle_boket',
  'bottle_sachanh',
  'bottle_hoahong',
  'prop_warm_towel',
  'tool_shower_head',
  'steamer_nozzle',
  'prop_cucumber',
  'prop_gold_mask',
  'tool_hair_dryer',
  'tool_nail_brush',
  'tool_nail_file',
]);

/** Default conservative furniture footprints active before GLB Box3 auto-scan finishes. */
export const BASE_SALON_COLLIDERS: readonly ColliderBox2D[] = [
  { name: 'Collider_Reception', minX: -3.21, maxX: -1.19, minZ: 3.51, maxZ: 4.09 },
  { name: 'Collider_SofaL', minX: -3.52, maxX: -2.2, minZ: -0.17, maxZ: 1.83 },
  { name: 'Collider_CoffeeTable', minX: -2.74, maxX: -2.06, minZ: 0.54, maxZ: 1.22 },
  { name: 'Collider_NailTable', minX: 1.6, maxX: 2.0, minZ: 0.88, maxZ: 1.52 },
  { name: 'Collider_WoodPartition', minX: 0.6, maxX: 3.8, minZ: -0.9, maxZ: -0.82 },
  { name: 'Collider_WashCluster', minX: 1.65, maxX: 2.75, minZ: -3.56, maxZ: -1.96 },
  { name: 'Collider_SpaBed', minX: -2.66, maxX: -1.74, minZ: -3.58, maxZ: -1.72 },
  { name: 'Collider_FacialSteamer', minX: -1.89, maxX: -1.33, minZ: -3.34, maxZ: -2.92 },
];

/** Active runtime collider list combining auto-scanned GLB Box3 furniture footprints. */
export let SALON_COLLIDERS: ColliderBox2D[] = [...BASE_SALON_COLLIDERS];

const dynamicColliderSources = new Map<string, ColliderBox2D[]>();
let occupancyGrid: Uint8Array<ArrayBuffer> = new Uint8Array(GRID_COLS * GRID_ROWS);
let tightOccupancyGrid: Uint8Array<ArrayBuffer> = new Uint8Array(GRID_COLS * GRID_ROWS);
let isGridDirty = true;

function isPointInsideBox(x: number, z: number, box: ColliderBox2D, margin: number): boolean {
  return x >= box.minX - margin && x <= box.maxX + margin && z >= box.minZ - margin && z <= box.maxZ + margin;
}

function rasterizeGrid(inflateM: number): Uint8Array<ArrayBuffer> {
  const grid = new Uint8Array(GRID_COLS * GRID_ROWS);
  for (let row = 0; row < GRID_ROWS; row += 1) {
    const cz = GRID_MIN_Z + (row + 0.5) * GRID_CELL_M;
    for (let col = 0; col < GRID_COLS; col += 1) {
      const cx = GRID_MIN_X + (col + 0.5) * GRID_CELL_M;
      // Enforce exterior walls outside doorway corridor (Z in [4.55, 5.10], X outside [-1.75, -0.65])
      if (cz > 4.55 && cz < 5.1 && (cx < -1.75 || cx > -0.65)) {
        grid[row * GRID_COLS + col] = 1;
        continue;
      }
      for (const box of SALON_COLLIDERS) {
        if (isPointInsideBox(cx, cz, box, inflateM)) {
          grid[row * GRID_COLS + col] = 1;
          break;
        }
      }
    }
  }
  return grid;
}

function rebuildCollidersAndGrid(): void {
  const merged: ColliderBox2D[] = [];
  if (dynamicColliderSources.size === 0) {
    merged.push(...BASE_SALON_COLLIDERS);
  } else {
    dynamicColliderSources.forEach((list) => merged.push(...list));
  }
  SALON_COLLIDERS = merged;
  occupancyGrid = rasterizeGrid(ASTAR_BODY_INFLATE_M);
  tightOccupancyGrid = rasterizeGrid(ASTAR_TIGHT_INFLATE_M);
  isGridDirty = false;
}

function ensureGridReady(): void {
  if (isGridDirty) rebuildCollidersAndGrid();
}

function shouldSkipColliderMesh(mesh: THREE.Mesh, box: THREE.Box3): boolean {
  if (NON_COLLIDER_MESH_NAMES.has(mesh.name)) return true;
  if (box.isEmpty() || !Number.isFinite(box.min.x)) return true;
  // Skip high wall-mounted decor or tiny tabletop props
  if (box.min.y > 1.05) return true;
  const sizeX = box.max.x - box.min.x;
  const sizeZ = box.max.z - box.min.z;
  if (sizeX < 0.08 && sizeZ < 0.08) return true;
  // Skip floor/room shell spanning almost the full room width
  if (sizeX > 6.5 || sizeZ > 6.5) return true;
  return false;
}

/**
 * Automatically scans every furniture mesh and Collider_Auto_* box under `root` in world space,
 * stores their real THREE.Box3 footprints, and regenerates the inflated (0.28m) A* occupancy grid.
 */
export function registerFurnitureColliders(sourceId: string, root: THREE.Object3D): void {
  root.updateWorldMatrix(true, true);
  const collected: ColliderBox2D[] = [];
  const tempBox = new THREE.Box3();
  // The manicure station lives in salon_interior itself, so its colliders are never duplicates
  const skipStaticBayDuplicates = new Set([
    'Collider_Auto_hair_wash_bed',
    'Collider_Auto_hair_wash_bed_cushion',
    'Collider_Auto_wash_basin_porcelain',
    'Collider_Auto_herbal_trolley',
    'Collider_Auto_spa_bed',
    'Collider_Auto_spa_bed_cushion',
    'Collider_Auto_facial_steamer',
  ]);

  const hasAutoColliders = { found: false };
  root.traverse((obj) => {
    if (obj.name.startsWith('Collider_Auto_')) hasAutoColliders.found = true;
  });

  if (sourceId === 'salon_interior' && hasAutoColliders.found) {
    // Use Blender-authored Collider_Auto_* boxes for static room furniture; interactive station GLBs supply their own exact Box3s
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name.startsWith('Collider_Auto_')) return;
      if (skipStaticBayDuplicates.has(mesh.name) && dynamicColliderSources.size > 1) return;
      tempBox.setFromObject(mesh);
      if (tempBox.isEmpty() || !Number.isFinite(tempBox.min.x)) return;
      collected.push({
        name: mesh.name,
        minX: tempBox.min.x,
        maxX: tempBox.max.x,
        minZ: tempBox.min.z,
        maxZ: tempBox.max.z,
      });
    });
  } else {
    // Interactive station GLB (hair_wash_station, nail_station, facial_station): scan every mounted furniture mesh!
    if (sourceId.startsWith('station_')) {
      // Combine station cluster tightly per major sub-group or mesh while skipping tiny props
      const clusterBox = new THREE.Box3();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.visible) return;
        tempBox.setFromObject(mesh);
        if (shouldSkipColliderMesh(mesh, tempBox)) return;
        clusterBox.union(tempBox);
      });
      if (!clusterBox.isEmpty()) {
        collected.push({
          name: `Collider_${sourceId}`,
          minX: clusterBox.min.x,
          maxX: clusterBox.max.x,
          minZ: clusterBox.min.z,
          maxZ: clusterBox.max.z,
        });
      }
    } else {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        tempBox.setFromObject(mesh);
        if (shouldSkipColliderMesh(mesh, tempBox)) return;
        collected.push({
          name: `Collider_${sourceId}_${mesh.name}`,
          minX: tempBox.min.x,
          maxX: tempBox.max.x,
          minZ: tempBox.min.z,
          maxZ: tempBox.max.z,
        });
      });
    }
  }

  if (collected.length > 0) {
    dynamicColliderSources.set(sourceId, collected);
    // Once interactive stations register their exact Box3s, remove duplicate salon_interior bay colliders
    if (sourceId.startsWith('station_') && dynamicColliderSources.has('salon_interior')) {
      const roomBoxes = dynamicColliderSources.get('salon_interior') ?? [];
      const filtered = roomBoxes.filter((b) => !skipStaticBayDuplicates.has(b.name));
      dynamicColliderSources.set('salon_interior', filtered);
    }
    isGridDirty = true;
    rebuildCollidersAndGrid();
  }
}

export function unregisterFurnitureColliders(sourceId: string): void {
  if (!dynamicColliderSources.delete(sourceId)) return;
  isGridDirty = true;
  rebuildCollidersAndGrid();
}

function computeStationWorld(stationId: StationId, local: [number, number, number]): [number, number, number] {
  const layout = STATION_LAYOUT[stationId];
  const vec = new THREE.Vector3(...local)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), layout.rotationY)
    .add(new THREE.Vector3(...layout.position));
  return [vec.x, 0, vec.z];
}

const STATIC_NODES: Record<NavNodeId, [number, number, number]> = {
  Waypoint_Outside: [-1.2, 0, 5.8],
  Waypoint_Entrance: [-1.2, 0, 4.6],
  // In front of the curved counter on the left wall (salon_interior Waypoint_Reception)
  Waypoint_Reception: [-2.42, 0, -0.75],
  // North end of the counter: the technician walks in here, then docks behind it (RECEPTION_SPOT)
  Approach_ReceptionStaff: [-3.55, 0, -1.66],
  Waypoint_LoungeHub: [-1.4, 0, 1.2],
  Waypoint_Hallway_Front: [0.1, 0, 1.2],
  Waypoint_Hallway_Back: [0.1, 0, -2.0],
  Waypoint_WashCorridor_Side: [1.0, 0, -2.65],
  Waypoint_WashCorridor_Rear: [1.0, 0, -4.15],
  Waypoint_Wait_1: WAITING_SPOTS[0].position,
  Waypoint_Wait_2: WAITING_SPOTS[1].position,
  Waypoint_Wait_3: WAITING_SPOTS[2].position,
  Waypoint_Wait_4: WAITING_SPOTS[3].position,
  Waypoint_Wait_5: WAITING_SPOTS[4].position,
  Waypoint_Wait_6: WAITING_SPOTS[5].position,
  Approach_NailCustomer: [1.7, 0, 1.19],
  Approach_NailTech: [3.45, 0, 2.05],
  Approach_WashCustomer: [1.18, 0, -2.15],
  Approach_WashTech: [2.0, 0, -4.18],
  Approach_SpaCustomer: [-1.32, 0, -2.15],
  Approach_SpaTech: [-3.12, 0, -3.33],
  Approach_PedicureCustomer: [2.95, 0, 2.45],
  Approach_PedicureTech: [2.3, 0, 3.2],
  Anchor_NailCustomer: computeStationWorld('nail', STATION_ANCHORS.nail.customer),
  Anchor_NailTech: computeStationWorld('nail', STATION_ANCHORS.nail.technician),
  Anchor_WashCustomer: computeStationWorld('hairWash', [0, 0, RECLINE_FIT.wash.BASE_Z]),
  Anchor_WashTech: computeStationWorld('hairWash', STATION_ANCHORS.hairWash.technician),
  Anchor_SpaCustomer: computeStationWorld('facial', [0, 0, RECLINE_FIT.spa.BASE_Z]),
  Anchor_SpaTech: computeStationWorld('facial', STATION_ANCHORS.facial.technician),
  Anchor_PedicureCustomer: computeStationWorld('pedicure', STATION_ANCHORS.pedicure.customer),
  Anchor_PedicureTech: computeStationWorld('pedicure', STATION_ANCHORS.pedicure.technician),
};

/** Nodes whose salon_interior.glb marker (when present) wins over the static fallback above. */
function isGlbAuthoredNode(nodeId: NavNodeId): boolean {
  return nodeId.startsWith('Waypoint_Wait_') || nodeId.startsWith('Approach_') || nodeId === 'Waypoint_Reception';
}

export function getNavNodePosition(nodeId: NavNodeId): THREE.Vector3 {
  const wp = getSalonMetrics().waypoints.get(nodeId);
  if (wp && isGlbAuthoredNode(nodeId)) {
    return new THREE.Vector3(wp.position.x, 0, wp.position.z);
  }
  const coords = STATIC_NODES[nodeId];
  return new THREE.Vector3(coords[0], coords[1], coords[2]);
}

/** Computes an Approach_* point cleanly outside colliders at `distanceM` in front of an anchor. */
export function computeApproachPoint(anchorPos: THREE.Vector3, facingY: number, distanceM = 0.4): THREE.Vector3 {
  const dirX = Math.sin(facingY);
  const dirZ = Math.cos(facingY);
  const approach = new THREE.Vector3(anchorPos.x + dirX * distanceM, 0, anchorPos.z + dirZ * distanceM);
  resolveCircleBoxCollisions(approach, CHARACTER_COLLISION_RADIUS_M);
  return approach;
}

/**
 * Exact 2D Circle-vs-Box3 Push-Out Resolver: slides a walking character (radius = 0.24m)
 * cleanly along the outer edge of every furniture Box3 so 0% clipping can ever occur.
 */
export function resolveCircleBoxCollisions(pos: THREE.Vector3, radius = CHARACTER_COLLISION_RADIUS_M): boolean {
  ensureGridReady();
  let collided = false;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const box of SALON_COLLIDERS) {
      const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= radius * radius) continue;
      collided = true;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        // Center landed inside AABB: push cleanly out along nearest face + radius
        const dLeft = pos.x - box.minX;
        const dRight = box.maxX - pos.x;
        const dBack = pos.z - box.minZ;
        const dFront = box.maxZ - pos.z;
        const minD = Math.min(dLeft, dRight, dBack, dFront);
        if (minD === dLeft) pos.x = box.minX - radius;
        else if (minD === dRight) pos.x = box.maxX + radius;
        else if (minD === dBack) pos.z = box.minZ - radius;
        else pos.z = box.maxZ + radius;
      }
    }
  }
  return collided;
}

/** Backwards-compatible alias delegating to the exact Circle-vs-Box3 push-out resolver. */
export function pushOutOfColliders(pos: THREE.Vector3, margin = CHARACTER_COLLISION_RADIUS_M): void {
  resolveCircleBoxCollisions(pos, margin);
}

// ---- Real 2D A* Pathfinding on Auto-Scanned Box3 Occupancy Grid -----------

function worldToCell(x: number, z: number): { col: number; row: number } {
  const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((x - GRID_MIN_X) / GRID_CELL_M)));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((z - GRID_MIN_Z) / GRID_CELL_M)));
  return { col, row };
}

function cellToWorld(col: number, row: number): THREE.Vector3 {
  return new THREE.Vector3(GRID_MIN_X + (col + 0.5) * GRID_CELL_M, 0, GRID_MIN_Z + (row + 0.5) * GRID_CELL_M);
}

function isWalkable(grid: Uint8Array, col: number, row: number): boolean {
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return false;
  return grid[row * GRID_COLS + col] === 0;
}

function findNearestWalkableCell(grid: Uint8Array, col: number, row: number): { col: number; row: number } {
  if (isWalkable(grid, col, row)) return { col, row };
  for (let r = 1; r <= 12; r += 1) {
    let best: { col: number; row: number } | null = null;
    let bestD2 = Infinity;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nc = col + dx;
        const nr = row + dy;
        if (!isWalkable(grid, nc, nr)) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { col: nc, row: nr };
        }
      }
    }
    if (best) return best;
  }
  return { col, row };
}

const NEIGHBORS_8: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function hasClearSegment(a: THREE.Vector3, b: THREE.Vector3, margin: number): boolean {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(2, Math.ceil(dist / 0.08));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = a.x + (b.x - a.x) * t;
    const pz = a.z + (b.z - a.z) * t;
    for (const box of SALON_COLLIDERS) {
      if (isPointInsideBox(px, pz, box, margin)) return false;
    }
  }
  return true;
}

/** A* over one occupancy grid, then line-of-sight string pulling; null when the goal is unreachable. */
function runGridAStar(startWorld: THREE.Vector3, goalWorld: THREE.Vector3, grid: Uint8Array, inflateM: number): THREE.Vector3[] | null {
  const startCell = worldToCell(startWorld.x, startWorld.z);
  const goalCell = worldToCell(goalWorld.x, goalWorld.z);
  const sCell = findNearestWalkableCell(grid, startCell.col, startCell.row);
  const gCell = findNearestWalkableCell(grid, goalCell.col, goalCell.row);
  const startIdx = sCell.row * GRID_COLS + sCell.col;
  const goalIdx = gCell.row * GRID_COLS + gCell.col;
  if (startIdx === goalIdx) return [startWorld.clone().setY(0), goalWorld.clone().setY(0)];

  const totalCells = GRID_COLS * GRID_ROWS;
  const gScore = new Float32Array(totalCells).fill(Infinity);
  const fScore = new Float32Array(totalCells).fill(Infinity);
  const cameFrom = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);
  const openSet = new Set<number>([startIdx]);

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gCell.col - sCell.col, gCell.row - sCell.row);

  let reached = false;
  while (openSet.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const idx of openSet) {
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        current = idx;
      }
    }
    if (current < 0) break;
    if (current === goalIdx) {
      reached = true;
      break;
    }
    openSet.delete(current);
    closed[current] = 1;

    const cCol = current % GRID_COLS;
    const cRow = (current - cCol) / GRID_COLS;

    for (const [dx, dy, stepCost] of NEIGHBORS_8) {
      const nCol = cCol + dx;
      const nRow = cRow + dy;
      if (!isWalkable(grid, nCol, nRow)) continue;
      // Prevent diagonal corner cutting around furniture edges
      if (dx !== 0 && dy !== 0 && (!isWalkable(grid, cCol + dx, cRow) || !isWalkable(grid, cCol, cRow + dy))) {
        continue;
      }
      const nIdx = nRow * GRID_COLS + nCol;
      if (closed[nIdx]) continue;
      const tentativeG = gScore[current] + stepCost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(gCell.col - nCol, gCell.row - nRow);
        openSet.add(nIdx);
      }
    }
  }

  if (!reached) return null;

  const rawPts: THREE.Vector3[] = [];
  let cursor = goalIdx;
  while (cursor >= 0) {
    const col = cursor % GRID_COLS;
    const row = (cursor - col) / GRID_COLS;
    rawPts.push(cellToWorld(col, row));
    if (cursor === startIdx) break;
    cursor = cameFrom[cursor];
  }
  rawPts.reverse();
  rawPts[0] = startWorld.clone().setY(0);
  rawPts[rawPts.length - 1] = goalWorld.clone().setY(0);

  // Line-of-sight string pulling: the grid's stair-steps become straight runs (no zig-zag heading changes)
  const pruned: THREE.Vector3[] = [rawPts[0]];
  let anchorIdx = 0;
  while (anchorIdx < rawPts.length - 1) {
    let furthest = anchorIdx + 1;
    for (let probe = rawPts.length - 1; probe > anchorIdx + 1; probe -= 1) {
      if (hasClearSegment(rawPts[anchorIdx], rawPts[probe], inflateM)) {
        furthest = probe;
        break;
      }
    }
    pruned.push(rawPts[furthest]);
    anchorIdx = furthest;
  }
  return pruned;
}

const DEFAULT_CORNER_RADIUS_M = 0.35;

/** Rounds corners gently along the collision-free A* polyline while guarding every point against Box3s. */
function buildRoundedCurvePath(controlPoints: THREE.Vector3[]): THREE.Vector3[] {
  if (controlPoints.length <= 2) return controlPoints;

  const filleted: THREE.Vector3[] = [controlPoints[0].clone()];
  for (let i = 1; i < controlPoints.length - 1; i += 1) {
    const prev = controlPoints[i - 1];
    const corner = controlPoints[i];
    const next = controlPoints[i + 1];
    const vIn = corner.clone().sub(prev);
    const vOut = next.clone().sub(corner);
    const lenIn = Math.hypot(vIn.x, vIn.z);
    const lenOut = Math.hypot(vOut.x, vOut.z);
    if (lenIn < 0.12 || lenOut < 0.12) {
      filleted.push(corner.clone());
      continue;
    }
    const trim = Math.min(DEFAULT_CORNER_RADIUS_M, lenIn * 0.38, lenOut * 0.38);
    const dirIn = new THREE.Vector3(vIn.x / lenIn, 0, vIn.z / lenIn);
    const dirOut = new THREE.Vector3(vOut.x / lenOut, 0, vOut.z / lenOut);
    const entry = corner.clone().addScaledVector(dirIn, -trim);
    const exit = corner.clone().addScaledVector(dirOut, trim);
    const mid = entry.clone().multiplyScalar(0.25).addScaledVector(corner, 0.5).addScaledVector(exit, 0.25);
    resolveCircleBoxCollisions(mid, CHARACTER_COLLISION_RADIUS_M);
    filleted.push(entry, mid, exit);
  }
  filleted.push(controlPoints[controlPoints.length - 1].clone());

  const curve = new THREE.CatmullRomCurve3(filleted, false, 'centripetal', 0.5);
  const sampleCount = Math.min(34, Math.max(6, Math.ceil(curve.getLength() * 3.5)));
  const sampled = curve.getPoints(sampleCount);
  // Guard the rounded samples with the body radius only: pushing them by the wider planning margin
  // bent the last metres next to furniture into a zig-zag
  for (let i = 1; i < sampled.length - 1; i += 1) {
    sampled[i].y = 0;
    resolveCircleBoxCollisions(sampled[i], CHARACTER_COLLISION_RADIUS_M);
  }
  sampled[sampled.length - 1].copy(controlPoints[controlPoints.length - 1]);
  return sampled;
}

/**
 * The wide-margin route is preferred, unless a narrow passage (tight grid) saves this much: closing
 * e.g. the gap between the reception counter and the spa bed sent the technician round the back room.
 */
const TIGHT_ROUTE_DETOUR_RATIO = 1.25;
const TIGHT_ROUTE_DETOUR_SLACK_M = 0.6;

function polylineLength(points: readonly THREE.Vector3[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return length;
}

/**
 * Smoothed route from `fromPos` to `goalPos` (first waypoint after the start): A* on the wide 0.34 m
 * grid, the tight grid when the wide route is blocked or a long detour, a straight line when both fail.
 */
export function planSalonPath(fromPos: THREE.Vector3, goalPos: THREE.Vector3): THREE.Vector3[] {
  ensureGridReady();
  const startPos = fromPos.clone().setY(0);
  const goal = goalPos.clone().setY(0);
  const wide = runGridAStar(startPos, goal, occupancyGrid, ASTAR_BODY_INFLATE_M);
  const tight = runGridAStar(startPos, goal, tightOccupancyGrid, ASTAR_TIGHT_INFLATE_M);
  let polyline = wide ?? tight ?? [startPos, goal];
  if (wide && tight) {
    const tightLength = polylineLength(tight);
    if (polylineLength(wide) > tightLength * TIGHT_ROUTE_DETOUR_RATIO + TIGHT_ROUTE_DETOUR_SLACK_M) polyline = tight;
  }
  return buildRoundedCurvePath(polyline).slice(1);
}

/** Route to a nav node (or to `overrideFinalPos`, e.g. a seat's approach point). */
export function findSalonPath(fromPos: THREE.Vector3, goalId: NavNodeId, overrideFinalPos?: THREE.Vector3): THREE.Vector3[] {
  return planSalonPath(fromPos, overrideFinalPos ?? getNavNodePosition(goalId));
}

const LOOK_AHEAD_DIST_M = 0.6;
/** Path bend (cosine between the next step and the look-ahead) at which the walk is fully slowed. */
const CURVE_FULL_SLOW_COS = 0.5;
const CURVE_NO_SLOW_COS = 0.95;

export interface LookAheadSample {
  lookAheadX: number;
  lookAheadZ: number;
  targetSpeed: number;
}

/** Reused result of sampleLookAheadAndSpeed (read it right away: the next call overwrites it). */
const lookAheadResult: LookAheadSample = { lookAheadX: 0, lookAheadZ: 0, targetSpeed: 0 };

/**
 * Unit direction to the point 0.6 m further along the path, and a walk speed that eases from
 * `straightSpeed` down to `curveSpeed` as the path bends (a hard switch made the stride stutter).
 * Allocation-free: returns a shared object.
 */
export function sampleLookAheadAndSpeed(
  pos: THREE.Vector3,
  waypoints: readonly THREE.Vector3[],
  straightSpeed: number,
  curveSpeed: number
): LookAheadSample {
  if (waypoints.length === 0) {
    lookAheadResult.lookAheadX = 0;
    lookAheadResult.lookAheadZ = 0;
    lookAheadResult.targetSpeed = straightSpeed;
    return lookAheadResult;
  }
  let accumDist = 0;
  let prevX = pos.x;
  let prevZ = pos.z;
  const last = waypoints[waypoints.length - 1];
  let lookX = last.x;
  let lookZ = last.z;
  for (let i = 0; i < waypoints.length; i += 1) {
    const segLen = Math.hypot(waypoints[i].x - prevX, waypoints[i].z - prevZ);
    if (accumDist + segLen >= LOOK_AHEAD_DIST_M && segLen > 0.001) {
      const t = (LOOK_AHEAD_DIST_M - accumDist) / segLen;
      lookX = prevX + (waypoints[i].x - prevX) * t;
      lookZ = prevZ + (waypoints[i].z - prevZ) * t;
      break;
    }
    accumDist += segLen;
    prevX = waypoints[i].x;
    prevZ = waypoints[i].z;
  }

  const nearDx = waypoints[0].x - pos.x;
  const nearDz = waypoints[0].z - pos.z;
  const nearLen = Math.hypot(nearDx, nearDz) || 1;
  const lookDx = lookX - pos.x;
  const lookDz = lookZ - pos.z;
  const lookLen = Math.hypot(lookDx, lookDz) || 1;
  const bendCos = (nearDx / nearLen) * (lookDx / lookLen) + (nearDz / nearLen) * (lookDz / lookLen);
  const straightness = THREE.MathUtils.clamp((bendCos - CURVE_FULL_SLOW_COS) / (CURVE_NO_SLOW_COS - CURVE_FULL_SLOW_COS), 0, 1);
  lookAheadResult.lookAheadX = lookDx / lookLen;
  lookAheadResult.lookAheadZ = lookDz / lookLen;
  lookAheadResult.targetSpeed = curveSpeed + (straightSpeed - curveSpeed) * straightness;
  return lookAheadResult;
}

export function getStationCustomerNode(stationId: StationId): NavNodeId {
  switch (stationId) {
    case 'nail':
      return 'Anchor_NailCustomer';
    case 'hairWash':
      return 'Anchor_WashCustomer';
    case 'facial':
      return 'Anchor_SpaCustomer';
    case 'pedicure':
      return 'Anchor_PedicureCustomer';
  }
}

export function getStationCustomerApproachNode(stationId: StationId): NavNodeId {
  switch (stationId) {
    case 'nail':
      return 'Approach_NailCustomer';
    case 'hairWash':
      return 'Approach_WashCustomer';
    case 'facial':
      return 'Approach_SpaCustomer';
    case 'pedicure':
      return 'Approach_PedicureCustomer';
  }
}

export function getStationTechNode(stationId: StationId): NavNodeId {
  switch (stationId) {
    case 'nail':
      return 'Anchor_NailTech';
    case 'hairWash':
      return 'Anchor_WashTech';
    case 'facial':
      return 'Anchor_SpaTech';
    case 'pedicure':
      return 'Anchor_PedicureTech';
  }
}

export function getStationTechApproachNode(stationId: StationId): NavNodeId {
  switch (stationId) {
    case 'nail':
      return 'Approach_NailTech';
    case 'hairWash':
      return 'Approach_WashTech';
    case 'facial':
      return 'Approach_SpaTech';
    case 'pedicure':
      return 'Approach_PedicureTech';
  }
}

// ---- Separation steering & glass doorway sensor --------------------------

/** Agents closer than this (centre to centre) push apart. */
const SEPARATION_RADIUS_M = 0.46;
const SEPARATION_PUSH_SPEED = 0.85;
/**
 * Someone ahead within the separation radius also makes the walker sidestep to its own right, up to
 * ~0.18 m over ~0.35 s: two guests meeting head-on both keep right and pass each other like on a
 * pavement, instead of pushing straight back into each other.
 */
const RIGHT_HAND_BIAS_M = 0.18;
const RIGHT_HAND_BIAS_TIME_S = 0.35;
/** Only agents in front of the walker (cos of the angle to its heading) trigger the sidestep. */
const AHEAD_MIN_COS = 0.2;
const WALK_BOUNDS = { MIN_X: -3.55, MAX_X: 3.55, MIN_Z: -4.45, MAX_Z: 6.2 } as const;
const DOORWAY_Z_RANGE = { MIN: 4.2, MAX: 5.3 } as const;

interface NavAgent {
  x: number;
  z: number;
  /** Last frame's step, for the QA back-and-forth counter. */
  stepX: number;
  stepZ: number;
}

const activeAgents = new Map<string, NavAgent>();
/** A frame step shorter than this is standing still (seated, docked, idle sway). */
const QA_WALK_STEP_MIN_M = 0.003;
/** A step pointing more than ~107° away from the previous one counts as a reversal. */
const QA_REVERSAL_COS = -0.3;

/** Distance from (x, z) to the closest other agent (Infinity when alone). */
export function nearestAgentGap(agentId: string, x: number, z: number): number {
  let best = Infinity;
  for (const [otherId, other] of activeAgents) {
    if (otherId === agentId) continue;
    const gap = Math.hypot(x - other.x, z - other.z);
    if (gap < best) best = gap;
  }
  return best;
}

/** Publishes an agent's position (no allocation after its first frame) and feeds the QA walk metrics. */
export function updateNavAgentPosition(agentId: string, pos: THREE.Vector3): void {
  let agent = activeAgents.get(agentId);
  if (!agent) {
    agent = { x: pos.x, z: pos.z, stepX: 0, stepZ: 0 };
    activeAgents.set(agentId, agent);
    return;
  }
  const stepX = pos.x - agent.x;
  const stepZ = pos.z - agent.z;
  const stepLen = Math.hypot(stepX, stepZ);
  if (stepLen > QA_WALK_STEP_MIN_M) {
    const prevLen = Math.hypot(agent.stepX, agent.stepZ);
    const isReversed = prevLen > QA_WALK_STEP_MIN_M && stepX * agent.stepX + stepZ * agent.stepZ < QA_REVERSAL_COS * stepLen * prevLen;
    qaTelemetry.recordWalkFrame(isReversed, nearestAgentGap(agentId, pos.x, pos.z));
  }
  agent.stepX = stepX;
  agent.stepZ = stepZ;
  agent.x = pos.x;
  agent.z = pos.z;
}

export function removeNavAgent(agentId: string): void {
  activeAgents.delete(agentId);
}

/**
 * Agent-to-agent separation (soft push apart under 0.46 m, plus a right-hand sidestep for whoever is
 * ahead of the walker), then the exact Circle-vs-Box3 push-out, clamped inside the room walk bounds.
 * `headingX/Z` is the walker's unit direction (0, 0 = no sidestep).
 */
export function applySeparationSteering(
  agentId: string,
  pos: THREE.Vector3,
  delta: number,
  respectColliders = true,
  headingX = 0,
  headingZ = 0
): void {
  let pushX = 0;
  let pushZ = 0;
  let sidestep = 0;

  for (const [otherId, other] of activeAgents) {
    if (otherId === agentId) continue;
    const dx = pos.x - other.x;
    const dz = pos.z - other.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= SEPARATION_RADIUS_M) continue;
    const strength = (SEPARATION_RADIUS_M - dist) / SEPARATION_RADIUS_M;
    if (dist > 0.001) {
      pushX += (dx / dist) * strength;
      pushZ += (dz / dist) * strength;
    }
    // The other agent is ahead when the vector to it points along the heading
    const aheadCos = dist > 0.001 ? (-dx * headingX - dz * headingZ) / dist : 1;
    if (aheadCos > AHEAD_MIN_COS) sidestep = Math.max(sidestep, strength);
  }

  if (pushX !== 0 || pushZ !== 0) {
    pos.x += pushX * SEPARATION_PUSH_SPEED * delta;
    pos.z += pushZ * SEPARATION_PUSH_SPEED * delta;
  }
  if (sidestep > 0 && (headingX !== 0 || headingZ !== 0)) {
    // Right of a walker facing (hx, hz) on the floor is (-hz, hx)
    const lateral = (sidestep * RIGHT_HAND_BIAS_M * delta) / RIGHT_HAND_BIAS_TIME_S;
    pos.x += -headingZ * lateral;
    pos.z += headingX * lateral;
  }
  if (respectColliders) {
    resolveCircleBoxCollisions(pos, CHARACTER_COLLISION_RADIUS_M);
  }
  pos.x = Math.max(WALK_BOUNDS.MIN_X, Math.min(WALK_BOUNDS.MAX_X, pos.x));
  pos.z = Math.max(WALK_BOUNDS.MIN_Z, Math.min(WALK_BOUNDS.MAX_Z, pos.z));
}

/** True whenever any guest or technician passes through the storefront glass doorway (Z in [4.2, 5.3]). */
export function isAnyAgentInDoorway(): boolean {
  for (const pos of activeAgents.values()) {
    if (pos.z >= DOORWAY_Z_RANGE.MIN && pos.z <= DOORWAY_Z_RANGE.MAX) {
      return true;
    }
  }
  return false;
}
