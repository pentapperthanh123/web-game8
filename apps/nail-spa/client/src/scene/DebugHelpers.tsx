import React from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { OVERVIEW_CAMERA } from '@shared/constants/scene';
import { debugStats } from './debugStats';

/** Debug 3D / Camera: free orbit camera, floor grid, axes and renderer counters. */
export const DebugHelpers: React.FC = () => {
  useFrame((state) => {
    debugStats.drawCalls = state.gl.info.render.calls;
    debugStats.triangles = state.gl.info.render.triangles;
  });

  return (
    <>
      <OrbitControls makeDefault target={OVERVIEW_CAMERA.target} enableDamping={false} />
      <gridHelper args={[8, 16, '#C86B8E', '#E9C3D2']} position={[0, 0.004, 0]} />
      <axesHelper args={[1]} position={[0, 0.01, 0]} />
    </>
  );
};
