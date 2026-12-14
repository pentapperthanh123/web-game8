import type { Vec2, WorldTransform } from './types';

/** Allocation-free 2D affine helpers for the character rig (canvas matrix order a, b, c, d, e, f). */

export function createTransform(): WorldTransform {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

export function copyTransform(src: Readonly<WorldTransform>, out: WorldTransform): WorldTransform {
  out.a = src.a;
  out.b = src.b;
  out.c = src.c;
  out.d = src.d;
  out.e = src.e;
  out.f = src.f;
  return out;
}

/** out = translate(x, y) · rotate(rot) · scale(sx, sy). */
export function setTransformTRS(
  out: WorldTransform,
  x: number,
  y: number,
  rot: number,
  sx: number,
  sy: number
): WorldTransform {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  out.a = cos * sx;
  out.b = sin * sx;
  out.c = -sin * sy;
  out.d = cos * sy;
  out.e = x;
  out.f = y;
  return out;
}

/** out = parent · translate(x, y) · rotate(rot) · scale(sx, sy). `out` may be `parent`. */
export function composeTransformTRS(
  parent: Readonly<WorldTransform>,
  x: number,
  y: number,
  rot: number,
  sx: number,
  sy: number,
  out: WorldTransform
): WorldTransform {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const ca = cos * sx;
  const cb = sin * sx;
  const cc = -sin * sy;
  const cd = cos * sy;
  const pa = parent.a;
  const pb = parent.b;
  const pc = parent.c;
  const pd = parent.d;
  const pe = parent.e;
  const pf = parent.f;
  out.a = pa * ca + pc * cb;
  out.b = pb * ca + pd * cb;
  out.c = pa * cc + pc * cd;
  out.d = pb * cc + pd * cd;
  out.e = pa * x + pc * y + pe;
  out.f = pb * x + pd * y + pf;
  return out;
}

export function transformPoint(t: Readonly<WorldTransform>, x: number, y: number, out: Vec2): Vec2 {
  out.x = t.a * x + t.c * y + t.e;
  out.y = t.b * x + t.d * y + t.f;
  return out;
}

/** World rotation of the transform's local x axis (rad). */
export function transformRotation(t: Readonly<WorldTransform>): number {
  return Math.atan2(t.b, t.a);
}

/** Length of the transform's local x axis (uniform-ish scale). */
export function transformScale(t: Readonly<WorldTransform>): number {
  return Math.hypot(t.a, t.b);
}

export function applyTransform(ctx: CanvasRenderingContext2D, t: Readonly<WorldTransform>): void {
  ctx.transform(t.a, t.b, t.c, t.d, t.e, t.f);
}

/** Unit direction of a limb angle (0 = straight down, + = clockwise on screen). */
export function limbDirX(angle: number): number {
  return -Math.sin(angle);
}

export function limbDirY(angle: number): number {
  return Math.cos(angle);
}

/** Limb angle (0 = down, + = clockwise) of the segment from (x0, y0) to (x1, y1). */
export function limbAngleBetween(x0: number, y0: number, x1: number, y1: number): number {
  return Math.atan2(-(x1 - x0), y1 - y0);
}
