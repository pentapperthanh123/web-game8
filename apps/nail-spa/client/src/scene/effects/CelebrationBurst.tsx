import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CELEBRATION_DURATION_S, VFX_LIMITS } from '@shared/constants/scene';
import { getService } from '@shared/core/serviceProgress';
import { useSpaStore } from '../../store/spaStore';
import { STATION_WORLD_POSES } from '../stationPoses';

const PETAL_COLORS = ['#F7A8C4', '#FFE08A', '#BDE6D8', '#D7C2F5'];
const GRAVITY = 1.6;
const LAUNCH_SPEED = 1.5;
const PETAL_SIZE: [number, number, number] = [0.035, 0.006, 0.024];

/** Petal burst over the station that just finished a customer (driven by `celebrationSeq`). */
export const CelebrationBurst: React.FC = () => {
  const celebrationSeq = useSpaStore((state) => state.snapshot.celebrationSeq);
  const lastServiceId = useSpaStore((state) => state.snapshot.completed[0]?.serviceId ?? null);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const startedAt = useRef<number | null>(null);
  const origin = useMemo(() => new THREE.Vector3(), []);
  const velocities = useMemo(() => {
    const data = new Float32Array(VFX_LIMITS.PETALS * 3);
    for (let index = 0; index < VFX_LIMITS.PETALS; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.4 + Math.random() * 0.6;
      data[index * 3] = Math.cos(angle) * spread * LAUNCH_SPEED * 0.6;
      data[index * 3 + 1] = (0.8 + Math.random() * 0.6) * LAUNCH_SPEED;
      data[index * 3 + 2] = Math.sin(angle) * spread * LAUNCH_SPEED * 0.6;
    }
    return data;
  }, []);
  const cache = useMemo(
    () => ({ matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), euler: new THREE.Euler(), scale: new THREE.Vector3(...PETAL_SIZE) }),
    []
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const color = new THREE.Color();
    for (let index = 0; index < VFX_LIMITS.PETALS; index += 1) {
      mesh.setColorAt(index, color.set(PETAL_COLORS[index % PETAL_COLORS.length]));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  // A remounted preview must not replay the last burst
  const seenSeqRef = useRef(celebrationSeq);
  useEffect(() => {
    if (celebrationSeq === seenSeqRef.current || !lastServiceId) return;
    seenSeqRef.current = celebrationSeq;
    origin.copy(STATION_WORLD_POSES[getService(lastServiceId).station].cameraTarget);
    startedAt.current = null;
    if (meshRef.current) meshRef.current.visible = true;
  }, [celebrationSeq, lastServiceId, origin]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh?.visible) return;
    const now = state.clock.elapsedTime;
    if (startedAt.current === null) startedAt.current = now;
    const age = now - startedAt.current;
    if (age > CELEBRATION_DURATION_S) {
      mesh.visible = false;
      return;
    }
    const { matrix, position, quaternion, euler, scale } = cache;
    for (let index = 0; index < VFX_LIMITS.PETALS; index += 1) {
      const base = index * 3;
      position.set(
        origin.x + velocities[base] * age,
        origin.y + velocities[base + 1] * age - 0.5 * GRAVITY * age * age,
        origin.z + velocities[base + 2] * age
      );
      euler.set(age * 4 + index, age * 3, index);
      quaternion.setFromEuler(euler);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, VFX_LIMITS.PETALS]} visible={false} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 4]} />
      <meshStandardMaterial roughness={0.5} />
    </instancedMesh>
  );
};
