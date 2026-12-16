import * as THREE from 'three';
import { MAX_WAITING_CUSTOMERS, WAITING_SPOTS } from '@shared/constants/scene';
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
import { getService } from '@shared/core/serviceProgress';
import type { ActiveSession, Customer, StationId } from '@shared/core/types';
import { isGuestSeated } from './stationArrival';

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
/** The walk to a station ends (and she sits) only this close to its Approach_* point. */
const STATION_ARRIVE_RADIUS_M = 0.16;
/** Last resort for a walker that cannot get there (e.g. blocked by a crowd): she is seated anyway. */
const MOVE_TO_STATION_TIMEOUT_S = 30;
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

// ---- Stable slots: a guest keeps her walker (and waiting seat) until she sits at her station ----------
// Slots used to follow queue positions: when the first guest was called in, everyone behind her was
// re-assigned, so she vanished from the sofa (popping into the station chair) and the next guest
// jumped back to the door.

const slotTickets: (string | null)[] = Array.from({ length: MAX_WAITING_CUSTOMERS }, () => null);
const slotSeated: boolean[] = Array.from({ length: MAX_WAITING_CUSTOMERS }, () => false);

function isQueued(queue: readonly Customer[], ticketId: string): boolean {
  for (const customer of queue) if (customer.ticketId === ticketId) return true;
  return false;
}

function hasSlot(ticketId: string): boolean {
  for (const ticket of slotTickets) if (ticket === ticketId) return true;
  return false;
}

function assignFreeSlot(ticketId: string): boolean {
  for (let index = 0; index < slotTickets.length; index += 1) {
    if (slotTickets[index] !== null) continue;
    slotTickets[index] = ticketId;
    slotSeated[index] = false;
    return true;
  }
  return false;
}

/**
 * Keeps each guest on one slot: released once she is seated at her station or her ticket is gone;
 * new queue tickets take free slots in queue order, and an active guest with no walker yet (started
 * straight away on an empty queue) gets one that walks in from the door. Idempotent per frame.
 */
export function syncCrowdSlots(queue: readonly Customer[], active: ActiveSession | null, nowMs: number): void {
  const activeTicket = active?.customer.ticketId ?? null;
  for (let index = 0; index < slotTickets.length; index += 1) {
    const ticket = slotTickets[index];
    if (ticket === null) continue;
    if (slotSeated[index] || (ticket !== activeTicket && !isQueued(queue, ticket))) {
      slotTickets[index] = null;
      slotSeated[index] = false;
    }
  }
  if (active && activeTicket && !isGuestSeated(active, nowMs) && !hasSlot(activeTicket)) assignFreeSlot(activeTicket);
  for (const customer of queue) {
    if (!hasSlot(customer.ticketId) && !assignFreeSlot(customer.ticketId)) break;
  }
}

export function getCrowdSlotTicket(slotIndex: number): string | null {
  return slotTickets[slotIndex] ?? null;
}

/** The queued customer behind a slot's ticket (null once she is the active session). */
export function findQueuedCustomer(queue: readonly Customer[], ticketId: string | null): Customer | null {
  if (!ticketId) return null;
  for (const customer of queue) if (customer.ticketId === ticketId) return customer;
  return null;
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

/** Routes the guest to the Approach_* point beside her bed / chair, never straight into its geometry. */
function startWalkToStation(motion: CrowdSlotMotion, active: ActiveSession): void {
  const stationId = getService(active.customer.serviceId).station;
  motion.state = 'MOVING_TO_STATION';
  motion.leaveElapsedS = 0;
  setFollowerGoal(motion.follower, motion.position, getNavNodePosition(getStationCustomerApproachNode(stationId)));
  motion.targetFacingY = getStationCustomerFacing(stationId);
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
): string | null {
  const agentId = `waiting_${slotIndex}`;
  motion.lastDisplacement = 0;
  const slotTicket = slotTickets[slotIndex];

  if (!queuedCustomer && slotTicket && active?.customer.ticketId === slotTicket && motion.ticketId !== slotTicket) {
    // Started straight away (empty queue): she walks in from the door to her station
    motion.ticketId = slotTicket;
    motion.position.copy(getNavNodePosition('Waypoint_Outside'));
    clearFollower(motion.follower);
    motion.state = 'QUEUED_OUTSIDE';
  }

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
  } else if (
    motion.ticketId &&
    active?.customer.ticketId === motion.ticketId &&
    motion.state !== 'MOVING_TO_STATION' &&
    motion.state !== 'QUEUED_OUTSIDE'
  ) {
    startWalkToStation(motion, active);
  } else if (!queuedCustomer && motion.state !== 'MOVING_TO_STATION' && !(motion.state === 'QUEUED_OUTSIDE' && motion.ticketId === slotTicket)) {
    motion.ticketId = null;
    motion.state = 'IDLE';
    return null;
  }

  switch (motion.state) {
    case 'IDLE':
      return null;
    case 'QUEUED_OUTSIDE': {
      removeNavAgent(agentId);
      if (nearestAgentGap(agentId, motion.position.x, motion.position.z) < SPAWN_CLEARANCE_M) return null;
      // Register right away so a slot stepped later in this frame sees the spawn point taken
      updateNavAgentPosition(agentId, motion.position);
      if (!queuedCustomer && active && motion.ticketId === active.customer.ticketId) {
        startWalkToStation(motion, active);
        return null;
      }
      motion.state = 'ENTERING';
      setFollowerGoal(motion.follower, motion.position, resolveCheckInSpot(slotIndex));
      return null;
    }
    case 'ENTERING': {
      if (advanceAlongPath(agentId, motion, LOCOMOTION_SPEEDS.STRAIGHT_MPS, delta)) {
        motion.state = 'CHECKING_IN';
        motion.pauseRemainingS = CHECK_IN_PAUSE_S;
        motion.targetFacingY = RECEPTION_FACING_RAD;
      }
      return null;
    }
    case 'CHECKING_IN': {
      updateNavAgentPosition(agentId, motion.position);
      motion.distanceRemaining = 0;
      motion.targetFacingY = RECEPTION_FACING_RAD;
      motion.pauseRemainingS -= delta;
      if (motion.pauseRemainingS <= 0) {
        startWalkToSeat(slotIndex, motion);
      }
      return null;
    }
    case 'WALKING_TO_WAIT': {
      if (advanceAlongPath(agentId, motion, LOCOMOTION_SPEEDS.STRAIGHT_MPS, delta)) {
        motion.state = 'DOCKING_TO_SEAT';
        motion.dockFromPos.copy(motion.position);
        motion.dockElapsedS = 0;
        motion.distanceRemaining = 0;
        motion.targetFacingY = motion.seatFacingY;
      }
      return null;
    }
    case 'DOCKING_TO_SEAT': {
      updateNavAgentPosition(agentId, motion.position);
      motion.distanceRemaining = 0;
      motion.targetFacingY = motion.seatFacingY;
      // Wait for yaw alignment within 3 deg before sliding smoothly onto the cushion in 0.45s
      if (motion.dockElapsedS === 0 && shortestYawDelta(currentHeadingYaw, motion.seatFacingY) > YAW_ALIGN_TOLERANCE_RAD) {
        return null;
      }
      motion.dockElapsedS += delta;
      const t = smoothstep(motion.dockElapsedS / DOCK_DURATION_S);
      motion.position.lerpVectors(motion.dockFromPos, motion.seatAnchorPos, t);
      if (motion.dockElapsedS >= DOCK_DURATION_S) {
        motion.position.copy(motion.seatAnchorPos);
        motion.state = 'SITTING_WAIT';
      }
      return null;
    }
    case 'SITTING_WAIT': {
      updateNavAgentPosition(agentId, motion.position);
      motion.distanceRemaining = 0;
      motion.targetFacingY = motion.seatFacingY;
      return null;
    }
    case 'MOVING_TO_STATION': {
      motion.leaveElapsedS += delta;
      const isRouteDone = advanceAlongPath(agentId, motion, LOCOMOTION_SPEEDS.TO_STATION_MPS, delta);
      const goal = motion.follower.goal;
      const isAtApproach = Math.hypot(goal.x - motion.position.x, goal.z - motion.position.z) <= STATION_ARRIVE_RADIUS_M;
      if (isRouteDone && !isAtApproach) {
        // A partial route (blocked by others) ended short: try again from here
        setFollowerGoal(motion.follower, motion.position, goal);
      }
      if (isAtApproach || motion.leaveElapsedS >= MOVE_TO_STATION_TIMEOUT_S) {
        const seatedTicket = motion.ticketId;
        motion.ticketId = null;
        motion.state = 'IDLE';
        slotSeated[slotIndex] = true;
        return seatedTicket;
      }
      return null;
    }
  }
  return null;
}
