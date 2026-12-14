import { CHARACTER_RIG } from '@shared/config';
import type { AmbientParticleConfig } from './types';

/**
 * Light particles that come with a skin (snow for Noel, peach petals for Tết, leaves / smoke for Ninja).
 * Fixed pool per character: particles respawn at the top of the box when they fall out, nothing is allocated.
 */

const TAU = Math.PI * 2;

interface AmbientParticle {
  x: number;
  y: number;
  vy: number;
  size: number;
  phase: number;
  spin: number;
  color: string;
}

export interface AmbientParticleField {
  readonly particles: AmbientParticle[];
  config: Readonly<AmbientParticleConfig> | null;
  /** Head center the box was laid out around (particles drift with the character). */
  originX: number;
  originY: number;
}

export function createAmbientParticleField(): AmbientParticleField {
  const particles: AmbientParticle[] = [];
  for (let i = 0; i < CHARACTER_RIG.AMBIENT_PARTICLE_POOL; i += 1) {
    particles.push({ x: 0, y: 0, vy: 0, size: 0, phase: 0, spin: 0, color: '#FFFFFF' });
  }
  return { particles, config: null, originX: 0, originY: 0 };
}

function respawn(p: AmbientParticle, cfg: Readonly<AmbientParticleConfig>, anywhere: boolean): void {
  p.x = (Math.random() * 2 - 1) * cfg.halfWidth;
  p.y = anywhere ? cfg.top + Math.random() * (cfg.bottom - cfg.top) : cfg.top - Math.random() * 20;
  p.vy = cfg.fallSpeed * (0.7 + Math.random() * 0.6);
  p.size = cfg.sizeMin + Math.random() * (cfg.sizeMax - cfg.sizeMin);
  p.phase = Math.random() * TAU;
  p.spin = (Math.random() * 2 - 1) * 2;
  p.color = cfg.colors[Math.floor(Math.random() * cfg.colors.length) % cfg.colors.length];
}

/** Switches the field to a skin's particles (null = none); the box is filled right away. */
export function setAmbientParticleConfig(
  field: AmbientParticleField,
  config: Readonly<AmbientParticleConfig> | null
): void {
  if (field.config === config) return;
  field.config = config;
  if (!config) return;
  const count = Math.min(config.count, field.particles.length);
  for (let i = 0; i < count; i += 1) respawn(field.particles[i], config, true);
}

export function stepAmbientParticles(field: AmbientParticleField, originX: number, originY: number, dtSec: number): void {
  field.originX = originX;
  field.originY = originY;
  const cfg = field.config;
  if (!cfg) return;
  const dt = Math.min(0.1, Math.max(0, dtSec));
  const count = Math.min(cfg.count, field.particles.length);
  for (let i = 0; i < count; i += 1) {
    const p = field.particles[i];
    // Smoke rises, everything else falls
    p.y += (cfg.kind === 'smoke' ? -p.vy : p.vy) * dt;
    p.phase += dt * (1.4 + (i % 3) * 0.3);
    const isOut = cfg.kind === 'smoke' ? p.y < cfg.top : p.y > cfg.bottom;
    if (isOut) {
      respawn(p, cfg, false);
      if (cfg.kind === 'smoke') p.y = cfg.bottom + Math.random() * 10;
    }
  }
}

function drawLeafShape(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.8, 0, 0, size);
  ctx.quadraticCurveTo(-size * 0.8, 0, 0, -size);
  ctx.closePath();
}

export function drawAmbientParticles(ctx: CanvasRenderingContext2D, field: Readonly<AmbientParticleField>, blend: number): void {
  const cfg = field.config;
  if (!cfg || blend <= 0.01) return;
  const count = Math.min(cfg.count, field.particles.length);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const p = field.particles[i];
    const span = cfg.bottom - cfg.top;
    // Fade in at the top and out at the bottom of the box
    const t = span > 0 ? (p.y - cfg.top) / span : 0.5;
    const edgeFade = Math.max(0, Math.min(1, Math.min(t, 1 - t) * 5));
    if (edgeFade <= 0) continue;
    const x = field.originX + p.x + Math.sin(p.phase) * cfg.swayAmplitude;
    const y = field.originY + p.y;
    ctx.globalAlpha = cfg.alpha * edgeFade * blend;
    ctx.fillStyle = p.color;
    if (cfg.kind === 'snow' || cfg.kind === 'smoke') {
      ctx.beginPath();
      ctx.arc(x, y, p.size * (cfg.kind === 'smoke' ? 1 + (1 - t) : 1), 0, TAU);
      ctx.fill();
      continue;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.phase * p.spin);
    if (cfg.kind === 'petal') {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, TAU);
      ctx.fill();
    } else {
      drawLeafShape(ctx, p.size);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
