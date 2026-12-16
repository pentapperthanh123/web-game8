import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VFX_LIMITS } from '@shared/constants/scene';

const PUFF_LIFE_SPEED = 0.45;
const PUFF_MAX_SIZE = 0.07;
const DRIFT_WOBBLE = 0.025;
const ARC_HEIGHT = 0.08;

interface SteamPuffsProps {
  /** Station-local start and end of the drift (read every frame, so they may be updated in place). */
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** 0..1 amount, written by the station each frame. */
  amountRef: React.RefObject<{ steam: number }>;
  size?: number;
}

/** Soft steam puffs drifting from `from` to `to` (InstancedMesh, no allocations per frame). */
export const SteamPuffs: React.FC<SteamPuffsProps> = ({ from, to, amountRef, size = PUFF_MAX_SIZE }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const phases = useMemo(() => Float32Array.from({ length: VFX_LIMITS.STEAM_PUFFS }, (_, index) => index / VFX_LIMITS.STEAM_PUFFS), []);
  const cache = useMemo(() => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() }), []);

  useFrame((state) => {
    const mesh = meshRef.current;
    const amount = amountRef.current?.steam ?? 0;
    if (!mesh) return;
    mesh.visible = amount > 0.02;
    if (!mesh.visible) return;
    const elapsed = state.clock.elapsedTime;
    const { matrix, position, quaternion, scale } = cache;
    for (let index = 0; index < VFX_LIMITS.STEAM_PUFFS; index += 1) {
      const life = (elapsed * PUFF_LIFE_SPEED + phases[index]) % 1;
      position.lerpVectors(from, to, life);
      position.y += Math.sin(life * Math.PI) * ARC_HEIGHT;
      position.x += Math.sin(elapsed * 1.7 + index * 2.1) * DRIFT_WOBBLE;
      position.z += Math.sin(elapsed * 2 + index) * DRIFT_WOBBLE;
      scale.setScalar(Math.max(0.0001, Math.sin(life * Math.PI) * size * amount));
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, VFX_LIMITS.STEAM_PUFFS]} frustumCulled={false} visible={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial color="#FFFFFF" transparent opacity={0.28} depthWrite={false} roughness={1} />
    </instancedMesh>
  );
};
