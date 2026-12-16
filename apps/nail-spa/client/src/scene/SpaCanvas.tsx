import React, { useCallback, useState } from 'react';
import { Canvas, type RootState } from '@react-three/fiber';
import { OVERVIEW_CAMERA } from '@shared/constants/scene';
import { GRAPHICS_DPR } from '@shared/constants/stage';
import { useSpaStore } from '../store/spaStore';
import { CameraRig } from './CameraRig';
import { SpaCharacter } from './characters/SpaCharacter';
import { WaitingCustomers } from './characters/WaitingCustomers';
import { DebugHelpers } from './DebugHelpers';
import { CelebrationBurst } from './effects/CelebrationBurst';
import { FootstepDustLayer } from './LocomotionRig';
import { AmbianceLights } from './environment/AmbianceLights';
import { SpaRoom } from './environment/SpaRoom';
import { ThemeDecor } from './environment/ThemeDecor';
import { FrameDriver } from './FrameDriver';
import { NavDebugOverlay } from './NavDebugOverlay';
import { FacialSpaStation } from './stations/FacialSpaStation';
import { HairWashStation } from './stations/HairWashStation';
import { NailStation } from './stations/NailStation';
import { PedicureStation } from './stations/PedicureStation';
import { SceneErrorBoundary } from './SceneErrorBoundary';
import { WebGLUnavailableNotice } from './WebGLUnavailableNotice';
import { isWebGLAvailable } from './webglSupport';

/** `?debugNav=1` forces the navigation overlay on, whatever the admin setting. */
const NAV_DEBUG_QUERY = 'debugNav';
const IS_NAV_DEBUG_FROM_URL = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get(NAV_DEBUG_QUERY) === '1';

const GL_OPTIONS = {
  antialias: true,
  alpha: true,
  powerPreference: 'low-power' as const,
  preserveDrawingBuffer: false,
};

/**
 * 3D spa scene. 30 FPS lock (frameloop "demand" + FrameDriver), dpr [1, 1.5],
 * one shadow-casting sun (PCF soft). offsetSize keeps the canvas at 720x1280 even when its parent is CSS-scaled.
 */
export const SpaCanvas: React.FC = () => {
  if (!isWebGLAvailable()) return <WebGLUnavailableNotice />;
  return (
    <SceneErrorBoundary>
      <SpaScene />
    </SceneErrorBoundary>
  );
};

const SpaScene: React.FC = () => {
  const isDebug3d = useSpaStore((state) => state.snapshot.settings.isDebug3d);
  const graphicsLevel = useSpaStore((state) => state.snapshot.settings.graphicsLevel);
  const isNavDebugVisible = useSpaStore((state) => state.snapshot.settings.isNavDebugVisible) || IS_NAV_DEBUG_FROM_URL;
  const initialFov = useSpaStore.getState().snapshot.settings.camera.fov;
  const [contextKey, setContextKey] = useState(0);

  const handleCreated = useCallback((state: RootState) => {
    const canvas = state.gl.domElement;
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      setContextKey((k) => k + 1);
    });
    state.invalidate();
  }, []);

  return (
    <Canvas
      key={contextKey}
      frameloop="demand"
      dpr={GRAPHICS_DPR[graphicsLevel] ?? GRAPHICS_DPR.high}
      gl={GL_OPTIONS}
      flat
      shadows="soft"
      resize={{ offsetSize: true }}
      camera={{ fov: initialFov, position: OVERVIEW_CAMERA.position, near: 0.05, far: 40 }}
      style={{ position: 'absolute', inset: 0 }}
      onCreated={handleCreated}
    >
      <FrameDriver />
      <AmbianceLights />
      <SpaRoom />
      <ThemeDecor />
      <HairWashStation />
      <NailStation />
      <PedicureStation />
      <FacialSpaStation />
      <SpaCharacter />
      <WaitingCustomers />
      <FootstepDustLayer />
      <CelebrationBurst />
      {isNavDebugVisible && <NavDebugOverlay />}
      {isDebug3d ? <DebugHelpers /> : <CameraRig />}
    </Canvas>
  );
};
