import { isGuestSeated } from '../../core/stationArrival';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLOOR_LAYER_Y, NAIL_SEATING, PEDICURE_SEATING, RECEPTION_FACING_Y, RECEPTION_SPOT, TECHNICIAN_SEATED_CLIP, type ToolName } from '@shared/constants/scene';
import {
  CLIP_TEST_DURATION_MS,
  IDLE_AT_RECEPTION_CLIP,
  resolveTechnicianAction,
  TOOL_BY_CLIP,
  WALK_CLIP,
} from '@shared/constants/technicianAnimation';
import { resolveOutfit } from '@shared/constants/themes';
import { liveServiceTargets } from '../../core/liveTargets';
import { createPathFollower, setFollowerGoal, stepPathFollower } from '../../core/pathFollower';
import { qaTelemetry } from '../../core/qaTelemetry';
import {
  applySeparationSteering,
  CHARACTER_COLLISION_RADIUS_M,
  getNavNodePosition,
  getStationTechApproachNode,
  type NavNodeId,
  removeNavAgent,
  resolveCircleBoxCollisions,
  updateNavAgentPosition,
} from '../../core/salonNavigation';
import { getService, getSessionProgress, resolveStep, type StepProgress } from '@shared/core/serviceProgress';
import type { StationId } from '@shared/core/types';
import { disposeCharacter, loadCharacter, type LoadedCharacter } from '../../core/vrmLoader';
import { useSpaStore } from '../../store/spaStore';
import {
  createLocomotionState,
  findArmBones,
  stepLocomotion,
  type LocomotionBoneRefs,
} from '../LocomotionRig';
import { createTechnicianActionSolver, restoreSolverPose, solveTechnicianServiceAction } from '../ServiceActionSolver';
import { SPA_TOOLS_MODEL, useStationModel } from '../models/useStationModel';
import { STATION_WORLD_POSES } from '../stationPoses';
import { animateCharacterPose, type PoseFrame } from './characterPose';
import { createHandTools, disposeHandTools, handToolState, resolveToolSocket, showHandTool, type HandTools } from './ToolSocketRig';

const TECH_STRAIGHT_MPS = 1.45;
const TECH_CURVE_MPS = 0.95;
/** Short straight moves between an approach point and a work spot inside the furniture footprint. */
const DOCK_MPS = 0.75;
const DOCK_ARRIVED_M = 0.002;
/** Floor layer of the blob shadow: above rugs (0.005), below footstep dust (0.012). */
const BLOB_SHADOW_Y = FLOOR_LAYER_Y.SELECTION_RING;
const BLOB_SHADOW_RADIUS = 0.24;
const BLOB_SHADOW_OPACITY = 0.16;
/** How fast the hand blends onto / off an IK target (1/s). */
const IK_BLEND_SPEED = 6;

/**
 * - path: A* route to the approach point, colliders on.
 * - dock: straight in from the approach point to the work spot, colliders off (the spot sits inside
 *   the furniture footprint, e.g. the nail stool).
 * - docked: parked on the work spot.
 * - undock: straight back out to the approach point she came in by, colliders off, before a new
 *   route is planned (the push-out used to pop her off the stool in one frame).
 */
type TechnicianNavPhase = 'path' | 'dock' | 'docked' | 'undock';

/** Stations where the technician sits instead of standing. */
function isSeatedStation(station: StationId | null): boolean {
  return station === 'nail' || station === 'pedicure';
}

/** Lift that puts the seated clip's pelvis onto the station's stool (0.42 m nail, 0.34 m pedicure). */
function seatLiftFor(station: StationId | null): number {
  return station === 'pedicure' ? PEDICURE_SEATING.TECH_LIFT_M : NAIL_SEATING.TECH_LIFT_M;
}

function getCharacterRoot(character: LoadedCharacter): THREE.Object3D {
  return character.kind === 'procedural' ? character.rig.root : character.root;
}

/** Technician: walks to the station of the current customer and works there, idles at reception. */
export const SpaCharacter: React.FC = () => {
  const characterId = useSpaStore((state) => state.snapshot.settings.characterId);
  const outfitId = useSpaStore((state) => state.snapshot.settings.outfitId);
  const themeId = useSpaStore((state) => state.snapshot.settings.themeId);
  const customModelUrl = useSpaStore((state) => state.snapshot.settings.customModelUrl);
  const outfit = resolveOutfit(outfitId, themeId);
  const [character, setCharacter] = useState<LoadedCharacter | null>(null);
  const toolsModel = useStationModel(SPA_TOOLS_MODEL);
  const handToolsRef = useRef<HandTools | null>(null);
  const actionSolver = useMemo(() => (character?.kind === 'rigged' ? createTechnicianActionSolver(character.root) : null), [character]);
  const ikWeight = useRef(0);
  const seatLift = useRef(0);
  const groupRef = useRef<THREE.Group>(null);
  const visualRef = useRef<THREE.Group>(null);
  const locoRef = useRef(createLocomotionState(RECEPTION_FACING_Y));
  const armBonesRef = useRef<LocomotionBoneRefs>({ upperArmL: null, upperArmR: null, pelvis: null, head: null });
  const cache = useMemo(
    () => ({
      target: new THREE.Vector3(...RECEPTION_SPOT),
      approachPos: getNavNodePosition('Approach_ReceptionStaff'),
      undockPos: new THREE.Vector3(),
      targetNodeId: 'Approach_ReceptionStaff' as NavNodeId,
      phase: 'docked' as TechnicianNavPhase,
      follower: createPathFollower(),
      progress: { stepId: 'hairWet', stepIndex: 0, stepProgress: 0, totalProgress: 0 } as StepProgress,
    }),
    []
  );
  const pose = useRef<PoseFrame>({ isWalking: false, isWorking: false, clip: IDLE_AT_RECEPTION_CLIP, elapsed: 0, delta: 0 });

  useEffect(() => {
    let isCancelled = false;
    let loaded: LoadedCharacter | null = null;
    void loadCharacter(characterId, outfit, customModelUrl).then((next) => {
      if (isCancelled) {
        disposeCharacter(next);
        return;
      }
      loaded = next;
      if (loaded) {
        armBonesRef.current = findArmBones(getCharacterRoot(loaded));
      }
      setCharacter(next);
    });
    return () => {
      isCancelled = true;
      removeNavAgent('technician');
      if (loaded) disposeCharacter(loaded);
    };
  }, [characterId, outfit, customModelUrl]);

  // Hand tools (shower head, dryer, file, brush) ride on the character's hand socket
  useEffect(() => {
    if (!character || !toolsModel) return undefined;
    const socket = resolveToolSocket(character);
    if (!socket) return undefined;
    const handTools = createHandTools(socket, toolsModel.root);
    handToolsRef.current = handTools;
    handToolState.isHeldByTechnician = handTools.tools.size > 0;
    return () => {
      disposeHandTools(handTools);
      handToolsRef.current = null;
      handToolState.isHeldByTechnician = false;
    };
  }, [character, toolsModel]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group || !character) return;
    const { active, clipTest } = useSpaStore.getState().snapshot;
    const now = Date.now();
    const { target, follower } = cache;
    let targetFacingY = RECEPTION_FACING_Y;
    let desiredNodeId: NavNodeId = 'Approach_ReceptionStaff';
    let hasStep = false;
    let activeStation: StationId | null = null;
    if (active) {
      const service = getService(active.customer.serviceId);
      activeStation = service.station;
      const stationPose = STATION_WORLD_POSES[service.station];
      target.copy(stationPose.technicianSpot);
      targetFacingY = stationPose.technicianFacingY;
      desiredNodeId = getStationTechApproachNode(service.station);
      resolveStep(service, getSessionProgress(active, now), cache.progress);
      // She waits at the station until the guest has walked in and sat down
      hasStep = isGuestSeated(active, now);
    } else {
      target.set(...RECEPTION_SPOT);
    }

    const pos = group.position;
    if (desiredNodeId !== cache.targetNodeId) {
      const isInsideFootprint = cache.phase === 'dock' || cache.phase === 'docked';
      // Already backing out: keep heading for the same exit point
      if (isInsideFootprint) cache.undockPos.copy(cache.approachPos);
      cache.targetNodeId = desiredNodeId;
      cache.approachPos.copy(getNavNodePosition(desiredNodeId));
      resolveCircleBoxCollisions(cache.approachPos, CHARACTER_COLLISION_RADIUS_M);
      if (isInsideFootprint || cache.phase === 'undock') {
        cache.phase = 'undock';
      } else {
        // Route strictly via A* around all Box3 furniture obstacles to Approach_* first
        cache.phase = 'path';
        setFollowerGoal(follower, pos, cache.approachPos);
      }
    }

    const prevX = pos.x;
    const prevZ = pos.z;
    let dirX = 0;
    let dirZ = 0;
    let lookAheadX = 0;
    let lookAheadZ = 0;
    let distToFinal = 0;
    if (cache.phase === 'path') {
      const arrived = stepPathFollower(follower, 'technician', pos, TECH_STRAIGHT_MPS, TECH_CURVE_MPS, delta);
      dirX = follower.dirX;
      dirZ = follower.dirZ;
      lookAheadX = follower.lookAheadX;
      lookAheadZ = follower.lookAheadZ;
      distToFinal = follower.distanceRemaining + Math.hypot(target.x - cache.approachPos.x, target.z - cache.approachPos.z);
      if (arrived) cache.phase = 'dock';
    } else if (cache.phase === 'dock' || cache.phase === 'undock') {
      const goal = cache.phase === 'dock' ? target : cache.undockPos;
      const dx = goal.x - pos.x;
      const dz = goal.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > DOCK_ARRIVED_M) {
        const travel = Math.min(dist, DOCK_MPS * delta);
        dirX = dx / dist;
        dirZ = dz / dist;
        pos.x += dirX * travel;
        pos.z += dirZ * travel;
        lookAheadX = dirX;
        lookAheadZ = dirZ;
      }
      if (cache.phase === 'undock') {
        // Others still step around her on the way out; furniture does not push her this time
        applySeparationSteering('technician', pos, delta, false, dirX, dirZ);
      }
      updateNavAgentPosition('technician', pos);
      distToFinal = cache.phase === 'dock' ? Math.hypot(target.x - pos.x, target.z - pos.z) : Infinity;
      if (dist <= DOCK_ARRIVED_M || Math.hypot(goal.x - pos.x, goal.z - pos.z) <= DOCK_ARRIVED_M) {
        pos.x = goal.x;
        pos.z = goal.z;
        if (cache.phase === 'dock') {
          cache.phase = 'docked';
          distToFinal = 0;
        } else {
          cache.phase = 'path';
          setFollowerGoal(follower, pos, cache.approachPos);
        }
      }
    } else {
      // Docked: stay on the work spot until the target station changes. It sits inside furniture
      // colliders, so no push-out here (that shoved her off the seat into a back-and-forth loop).
      pos.x = target.x;
      pos.z = target.z;
      updateNavAgentPosition('technician', pos);
    }
    const isWalking = cache.phase !== 'docked';
    const displacement = Math.hypot(pos.x - prevX, pos.z - prevZ);

    const frame = pose.current;
    frame.isWalking = isWalking;
    frame.isWorking = hasStep && !isWalking;
    frame.elapsed = state.clock.elapsedTime;
    frame.delta = delta;
    let tool: ToolName | null = null;
    const isClipTest = clipTest !== null && !isWalking && now - clipTest.startedAt < CLIP_TEST_DURATION_MS;
    if (isWalking) {
      frame.clip = WALK_CLIP;
    } else if (isClipTest) {
      // Admin quick-test button: play the clip in place with its usual tool
      frame.clip = clipTest.clip;
      tool = TOOL_BY_CLIP.get(clipTest.clip) ?? null;
    } else if (frame.isWorking) {
      const action = resolveTechnicianAction(cache.progress.stepId, cache.progress.stepProgress);
      // At the manicure table she works seated on the swivel stool; IK drives the working hand
      frame.clip = isSeatedStation(activeStation) && character.kind === 'rigged' && character.actions.has(TECHNICIAN_SEATED_CLIP) ? TECHNICIAN_SEATED_CLIP : action.clip;
      tool = action.tool;
    } else {
      frame.clip = IDLE_AT_RECEPTION_CLIP;
    }
    const isSeated = frame.clip === TECHNICIAN_SEATED_CLIP;
    seatLift.current += ((isSeated ? seatLiftFor(activeStation) : 0) - seatLift.current) * (1 - Math.exp(-NAIL_SEATING.SEAT_BLEND_SPEED * delta));
    if (actionSolver) restoreSolverPose(actionSolver);
    animateCharacterPose(character, frame);
    stepLocomotion(locoRef.current, visualRef.current, group, {
      displacementM: displacement,
      deltaS: delta,
      moveDirX: dirX,
      moveDirZ: dirZ,
      lookAheadX,
      lookAheadZ,
      distanceRemainingM: distToFinal,
      targetFacingY,
      isHoldingTool: Boolean(tool),
      worldX: group.position.x,
      worldZ: group.position.z,
      bones: character.kind === 'rigged' ? armBonesRef.current : undefined,
      walkAction: character.kind === 'rigged' ? (character.actions.get(WALK_CLIP) ?? null) : null,
      seatLiftM: seatLift.current,
    });
    if (isWalking) {
      qaTelemetry.updateFootFloorError(locoRef.current.footFloorError);
    }
    if (handToolsRef.current) showHandTool(handToolsRef.current, tool);

    // Real-time Two-Bone IK + Pole Vector locking technician hand/tool onto live world targets
    const wantsIk = frame.isWorking && !isClipTest && liveServiceTargets.isActive;
    ikWeight.current += ((wantsIk ? 1 : 0) - ikWeight.current) * (1 - Math.exp(-IK_BLEND_SPEED * delta));
    const isStandingWork = activeStation !== null && !isSeatedStation(activeStation);
    if (actionSolver) {
      const solverFacingY = solveTechnicianServiceAction(
        actionSolver,
        group,
        ikWeight.current,
        state.clock.elapsedTime,
        handToolState.shownObject,
        handToolState.shownTool,
        isStandingWork
      );
      if (solverFacingY !== null && !isWalking) {
        const diff = Math.atan2(Math.sin(solverFacingY - locoRef.current.facingY), Math.cos(solverFacingY - locoRef.current.facingY));
        locoRef.current.facingY += diff * (1 - Math.exp(-8 * delta));
        group.rotation.y = locoRef.current.facingY;
      }
      qaTelemetry.updateServiceContactError(wantsIk && ikWeight.current >= 0.85 ? actionSolver.lastContactErrorM : 0);
    }
  });

  return (
    <group ref={groupRef} position={RECEPTION_SPOT} rotation={[0, RECEPTION_FACING_Y, 0]}>
      <group ref={visualRef}>{character && <primitive object={getCharacterRoot(character)} />}</group>
      {/* Cheap blob shadow instead of real shadow maps */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, BLOB_SHADOW_Y, 0]}>
        <circleGeometry args={[BLOB_SHADOW_RADIUS, 20]} />
        <meshBasicMaterial
          color="#5A3646"
          transparent
          opacity={BLOB_SHADOW_OPACITY}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
    </group>
  );
};
