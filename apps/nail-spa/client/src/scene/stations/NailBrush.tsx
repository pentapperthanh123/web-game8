import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ServiceStepId } from '@shared/core/types';
import { handToolState } from '../characters/handTools';
import { approach, type StationFrameState } from './stationFrame';

const BRUSH_STEPS = new Set<ServiceStepId>(['nailPaint', 'nailCharm']);
const HOVER_HEIGHT = 0.05;
const STROKE_SPEED = 14;
const STROKE_LENGTH = 0.008;
const MOVE_SPEED = 9;
/** Resting by the polish bottles in the back corner of the table. */
const PARK_POSITION = new THREE.Vector3(-0.08, 0.56, -0.2);

interface NailBrushProps {
  nails: THREE.Mesh[];
  /** Shared with the parent station, which refreshes it every frame (one-frame lag is fine). */
  frameState: StationFrameState;
}

/** Small polish brush that hops from nail to nail while painting (hidden while the technician holds hers). */
export const NailBrush: React.FC<NailBrushProps> = ({ nails, frameState }) => {
  const groupRef = useRef<THREE.Group>(null);
  const tipMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  const cache = useMemo(() => ({ target: new THREE.Vector3(), visible: 0, tintKey: '' }), []);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group || nails.length === 0 || !group.parent) return;
    const isBrushing = frameState.isActive && BRUSH_STEPS.has(frameState.step.stepId) && !handToolState.isHeldByTechnician;
    cache.visible = approach(cache.visible, isBrushing ? 1 : 0, MOVE_SPEED, delta);
    group.visible = cache.visible > 0.02;
    if (!group.visible) return;

    const nailIndex = Math.min(nails.length - 1, Math.floor(frameState.step.stepProgress * nails.length));
    const target = cache.target;
    if (isBrushing) {
      nails[nailIndex].getWorldPosition(target);
      group.parent.worldToLocal(target);
      target.y += HOVER_HEIGHT;
      target.z += Math.sin(state.clock.elapsedTime * STROKE_SPEED) * STROKE_LENGTH;
    } else {
      target.copy(PARK_POSITION);
    }
    group.position.lerp(target, 1 - Math.exp(-MOVE_SPEED * delta));
    const service = frameState.service;
    if (!tipMaterialRef.current || !service || frameState.step.stepId !== 'nailPaint') return;
    const tintColor = service.colors[nailIndex] ?? service.colors[0];
    // Only re-tint when the brush moves to a nail with a different colour (no per-frame parsing)
    if (cache.tintKey === tintColor) return;
    cache.tintKey = tintColor;
    tipMaterialRef.current.color.set(tintColor);
  });

  return (
    <group ref={groupRef} rotation={[0.5, 0, 0.3]} visible={false}>
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.005, 0.006, 0.07, 8]} />
        <meshStandardMaterial color="#3B2B33" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.004, 0]}>
        <coneGeometry args={[0.006, 0.016, 8]} />
        <meshStandardMaterial ref={tipMaterialRef} color="#F7A1C4" roughness={0.2} />
      </mesh>
    </group>
  );
};
