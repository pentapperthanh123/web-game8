import { DRINK_BAR_PALETTE, STAGE_METRICS } from '@shared/config';
import {
  CUP1_CX,
  CUP2_CX,
  CUP_BOTTOM_HALF_W,
  CUP_BOTTOM_Y,
  CUP_TOP_HALF_W,
  CUP_TOP_Y,
} from './brewEffects';

export type ParticleKind =
  | 'bubble'
  | 'droplet'
  | 'sparkle'
  | 'confetti'
  | 'heart'
  | 'star'
  | 'wave_trail'
  | 'note'
  /** Ninja mini smoke puff (a chibi "💨" cloud that swells and fades). */
  | 'smoke';
export type ParticleTag = 'brew' | 'dance';
export type CupStationId = 1 | 2;

interface PooledParticle {
  active: boolean;
  tag: ParticleTag;
  cupId: CupStationId;
  boundedToCup: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vRot: number;
}

const DANCE_STAGE_BOUNDS = {
  MIN_X: 110,
  MAX_X: 610,
  MIN_Y: 196,
  MAX_Y: STAGE_METRICS.COUNTER_TOP_Y + 8,
} as const;

const CONFETTI_COLORS: readonly string[] = [
  '#F7C95B',
  '#F49E60',
  '#A7D397',
  '#F0788C',
  '#7FC8D9',
];

/** Extra confetti pieces per +1 of a big gift's burst scale (scale 2 = 12 extra pieces). */
const EXTRA_CONFETTI_PER_SCALE = 12;

function getCupCenterX(cupId: CupStationId): number {
  return cupId === 2 ? CUP2_CX : CUP1_CX;
}

export class DrinkBarParticlePool {
  private readonly pool: PooledParticle[];
  private cursor = 0;

  constructor(capacity: number = STAGE_METRICS.MAX_PARTICLES) {
    this.pool = [];
    for (let i = 0; i < capacity; i += 1) {
      this.pool.push({
        active: false,
        tag: 'brew',
        cupId: 1,
        boundedToCup: true,
        minX: CUP1_CX - CUP_BOTTOM_HALF_W,
        maxX: CUP1_CX + CUP_BOTTOM_HALF_W,
        minY: CUP_TOP_Y,
        maxY: CUP_BOTTOM_Y,
        kind: 'bubble',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        life: 0,
        maxLife: 1,
        color: '#FFFFFF',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private countFreeSlots(): number {
    let free = 0;
    for (let i = 0; i < this.pool.length; i += 1) {
      if (!this.pool[i].active) free += 1;
    }
    return free;
  }

  private acquireSlot(): PooledParticle {
    const len = this.pool.length;
    for (let i = 0; i < len; i += 1) {
      const idx = (this.cursor + i) % len;
      if (!this.pool[idx].active) {
        this.cursor = (idx + 1) % len;
        return this.pool[idx];
      }
    }
    const recycled = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % len;
    return recycled;
  }

  public spawn(
    kind: ParticleKind,
    cupId: CupStationId,
    boundedToCup: boolean,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string
  ): void {
    const cupCx = getCupCenterX(cupId);
    const halfSpan = boundedToCup ? CUP_BOTTOM_HALF_W - 4 : CUP_TOP_HALF_W + 24;
    const minX = cupCx - halfSpan;
    const maxX = cupCx + halfSpan;
    const minY = boundedToCup ? CUP_TOP_Y + 6 : CUP_TOP_Y - 70;
    const maxY = CUP_BOTTOM_Y - 6;

    const p = this.acquireSlot();
    p.active = true;
    p.tag = 'brew';
    p.cupId = cupId;
    p.boundedToCup = boundedToCup;
    p.minX = minX;
    p.maxX = maxX;
    p.minY = minY;
    p.maxY = maxY;
    p.kind = kind;
    p.x = Math.max(minX, Math.min(maxX, x));
    p.y = Math.max(minY, Math.min(maxY, y));
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 4;
  }

  public spawnDanceParticle(
    kind: 'heart' | 'sparkle' | 'star' | 'wave_trail' | 'note' | 'confetti' | 'smoke',
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string
  ): void {
    const p = this.acquireSlot();
    p.active = true;
    p.tag = 'dance';
    p.cupId = 1;
    p.boundedToCup = false;
    p.minX = DANCE_STAGE_BOUNDS.MIN_X;
    p.maxX = DANCE_STAGE_BOUNDS.MAX_X;
    p.minY = DANCE_STAGE_BOUNDS.MIN_Y;
    p.maxY = DANCE_STAGE_BOUNDS.MAX_Y;
    p.kind = kind;
    p.x = Math.max(p.minX, Math.min(p.maxX, x));
    p.y = Math.max(p.minY, Math.min(p.maxY, y));
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    // Trails and smoke point along their flight (the smoke's speed dashes trail behind it)
    const isDirected = kind === 'wave_trail' || kind === 'smoke';
    p.rotation = isDirected ? Math.atan2(vy, vx) : (Math.random() - 0.5) * 0.35;
    p.vRot = isDirected ? 0 : (Math.random() - 0.5) * 2.4;
  }

  public clearDanceParticles(): void {
    const len = this.pool.length;
    for (let i = 0; i < len; i += 1) {
      if (this.pool[i].tag === 'dance') {
        this.pool[i].active = false;
      }
    }
  }

  public emitNekoBellSparkles(bellX: number, bellY: number): void {
    const count = 2;
    for (let i = 0; i < count; i += 1) {
      const side = i === 0 ? -1 : 1;
      const p = this.acquireSlot();
      p.active = true;
      p.tag = 'brew';
      p.cupId = 1;
      p.boundedToCup = false;
      p.minX = bellX - 36;
      p.maxX = bellX + 36;
      p.minY = bellY - 40;
      p.maxY = bellY + 24;
      p.kind = 'sparkle';
      p.x = bellX + side * (7 + Math.random() * 5);
      p.y = bellY - 2 + (Math.random() - 0.5) * 4;
      p.vx = side * (16 + Math.random() * 14);
      p.vy = -(22 + Math.random() * 16);
      p.size = 3.6 + Math.random() * 1.1;
      p.life = 0.72;
      p.maxLife = 0.72;
      p.color = i === 0 ? DRINK_BAR_PALETTE.VIP_GOLD : DRINK_BAR_PALETTE.SIGNATURE_GLOW;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 3.5;
    }
  }

  public emitCounterCleanSparkles(x: number, y: number): void {
    const count = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i += 1) {
      const p = this.acquireSlot();
      p.active = true;
      p.tag = 'brew';
      p.cupId = 1;
      p.boundedToCup = false;
      p.minX = x - 40;
      p.maxX = x + 40;
      p.minY = y - 30;
      p.maxY = y + 15;
      p.kind = 'sparkle';
      p.x = x + (Math.random() - 0.5) * 26;
      p.y = y - 2 + (Math.random() - 0.5) * 6;
      p.vx = (Math.random() - 0.5) * 16;
      p.vy = -(14 + Math.random() * 16);
      p.size = 2.8 + Math.random() * 1.4;
      p.life = 0.55;
      p.maxLife = 0.55;
      p.color = i % 2 === 0 ? DRINK_BAR_PALETTE.VIP_GOLD : '#FFF9E6';
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 3.0;
    }
  }

  public emitBubblePop(x: number, y: number): void {
    const count = 2;
    for (let i = 0; i < count; i += 1) {
      const p = this.acquireSlot();
      p.active = true;
      p.tag = 'brew';
      p.cupId = 1;
      p.boundedToCup = false;
      p.minX = x - 30;
      p.maxX = x + 30;
      p.minY = y - 25;
      p.maxY = y + 25;
      p.kind = 'bubble';
      p.x = x + (i === 0 ? -4 : 4);
      p.y = y + (Math.random() - 0.5) * 4;
      p.vx = (i === 0 ? -1 : 1) * (18 + Math.random() * 12);
      p.vy = -(10 + Math.random() * 14);
      p.size = 2.2 + Math.random() * 1.2;
      p.life = 0.35;
      p.maxLife = 0.35;
      p.color = '#E8F7FA';
      p.rotation = 0;
      p.vRot = 0;
    }
  }

  public emitAmbientPour(
    cupId: CupStationId,
    liquidSurfaceY: number,
    accentColor: string,
    isFast: boolean,
    isSodaFizz: boolean
  ): void {
    const chance = isSodaFizz || isFast ? 0.65 : 0.3;
    if (Math.random() > chance) return;

    const cupCx = getCupCenterX(cupId);
    const liquidTop = Math.max(CUP_TOP_Y + 10, Math.min(CUP_BOTTOM_Y - 10, liquidSurfaceY));
    const liquidSpan = Math.max(10, CUP_BOTTOM_Y - 8 - liquidTop);
    const offsetX = (Math.random() - 0.5) * (CUP_BOTTOM_HALF_W * 1.4);

    // Only emit fizzy gas bubbles for sparkling Soda; other drinks emit subtle splash droplets only
    if (isSodaFizz) {
      this.spawn(
        'bubble',
        cupId,
        true,
        cupCx + offsetX,
        liquidTop + Math.random() * liquidSpan,
        (Math.random() - 0.5) * 8,
        -(26 + Math.random() * 28),
        2.4 + Math.random() * 2.0,
        0.65 + Math.random() * 0.35,
        '#E8F7FA'
      );
    }

    if (Math.random() < (isSodaFizz ? 0.5 : 0.35)) {
      this.spawn(
        'droplet',
        cupId,
        true,
        cupCx + (Math.random() - 0.5) * 20,
        liquidTop,
        (Math.random() - 0.5) * 18,
        -(16 + Math.random() * 16),
        2.2 + Math.random() * 1.4,
        0.38 + Math.random() * 0.18,
        isSodaFizz ? '#E8F7FA' : accentColor
      );
    }
  }

  public emitHeartRechargeBurst(centerX = 360, centerY = 520): void {
    const heartColors = ['#FF6B9D', '#F48BA3', '#FF8FB8', '#FFD166'];
    for (let i = 0; i < 12; i += 1) {
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.25;
      const speed = 55 + Math.random() * 85;
      this.spawnDanceParticle(
        i % 3 === 0 ? 'sparkle' : 'heart',
        centerX + (Math.random() - 0.5) * 32,
        centerY + (Math.random() - 0.5) * 24,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 68,
        10 + Math.random() * 6,
        1.15 + Math.random() * 0.35,
        heartColors[i % heartColors.length]
      );
    }
  }

  /**
   * Burst over the cup. `scale` > 1 (big gifts, GIFT_REWARD_LADDER particleScale) adds extra confetti, spawned
   * only into free slots: when the pool is full the extras are dropped, never the particles already flying.
   */
  public emitBurst(
    burstKind: 'topping' | 'complete' | 'signature' | 'like',
    accentColor: string,
    cupId: CupStationId = 1,
    scale = 1
  ): void {
    this.emitBaseBurst(burstKind, accentColor, cupId);
    if (scale > 1 && burstKind !== 'like') this.emitExtraConfetti(cupId, scale);
  }

  private emitExtraConfetti(cupId: CupStationId, scale: number): void {
    const cupCx = getCupCenterX(cupId);
    const extra = Math.min(this.countFreeSlots(), Math.round((scale - 1) * EXTRA_CONFETTI_PER_SCALE));
    for (let i = 0; i < extra; i += 1) {
      this.spawn(
        'confetti',
        cupId,
        false,
        cupCx + (Math.random() - 0.5) * 80,
        CUP_TOP_Y - 14,
        (Math.random() - 0.5) * 90,
        -(70 + Math.random() * 80),
        4.5 + Math.random() * 2.5,
        1.5,
        CONFETTI_COLORS[i % CONFETTI_COLORS.length]
      );
    }
  }

  private emitBaseBurst(
    burstKind: 'topping' | 'complete' | 'signature' | 'like',
    accentColor: string,
    cupId: CupStationId
  ): void {
    const cupCx = getCupCenterX(cupId);

    if (burstKind === 'like') {
      for (let i = 0; i < 4; i += 1) {
        this.spawn(
          'bubble',
          cupId,
          true,
          cupCx + (Math.random() - 0.5) * 28,
          CUP_BOTTOM_Y - 18 - Math.random() * 26,
          (Math.random() - 0.5) * 10,
          -(34 + Math.random() * 24),
          2.6 + Math.random() * 2.0,
          0.75,
          '#FFFDF9'
        );
      }
      return;
    }

    if (burstKind === 'topping') {
      for (let i = 0; i < 7; i += 1) {
        const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.25;
        const speed = 24 + Math.random() * 26;
        this.spawn(
          'sparkle',
          cupId,
          false,
          cupCx + (Math.random() - 0.5) * 24,
          CUP_TOP_Y + 4,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 12,
          4.0 + Math.random() * 2.8,
          0.8,
          i % 2 === 0 ? DRINK_BAR_PALETTE.VIP_GOLD : accentColor
        );
      }
      return;
    }

    const sparkleCount = burstKind === 'signature' ? 12 : 8;
    for (let i = 0; i < sparkleCount; i += 1) {
      const angle = (Math.PI * 2 * i) / sparkleCount;
      const speed = 32 + Math.random() * 42;
      this.spawn(
        'sparkle',
        cupId,
        false,
        cupCx,
        CUP_TOP_Y + 34,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 18,
        4.8 + Math.random() * 2.8,
        1.1,
        DRINK_BAR_PALETTE.SIGNATURE_GOLD
      );
    }

    if (burstKind === 'signature') {
      for (let i = 0; i < 12; i += 1) {
        const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        this.spawn(
          'confetti',
          cupId,
          false,
          cupCx + (Math.random() - 0.5) * 60,
          CUP_TOP_Y - 10,
          (Math.random() - 0.5) * 68,
          -(60 + Math.random() * 70),
          4.5 + Math.random() * 2.5,
          1.35,
          color
        );
      }
    }
  }

  public update(dtSec: number): void {
    const len = this.pool.length;
    for (let i = 0; i < len; i += 1) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life -= dtSec;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.rotation += p.vRot * dtSec;

      if (p.kind === 'droplet') {
        p.vy += 170 * dtSec;
      } else if (p.kind === 'confetti') {
        p.vy += 155 * dtSec;
        p.vx *= 0.98;
      } else if (p.kind === 'bubble') {
        p.vx *= 0.94;
      } else if (p.kind === 'heart' || p.kind === 'note') {
        p.vx += Math.sin(p.life * 8 + i) * 14 * dtSec;
        p.vx *= 0.96;
      } else if (p.kind === 'wave_trail') {
        p.vx *= 0.92;
        p.vy *= 0.92;
      } else if (p.kind === 'smoke') {
        // Puffs out fast, then drifts and slowly rises
        p.vx *= 0.88;
        p.vy = p.vy * 0.88 - 10 * dtSec;
      } else if (p.kind === 'star') {
        p.vx *= 0.95;
        p.vy *= 0.95;
      }

      if (p.boundedToCup) {
        // Strictly keep cup bubbles & droplets inside their assigned cup bounds
        if (p.x < p.minX || p.x > p.maxX || p.y < p.minY || p.y > p.maxY) {
          p.active = false;
        }
      } else {
        p.x = Math.max(p.minX, Math.min(p.maxX, p.x));
        if (p.y < p.minY || p.y > p.maxY) {
          p.active = false;
        }
      }
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    const len = this.pool.length;
    for (let i = 0; i < len; i += 1) {
      const p = this.pool[i];
      if (!p.active) continue;

      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.kind === 'bubble') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
        ctx.stroke();
      } else if (p.kind === 'droplet') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
        ctx.stroke();
      } else if (p.kind === 'sparkle' || p.kind === 'star') {
        drawFourPointStar(ctx, p.x, p.y, p.size, p.color);
      } else if (p.kind === 'heart') {
        drawPooledHeart(ctx, p.x, p.y, p.size, p.rotation, p.color);
      } else if (p.kind === 'wave_trail') {
        drawPastelWaveTrail(ctx, p.x, p.y, p.size, p.rotation, p.color, alpha);
      } else if (p.kind === 'note') {
        drawMusicNoteParticle(ctx, p.x, p.y, p.size, p.rotation, p.color);
      } else if (p.kind === 'smoke') {
        drawSmokePuff(ctx, p.x, p.y, p.size * (1.7 - alpha * 0.7), p.rotation, p.color, alpha);
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        ctx.strokeRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
      }

      ctx.restore();
    }
  }
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
): void {
  const inner = radius * 0.34;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (Math.PI / 4) * i;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
}

function drawPooledHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  color: string
): void {
  ctx.translate(cx, cy);
  ctx.rotate(rotation * 0.25);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.3, -size * 0.9, -size * 1.08, 0, -size * 0.42);
  ctx.bezierCurveTo(size * 0.9, -size * 1.08, size, -size * 0.3, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
}

function drawPastelWaveTrail(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  color: string,
  alpha: number
): void {
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha * 0.68;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 1.8, size * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Chibi smoke cloud: three outlined lobes with a soft core, plus two short speed dashes ("💨"). */
function drawSmokePuff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  color: string,
  alpha: number
): void {
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(59, 40, 32, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-size * 0.55, size * 0.12, size * 0.62, 0, Math.PI * 2);
  ctx.moveTo(size * 0.25 + size * 0.78, 0);
  ctx.arc(size * 0.25, 0, size * 0.78, 0, Math.PI * 2);
  ctx.moveTo(size * 0.95 + size * 0.5, size * 0.2);
  ctx.arc(size * 0.95, size * 0.2, size * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 1.35, -size * 0.25);
  ctx.lineTo(-size * 2.0, -size * 0.25);
  ctx.moveTo(-size * 1.3, size * 0.45);
  ctx.lineTo(-size * 1.8, size * 0.45);
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawMusicNoteParticle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  color: string
): void {
  ctx.translate(cx, cy);
  ctx.rotate(rotation * 0.35);
  ctx.fillStyle = color;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Stem & cute curved eighth-note flag
  ctx.beginPath();
  ctx.moveTo(size * 0.32, 0);
  ctx.lineTo(size * 0.32, -size * 1.45);
  ctx.quadraticCurveTo(size * 0.95, -size * 1.05, size * 0.72, -size * 0.52);
  ctx.stroke();

  // Tilted oval note head
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.48, size * 0.34, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export const drinkParticles = new DrinkBarParticlePool(STAGE_METRICS.MAX_PARTICLES);
