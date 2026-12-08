import { VFX_CONFIG } from '../../../shared/constants/clashConfig';

export const PARTICLE_KIND = {
  SMOKE_DUST: 0,
  STRETCHED_SPARK: 1,
  ENERGY_DEBRIS: 2,
} as const;

export type ParticleKind = (typeof PARTICLE_KIND)[keyof typeof PARTICLE_KIND];

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: ParticleKind;
  drag: number;
  gravity: number;
}

const MAX_PARTICLES = VFX_CONFIG.PARTICLE_POOL_SIZE;
const DEFAULT_DRAG = 0.95;

/**
 * Zero-GC 180-slot particle pool for:
 * - Velocity-stretched anime clash sparks (additive 'lighter', zero shadowBlur)
 * - Angular glowing energy debris shards
 * - Skid dust & impact energy smoke puffs
 */
export class ParticlePool {
  private readonly particles: Particle[];

  constructor() {
    this.particles = new Array<Particle>(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#ffffff',
        alpha: 1,
        life: 0,
        maxLife: 1,
        kind: PARTICLE_KIND.STRETCHED_SPARK,
        drag: DEFAULT_DRAG,
        gravity: 0,
      };
    }
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    kind: ParticleKind = PARTICLE_KIND.STRETCHED_SPARK,
    drag = DEFAULT_DRAG,
    gravity = 0
  ): boolean {
    let targetIndex = -1;
    let oldestProgress = -1;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        targetIndex = i;
        break;
      }
      const progress = p.life / p.maxLife;
      if (progress > oldestProgress) {
        oldestProgress = progress;
        targetIndex = i;
      }
    }

    if (targetIndex < 0) return false;

    const slot = this.particles[targetIndex];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.color = color;
    slot.alpha = 1.0;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.kind = kind;
    slot.drag = drag;
    slot.gravity = gravity;
    return true;
  }

  public update(deltaSeconds: number): void {
    const stepScale = deltaSeconds * 60;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.life += deltaSeconds;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      p.vy += p.gravity * stepScale;
      p.x += p.vx * stepScale;
      p.y += p.vy * stepScale;

      if (p.drag < 1) {
        const damping = Math.pow(p.drag, stepScale);
        p.vx *= damping;
        p.vy *= damping;
      }

      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Pass 1: Skid dust & energy smoke puffs (expanding soft clouds)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active || p.kind !== PARTICLE_KIND.SMOKE_DUST || p.alpha <= 0) continue;

      const expand = 0.75 + (1 - p.alpha) * 1.15;
      ctx.globalAlpha = p.alpha * 0.65;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * expand, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass 2: Additive velocity-stretched sparks & glowing energy debris (zero shadowBlur)
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active || p.kind === PARTICLE_KIND.SMOKE_DUST || p.alpha <= 0) continue;

      if (p.kind === PARTICLE_KIND.STRETCHED_SPARK) {
        // Stretch length proportional to velocity for razor-sharp anime impact sparks
        const stretch = 3.2;
        const tailX = p.x - p.vx * stretch;
        const tailY = p.y - p.vy * stretch;

        // Outer colored glow streak
        ctx.globalAlpha = p.alpha * 0.65;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 1.9;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Blazing white inner streak
        ctx.globalAlpha = p.alpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, p.size * 0.65);
        ctx.beginPath();
        ctx.moveTo(tailX + (p.x - tailX) * 0.35, tailY + (p.y - tailY) * 0.35);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        continue;
      }

      // ENERGY_DEBRIS: glowing rotated diamond shard
      const r = p.size * (0.5 + p.alpha * 0.6);
      ctx.globalAlpha = p.alpha * 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r * 1.4);
      ctx.lineTo(p.x + r, p.y);
      ctx.lineTo(p.x, p.y + r * 1.4);
      ctx.lineTo(p.x - r, p.y);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  public clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
    }
  }
}
