import * as THREE from 'three';
import { WAITING_SPOTS } from '../constants/scene';
import { LOCOMOTION_SPEEDS } from '../scene/LocomotionRig';
import { getSalonMetrics } from '../scene/environment/salonAnchors';
import { clearFollower, createPathFollower, setFollowerGoal, stepPathFollower, type PathFollower } from './pathFollower';
import {
  CHARACTER_COLLISION_RADIUS_M,
  computeApproachPoint,
  getNavNodePosition,
  getStationCustomerApproachNode,
  nearestAgentGap,
  type NavNodeId,
  removeNavAgent,
  resolveCircleBoxCollisions,
  updateNavAgentPosition,
} from './salonNavigation';
import { getService } from './serviceProgress';
import type { ActiveSession, Customer, StationId } from './types';

export type CrowdGuestState =
  | 'IDLE'
  | 'QUEUED_OUTSIDE'
  | 'ENTERING'
  | 'CHECKING_IN'
  | 'WALKING_TO_WAIT'
  | 'DOCKING_TO_SEAT'
  | 'SITTING_WAIT'
  | 'MOVING_TO_STATION';

export interface CrowdSlotMotion {
  ticketId: string | null;
  state: CrowdGuestState;
  position: THREE.Vector3;
  dockFromPos: THREE.Vector3;
  seatAnchorPos: THREE.Vector3;
  follower: PathFollower;
  seatFacingY: number;
  pauseRemainingS: number;
  dockElapsedS: number;
  leaveElapsedS: number;
  activeClip: string;
  lastDisplacement: number;
  lastDirX: number;
  lastDirZ: number;
  lookAheadX: number;
  lookAheadZ: number;
  distanceRemaining: number;
  targetFacingY: number;
}

export const PASTEL_TOWEL_PALETTE = [
  '#F6C1CF',
  '#E8D3F8',
  '#FDE2C8',
  '#C9EBDD',
  '#F9D9C8',
  '#D8E8FA',
] as const;

const CHECK_IN_PAUSE_S = 0.85;
const DOCK_DURATION_S = 0.45;
const YAW_ALIGN_TOLERANCE_RAD = (3 * Math.PI) / 180;
const MOVE_TO_STATION_TIMEOUT_S = 2.6;
/**
 * A new guest stays outside (hidden, not yet an agent) until nobody stands within this distance of the
 * door spawn point: +4 guests at once used to appear stacked on the same spot.
 */
const SPAWN_CLEARANCE_M = 0.55;
/** Guests check in facing the counter on the left wall (-X). */
const RECEPTION_FACING_RAD = -Math.PI / 2;
/**
 * Check-in spots form a short line back from the counter (+X), one per slot modulo the line
 * length: guests arriving together used to share one point and shove each other around it.
 */
const CHECK_IN_LINE_SPACING_M = 0.55;
const CHECK_IN_LINE_LENGTH = 3;

function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

function shortestYawDelta(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return Math.abs(diff - Math.PI);
}

export function pickPastelTowelHex(slotIndex: number): string {
  return PASTEL_TOWEL_PALETTE[slotIndex % PASTEL_TOWEL_PALETTE.length];
}

function resolveSeatPose(slotIndex: number): { pos: THREE.Vector3; approachPos: THREE.Vector3; rotY: number; nodeId: NavNodeId } {
  const nodeId = `Waypoint_Wait_${slotIndex + 1}` as NavNodeId;
  const wp = getSalonMetrics().waypoints.get(nodeId);
  const fallback = WAITING_SPOTS[slotIndex] ?? WAITING_SPOTS[0];
  const pos = wp ? new THREE.Vector3(wp.position.x, 0, wp.position.z) : new THREE.Vector3(...fallback.position);
  const rotY = wp ? wp.rotationY : fallback.rotationY;
  return { pos, approachPos: computeApproachPoint(pos, rotY, 0.4), rotY, nodeId };
}

export function createCrowdSlotMotion(): CrowdSlotMotion {
  const outside = getNavNodePosition('Waypoint_Outside');
  return {
    ticketId: null,
    state: 'IDLE',
    position: outside.clone(),
    dockFromPos: outside.clone(),
    seatAnchorPos: outside.clone(),
    follower: createPathFollower(),
    seatFacingY: Math.PI / 2,
    pauseRemainingS: 0,
    dockElapsedS: 0,
    leaveElapsedS: 0,
    activeClip: '',
    lastDisplacement: 0,
    lastDirX: 0,
    lastDirZ: 0,
    lookAheadX: 0,
    lookAheadZ: -1,
    distanceRemaining: 0,
    targetFacingY: Math.PI,
  };
}

function advanceAlongPath(agentId: string, motion: CrowdSlotMotion, straightSpeed: number, delta: number): boolean {
  const follower = motion.follower;
  const arrived = stepPathFollower(follower, agentId, motion.position, straightSpeed, LOCOMOTION_SPEEDS.CURVE_MPS, delta);
  motion.lastDisplacement = follower.displacement;
  motion.lastDirX = follower.dirX;
  motion.lastDirZ = follower.dirZ;
  motion.lookAheadX = follower.lookAheadX;
  motion.lookAheadZ = follower.lookAheadZ;
  motion.distanceRemaining = follower.distanceRemaining;
  return arrived;
}

function resolveCheckInSpot(slotIndex: number): THREE.Vector3 {
  const spot = getNavNodePosition('Waypoint_Reception');
  spot.x += (slotIndex % CHECK_IN_LINE_LENGTH) * CHECK_IN_LINE_SPACING_M;
  resolveCircleBoxCollisions(spot, CHARACTER_COLLISION_RADIUS_M);
  return spot;
}

function startWalkToSeat(slotIndex: number, motion: CrowdSlotMotion): void {
  const seat = resolveSeatPose(slotIndex);
  motion.state = 'WALKING_TO_WAIT';
  setFollowerGoal(motion.follower, motion.position, seat.approachPos);
  motion.seatAnchorPos.copy(seat.pos);
  motion.seatFacingY = seat.rotY;
  motion.targetFacingY = seat.rotY;
}

function getStationCustomerFacing(stationId: StationId): number {
  switch (stationId) {
    case 'nail':
      return 0;
    case 'pedicure':
      return -Math.PI / 2;
    case 'hairWash':
    case 'facial':
      return Math.PI;
  }
}

/**
 * Advances one waiting-crowd guest across:
 * QUEUED_OUTSIDE (hidden until the door spawn point is clear)
 * -> ENTERING (from Waypoint_Outside through hinged glass door) -> CHECKING_IN (Waypoint_Reception)
 * -> WALKING_TO_WAIT (Catmull-Rom curve to 0.40m Approach_Wait_i) -> DOCKING_TO_SEAT (0.45s smoothstep)
 * -> SITTING_WAIT -> MOVING_TO_STATION.
 */
export function stepCrowdSlotMotion(
  slotIndex: number,
  motion: CrowdSlotMotion,
  queuedCustomer: Customer | null,
  active: ActiveSession | null,
  currentHeadingYaw: number,
  delta: number
): void {
  const agentId = `waiting_${slotIndex}`;
  motion.lastDisplacement = 0;

  if (queuedCustomer) {
    if (motion.ticketId !== queuedCustomer.ticketId) {
      motion.ticketId = queuedCustomer.ticketId;
      motion.state = 'QUEUED_OUTSIDE';
      motion.position.copy(getNavNodePosition('Waypoint_Outside'));
      clearFollower(motion.follower);
      motion.pauseRemainingS = 0;
      motion.dockElapsedS = 0;
      motion.leaveElapsedS = 0;
      motion.targetFacingY = RECEPTION_FACING_RAD;
    } else if (motion.state === 'MOVING_TO_STATION') {
      startWalkToSeat(slotIndex, motion);
    }
  } else if (motion.ticketId && active?.customer.ticketId === motion.ticketId && motion.state !== 'MOVING_TO_STATION') {
    const stationId = getService(active.customer.serviceId).station;
    const approachNode = getStationCustomerApproachNode(stationId);
    motion.state = 'MOVING_TO_STATION';
    motion.leaveElapsedS = 0;
    // Always route customer to Approach_* beside bed/stool first, never straight into bed geometry
    setFollowerGoal(motion.follower, motion.position, getNavNodePosition(approachNode));
    motion.targetFacingY = getStationCustomerFacing(stationId);
  } else if (!queuedCustomer && motion.state !== 'MOVING_TO_STATION') {
    motion.ticketId = null;
    motion.state = 'IDLE';
    return;
  }

  switch (motion.state) {
    case 'IDLE':
      return;
    case 'QUEUED_OUTSIDE': {
      removeNavAgent(agentId);
      if (nearestAgentGap(agentId, motion.position.x, motion.position.z) < SPAWN_CLEARANCE_M) return;
      // Register right away so a slot stepped later in this frame sees the spawn point taken
      updateNavAgentPosition(agentId, motion.position);
      motion.state = 'ENTERING';
      setFollowerGoal(motion.follower, motion.position, resolveCheckInSpot(slotIndex));
      return;
    }
    case 'ENTERING': {
      if (advanceAlongPath(agentId, motion, LOCOMOTION_SPEEDS.STRAIGHT_MPS, delta)) {
        motion.state = 'CHECKING_IN';
        motion.pauseRemainingS = CHECK_IN_PAUSE_S;
        motion.targetFacingY = RECEPTION_FACING_RAD;
      }
      return;
    }
    case 'CHECKING_IN': {
      updateNavAgentPosition(agentId, motion.position);
      motion.distanceRemaining = 0;
      motion.targetFacingY = RECEPTION_FACING_RAD;
      motion.pauseRemainingS -= delta;
      if (motion.pauseRemainingS <= 0) {
        startWalkToSeat(slotIndex, motion);
      }
      return;
    }
    case 'WALKING_TO_WAIT': {
      if (advanceAlongPath(agentId, motion, LOCOMOTION_SPEEDS.STRAIGHT_MPS, delta)) {
        motion.state = 'DOCKING_TO_SEAT';
        motion.dockFromPos.copy(motion.position);
        motion.dockElapsedS = 0;
        motion.distanceRemaining = 0;
        motion.targetFacingY = motion.seatFacingY;
      }
      return;
    }
    case 'DOCKING_TO_SEAT': {
      updateNavAgentPosition(agentId, motion.position);
      motion.distanceRemaining = 0;
      motion.targetFacingY = motion.seatFacingY;
      // Wait for yaw alignment within 3 deg before sliding smoothly onto the cushion in 0.45s
      if (motion.dockElapsedS === 0 && shortestYawDelta(currentHeadingYaw, motion.seatFacingY) > YAW_ALIGN_TOLERANCE_RAD) {
        return;
      }
      motion.dockElapsedS += delta;
      const t = smoothstep(motion.dockElapsedS / DOCK_DURATION_S);
      motion.position.lerpVectors(motion.dockFromPos, motion.seatAnchorPos, t);
      if (motion.dockElapsedS >= DOCK_DURATION_S) {
        motion.position.copy(motion.seatAnchorPos);
        motion.state = 'SITTING_WAIT';
      }
      return;
    }
    case 'SITTING_WAIT': {
      updateNavAgentPosition(agentId, motion.position);
      motion.distanceRemaining = 0;
      motion.targetFacingY = motion.seatFacingY;
      return;
    }
    case 'MOVING_TO_STATION': {
      motion.leaveElapsedS += delta;
      const arrived = advanceAlongPath(agentId, motion, LOCOMOTION_SPEEDS.TO_STATION_MPS, delta);
      if (arrived || motion.leaveElapsedS >= MOVE_TO_STATION_TIMEOUT_S) {
        motion.ticketId = null;
        motion.state = 'IDLE';
      }
    }
  }
}
