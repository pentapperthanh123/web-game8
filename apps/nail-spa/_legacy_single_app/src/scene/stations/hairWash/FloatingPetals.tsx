import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VFX_LIMITS } from '../../../constants/scene';

const PETAL_SIZE = 0.022;
const BOB_HEIGHT = 0.004;

interface FloatingPetalsProps {
  /** Water surface centre (station-local), its radius and front-to-back squash. */
  center: THREE.Vector3;
  radius: number;
  scaleZ: number;
  /** 0..1 written by the station each frame. */
  amountRef: React.RefObject<{ petals: number }>;
  materialRef: React.RefObject<THREE.MeshStandardMaterial | null>;
}

/** Herb petals / leaves slowly circling on the basin water (InstancedMesh, tinted by the station). */
export const FloatingPetals: React.FC<FloatingPetalsProps> = ({ center, radius, scaleZ, amountRef, materialRef }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  // Per petal: orbit radius (0..1), start angle, angular speed, spin
  const seeds = useMemo(() => {
    const data = new Float32Array(VFX_LIMITS.FLOATING_PETALS * 4);
    for (let index = 0; index < VFX_LIMITS.FLOATING_PETALS; index += 1) {
      data[index * 4] = 0.25 + Math.random() * 0.65;
      data[index * 4 + 1] = Math.random() * Math.PI * 2;
      data[index * 4 + 2] = (0.08 + Math.random() * 0.12) * (index % 2 === 0 ? 1 : -1);
      data[index * 4 + 3] = Math.random() * Math.PI * 2;
    }
    return data;
  }, []);
  const cache = useMemo(
    () => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), euler: new THREE.Euler(), scale: new THREE.Vector3() }),
    []
  );

  useFrame((state) => {
    const mesh = meshRef.current;
    const amount = amountRef.current?.petals ?? 0;
    if (!mesh) return;
    mesh.visible = amount > 0.02;
    if (!mesh.visible) return;
    const elapsed = state.clock.elapsedTime;
    const { matrix, position, quaternion, euler, scale } = cache;
    for (let index = 0; index < VFX_LIMITS.FLOATING_PETALS; index += 1) {
      const base = index * 4;
      const angle = seeds[base + 1] + elapsed * seeds[base + 2];
      const orbit = seeds[base] * radius;
      position.set(center.x + Math.cos(angle) * orbit, center.y + Math.sin(elapsed * 1.3 + index) * BOB_HEIGHT, center.z + Math.sin(angle) * orbit * scaleZ);
      euler.set(0, seeds[base + 3] + elapsed * seeds[base + 2] * 2, 0);
      quaternion.setFromEuler(euler);
      scale.set(PETAL_SIZE * amount, PETAL_SIZE * 0.18 * amount, PETAL_SIZE * 0.62 * amount);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, VFX_LIMITS.FLOATING_PETALS]} frustumCulled={false} visible={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial ref={materialRef} color="#F7A8C4" roughness={0.5} />
    </instancedMesh>
  );
};
