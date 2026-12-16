import * as THREE from 'three';

/**
 * Small helpers for the procedural "stylized pastel chibi" fallback models.
 * Low segment counts keep every model far below the 10k-triangle budget.
 */

export const SEGMENTS = {
  ROUND: 16,
  ROUND_LOW: 10,
  CAPSULE_CAP: 4,
  CAPSULE_RADIAL: 10,
} as const;

export interface Placement {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number] | number;
}

export function place<T extends THREE.Object3D>(object: T, placement: Placement = {}): T {
  if (placement.position) object.position.set(...placement.position);
  if (placement.rotation) object.rotation.set(...placement.rotation);
  if (typeof placement.scale === 'number') object.scale.setScalar(placement.scale);
  if (Array.isArray(placement.scale)) object.scale.set(...placement.scale);
  return object;
}

export function createMesh(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  placement?: Placement
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return place(mesh, placement);
}

export function createGroup(name: string, placement?: Placement): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  return place(group, placement);
}

export function createMarker(name: string, position: [number, number, number]): THREE.Object3D {
  const marker = new THREE.Object3D();
  marker.name = name;
  marker.position.set(...position);
  return marker;
}

export function toonMaterial(color: string, roughness = 0.65, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.FrontSide });
}

export function glossyMaterial(color: string, roughness = 0.08, clearcoat = 1): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.05, metalness: 0 });
}

export function velvetMaterial(color: string, sheenColor: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.95, sheen: 1, sheenColor, sheenRoughness: 0.4 });
}

export function metalMaterial(color: string, roughness = 0.25): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.9 });
}

export function emissiveMaterial(color: string, intensity: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
}

export function capsule(radius: number, length: number): THREE.CapsuleGeometry {
  return new THREE.CapsuleGeometry(radius, length, SEGMENTS.CAPSULE_CAP, SEGMENTS.CAPSULE_RADIAL);
}

export function sphere(radius: number, segments: number = SEGMENTS.ROUND): THREE.SphereGeometry {
  return new THREE.SphereGeometry(radius, segments, Math.max(6, Math.round(segments * 0.75)));
}

export function cylinder(radiusTop: number, radiusBottom: number, height: number, segments: number = SEGMENTS.ROUND): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
}

/** Rounded box via a bevelled extruded rounded rectangle (soft "toy" furniture look). */
export function roundedBox(width: number, height: number, depth: number, radius: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfW = width / 2 - radius;
  const halfD = depth / 2 - radius;
  shape.moveTo(-halfW, -halfD - radius);
  shape.lineTo(halfW, -halfD - radius);
  shape.quadraticCurveTo(halfW + radius, -halfD - radius, halfW + radius, -halfD);
  shape.lineTo(halfW + radius, halfD);
  shape.quadraticCurveTo(halfW + radius, halfD + radius, halfW, halfD + radius);
  shape.lineTo(-halfW, halfD + radius);
  shape.quadraticCurveTo(-halfW - radius, halfD + radius, -halfW - radius, halfD);
  shape.lineTo(-halfW - radius, -halfD);
  shape.quadraticCurveTo(-halfW - radius, -halfD - radius, -halfW, -halfD - radius);
  const bevel = Math.min(radius, height / 2) * 0.6;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, height - bevel * 2),
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // Extrusion runs along +Z: lay it flat and centre it on the origin
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box) geometry.translate(0, -(box.min.y + box.max.y) / 2, 0);
  return geometry;
}

/** Bowl / vase profile turned around Y. */
export function latheBowl(radius: number, depth: number, lipThickness = 0.02): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  const steps = 8;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    points.push(new THREE.Vector2(Math.sin((t * Math.PI) / 2) * radius, -Math.cos((t * Math.PI) / 2) * depth));
  }
  points.push(new THREE.Vector2(radius + lipThickness, 0.005));
  points.push(new THREE.Vector2(radius + lipThickness, -depth * 0.4));
  points.push(new THREE.Vector2(radius * 0.4, -depth - lipThickness));
  return new THREE.LatheGeometry(points, SEGMENTS.ROUND + 4);
}

export function countTriangles(root: THREE.Object3D): number {
  let triangles = 0;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const vertexCount = geometry.index ? geometry.index.count : geometry.attributes.position.count;
    triangles += vertexCount / 3;
  });
  return Math.round(triangles);
}
