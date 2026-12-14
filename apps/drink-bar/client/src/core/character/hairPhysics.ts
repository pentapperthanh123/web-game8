import { CHARACTER_RIG } from '@shared/config';
import { limbDirX, limbDirY, transformRotation } from './transform2d';
import type { CharacterBasePalette, HairConfig, HairStrandConfig, WorldTransform } from './types';

/**
 * Spring-damper hair: every strand is a chain of angular springs hanging from the head. Each frame the head's
 * stage acceleration swings the chains (inertia), gravity pulls them down and a spring pulls each segment back
 * toward its rest angle. Typed arrays are allocated once per character; stepping allocates nothing.
 */

/** A segment never swings further than this from its rest angle (rad). */
const MAX_SWING_RAD = 1.35;
/** Inertia is read over an effective pendulum length of this many segments. */
const INERTIA_LENGTH_SEGMENTS = 2;
/** Loose accessory pendulum (pompom, scarf tail): length (px) and spring relative to the hair. */
const ACCESSORY = { LENGTH_PX: 22, STIFFNESS_SCALE: 0.7, MAX_SWING_RAD: 0.9 } as const;
/** Head acceleration is low-passed so one jerky frame does not whip the hair. */
const ACCEL_SMOOTHING = 0.5;
const TAU = Math.PI * 2;

export interface HairChainState {
  readonly config: HairStrandConfig;
  /** Absolute limb angle of each segment (0 = down). */
  readonly angles: Float32Array;
  readonly velocities: Float32Array;
  /** Stage-space joint positions (x, y pairs; segmentCount + 1 points). */
  readonly points: Float32Array;
}

export interface HairPhysicsState {
  readonly chains: readonly HairChainState[];
  initialized: boolean;
  prevX: number;
  prevY: number;
  velX: number;
  velY: number;
  accX: number;
  accY: number;
  /** Loose accessory swing (rad) for skins: pompoms, scarf tails, ribbons. */
  swingRad: number;
  swingVel: number;
}

export function createHairPhysics(config: Readonly<HairConfig>): HairPhysicsState {
  const chains: HairChainState[] = config.strands.map((strand) => ({
    config: strand,
    angles: new Float32Array(strand.segmentCount),
    velocities: new Float32Array(strand.segmentCount),
    points: new Float32Array((strand.segmentCount + 1) * 2),
  }));
  return {
    chains,
    initialized: false,
    prevX: 0,
    prevY: 0,
    velX: 0,
    velY: 0,
    accX: 0,
    accY: 0,
    swingRad: 0,
    swingVel: 0,
  };
}

export function resetHairPhysics(state: HairPhysicsState): void {
  state.initialized = false;
  state.velX = 0;
  state.velY = 0;
  state.accX = 0;
  state.accY = 0;
  state.swingRad = 0;
  state.swingVel = 0;
  for (let c = 0; c < state.chains.length; c += 1) {
    state.chains[c].velocities.fill(0);
  }
}

function placeChain(chain: HairChainState, head: Readonly<WorldTransform>): void {
  const cfg = chain.config;
  const pts = chain.points;
  pts[0] = head.a * cfg.anchorX + head.c * cfg.anchorY + head.e;
  pts[1] = head.b * cfg.anchorX + head.d * cfg.anchorY + head.f;
  const len = cfg.segmentLength * Math.hypot(head.a, head.b);
  for (let i = 0; i < cfg.segmentCount; i += 1) {
    const a = chain.angles[i];
    pts[(i + 1) * 2] = pts[i * 2] + limbDirX(a) * len;
    pts[(i + 1) * 2 + 1] = pts[i * 2 + 1] + limbDirY(a) * len;
  }
}

function settleChain(chain: HairChainState, headRot: number): void {
  const rest = headRot + chain.config.restAngle;
  chain.angles.fill(rest);
  chain.velocities.fill(0);
}

function integrateChain(
  chain: HairChainState,
  config: Readonly<HairConfig>,
  headRot: number,
  accX: number,
  accY: number,
  dt: number
): void {
  const cfg = chain.config;
  const len = Math.max(1, cfg.segmentLength * INERTIA_LENGTH_SEGMENTS);
  for (let i = 0; i < cfg.segmentCount; i += 1) {
    const rest = i === 0 ? headRot + cfg.restAngle : chain.angles[i - 1];
    const angle = chain.angles[i];
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    // Gravity toward hanging down, the pivot's acceleration felt as inertia, spring to rest, damping
    const torque =
      (-config.gravity * sin) / len +
      (accX * cos + accY * sin) / len -
      config.stiffness * (angle - rest) -
      config.damping * chain.velocities[i];
    chain.velocities[i] += torque * dt;
    let next = angle + chain.velocities[i] * dt;
    if (next - rest > MAX_SWING_RAD) {
      next = rest + MAX_SWING_RAD;
      chain.velocities[i] = 0;
    } else if (next - rest < -MAX_SWING_RAD) {
      next = rest - MAX_SWING_RAD;
      chain.velocities[i] = 0;
    }
    chain.angles[i] = next;
  }
}

function integrateAccessory(state: HairPhysicsState, config: Readonly<HairConfig>, dt: number): void {
  const angle = state.swingRad;
  const torque =
    (-config.gravity * Math.sin(angle)) / ACCESSORY.LENGTH_PX +
    (state.accX * Math.cos(angle) + state.accY * Math.sin(angle)) / ACCESSORY.LENGTH_PX -
    config.stiffness * ACCESSORY.STIFFNESS_SCALE * angle -
    config.damping * state.swingVel;
  state.swingVel += torque * dt;
  state.swingRad = Math.max(-ACCESSORY.MAX_SWING_RAD, Math.min(ACCESSORY.MAX_SWING_RAD, angle + state.swingVel * dt));
}

/** Advances every hair chain (and the accessory swing) by `dtSec` following the head bone. */
export function stepHairPhysics(
  state: HairPhysicsState,
  config: Readonly<HairConfig>,
  head: Readonly<WorldTransform>,
  dtSec: number
): void {
  const headRot = transformRotation(head);
  const x = head.e;
  const y = head.f;
  if (!state.initialized || dtSec <= 0) {
    for (let c = 0; c < state.chains.length; c += 1) settleChain(state.chains[c], headRot);
    state.prevX = x;
    state.prevY = y;
    state.velX = 0;
    state.velY = 0;
    state.accX = 0;
    state.accY = 0;
    state.initialized = true;
  } else {
    const dt = Math.min(CHARACTER_RIG.PHYSICS_MAX_DT_SEC, dtSec);
    const velX = (x - state.prevX) / dt;
    const velY = (y - state.prevY) / dt;
    state.accX += ((velX - state.velX) / dt - state.accX) * ACCEL_SMOOTHING;
    state.accY += ((velY - state.velY) / dt - state.accY) * ACCEL_SMOOTHING;
    state.velX = velX;
    state.velY = velY;
    state.prevX = x;
    state.prevY = y;
    const sub = CHARACTER_RIG.PHYSICS_SUBSTEPS;
    const h = dt / sub;
    for (let s = 0; s < sub; s += 1) {
      for (let c = 0; c < state.chains.length; c += 1) {
        integrateChain(state.chains[c], config, headRot, state.accX, state.accY, h);
      }
      integrateAccessory(state, config, h);
    }
  }
  for (let c = 0; c < state.chains.length; c += 1) placeChain(state.chains[c], head);
}

/** Average swing of the strands from their rest angle (rad): drives the bangs sway. */
export function resolveHairSwing(state: Readonly<HairPhysicsState>, head: Readonly<WorldTransform>): number {
  const headRot = transformRotation(head);
  let sum = 0;
  let count = 0;
  for (let c = 0; c < state.chains.length; c += 1) {
    const chain = state.chains[c];
    if (chain.config.segmentCount === 0) continue;
    sum += chain.angles[0] - (headRot + chain.config.restAngle);
    count += 1;
  }
  return count > 0 ? sum / count : 0;
}

function drawLobe(ctx: CanvasRenderingContext2D, chain: HairChainState, scale: number): void {
  const n = chain.config.segmentCount;
  ctx.beginPath();
  ctx.arc(chain.points[n * 2], chain.points[n * 2 + 1], chain.config.lobeRadius * scale, 0, TAU);
  ctx.fill();
  ctx.stroke();
}

/** Tapered ribbon through the chain points (root wide, tip narrow, rounded tip). */
function traceLock(ctx: CanvasRenderingContext2D, chain: HairChainState, scale: number): void {
  const cfg = chain.config;
  const pts = chain.points;
  const n = cfg.segmentCount;
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const a = chain.angles[Math.min(i, n - 1)];
    const w = (cfg.widthStart + (cfg.widthEnd - cfg.widthStart) * (i / n)) * 0.5 * scale;
    // Normal of a limb angle points to its screen-right side
    const nx = Math.cos(a) * w;
    const ny = Math.sin(a) * w;
    if (i === 0) ctx.moveTo(pts[0] + nx, pts[1] + ny);
    else ctx.lineTo(pts[i * 2] + nx, pts[i * 2 + 1] + ny);
  }
  const tipAngle = chain.angles[n - 1];
  const tipR = cfg.widthEnd * 0.5 * scale;
  ctx.arc(pts[n * 2], pts[n * 2 + 1], tipR, tipAngle, tipAngle + Math.PI, false);
  for (let i = n; i >= 0; i -= 1) {
    const a = chain.angles[Math.min(i, n - 1)];
    const w = (cfg.widthStart + (cfg.widthEnd - cfg.widthStart) * (i / n)) * 0.5 * scale;
    ctx.lineTo(pts[i * 2] - Math.cos(a) * w, pts[i * 2 + 1] - Math.sin(a) * w);
  }
  ctx.closePath();
}

/** Draws the strands of one layer (stage space: call without the head transform). */
export function drawHairStrands(
  ctx: CanvasRenderingContext2D,
  state: Readonly<HairPhysicsState>,
  layer: 'back' | 'front',
  palette: Readonly<CharacterBasePalette>,
  scale: number,
  outlineWidth: number
): void {
  ctx.fillStyle = palette.hairMain;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = outlineWidth;
  ctx.lineJoin = 'round';
  for (let c = 0; c < state.chains.length; c += 1) {
    const chain = state.chains[c];
    if (chain.config.layer !== layer || chain.config.segmentCount === 0) continue;
    if (chain.config.kind === 'lobe') {
      drawLobe(ctx, chain, scale);
      continue;
    }
    traceLock(ctx, chain, scale);
    ctx.fill();
    ctx.stroke();
    // Soft highlight streak along the lock
    const pts = chain.points;
    const mid = Math.max(1, Math.floor(chain.config.segmentCount * 0.6));
    ctx.save();
    ctx.strokeStyle = palette.hairHighlight;
    ctx.lineWidth = Math.max(1.4, chain.config.widthEnd * 0.4 * scale);
    ctx.beginPath();
    ctx.moveTo(pts[2], pts[3]);
    ctx.lineTo(pts[mid * 2], pts[mid * 2 + 1]);
    ctx.stroke();
    ctx.restore();
  }
}
