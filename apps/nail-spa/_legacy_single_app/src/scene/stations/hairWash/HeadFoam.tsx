import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VFX_LIMITS } from '../../../constants/scene';
import { GUEST_HEAD_RADIUS } from '../../models/guestFigure';

/**
 * The GLB customer's towel turban is larger than the procedural guest's head and rises above it,
 * so her foam sits on the upper crown side of a wider cloud centred on the live head centre.
 */
export const CUSTOMER_FOAM = { RADIUS: 0.15, CENTER_OFFSET: [0, 0.03, -0.02] as const, Y_SIGN: 1 } as const;
export const FALLBACK_FOAM = { RADIUS: GUEST_HEAD_RADIUS * 1.02, CENTER_OFFSET: [0, 0, 0] as const, Y_SIGN: -1 } as const;
export type FoamShape = typeof CUSTOMER_FOAM | typeof FALLBACK_FOAM;
const BUBBLE_SIZE = 0.024;
const LIFE_SPEED = 0.55;
const FOAM_COLOR_WHITE = '#FFFFFF';
const FOAM_ROUGHNESS = 0.45;

/** Bubble offsets on one half of the head (towards -Z), generated once per head shape. */
function createFoamOffsets(count: number, shape: FoamShape): Float32Array {
  const radius = shape.RADIUS;
  const [centerX, centerY, centerZ] = shape.CENTER_OFFSET;
  const offsets = new Float32Array(count * 4);
  for (let index = 0; index < count; index += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.55;
    offsets[index * 4] = centerX + Math.sin(phi) * Math.cos(theta) * radius;
    offsets[index * 4 + 1] = centerY + shape.Y_SIGN * Math.abs(Math.sin(phi) * Math.sin(theta)) * radius * 0.6;
    offsets[index * 4 + 2] = centerZ - Math.cos(phi) * radius;
    offsets[index * 4 + 3] = Math.random();
  }
  return offsets;
}

interface HeadFoamProps {
  head: THREE.Vector3;
  shape: FoamShape;
  /** 0..1 coverage written by the station each frame. */
  amountRef: React.RefObject<{ foam: number }>;
  materialRef: React.RefObject<THREE.MeshStandardMaterial | null>;
}

/** Shampoo / herbal foam blooming and popping on the guest's hair (InstancedMesh). */
export const HeadFoam: React.FC<HeadFoamProps> = ({ head, shape, amountRef, materialRef }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const offsets = useMemo(() => createFoamOffsets(VFX_LIMITS.FOAM_BUBBLES, shape), [shape]);
  const cache = useMemo(() => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() }), []);

  useFrame((state) => {
    const foam = meshRef.current;
    const amount = amountRef.current?.foam ?? 0;
    if (!foam) return;
    foam.visible = amount > 0.02;
    if (!foam.visible) return;
    const elapsed = state.clock.elapsedTime;
    const { matrix, position, quaternion, scale } = cache;
    const visibleCount = Math.ceil(amount * VFX_LIMITS.FOAM_BUBBLES);
    for (let index = 0; index < VFX_LIMITS.FOAM_BUBBLES; index += 1) {
      const base = index * 4;
      // Each bubble blooms then pops on its own cycle ("nở / tan")
      const life = (elapsed * LIFE_SPEED + offsets[base + 3]) % 1;
      const bloom = index < visibleCount ? Math.sin(life * Math.PI) : 0;
      const size = BUBBLE_SIZE * (0.5 + bloom * 0.9) * amount;
      position.set(head.x + offsets[base], head.y + offsets[base + 1] + life * 0.015, head.z + offsets[base + 2]);
      scale.setScalar(Math.max(0.0001, size));
      matrix.compose(position, quaternion, scale);
      foam.setMatrixAt(index, matrix);
    }
    foam.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, VFX_LIMITS.FOAM_BUBBLES]} visible={false} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshStandardMaterial ref={materialRef} color={FOAM_COLOR_WHITE} roughness={FOAM_ROUGHNESS} transparent opacity={0.94} />
    </instancedMesh>
  );
};
