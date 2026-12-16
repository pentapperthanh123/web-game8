import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MAX_WAITING_CUSTOMERS } from '@shared/constants/scene';
import { SPA_SERVICE_BY_ID } from '@shared/constants/services';
import { createAnimatedCustomerInstance, type AnimatedCustomerInstance } from '../../core/customerModel';
import { createPathFollower, setFollowerGoal, stepPathFollower } from '../../core/pathFollower';
import {
  CHARACTER_COLLISION_RADIUS_M,
  getNavNodePosition,
  getStationCustomerApproachNode,
  removeNavAgent,
  resolveCircleBoxCollisions,
  updateNavAgentPosition,
} from '../../core/salonNavigation';
import { qaTelemetry } from '../../core/qaTelemetry';
import { dispatchClientCommand, queueEngine } from '../../core/spaRuntime';
import type { Customer, LeavingGuest } from '@shared/core/types';
import { markStationArrival } from '../../core/stationArrival';
import {
  createCrowdSlotMotion,
  findQueuedCustomer,
  getCrowdSlotTicket,
  pickPastelTowelHex,
  stepCrowdSlotMotion,
  syncCrowdSlots,
  type CrowdSlotMotion,
} from '../../core/waitingCrowdEngine';
import { useSpaStore } from '../../store/spaStore';
import {
  createLocomotionState,
  findArmBones,
  LOCOMOTION_SPEEDS,
  stepLocomotion,
  type LocomotionBoneRefs,
} from '../LocomotionRig';
import { buildGuestFigure } from '../models/guestFigure';

const SLOT_INDICES = Array.from({ length: MAX_WAITING_CUSTOMERS }, (_, i) => i);
const WAIT_CLIP = 'pose_wait_sit';
const FALLBACK_WAIT_CLIP = 'pose_sofa_sit';
const IDLE_STAND_CLIP = 'idle_stand';
const WALK_CLIP = 'walk';
const CROSSFADE_S = 0.25;
const TAG_HEIGHT_Y = 1.28;
const HEART_DURATION_S = 1.2;
const IDLE_SWAY_RAD = 0.035;
const IDLE_SWAY_SPEED = 1.5;

function resolveWaitingClip(state: CrowdSlotMotion['state']): string {
  if (state === 'ENTERING' || state === 'WALKING_TO_WAIT' || state === 'MOVING_TO_STATION') {
    return WALK_CLIP;
  }
  if (state === 'CHECKING_IN') {
    return IDLE_STAND_CLIP;
  }
  return WAIT_CLIP;
}

function switchClip(instance: AnimatedCustomerInstance | null, prevClip: string, nextClip: string): string {
  if (!instance || prevClip === nextClip) return prevClip;
  const nextAction =
    instance.actions.get(nextClip) ??
    instance.actions.get(IDLE_STAND_CLIP) ??
    instance.actions.get(WAIT_CLIP) ??
    instance.actions.get(FALLBACK_WAIT_CLIP);
  if (!nextAction) return prevClip;
  const prevAction = prevClip ? instance.actions.get(prevClip) : undefined;
  nextAction.reset().play();
  if (prevAction && prevAction !== nextAction) {
    prevAction.crossFadeTo(nextAction, CROSSFADE_S, true);
  }
  return nextClip;
}

interface WaitingSlotProps {
  slotIndex: number;
}

const WaitingCustomerSlot: React.FC<WaitingSlotProps> = ({ slotIndex }) => {
  const [instance, setInstance] = useState<AnimatedCustomerInstance | null>(null);
  const [useFallback, setUseFallback] = useState(false);
  const fallbackFigure = useMemo(() => (useFallback ? buildGuestFigure(0.1) : null), [useFallback]);
  const headingRef = useRef<THREE.Group>(null);
  const visualRef = useRef<THREE.Group>(null);
  const motionRef = useRef<CrowdSlotMotion>(createCrowdSlotMotion());
  const locoRef = useRef(createLocomotionState(Math.PI));
  const armBonesRef = useRef<LocomotionBoneRefs>({ upperArmL: null, upperArmR: null, pelvis: null, head: null });
  // Name tag of the guest on this slot (slots follow tickets, not queue positions); set only on change
  const [queuedCustomer, setQueuedCustomer] = useState<Customer | null>(null);
  const tagTicketRef = useRef<string | null>(null);
  const service = queuedCustomer ? SPA_SERVICE_BY_ID[queuedCustomer.serviceId] : undefined;

  useEffect(() => {
    let isCancelled = false;
    createAnimatedCustomerInstance(WAIT_CLIP, {
      towelTintHex: pickPastelTowelHex(slotIndex),
      castShadow: false,
    }).then((loaded) => {
      if (isCancelled) {
        loaded?.dispose();
        return;
      }
      if (!loaded) {
        setUseFallback(true);
        return;
      }
      loaded.setExpression('face_smile', 0.65);
      armBonesRef.current = findArmBones(loaded.root);
      setInstance(loaded);
    });
    return () => {
      isCancelled = true;
    };
  }, [slotIndex]);

  useEffect(
    () => () => {
      removeNavAgent(`waiting_${slotIndex}`);
      instance?.dispose();
    },
    [instance, slotIndex]
  );

  useFrame((clockState, delta) => {
    const headingGroup = headingRef.current;
    if (!headingGroup) return;
    const { queue, active } = useSpaStore.getState().snapshot;
    const motion = motionRef.current;
    syncCrowdSlots(queue, active, Date.now());
    const slotCustomer = findQueuedCustomer(queue, getCrowdSlotTicket(slotIndex));
    const tagTicket = slotCustomer?.ticketId ?? null;
    if (tagTicket !== tagTicketRef.current) {
      tagTicketRef.current = tagTicket;
      setQueuedCustomer(slotCustomer);
    }
    const seatedTicket = stepCrowdSlotMotion(slotIndex, motion, slotCustomer, active, locoRef.current.facingY, delta);
    if (seatedTicket) {
      // She reached her station: this window shows her seated now, the host starts the session clock
      markStationArrival(seatedTicket);
      dispatchClientCommand({ type: 'guestSeated', ticketId: seatedTicket });
    }

    if (motion.state === 'IDLE' || motion.state === 'QUEUED_OUTSIDE') {
      removeNavAgent(`waiting_${slotIndex}`);
      headingGroup.visible = false;
      return;
    }

    const isWalking =
      motion.state === 'ENTERING' ||
      motion.state === 'WALKING_TO_WAIT' ||
      motion.state === 'MOVING_TO_STATION';
    motion.activeClip = switchClip(instance, motion.activeClip, resolveWaitingClip(motion.state));
    instance?.mixer.update(delta);

    const wavePhase = slotIndex * 1.1;
    const idleWave =
      motion.state === 'SITTING_WAIT'
        ? Math.sin(clockState.clock.elapsedTime * IDLE_SWAY_SPEED + wavePhase) * IDLE_SWAY_RAD
        : 0;

    stepLocomotion(locoRef.current, visualRef.current, headingGroup, {
      displacementM: motion.lastDisplacement,
      deltaS: delta,
      moveDirX: motion.lastDirX,
      moveDirZ: motion.lastDirZ,
      lookAheadX: motion.lookAheadX,
      lookAheadZ: motion.lookAheadZ,
      distanceRemainingM: motion.distanceRemaining,
      targetFacingY: motion.targetFacingY + idleWave,
      worldX: motion.position.x,
      worldZ: motion.position.z,
      bones: armBonesRef.current,
      walkAction: instance?.actions.get(WALK_CLIP) ?? null,
    });
    if (isWalking) {
      qaTelemetry.updateFootFloorError(locoRef.current.footFloorError);
    }

    headingGroup.visible = true;
    headingGroup.position.copy(motion.position);
  });

  return (
    <group ref={headingRef} visible={false}>
      <group ref={visualRef}>
        {instance && <primitive object={instance.root} />}
        {fallbackFigure && <primitive object={fallbackFigure} />}
      </group>
      {queuedCustomer && (
        <Html position={[0, TAG_HEIGHT_Y, 0]} center distanceFactor={5} zIndexRange={[10, 0]} className="pointer-events-none select-none">
          <div
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border shadow-sm whitespace-nowrap text-[10px] font-black text-[#3D1F2C] ${
              queuedCustomer.isVip ? 'bg-[#FFF3CC] border-[#E0A800] ring-1 ring-[#FFD24C]/60' : 'bg-white/90 border-[#5A3646]/70'
            }`}
          >
            {queuedCustomer.isVip && <span aria-hidden="true">👑</span>}
            <span>{service?.emoji ?? '💅'}</span>
            <span className="max-w-[78px] truncate">{queuedCustomer.viewer.nickname}</span>
          </div>
        </Html>
      )}
    </group>
  );
};

interface LeavingGuestProps {
  guest: LeavingGuest;
}

const LeavingCustomerAgent: React.FC<LeavingGuestProps> = ({ guest }) => {
  const [instance, setInstance] = useState<AnimatedCustomerInstance | null>(null);
  const [useFallback, setUseFallback] = useState(false);
  const [showHeart, setShowHeart] = useState(true);
  const fallbackFigure = useMemo(() => (useFallback ? buildGuestFigure(0.1) : null), [useFallback]);
  const headingRef = useRef<THREE.Group>(null);
  const visualRef = useRef<THREE.Group>(null);
  const locoRef = useRef(createLocomotionState(0));
  const armBonesRef = useRef<LocomotionBoneRefs>({ upperArmL: null, upperArmR: null, pelvis: null, head: null });
  const navState = useMemo(() => {
    const startPos = getNavNodePosition(getStationCustomerApproachNode(guest.station));
    resolveCircleBoxCollisions(startPos, CHARACTER_COLLISION_RADIUS_M);
    const follower = createPathFollower();
    setFollowerGoal(follower, startPos, getNavNodePosition('Waypoint_Outside'));
    return {
      position: startPos.clone(),
      follower,
      celebrateElapsed: 0,
      isWalkingOut: false,
      activeClip: '',
      isDone: false,
    };
  }, [guest.station]);

  useEffect(() => {
    let isCancelled = false;
    createAnimatedCustomerInstance(IDLE_STAND_CLIP, { castShadow: false }).then((loaded) => {
      if (isCancelled) {
        loaded?.dispose();
        return;
      }
      if (!loaded) {
        setUseFallback(true);
        return;
      }
      loaded.setExpression('face_happy', 1);
      loaded.setExpression('face_smile', 0.4);
      armBonesRef.current = findArmBones(loaded.root);
      setInstance(loaded);
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      removeNavAgent(`leaving_${guest.ticketId}`);
      instance?.dispose();
    },
    [guest.ticketId, instance]
  );

  useFrame((_, delta) => {
    const headingGroup = headingRef.current;
    if (!headingGroup || navState.isDone) return;

    const agentId = `leaving_${guest.ticketId}`;

    if (!navState.isWalkingOut) {
      navState.celebrateElapsed += delta;
      // Standing guests are agents too, so passers-by step around them
      updateNavAgentPosition(agentId, navState.position);
      navState.activeClip = switchClip(instance, navState.activeClip, IDLE_STAND_CLIP);
      if (navState.celebrateElapsed >= HEART_DURATION_S) {
        navState.isWalkingOut = true;
        setShowHeart(false);
      }
    } else {
      navState.activeClip = switchClip(instance, navState.activeClip, WALK_CLIP);
      const follower = navState.follower;
      const arrived = stepPathFollower(
        follower,
        agentId,
        navState.position,
        LOCOMOTION_SPEEDS.STRAIGHT_MPS,
        LOCOMOTION_SPEEDS.CURVE_MPS,
        delta
      );
      if (arrived) {
        navState.isDone = true;
        removeNavAgent(agentId);
        queueEngine.markGuestLeft(guest.ticketId);
        return;
      }

      instance?.mixer.update(delta);
      stepLocomotion(locoRef.current, visualRef.current, headingGroup, {
        displacementM: follower.displacement,
        deltaS: delta,
        moveDirX: follower.dirX,
        moveDirZ: follower.dirZ,
        lookAheadX: follower.lookAheadX,
        lookAheadZ: follower.lookAheadZ,
        distanceRemainingM: follower.distanceRemaining,
        targetFacingY: 0,
        worldX: navState.position.x,
        worldZ: navState.position.z,
        bones: armBonesRef.current,
        walkAction: instance?.actions.get(WALK_CLIP) ?? null,
      });
      qaTelemetry.updateFootFloorError(locoRef.current.footFloorError);
      headingGroup.position.copy(navState.position);
      return;
    }

    instance?.mixer.update(delta);
    stepLocomotion(locoRef.current, visualRef.current, headingGroup, {
      displacementM: 0,
      deltaS: delta,
      moveDirX: 0,
      moveDirZ: 0,
      distanceRemainingM: 0,
      targetFacingY: 0,
      worldX: navState.position.x,
      worldZ: navState.position.z,
      bones: armBonesRef.current,
      walkAction: null,
    });

    headingGroup.position.copy(navState.position);
  });

  return (
    <group ref={headingRef} position={[navState.position.x, navState.position.y, navState.position.z]}>
      <group ref={visualRef}>
        {instance && <primitive object={instance.root} />}
        {fallbackFigure && <primitive object={fallbackFigure} />}
      </group>
      {showHeart && (
        <Html position={[0, TAG_HEIGHT_Y, 0]} center distanceFactor={5} zIndexRange={[10, 0]} className="pointer-events-none select-none">
          <div className="px-2 py-0.5 rounded-full bg-white/95 border border-[#E6557C] shadow-sm text-[13px] leading-none animate-bounce">
            ❤️
          </div>
        </Html>
      )}
    </group>
  );
};

/** Renders up to 6 waiting lounge guests and happy customers walking back out through the glass door on completion. */
export const WaitingCustomers: React.FC = () => {
  const leavingQueue = useSpaStore((state) => state.snapshot.leavingQueue);
  return (
    <group>
      {SLOT_INDICES.map((slotIndex) => (
        <WaitingCustomerSlot key={slotIndex} slotIndex={slotIndex} />
      ))}
      {leavingQueue.map((guest) => (
        <LeavingCustomerAgent key={guest.ticketId} guest={guest} />
      ))}
    </group>
  );
};
