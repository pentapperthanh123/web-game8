import React, { useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CAMERA_LIMITS,
  CAMERA_TRANSITION,
  DEFAULT_CAMERA_SETTINGS,
  OVERVIEW_CAMERA,
  OVERVIEW_FRAMING,
} from '@shared/constants/scene';
import { qaTelemetry } from '../core/qaTelemetry';
import { getService, getSessionProgress, resolveStep } from '@shared/core/serviceProgress';
import type { CameraSettings, ServiceStepId, StationId } from '@shared/core/types';
import { useSpaStore } from '../store/spaStore';
import { dispatchClientCommand } from '../core/spaRuntime';
import { clampCameraInsideRoom, clampOrbitCamera, getRoomCameraPreset, recenterWideOrbit } from './RoomBoundsLock';

const FOV_EPSILON = 0.05;
/** Wide vertical FOV for the whole-room view (see OVERVIEW_FRAMING for the matching pitch). */
const FOV_OVERVIEW = OVERVIEW_FRAMING.FOV_DEG;
const FOV_STATION = 54;
const FOV_CLIMAX = 46;
const FOV_BLEND_SPEED_DEFAULT = 3.2;
const FOV_BLEND_SPEED_CLIMAX = 4.2;
const OVERVIEW_FOCUS = 'overview';
const WAITING_LOUNGE_FOCUS = 'waitingLounge';
const OVERVIEW_HOP_SPLIT = 0.42;
/** Mouse-wheel orbit range: far enough to frame the whole 8 m x 10 m salon from above the open walls. */
const ORBIT_MIN_DISTANCE_M = 0.6;
const ORBIT_MAX_DISTANCE_M = 16;
/** Wheel zoom per notch (OrbitControls default 1): reaches the whole-salon view in a few notches. */
const ORBIT_ZOOM_SPEED = 2;

const SAFE_TARGET_MIN_Y = 0.90;
const SAFE_TARGET_MAX_Y = 1.05;
const IDLE_SWAY_AMPLITUDE_M = 0.35;
const IDLE_SWAY_PERIOD_S = 9;
const WALKIN_HOLD_S = 3.5;
const COMPLETE_HOLD_S = 1.2;
const MIN_DIRECTOR_SWITCH_S = 4.5;
const DURATION_SERVICE_START_S = 1.4;
const DURATION_COMPLETE_RETURN_S = 1.2;

type FocusTarget = StationId | typeof WAITING_LOUNGE_FOCUS | null;
type DirectorBeat = 'idle' | 'walkIn' | 'service' | 'climax' | 'complete';

const CLIMAX_STEPS = new Set<ServiceStepId>([
  'nailPaint',
  'nailCharm',
  'nailCure',
  'hairFoam',
  'hairRinse',
  'herbalHalo',
  'herbalAcupressure',
  'faceSteam',
  'faceMask',
  'faceMassage',
]);

/** Smooth start and stop for the station-to-station glide. */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Persists the debug orbit camera through the host engine (merged over the current camera settings). */
function updateCamera(patch: Partial<CameraSettings>): void {
  const camera = useSpaStore.getState().snapshot.settings.camera;
  dispatchClientCommand({ type: 'updateSettings', patch: { camera: { ...camera, ...patch } } });
}

function resolveFocusTarget(camera: CameraSettings, activeServiceId: string | null): FocusTarget {
  if (camera.mode === 'overview') return null;
  if (camera.mode === 'waitingLounge') return WAITING_LOUNGE_FOCUS;
  if (camera.mode !== 'auto') return camera.mode;
  if (!activeServiceId) return null;
  return getService(activeServiceId).station;
}

function clampZoom(zoomScale: number | undefined): number {
  const raw = zoomScale ?? DEFAULT_CAMERA_SETTINGS.zoomScale;
  return Math.max(CAMERA_LIMITS.ZOOM_MIN, Math.min(CAMERA_LIMITS.ZOOM_MAX, raw));
}

function resolveDesiredFov(camera: CameraSettings, beat: DirectorBeat, focus: FocusTarget): number {
  if (camera.mode !== 'auto') {
    return focus === null ? FOV_OVERVIEW : camera.fov || FOV_STATION;
  }
  if (beat === 'climax') return FOV_CLIMAX;
  if (beat === 'service') return FOV_STATION;
  return FOV_OVERVIEW;
}

const STEP_DIRECTOR_NUDGE: Partial<Record<ServiceStepId, [number, number, number]>> = {
  nailPaint: [-0.14, -0.06, -0.18],
  nailCharm: [-0.18, -0.08, -0.22],
  nailCure: [-0.12, -0.05, -0.16],
  herbalHalo: [0.16, -0.05, -0.14],
  herbalAcupressure: [0.14, -0.05, -0.12],
  faceSteam: [-0.12, -0.04, -0.12],
  faceMask: [-0.15, -0.05, -0.14],
  faceMassage: [-0.12, -0.04, -0.12],
};

/**
 * Computes camera position and target along a two-stage Fly Camera path:
 * when hopping between two stations, pulls smoothly back through Cam_Overview first.
 */
function sampleFlyPath(
  glide: number,
  useOverviewHop: boolean,
  fromPos: THREE.Vector3,
  fromTarget: THREE.Vector3,
  hopPos: THREE.Vector3,
  hopTarget: THREE.Vector3,
  toPos: THREE.Vector3,
  toTarget: THREE.Vector3,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): void {
  if (!useOverviewHop) {
    const eased = easeInOutCubic(glide);
    outPos.lerpVectors(fromPos, toPos, eased);
    outTarget.lerpVectors(fromTarget, toTarget, eased);
    return;
  }
  if (glide < OVERVIEW_HOP_SPLIT) {
    const stageOne = easeInOutCubic(glide / OVERVIEW_HOP_SPLIT);
    outPos.lerpVectors(fromPos, hopPos, stageOne);
    outTarget.lerpVectors(fromTarget, hopTarget, stageOne);
    return;
  }
  const stageTwo = easeInOutCubic((glide - OVERVIEW_HOP_SPLIT) / (1 - OVERVIEW_HOP_SPLIT));
  outPos.lerpVectors(hopPos, toPos, stageTwo);
  outTarget.lerpVectors(hopTarget, toTarget, stageTwo);
}

/**
 * Glides the camera between the overview and the three stations ("auto" follows the
 * customer being served) with a 1.2 s eased move per focus change (scaled by the admin's
 * transition speed). Disabled while Debug 3D OrbitControls are on.
 */
export const CameraRig: React.FC = () => {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const role = useSpaStore((state) => state.role);
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const cache = useMemo(
    () => ({
      desiredPosition: new THREE.Vector3(),
      desiredTarget: new THREE.Vector3(),
      currentTarget: new THREE.Vector3(...OVERVIEW_CAMERA.target),
      offset: new THREE.Vector3(),
      fromPosition: new THREE.Vector3(),
      fromTarget: new THREE.Vector3(),
      hopPosition: new THREE.Vector3(...OVERVIEW_CAMERA.position),
      hopTarget: new THREE.Vector3(...OVERVIEW_CAMERA.target),
      useOverviewHop: false,
      focusKey: OVERVIEW_FOCUS as string,
      lastQueueCount: 0,
      wasActive: false,
      walkInUntil: -1,
      completeUntil: -1,
      lastSwitchAt: -MIN_DIRECTOR_SWITCH_S,
      glideDurationS: DURATION_SERVICE_START_S,
      glide: 1,
    }),
    []
  );

  const handleOrbitStart = () => {
    const cam = useSpaStore.getState().snapshot.settings.camera;
    if (!cam.isManualOrbit) {
      updateCamera({ isManualOrbit: true });
    }
  };

  const handleOrbitEnd = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    clampOrbitCamera(camera.position, controls.target);
    updateCamera({
      isManualOrbit: true,
      manualPosition: [camera.position.x, camera.position.y, camera.position.z],
      manualTarget: [controls.target.x, controls.target.y, controls.target.z],
    });
  };

  useFrame((state, delta) => {
    const { snapshot, role: currentRole } = useSpaStore.getState();
    const { settings, active, queue } = snapshot;
    if (settings.isDebug3d) return;
    const cameraSettings = settings.camera;
    const controls = controlsRef.current;
    const { desiredPosition, desiredTarget, currentTarget, offset } = cache;

    if (cameraSettings.isManualOrbit) {
      if (currentRole === 'host' && controls) {
        controls.update();
        recenterWideOrbit(camera.position, controls.target);
        clampOrbitCamera(camera.position, controls.target);
        currentTarget.copy(controls.target);
      } else if (cameraSettings.manualPosition && cameraSettings.manualTarget) {
        desiredPosition.set(...cameraSettings.manualPosition);
        desiredTarget.set(...cameraSettings.manualTarget);
        clampOrbitCamera(desiredPosition, desiredTarget);
        camera.position.copy(desiredPosition);
        currentTarget.copy(desiredTarget);
        controls?.target.copy(currentTarget);
      }
      camera.lookAt(currentTarget);
      if (Math.abs(camera.fov - cameraSettings.fov) > FOV_EPSILON) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, cameraSettings.fov, 1 - Math.exp(-FOV_BLEND_SPEED_DEFAULT * delta));
        camera.updateProjectionMatrix();
      }
      qaTelemetry.updateCamera(camera.position, camera.fov, clampZoom(cameraSettings.zoomScale));
      return;
    }

    const elapsed = state.clock.elapsedTime;
    const activeServiceId = active?.customer.serviceId ?? null;
    const isNewArrival = queue.length > cache.lastQueueCount;
    cache.lastQueueCount = queue.length;
    if (isNewArrival && cameraSettings.mode === 'auto') {
      cache.walkInUntil = elapsed + WALKIN_HOLD_S;
    }
    if (cache.wasActive && !active && cameraSettings.mode === 'auto') {
      cache.completeUntil = elapsed + COMPLETE_HOLD_S;
    }
    cache.wasActive = Boolean(active);

    const activeStep = active ? resolveStep(getService(active.customer.serviceId), getSessionProgress(active, Date.now())) : null;
    let beat: DirectorBeat = 'idle';
    let focus = resolveFocusTarget(cameraSettings, activeServiceId);
    if (cameraSettings.mode === 'auto') {
      if (elapsed < cache.completeUntil) {
        beat = 'complete';
        focus = null;
      } else if (elapsed < cache.walkInUntil) {
        beat = 'walkIn';
        focus = null;
      } else if (active && activeStep) {
        beat = CLIMAX_STEPS.has(activeStep.stepId) ? 'climax' : 'service';
        focus = getService(active.customer.serviceId).station;
      }
    }

    const preset = getRoomCameraPreset(focus ?? 'overview');
    desiredPosition.set(...preset.position);
    desiredTarget.set(...preset.target);
    // Keep target Y in [0.90m, 1.05m] so main action sits in the 9:16 upper-middle safe zone above chat/gift bars
    desiredTarget.y = THREE.MathUtils.clamp(desiredTarget.y, SAFE_TARGET_MIN_Y, SAFE_TARGET_MAX_Y);

    if (focus === null) {
      const idlePhase = elapsed * ((Math.PI * 2) / IDLE_SWAY_PERIOD_S);
      desiredPosition.x += Math.sin(idlePhase) * IDLE_SWAY_AMPLITUDE_M;
    }

    if (cameraSettings.mode === 'auto' && beat === 'climax' && activeStep) {
      const nudge = STEP_DIRECTOR_NUDGE[activeStep.stepId];
      if (nudge) {
        desiredPosition.x += nudge[0];
        desiredPosition.y += nudge[1];
        desiredPosition.z += nudge[2];
      }
    }

    // Distance factor scales viewing radius inversely with zoomScale (0.75x..1.45x) clamped inside salon walls
    const distanceFactor = cameraSettings.distanceScale / clampZoom(cameraSettings.zoomScale);
    offset.subVectors(desiredPosition, desiredTarget).multiplyScalar(distanceFactor);
    desiredPosition.copy(desiredTarget).add(offset);
    desiredPosition.y += cameraSettings.heightOffset;
    if (cameraSettings.isSwayEnabled && beat !== 'idle') {
      desiredPosition.x += Math.sin(elapsed * CAMERA_LIMITS.SWAY_SPEED) * CAMERA_LIMITS.SWAY_AMPLITUDE;
      desiredPosition.y += Math.sin(elapsed * CAMERA_LIMITS.SWAY_SPEED * 0.7) * CAMERA_LIMITS.SWAY_AMPLITUDE * 0.5;
    }
    clampCameraInsideRoom(desiredPosition, desiredTarget);

    const focusKey = focus ?? OVERVIEW_FOCUS;
    const canSwitchNow = elapsed - cache.lastSwitchAt >= MIN_DIRECTOR_SWITCH_S || beat === 'complete' || beat === 'walkIn';
    if (focusKey !== cache.focusKey && (cameraSettings.mode !== 'auto' || canSwitchNow)) {
      cache.useOverviewHop = cache.focusKey !== OVERVIEW_FOCUS && focusKey !== OVERVIEW_FOCUS;
      cache.focusKey = focusKey;
      cache.lastSwitchAt = elapsed;
      cache.glideDurationS = beat === 'complete' ? DURATION_COMPLETE_RETURN_S : DURATION_SERVICE_START_S;
      cache.glide = 0;
      cache.fromPosition.copy(camera.position);
      cache.fromTarget.copy(currentTarget);
      const overviewPreset = getRoomCameraPreset('overview');
      cache.hopPosition.set(...overviewPreset.position);
      cache.hopTarget.set(...overviewPreset.target);
      cache.hopTarget.y = THREE.MathUtils.clamp(cache.hopTarget.y, SAFE_TARGET_MIN_Y, SAFE_TARGET_MAX_Y);
    }
    if (cache.glide < 1) {
      const speedScale = DEFAULT_CAMERA_SETTINGS.transitionSpeed / Math.max(0.25, cameraSettings.transitionSpeed);
      const baseDuration = cache.glideDurationS * speedScale;
      const totalDuration = cache.useOverviewHop ? baseDuration * 1.35 : baseDuration;
      cache.glide = Math.min(1, cache.glide + delta / totalDuration);
      sampleFlyPath(
        cache.glide,
        cache.useOverviewHop,
        cache.fromPosition,
        cache.fromTarget,
        cache.hopPosition,
        cache.hopTarget,
        desiredPosition,
        desiredTarget,
        camera.position,
        currentTarget
      );
    } else {
      const settle = 1 - Math.exp(-CAMERA_TRANSITION.SETTLE_SPEED * delta);
      camera.position.lerp(desiredPosition, settle);
      currentTarget.lerp(desiredTarget, settle);
    }
    clampCameraInsideRoom(camera.position, currentTarget);
    controls?.target.copy(currentTarget);
    camera.lookAt(currentTarget);

    const targetFov = resolveDesiredFov(cameraSettings, beat, focus);
    const fovBlendRate = beat === 'climax' ? FOV_BLEND_SPEED_CLIMAX : FOV_BLEND_SPEED_DEFAULT;
    if (Math.abs(camera.fov - targetFov) > FOV_EPSILON) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-fovBlendRate * delta));
      camera.updateProjectionMatrix();
    }
    qaTelemetry.updateCamera(camera.position, camera.fov, clampZoom(cameraSettings.zoomScale));
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={role === 'host'}
      enableDamping
      dampingFactor={0.08}
      enablePan
      enableZoom
      zoomSpeed={ORBIT_ZOOM_SPEED}
      minDistance={ORBIT_MIN_DISTANCE_M}
      maxDistance={ORBIT_MAX_DISTANCE_M}
      maxPolarAngle={Math.PI / 2 - 0.05}
      onStart={handleOrbitStart}
      onEnd={handleOrbitEnd}
    />
  );
};
