import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VFX_LIMITS } from '@shared/constants/scene';

type ParticleShape = 'snow' | 'petal';

interface FallingParticlesProps {
  color: string;
  shape: ParticleShape;
}

const AREA = { X: 2.4, Z_MIN: -2.2, Z_MAX: 1.4, TOP: 3.3 } as const;
const FALL_SPEED: Record<ParticleShape, number> = { snow: 0.35, petal: 0.28 };
const PARTICLE_COUNT: Record<ParticleShape, number> = { snow: VFX_LIMITS.SNOW_FLAKES, petal: VFX_LIMITS.PETALS };
const SIZE: Record<ParticleShape, [number, number, number]> = {
  snow: [0.022, 0.022, 0.022],
  petal: [0.03, 0.006, 0.02],
};

/** Gentle snow (Noel) or peach petals (Tết) over the whole room — one InstancedMesh. */
export const FallingParticles: React.FC<FallingParticlesProps> = ({ color, shape }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = PARTICLE_COUNT[shape];
  const seeds = useMemo(() => {
    const data = new Float32Array(count * 4);
    for (let index = 0; index < count; index += 1) {
      data[index * 4] = (Math.random() * 2 - 1) * AREA.X;
      data[index * 4 + 1] = Math.random() * AREA.TOP;
      data[index * 4 + 2] = AREA.Z_MIN + Math.random() * (AREA.Z_MAX - AREA.Z_MIN);
      data[index * 4 + 3] = Math.random() * Math.PI * 2;
    }
    return data;
  }, [count]);
  const cache = useMemo(
    () => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), euler: new THREE.Euler(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3(...SIZE[shape]) }),
    [shape]
  );

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const elapsed = state.clock.elapsedTime;
    const fallStep = FALL_SPEED[shape] * Math.min(delta, 0.1);
    const { matrix, position, euler, quaternion, scale } = cache;
    for (let index = 0; index < count; index += 1) {
      const base = index * 4;
      let y = seeds[base + 1] - fallStep;
      if (y < 0) y += AREA.TOP;
      seeds[base + 1] = y;
      const phase = seeds[base + 3];
      position.set(seeds[base] + Math.sin(elapsed * 0.8 + phase) * 0.12, y, seeds[base + 2]);
      euler.set(phase + elapsed, phase, elapsed * 0.7 + phase);
      quaternion.setFromEuler(euler);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 4]} />
      <meshStandardMaterial color={color} roughness={0.6} emissive={color} emissiveIntensity={0.15} />
    </instancedMesh>
  );
};
