import { VFX_CONFIG } from '../../../shared/constants/clashConfig';

interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  startRadius: number;
  maxRadius: number;
  lineWidth: number;
  color: string;
  elapsed: number;
  duration: number;
  delay: number;
}

interface HomingOrb {
  active: boolean;
  /** 0 = flying along Bezier curve, 1 = small impact flash burst on arrival */
  phase: 0 | 1;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  targetX: number;
  targetY: number;
  color: string;
  size: number;
  elapsed: number;
  duration: number;
  trailX: Float32Array;
  trailY: Float32Array;
  trailCount: number;
}

interface LightningBolt {
  active: boolean;
  pointsX: Float32Array;
  pointsY: Float32Array;
  pointCount: number;
  color: string;
  lineWidth: number;
  elapsed: number;
  duration: number;
}

interface AmbientEmber {
  /** 0 = LEFT half ember, 1 = RIGHT half ember */
  side: 0 | 1;
  /** Normalized 0..1 position inside its side's territory */
  u: number;
  yNorm: number;
  speedU: number;
  speedY: number;
  size: number;
  phase: number;
}

const MAX_SHOCKWAVES = VFX_CONFIG.SHOCKWAVE_POOL_SIZE;
const MAX_ORBS = VFX_CONFIG.ORB_POOL_SIZE;
const ORB_TRAIL_POINTS = VFX_CONFIG.ORB_TRAIL_POINTS;
const ORB_FLASH_DURATION_SEC = 0.14;
const MAX_LIGHTNING = VFX_CONFIG.LIGHTNING_POOL_SIZE;
const LIGHTNING_POINTS = VFX_CONFIG.LIGHTNING_SEGMENTS + 1;
const EMBER_COUNT = VFX_CONFIG.AMBIENT_EMBER_COUNT;

/**
 * Zero-GC expanding shockwave ring pool for Super Beam & full-screen Ultimate Clash double rings.
 */
export class ShockwavePool {
  private readonly waves: Shockwave[];

  constructor() {
    this.waves = new Array<Shockwave>(MAX_SHOCKWAVES);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      this.waves[i] = {
        active: false,
        x: 0,
        y: 0,
        startRadius: 24,
        maxRadius: 280,
        lineWidth: 10,
        color: '#ffffff',
        elapsed: 0,
        duration: 0.4,
        delay: 0,
      };
    }
  }

  public spawn(
    x: number,
    y: number,
    startRadius: number,
    maxRadius: number,
    lineWidth: number,
    color: string,
    duration: number,
    delay = 0
  ): boolean {
    let targetIndex = -1;
    let oldestProgress = -1;

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const w = this.waves[i];
      if (!w.active) {
        targetIndex = i;
        break;
      }
      const progress = w.elapsed / w.duration;
      if (progress > oldestProgress) {
        oldestProgress = progress;
        targetIndex = i;
      }
    }

    if (targetIndex < 0) return false;

    const slot = this.waves[targetIndex];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.startRadius = startRadius;
    slot.maxRadius = maxRadius;
    slot.lineWidth = lineWidth;
    slot.color = color;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.delay = delay;
    return true;
  }

  public update(deltaSeconds: number): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const w = this.waves[i];
      if (!w.active) continue;

      if (w.delay > 0) {
        w.delay -= deltaSeconds;
        continue;
      }

      w.elapsed += deltaSeconds;
      if (w.elapsed >= w.duration) {
        w.active = false;
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const w = this.waves[i];
      if (!w.active || w.delay > 0) continue;

      const t = Math.min(1, w.elapsed / w.duration);
      const easeOut = 1 - (1 - t) * (1 - t) * (1 - t);
      const radius = w.startRadius + (w.maxRadius - w.startRadius) * easeOut;
      const alpha = Math.max(0, (1 - t) * (1 - t * 0.3));
      const strokeWidth = Math.max(1.5, w.lineWidth * (1 - t * 0.7));

      // Wide additive glow halo
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = strokeWidth * 2.8;
      ctx.beginPath();
      ctx.arc(w.x, w.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner blazing white plasma rim
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = strokeWidth * 0.75;
      ctx.beginPath();
      ctx.arc(w.x, w.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  public clear(): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      this.waves[i].active = false;
    }
  }
}

/**
 * Zero-GC Homing Energy Orb pool (36 slots) for Chat/Like interactions:
 * curves along a Bezier trajectory from Avatar/Badge into fighter or Clash Core
 * with a glowing 4-point trail and a crisp starburst flash on impact.
 */
export class OrbPool {
  private readonly orbs: HomingOrb[];

  constructor() {
    this.orbs = new Array<HomingOrb>(MAX_ORBS);
    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbs[i] = {
        active: false,
        phase: 0,
        startX: 0,
        startY: 0,
        ctrlX: 0,
        ctrlY: 0,
        targetX: 0,
        targetY: 0,
        color: '#ffffff',
        size: 6,
        elapsed: 0,
        duration: VFX_CONFIG.ORB_FLIGHT_SECONDS,
        trailX: new Float32Array(ORB_TRAIL_POINTS),
        trailY: new Float32Array(ORB_TRAIL_POINTS),
        trailCount: 0,
      };
    }
  }

  public spawn(
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
    color: string,
    size: number,
    arcLiftY = -80,
    duration: number = VFX_CONFIG.ORB_FLIGHT_SECONDS
  ): boolean {
    let targetIndex = -1;
    let oldestProgress = -1;

    for (let i = 0; i < MAX_ORBS; i++) {
      const b = this.orbs[i];
      if (!b.active) {
        targetIndex = i;
        break;
      }
      const progress = b.elapsed / b.duration;
      if (progress > oldestProgress) {
        oldestProgress = progress;
        targetIndex = i;
      }
    }

    if (targetIndex < 0) return false;

    const slot = this.orbs[targetIndex];
    slot.active = true;
    slot.phase = 0;
    slot.startX = startX;
    slot.startY = startY;
    slot.ctrlX = (startX + targetX) * 0.5 + (Math.random() - 0.5) * 90;
    slot.ctrlY = (startY + targetY) * 0.5 + arcLiftY;
    slot.targetX = targetX;
    slot.targetY = targetY;
    slot.color = color;
    slot.size = size;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.trailX[0] = startX;
    slot.trailY[0] = startY;
    slot.trailCount = 1;
    return true;
  }

  public update(deltaSeconds: number): void {
    for (let i = 0; i < MAX_ORBS; i++) {
      const b = this.orbs[i];
      if (!b.active) continue;

      b.elapsed += deltaSeconds;

      if (b.phase === 1) {
        if (b.elapsed >= ORB_FLASH_DURATION_SEC) {
          b.active = false;
        }
        continue;
      }

      if (b.elapsed >= b.duration) {
        // Transition to arrival impact flash at target coordinates
        b.phase = 1;
        b.elapsed = 0;
        continue;
      }

      const rawT = b.elapsed / b.duration;
      const t = rawT * rawT;
      const inv = 1 - t;
      const curX = inv * inv * b.startX + 2 * inv * t * b.ctrlX + t * t * b.targetX;
      const curY = inv * inv * b.startY + 2 * inv * t * b.ctrlY + t * t * b.targetY;

      const nextCount = Math.min(ORB_TRAIL_POINTS, b.trailCount + 1);
      for (let k = nextCount - 1; k > 0; k--) {
        b.trailX[k] = b.trailX[k - 1];
        b.trailY[k] = b.trailY[k - 1];
      }
      b.trailX[0] = curX;
      b.trailY[0] = curY;
      b.trailCount = nextCount;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < MAX_ORBS; i++) {
      const b = this.orbs[i];
      if (!b.active) continue;

      if (b.phase === 1) {
        // Crisp arrival flash burst (ring + 4-point cross flare)
        const t = b.elapsed / ORB_FLASH_DURATION_SEC;
        const alpha = Math.max(0, 1 - t);
        const radius = b.size * (1.8 + t * 3.8);

        ctx.globalAlpha = alpha * 0.75;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 3.2 * alpha;
        ctx.beginPath();
        ctx.arc(b.targetX, b.targetY, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(b.targetX - radius * 1.15, b.targetY);
        ctx.lineTo(b.targetX + radius * 1.15, b.targetY);
        ctx.moveTo(b.targetX, b.targetY - radius * 1.15);
        ctx.lineTo(b.targetX, b.targetY + radius * 1.15);
        ctx.stroke();
        continue;
      }

      if (b.trailCount === 0) continue;

      // Glowing 4-point fading energy tail
      for (let k = b.trailCount - 1; k >= 1; k--) {
        const fade = 1 - k / ORB_TRAIL_POINTS;
        ctx.globalAlpha = fade * 0.72;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = Math.max(1.8, b.size * 1.75 * fade);
        ctx.beginPath();
        ctx.moveTo(b.trailX[k], b.trailY[k]);
        ctx.lineTo(b.trailX[k - 1], b.trailY[k - 1]);
        ctx.stroke();
      }

      const headX = b.trailX[0];
      const headY = b.trailY[0];

      // Outer team-color bloom
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(headX, headY, b.size * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright core
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(headX, headY, b.size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  public clear(): void {
    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbs[i].active = false;
    }
  }
}

/**
 * Zero-GC procedural lightning pool (18 slots) for jagged electric bolts lashing out
 * from the Clash Core, along the dividing border, and on Ultimate detonation.
 */
export class LightningPool {
  private readonly bolts: LightningBolt[];

  constructor() {
    this.bolts = new Array<LightningBolt>(MAX_LIGHTNING);
    for (let i = 0; i < MAX_LIGHTNING; i++) {
      this.bolts[i] = {
        active: false,
        pointsX: new Float32Array(LIGHTNING_POINTS),
        pointsY: new Float32Array(LIGHTNING_POINTS),
        pointCount: LIGHTNING_POINTS,
        color: '#ffffff',
        lineWidth: 2.5,
        elapsed: 0,
        duration: 0.14,
      };
    }
  }

  public spawn(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    color: string,
    amplitude = 20,
    lineWidth = 2.6,
    duration = 0.13
  ): boolean {
    let targetIndex = -1;
    let oldestProgress = -1;

    for (let i = 0; i < MAX_LIGHTNING; i++) {
      const bolt = this.bolts[i];
      if (!bolt.active) {
        targetIndex = i;
        break;
      }
      const progress = bolt.elapsed / bolt.duration;
      if (progress > oldestProgress) {
        oldestProgress = progress;
        targetIndex = i;
      }
    }

    if (targetIndex < 0) return false;

    const slot = this.bolts[targetIndex];
    const dx = endX - startX;
    const dy = endY - startY;
    const len = Math.max(1, Math.hypot(dx, dy));
    // Unit perpendicular vector for jagged displacement
    const perpX = -dy / len;
    const perpY = dx / len;
    const segments = LIGHTNING_POINTS - 1;

    for (let i = 0; i < LIGHTNING_POINTS; i++) {
      const t = i / segments;
      let offset = 0;
      if (i > 0 && i < segments) {
        const envelope = Math.sin(t * Math.PI);
        offset = (Math.random() - 0.5) * 2 * amplitude * envelope;
      }
      slot.pointsX[i] = startX + dx * t + perpX * offset;
      slot.pointsY[i] = startY + dy * t + perpY * offset;
    }

    slot.active = true;
    slot.pointCount = LIGHTNING_POINTS;
    slot.color = color;
    slot.lineWidth = lineWidth;
    slot.elapsed = 0;
    slot.duration = duration;
    return true;
  }

  public update(deltaSeconds: number): void {
    for (let i = 0; i < MAX_LIGHTNING; i++) {
      const bolt = this.bolts[i];
      if (!bolt.active) continue;
      bolt.elapsed += deltaSeconds;
      if (bolt.elapsed >= bolt.duration) {
        bolt.active = false;
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < MAX_LIGHTNING; i++) {
      const bolt = this.bolts[i];
      if (!bolt.active) continue;

      const alpha = Math.max(0, 1 - bolt.elapsed / bolt.duration);

      // Layer 1: Additive colored outer electric glow
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = bolt.color;
      ctx.lineWidth = bolt.lineWidth * 2.6;
      ctx.beginPath();
      ctx.moveTo(bolt.pointsX[0], bolt.pointsY[0]);
      for (let p = 1; p < bolt.pointCount; p++) {
        ctx.lineTo(bolt.pointsX[p], bolt.pointsY[p]);
      }
      ctx.stroke();

      // Layer 2: Blazing white jagged bolt core
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = bolt.lineWidth * 0.85;
      ctx.stroke();
    }

    ctx.restore();
  }

  public clear(): void {
    for (let i = 0; i < MAX_LIGHTNING; i++) {
      this.bolts[i].active = false;
    }
  }
}

/**
 * Zero-GC pool of continuous floating ambient embers across both arena halves so the
 * background always feels energized and alive.
 */
export class AmbientEmberPool {
  private readonly embers: AmbientEmber[];

  constructor() {
    this.embers = new Array<AmbientEmber>(EMBER_COUNT);
    for (let i = 0; i < EMBER_COUNT; i++) {
      const side: 0 | 1 = i < EMBER_COUNT / 2 ? 0 : 1;
      this.embers[i] = {
        side,
        u: Math.random(),
        yNorm: Math.random(),
        speedU: 0.08 + Math.random() * 0.14,
        speedY: -(0.04 + Math.random() * 0.08),
        size: 1.8 + Math.random() * 2.8,
        phase: Math.random() * Math.PI * 2,
      };
    }
  }

  public update(deltaSeconds: number, speedMultiplier = 1): void {
    const dt = deltaSeconds * speedMultiplier;
    for (let i = 0; i < EMBER_COUNT; i++) {
      const e = this.embers[i];
      // Drift from outer edges inward toward the clash border & slightly upward
      e.u += e.speedU * dt;
      e.yNorm += e.speedY * dt;
      if (e.u > 1) {
        e.u -= 1;
        e.yNorm = Math.random();
      }
      if (e.yNorm < 0) {
        e.yNorm += 1;
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    clashX: number,
    time: number,
    leftColor: string,
    rightColor: string
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < EMBER_COUNT; i++) {
      const e = this.embers[i];
      const isLeft = e.side === 0;
      const x = isLeft
        ? e.u * Math.max(20, clashX - 8)
        : width - e.u * Math.max(20, width - clashX - 8);
      const y = e.yNorm * height + Math.sin(time * 4 + e.phase) * 10;
      // Fade in smoothly from edge and brighten near the battle line
      const alpha = Math.sin(e.u * Math.PI) * 0.72;
      if (alpha <= 0.04) continue;

      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = isLeft ? leftColor : rightColor;
      ctx.beginPath();
      ctx.arc(x, y, e.size * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, e.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
