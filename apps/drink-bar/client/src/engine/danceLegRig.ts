import { DANCE_LEG_RIG } from '@shared/config';
import type { DanceLegFrame } from './danceChoreography';

/** One leg of a leg move: foot px out from the center line, knee px out (- = in), foot lift and knee rise (px). */
export interface DanceLegShape {
  foot: number;
  knee: number;
  lift: number;
  kneeUp: number;
}

export function legShape(foot: number, knee: number, lift = 0, kneeUp = 0): DanceLegShape {
  return { foot, knee, lift, kneeUp };
}

export function lerpLeg(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Legs standing straight down from the hips (rest pose). */
export function createDanceLegFrame(): DanceLegFrame {
  const hip = DANCE_LEG_RIG.HIP_HALF_SPAN_PX;
  return { footLX: -hip, footRX: hip, kneeOutL: 0, kneeOutR: 0, liftL: 0, liftR: 0, kneeUpL: 0, kneeUpR: 0 };
}

export function resetDanceLegFrame(out: DanceLegFrame): void {
  const hip = DANCE_LEG_RIG.HIP_HALF_SPAN_PX;
  out.footLX = -hip;
  out.footRX = hip;
  out.kneeOutL = 0;
  out.kneeOutR = 0;
  out.liftL = 0;
  out.liftR = 0;
  out.kneeUpL = 0;
  out.kneeUpR = 0;
}

export function copyDanceLegFrame(from: DanceLegFrame, to: DanceLegFrame): void {
  to.footLX = from.footLX;
  to.footRX = from.footRX;
  to.kneeOutL = from.kneeOutL;
  to.kneeOutR = from.kneeOutR;
  to.liftL = from.liftL;
  to.liftR = from.liftR;
  to.kneeUpL = from.kneeUpL;
  to.kneeUpR = from.kneeUpR;
}

/** Left-right mirror around the barista's center line (mirrored dance variant). */
export function mirrorDanceLegFrame(legs: DanceLegFrame): void {
  const footLX = legs.footLX;
  legs.footLX = -legs.footRX;
  legs.footRX = -footLX;
  const kneeOutL = legs.kneeOutL;
  legs.kneeOutL = legs.kneeOutR;
  legs.kneeOutR = kneeOutL;
  const liftL = legs.liftL;
  legs.liftL = legs.liftR;
  legs.liftR = liftL;
  const kneeUpL = legs.kneeUpL;
  legs.kneeUpL = legs.kneeUpR;
  legs.kneeUpR = kneeUpL;
}

export function smoothDanceLegFrame(current: DanceLegFrame, target: DanceLegFrame, alpha: number): void {
  current.footLX += (target.footLX - current.footLX) * alpha;
  current.footRX += (target.footRX - current.footRX) * alpha;
  current.kneeOutL += (target.kneeOutL - current.kneeOutL) * alpha;
  current.kneeOutR += (target.kneeOutR - current.kneeOutR) * alpha;
  current.liftL += (target.liftL - current.liftL) * alpha;
  current.liftR += (target.liftR - current.liftR) * alpha;
  current.kneeUpL += (target.kneeUpL - current.kneeUpL) * alpha;
  current.kneeUpR += (target.kneeUpR - current.kneeUpR) * alpha;
}

/** `out` = a..b at `t` (all leg values). */
export function lerpDanceLegFrame(a: DanceLegFrame, b: DanceLegFrame, t: number, out: DanceLegFrame): void {
  out.footLX = lerpLeg(a.footLX, b.footLX, t);
  out.footRX = lerpLeg(a.footRX, b.footRX, t);
  out.kneeOutL = lerpLeg(a.kneeOutL, b.kneeOutL, t);
  out.kneeOutR = lerpLeg(a.kneeOutR, b.kneeOutR, t);
  out.liftL = lerpLeg(a.liftL, b.liftL, t);
  out.liftR = lerpLeg(a.liftR, b.liftR, t);
  out.kneeUpL = lerpLeg(a.kneeUpL, b.kneeUpL, t);
  out.kneeUpR = lerpLeg(a.kneeUpR, b.kneeUpR, t);
}

/** Writes a left / right leg shape pair (screen sides) into a leg frame. */
export function writeDanceLegShapes(left: DanceLegShape, right: DanceLegShape, out: DanceLegFrame): void {
  out.footLX = -left.foot;
  out.footRX = right.foot;
  out.kneeOutL = left.knee;
  out.kneeOutR = right.knee;
  out.liftL = left.lift;
  out.liftR = right.lift;
  out.kneeUpL = left.kneeUp;
  out.kneeUpR = right.kneeUp;
}

/** Scales a leg pose from the resting legs by the dance amplitude (fade-in at the start of a dance). */
export function scaleDanceLegFrame(legs: DanceLegFrame, amp: number): void {
  const hip = DANCE_LEG_RIG.HIP_HALF_SPAN_PX;
  legs.footLX = -hip + (legs.footLX + hip) * amp;
  legs.footRX = hip + (legs.footRX - hip) * amp;
  legs.kneeOutL *= amp;
  legs.kneeOutR *= amp;
  legs.liftL *= amp;
  legs.liftR *= amp;
  legs.kneeUpL *= amp;
  legs.kneeUpR *= amp;
}
