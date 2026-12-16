import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VFX_LIMITS } from '../../../constants/scene';
import { createWaterTexture } from '../waterTexture';

const SCROLL_SPEED = 2.4;
const STREAM_RADIUS = 0.006;

interface HaloWaterProps {
  /** Ring centre (station-local), ring radius and how far the curtain falls. */
  center: THREE.Vector3;
  radius: number;
  fallLength: number;
  /** 0..1 written by the station each frame. */
  amountRef: React.RefObject<{ halo: number }>;
}

/**
 * Water curtain falling from the rose-gold halo ring: thin instanced streams around the ring
 * that grow down from it as the amount rises (one draw call, no allocations per frame).
 */
export const HaloWater: React.FC<HaloWaterProps> = ({ center, radius, fallLength, amountRef }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const texture = useMemo(() => createWaterTexture(), []);
  const cache = useMemo(() => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() }), []);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame((state) => {
    const mesh = meshRef.current;
    const amount = amountRef.current?.halo ?? 0;
    if (!mesh) return;
    mesh.visible = amount > 0.02;
    if (!mesh.visible) return;
    const elapsed = state.clock.elapsedTime;
    texture.offset.y = -elapsed * SCROLL_SPEED;
    const { matrix, position, quaternion, scale } = cache;
    const length = fallLength * amount;
    for (let index = 0; index < VFX_LIMITS.HALO_STREAMS; index += 1) {
      const angle = (index / VFX_LIMITS.HALO_STREAMS) * Math.PI * 2;
      // Streams flicker slightly in thickness so the curtain does not look rigid
      const wobble = 1 + Math.sin(elapsed * 9 + index * 1.7) * 0.25;
      position.set(center.x + Math.cos(angle) * radius, center.y - length / 2, center.z + Math.sin(angle) * radius);
      scale.set(wobble, Math.max(0.0001, length), wobble);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, VFX_LIMITS.HALO_STREAMS]} frustumCulled={false} visible={false}>
      <cylinderGeometry args={[STREAM_RADIUS, STREAM_RADIUS * 1.6, 1, 6, 1, true]} />
      <meshStandardMaterial map={texture} color="#CDEFFF" transparent opacity={0.7} depthWrite={false} roughness={0.1} />
    </instancedMesh>
  );
};
