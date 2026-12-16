import * as THREE from 'three';
import {
  applySeparationSteering,
  CHARACTER_COLLISION_RADIUS_M,
  planSalonPath,
  recordNavDebugRoute,
  resolveCircleBoxCollisions,
  sampleLookAheadAndSpeed,
  updateNavAgentPosition,
} from './salonNavigation';

/** An intermediate waypoint counts as passed inside this radius (no snapping onto it). */
const WAYPOINT_PASS_RADIUS_M = 0.18;
/** The final waypoint is reached inside this radius; the last few centimetres are walked exactly. */
const FINAL_ARRIVE_RADIUS_M = 0.05;
/** Walk speed changes at this rate, so look-ahead slow-downs and stops never jerk the stride. */
const WALK_ACCEL_MPS2 = 2.6;
/** Lowest speed of the arrival ease-out, so the walker does not crawl the last centimetres. */
const ARRIVE_MIN_SPEED_MPS = 0.3;
/** Stuck: the frame's forward progress stays under this share of the intended step... */
const STUCK_PROGRESS_RATIO = 0.35;
/** ...for this long, so the walker replans from where it stands instead of pushing on. */
const STUCK_REPLAN_AFTER_S = 0.35;
const REPLAN_COOLDOWN_S = 0.8;
/** A frame hitch longer than this is walked as this long, so nobody jumps across a corner. */
const MAX_STEP_DELTA_S = 0.05;
/** Each frame's walk is split into sub-steps, each resolved against the furniture boxes (no tunnelling at low FPS). */
const SUB_STEPS = 4;

export interface PathFollower {
  waypoints: THREE.Vector3[];
  goal: THREE.Vector3;
  speed: number;
  stuckS: number;
  replanCooldownS: number;
  /** Unit direction the walker aimed at this frame. */
  dirX: number;
  dirZ: number;
  /** Distance actually travelled this frame (after separation and collisions). */
  displacement: number;
  /** Unit direction to the point 0.6 m further along the path. */
  lookAheadX: number;
  lookAheadZ: number;
  /** Straight-line distance to the goal. */
  distanceRemaining: number;
}

export function createPathFollower(): PathFollower {
  return {
    waypoints: [],
    goal: new THREE.Vector3(),
    speed: 0,
    stuckS: 0,
    replanCooldownS: 0,
    dirX: 0,
    dirZ: 0,
    displacement: 0,
    lookAheadX: 0,
    lookAheadZ: 0,
    distanceRemaining: 0,
  };
}

/**
 * Plans an A* route from `fromPos` to `goal`. The current speed is kept when the new route carries on
 * roughly the same way; a route that turns back stops first (no full-speed 180° moonwalk).
 */
export function setFollowerGoal(follower: PathFollower, fromPos: THREE.Vector3, goal: THREE.Vector3): void {
  follower.goal.set(goal.x, 0, goal.z);
  follower.waypoints = planSalonPath(fromPos, follower.goal);
  const first = follower.waypoints[0];
  if (first && (first.x - fromPos.x) * follower.dirX + (first.z - fromPos.z) * follower.dirZ < 0) {
    follower.speed = 0;
  }
  follower.stuckS = 0;
  follower.replanCooldownS = REPLAN_COOLDOWN_S;
  follower.distanceRemaining = Math.hypot(follower.goal.x - fromPos.x, follower.goal.z - fromPos.z);
}

export function clearFollower(follower: PathFollower): void {
  follower.waypoints.length = 0;
  follower.speed = 0;
  follower.stuckS = 0;
  follower.displacement = 0;
  follower.distanceRemaining = 0;
}

/** True when the walker has gone past `wp` along the segment that leaves it (no turning back for it). */
function isPastWaypoint(pos: THREE.Vector3, wp: THREE.Vector3, next: THREE.Vector3): boolean {
  return (pos.x - wp.x) * (next.x - wp.x) + (pos.z - wp.z) * (next.z - wp.z) > 0;
}

/**
 * One frame along the planned route: passes intermediate waypoints within 0.18 m (or once past them),
 * eases speed with the path's bends and into the stop, sidesteps other agents, slides along furniture
 * via the Circle-vs-Box3 push-out, and replans from the current spot after 0.35 s without progress.
 * Mutates `pos`; returns true once the goal is reached. Allocation-free except when it replans.
 */
export function stepPathFollower(
  follower: PathFollower,
  agentId: string,
  pos: THREE.Vector3,
  straightSpeed: number,
  curveSpeed: number,
  frameDelta: number
): boolean {
  const delta = Math.min(frameDelta, MAX_STEP_DELTA_S);
  const waypoints = follower.waypoints;
  follower.displacement = 0;
  if (waypoints.length === 0) {
    follower.speed = 0;
    follower.distanceRemaining = 0;
    return true;
  }

  while (waypoints.length > 1) {
    const wp = waypoints[0];
    const isNear = Math.hypot(wp.x - pos.x, wp.z - pos.z) <= WAYPOINT_PASS_RADIUS_M;
    if (!isNear && !isPastWaypoint(pos, wp, waypoints[1])) break;
    waypoints.shift();
  }

  const target = waypoints[0];
  const isFinal = waypoints.length === 1;
  const dx = target.x - pos.x;
  const dz = target.z - pos.z;
  const dist = Math.hypot(dx, dz);
  const goalDist = Math.hypot(follower.goal.x - pos.x, follower.goal.z - pos.z);

  if (isFinal && dist <= FINAL_ARRIVE_RADIUS_M) {
    pos.x = target.x;
    pos.z = target.z;
    updateNavAgentPosition(agentId, pos);
    waypoints.length = 0;
    follower.speed = 0;
    follower.stuckS = 0;
    follower.distanceRemaining = 0;
    return true;
  }

  const look = sampleLookAheadAndSpeed(pos, waypoints, straightSpeed, curveSpeed);
  follower.lookAheadX = look.lookAheadX;
  follower.lookAheadZ = look.lookAheadZ;
  const arriveSpeed = Math.max(ARRIVE_MIN_SPEED_MPS, Math.sqrt(2 * WALK_ACCEL_MPS2 * goalDist));
  const wantedSpeed = Math.min(look.targetSpeed, arriveSpeed);
  const maxSpeedChange = WALK_ACCEL_MPS2 * delta;
  follower.speed += THREE.MathUtils.clamp(wantedSpeed - follower.speed, -maxSpeedChange, maxSpeedChange);

  const dirX = dist > 1e-4 ? dx / dist : follower.dirX;
  const dirZ = dist > 1e-4 ? dz / dist : follower.dirZ;
  const step = follower.speed * delta;
  const prevX = pos.x;
  const prevZ = pos.z;
  recordNavDebugRoute(agentId, follower);
  const subStep = step / SUB_STEPS;
  for (let sub = 0; sub < SUB_STEPS; sub += 1) {
    // Walk along the polyline: a step that reaches a corner carries on along the next segment
    // instead of overshooting the corner and turning back to it
    let remaining = subStep;
    while (remaining > 1e-5 && waypoints.length > 0) {
      const wp = waypoints[0];
      const segDx = wp.x - pos.x;
      const segDz = wp.z - pos.z;
      const segLen = Math.hypot(segDx, segDz);
      if (segLen <= remaining) {
        pos.x = wp.x;
        pos.z = wp.z;
        remaining -= segLen;
        if (waypoints.length === 1) break;
        waypoints.shift();
        continue;
      }
      pos.x += (segDx / segLen) * remaining;
      pos.z += (segDz / segLen) * remaining;
      remaining = 0;
    }
    // Circle-vs-Box push-out per sub-step: only the component into a box is removed, so a blocked
    // walker slides along its outer edge instead of bouncing back or passing through
    resolveCircleBoxCollisions(pos, CHARACTER_COLLISION_RADIUS_M);
  }
  // Separation (with right-hand sidestep), then the furniture push-out once more
  applySeparationSteering(agentId, pos, delta, true, dirX, dirZ);
  updateNavAgentPosition(agentId, pos);

  const movedX = pos.x - prevX;
  const movedZ = pos.z - prevZ;
  follower.displacement = Math.hypot(movedX, movedZ);
  follower.dirX = dirX;
  follower.dirZ = dirZ;
  follower.distanceRemaining = Math.hypot(follower.goal.x - pos.x, follower.goal.z - pos.z);

  follower.replanCooldownS = Math.max(0, follower.replanCooldownS - delta);
  const progress = movedX * dirX + movedZ * dirZ;
  if (step > 1e-4 && progress < step * STUCK_PROGRESS_RATIO) {
    follower.stuckS += delta;
  } else {
    follower.stuckS = Math.max(0, follower.stuckS - delta);
  }
  if (follower.stuckS >= STUCK_REPLAN_AFTER_S && follower.replanCooldownS <= 0) {
    follower.waypoints = planSalonPath(pos, follower.goal);
    follower.stuckS = 0;
    follower.replanCooldownS = REPLAN_COOLDOWN_S;
  }
  return false;
}
