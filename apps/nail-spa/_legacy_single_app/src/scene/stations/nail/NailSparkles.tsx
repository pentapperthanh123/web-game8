import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VFX_LIMITS } from '../../../constants/scene';

export type SparkleKind = 'dust' | 'sparkle';

interface SparkleStyle {
  color: string;
  size: number;
  spread: number;
  /** Vertical travel over one life (negative = falls). */
  rise: number;
  lifeSpeed: number;
  emissive: number;
}

const STYLES: Record<SparkleKind, SparkleStyle> = {
  // Fine filing dust drifting down from the nail
  dust: { color: '#FFF4EE', size: 0.0035, spread: 0.018, rise: -0.05, lifeSpeed: 1.6, emissive: 0 },
  // Twinkles around the hand for charms and the final showcase
  sparkle: { color: '#FFF1B8', size: 0.007, spread: 0.07, rise: 0.06, lifeSpeed: 0.9, emissive: 1.4 },
};

interface NailSparklesProps {
  kind: SparkleKind;
  /** Station-local emitter, updated in place by the station. */
  emitter: THREE.Vector3;
  /** 0..1 written by the station each frame. */
  amountRef: React.MutableRefObject<number>;
}

/** Instanced dust / sparkle burst around a point (no allocations per frame). */
export const NailSparkles: React.FC<NailSparklesProps> = ({ kind, emitter, amountRef }) => {
  const style = STYLES[kind];
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => {
    const data = new Float32Array(VFX_LIMITS.NAIL_SPARKLES * 4);
    for (let index = 0; index < VFX_LIMITS.NAIL_SPARKLES; index += 1) {
      data[index * 4] = Math.random() * 2 - 1;
      data[index * 4 + 1] = Math.random() * 2 - 1;
      data[index * 4 + 2] = Math.random() * 2 - 1;
      data[index * 4 + 3] = Math.random();
    }
    return data;
  }, []);
  const cache = useMemo(
    () => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), euler: new THREE.Euler(), scale: new THREE.Vector3() }),
    []
  );

  useFrame((state) => {
    const mesh = meshRef.current;
    const amount = amountRef.current;
    if (!mesh) return;
    mesh.visible = amount > 0.02;
    if (!mesh.visible) return;
    const elapsed = state.clock.elapsedTime;
    const { matrix, position, quaternion, euler, scale } = cache;
    for (let index = 0; index < VFX_LIMITS.NAIL_SPARKLES; index += 1) {
      const base = index * 4;
      const life = (elapsed * style.lifeSpeed + seeds[base + 3]) % 1;
      const twinkle = Math.sin(life * Math.PI);
      position.set(
        emitter.x + seeds[base] * style.spread,
        emitter.y + Math.abs(seeds[base + 1]) * style.spread * 0.4 + life * style.rise,
        emitter.z + seeds[base + 2] * style.spread
      );
      euler.set(elapsed * 2 + index, elapsed * 3 + index, 0);
      quaternion.setFromEuler(euler);
      scale.setScalar(Math.max(0.0001, style.size * twinkle * amount));
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, VFX_LIMITS.NAIL_SPARKLES]} frustumCulled={false} visible={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color={style.color} emissive={style.color} emissiveIntensity={style.emissive} roughness={0.3} />
    </instancedMesh>
  );
};
