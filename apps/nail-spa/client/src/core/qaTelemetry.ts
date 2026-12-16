import * as THREE from 'three';
import { debugStats } from '../scene/debugStats';
import { getService, getSessionProgress, resolveStep } from '@shared/core/serviceProgress';
import { getColliderBoxes, getNavAgentPosition, navDebugRoutes } from './salonNavigation';
import { queueEngine } from './spaRuntime';

export interface QaTelemetrySnapshot {
  fps: number;
  drawCalls: number;
  triangles: number;
  activeServiceId: string | null;
  activeStepId: string | null;
  queueLength: number;
  leavingCount: number;
  footFloorError: number;
  footFloorPeakError: number;
  serviceContactError: number;
  serviceContactPeakError: number;
  doorAngleDeg: number;
  cameraPosition: [number, number, number];
  cameraFov: number;
  zoomScale: number;
  /** Frames where a walking agent stepped against its previous step (back-and-forth shuffle). */
  walkStepReversals: number;
  /** Times a walking agent's turn flipped direction at > 1 rad/s (includes normal S-bends). */
  yawJitterFlips: number;
  /** Flips where the opposite fast turn came within 0.5 s: real head / body shaking. */
  yawShakeFlips: number;
  /** Frames sampled for the two counters above. */
  walkingFrames: number;
  /** Closest centre distance between a walking agent and any other agent (m); null before anyone walked. */
  minAgentGapM: number | null;
}

/** Nav check (needs `?debugNav=1`, which records the routes): routes or walkers inside furniture boxes. */
export interface QaNavAudit {
  boxCount: number;
  routeCount: number;
  /** Route segments passing through a furniture box (before inflation). */
  routeCrossings: string[];
  /** Walking agents whose centre stands inside a furniture box. */
  walkersInsideBoxes: string[];
}

export interface NailSpaQaBridge extends QaTelemetrySnapshot {
  navAudit: () => QaNavAudit;
  bookComment: (text: string, nickname?: string) => void;
  addFourGuests: () => void;
  completeNow: () => void;
  nextCustomer: () => void;
  reset: () => void;
  resetPeakErrors: () => void;
  getTelemetry: () => QaTelemetrySnapshot;
}

declare global {
  interface Window {
    __NAIL_SPA_QA__?: NailSpaQaBridge;
  }
}

const QA_VIEWER_PREFIX = 'qa_viewer';
let qaCommentCounter = 0;

interface MutableQaState {
  footFloorError: number;
  footFloorPeakError: number;
  serviceContactError: number;
  serviceContactPeakError: number;
  doorAngleDeg: number;
  cameraPosition: [number, number, number];
  cameraFov: number;
  zoomScale: number;
  walkStepReversals: number;
  yawJitterFlips: number;
  yawShakeFlips: number;
  walkingFrames: number;
  minAgentGapM: number;
}

const qaState: MutableQaState = {
  footFloorError: 0,
  footFloorPeakError: 0,
  serviceContactError: 0,
  serviceContactPeakError: 0,
  doorAngleDeg: 0,
  cameraPosition: [0, 0, 0],
  cameraFov: 50,
  zoomScale: 1,
  walkStepReversals: 0,
  yawJitterFlips: 0,
  yawShakeFlips: 0,
  walkingFrames: 0,
  minAgentGapM: Infinity,
};

function roundMetric(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function readSnapshot(): QaTelemetrySnapshot {
  const snapshot = queueEngine.getSnapshot();
  const active = snapshot.active;
  let activeStepId: string | null = null;
  if (active) {
    const service = getService(active.customer.serviceId);
    const step = resolveStep(service, getSessionProgress(active, Date.now()));
    activeStepId = step.stepId;
  }

  return {
    fps: debugStats.fps,
    drawCalls: debugStats.drawCalls,
    triangles: debugStats.triangles,
    activeServiceId: active?.customer.serviceId ?? null,
    activeStepId,
    queueLength: snapshot.queue.length,
    leavingCount: snapshot.leavingQueue.length,
    footFloorError: roundMetric(qaState.footFloorError),
    footFloorPeakError: roundMetric(qaState.footFloorPeakError),
    serviceContactError: roundMetric(qaState.serviceContactError),
    serviceContactPeakError: roundMetric(qaState.serviceContactPeakError),
    doorAngleDeg: roundMetric(qaState.doorAngleDeg, 1),
    cameraPosition: [
      roundMetric(qaState.cameraPosition[0], 2),
      roundMetric(qaState.cameraPosition[1], 2),
      roundMetric(qaState.cameraPosition[2], 2),
    ],
    cameraFov: roundMetric(qaState.cameraFov, 1),
    zoomScale: roundMetric(qaState.zoomScale, 2),
    walkStepReversals: qaState.walkStepReversals,
    yawJitterFlips: qaState.yawJitterFlips,
    yawShakeFlips: qaState.yawShakeFlips,
    walkingFrames: qaState.walkingFrames,
    minAgentGapM: Number.isFinite(qaState.minAgentGapM) ? roundMetric(qaState.minAgentGapM, 3) : null,
  };
}

/** Updates per-frame runtime telemetry and exposes `window.__NAIL_SPA_QA__` for `?qa=1` verification. */
export const qaTelemetry = {
  updateFootFloorError(errorMeters: number): void {
    qaState.footFloorError = errorMeters;
    if (errorMeters > qaState.footFloorPeakError) {
      qaState.footFloorPeakError = errorMeters;
    }
  },

  updateServiceContactError(errorMeters: number): void {
    qaState.serviceContactError = errorMeters;
    if (errorMeters > qaState.serviceContactPeakError) {
      qaState.serviceContactPeakError = errorMeters;
    }
  },

  updateDoorAngle(angleRadians: number): void {
    qaState.doorAngleDeg = Math.abs(THREE.MathUtils.radToDeg(angleRadians));
  },

  updateCamera(position: THREE.Vector3, fov: number, zoomScale: number): void {
    qaState.cameraPosition[0] = position.x;
    qaState.cameraPosition[1] = position.y;
    qaState.cameraPosition[2] = position.z;
    qaState.cameraFov = fov;
    qaState.zoomScale = zoomScale;
  },

  /** One walking frame of one agent: whether it reversed its step, and its gap to the nearest agent. */
  recordWalkFrame(isStepReversed: boolean, nearestAgentGapM: number): void {
    qaState.walkingFrames += 1;
    if (isStepReversed) qaState.walkStepReversals += 1;
    if (nearestAgentGapM < qaState.minAgentGapM) qaState.minAgentGapM = nearestAgentGapM;
  },

  recordYawJitterFlip(isQuickReversal: boolean): void {
    qaState.yawJitterFlips += 1;
    if (isQuickReversal) qaState.yawShakeFlips += 1;
  },

  resetPeakErrors(): void {
    qaState.walkStepReversals = 0;
    qaState.yawJitterFlips = 0;
    qaState.yawShakeFlips = 0;
    qaState.walkingFrames = 0;
    qaState.minAgentGapM = Infinity;
    qaState.footFloorError = 0;
    qaState.footFloorPeakError = 0;
    qaState.serviceContactError = 0;
    qaState.serviceContactPeakError = 0;
  },
};

const NAV_AUDIT_SAMPLE_M = 0.02;

function readNavAudit(): QaNavAudit {
  const boxes = getColliderBoxes();
  const findBox = (x: number, z: number) => boxes.find((box) => x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ);
  const audit: QaNavAudit = { boxCount: boxes.length, routeCount: 0, routeCrossings: [], walkersInsideBoxes: [] };
  navDebugRoutes.forEach((route, agentId) => {
    if (route.waypoints.length === 0) return;
    audit.routeCount += 1;
    const agent = getNavAgentPosition(agentId);
    if (agent) {
      const box = findBox(agent.x, agent.z);
      if (box) audit.walkersInsideBoxes.push(`${agentId} in ${box.name}`);
    }
    let prevX = agent ? agent.x : route.waypoints[0].x;
    let prevZ = agent ? agent.z : route.waypoints[0].z;
    for (const point of route.waypoints) {
      const length = Math.hypot(point.x - prevX, point.z - prevZ);
      const samples = Math.max(1, Math.ceil(length / NAV_AUDIT_SAMPLE_M));
      for (let i = 1; i <= samples; i += 1) {
        const x = prevX + ((point.x - prevX) * i) / samples;
        const z = prevZ + ((point.z - prevZ) * i) / samples;
        const box = findBox(x, z);
        if (box) {
          audit.routeCrossings.push(`${agentId} crosses ${box.name} [x ${box.minX.toFixed(2)}..${box.maxX.toFixed(2)}, z ${box.minZ.toFixed(2)}..${box.maxZ.toFixed(2)}] at (${x.toFixed(2)}, ${z.toFixed(2)}) route ${route.waypoints.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`).join(" > ")}`);
          break;
        }
      }
      prevX = point.x;
      prevZ = point.z;
    }
  });
  return audit;
}

function createQaBridge(): NailSpaQaBridge {
  const bridge: Partial<NailSpaQaBridge> = {
    bookComment(text: string, nickname = 'QA Guest'): void {
      qaCommentCounter += 1;
      queueEngine.handleComment({ id: `${QA_VIEWER_PREFIX}_${qaCommentCounter}`, nickname }, text);
    },
    addFourGuests(): void {
      queueEngine.enqueueBulkTestOrders(4);
    },
    completeNow(): void {
      queueEngine.completeNow();
    },
    nextCustomer(): void {
      queueEngine.nextCustomer();
    },
    reset(): void {
      queueEngine.resetEmpty();
      qaTelemetry.resetPeakErrors();
    },
    resetPeakErrors(): void {
      qaTelemetry.resetPeakErrors();
    },
    getTelemetry: readSnapshot,
    navAudit: readNavAudit,
  };

  const keys: (keyof QaTelemetrySnapshot)[] = [
    'fps',
    'drawCalls',
    'triangles',
    'activeServiceId',
    'activeStepId',
    'queueLength',
    'leavingCount',
    'footFloorError',
    'footFloorPeakError',
    'serviceContactError',
    'serviceContactPeakError',
    'doorAngleDeg',
    'cameraPosition',
    'cameraFov',
    'zoomScale',
    'walkStepReversals',
    'yawJitterFlips',
    'yawShakeFlips',
    'walkingFrames',
    'minAgentGapM',
  ];

  for (const key of keys) {
    Object.defineProperty(bridge, key, {
      enumerable: true,
      get: () => readSnapshot()[key],
    });
  }

  return bridge as NailSpaQaBridge;
}

/** Attaches `window.__NAIL_SPA_QA__` idempotently so live metrics and test commands are accessible in QA checks. */
export function attachQaGlobal(): () => void {
  if (typeof window === 'undefined') return () => {};
  window.__NAIL_SPA_QA__ = createQaBridge();
  return () => {
    delete window.__NAIL_SPA_QA__;
  };
}
