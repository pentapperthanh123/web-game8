import { CHARACTER_RIG } from '@shared/config';
import { blendSkeletonPose, copySkeletonPose, createSkeletonPose } from './skeletonRig';
import type { SkeletonPose } from './types';

/**
 * Keyframe clips for the skeleton, a cross-fade between the idle / brewing / dancing states, and the micro
 * breathing of a standing character. Clips are compiled to typed arrays once; sampling allocates nothing.
 */

export type RigAnimState = 'idle' | 'brewing' | 'dancing';
export type KeyframeEase = 'linear' | 'easeInOut' | 'snapBeat';

export const POSE_CHANNELS = [
  'pelvisX',
  'pelvisY',
  'pelvisRoll',
  'hipShiftX',
  'pelvisSquashX',
  'pelvisSquashY',
  'torsoLean',
  'torsoBreathe',
  'headTilt',
  'headNod',
  'leftShoulder',
  'leftElbow',
  'leftWrist',
  'rightShoulder',
  'rightElbow',
  'rightWrist',
  'leftHip',
  'leftKnee',
  'leftAnkle',
  'leftFootY',
  'rightHip',
  'rightKnee',
  'rightAnkle',
  'rightFootY',
] as const;
export type PoseChannel = (typeof POSE_CHANNELS)[number];

export interface PoseKeyframe {
  /** Seconds from the clip start. */
  t: number;
  /** Easing of the segment that ends on this key. */
  ease: KeyframeEase;
  values: Partial<Record<PoseChannel, number>>;
}

export interface PoseClipDefinition {
  id: string;
  durationSec: number;
  loop: boolean;
  keys: readonly PoseKeyframe[];
}

interface ChannelTrack {
  channel: number;
  times: Float32Array;
  values: Float32Array;
  eases: Uint8Array;
}

export interface CompiledPoseClip {
  readonly id: string;
  readonly durationSec: number;
  readonly loop: boolean;
  readonly tracks: readonly ChannelTrack[];
}

const EASE_CODES: Record<KeyframeEase, number> = { linear: 0, easeInOut: 1, snapBeat: 2 };

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Beat snap: most of the move in the first third, a small overshoot, then a hold ("vung tay dứt khoát"). */
export function easeSnapBeat(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c1 = 1.4;
  const c3 = c1 + 1;
  const u = Math.min(1, t * 1.5) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

function applyEase(code: number, t: number): number {
  if (code === 1) return easeInOutCubic(t);
  if (code === 2) return easeSnapBeat(t);
  return t;
}

export function compilePoseClip(definition: PoseClipDefinition): CompiledPoseClip {
  const tracks: ChannelTrack[] = [];
  for (let c = 0; c < POSE_CHANNELS.length; c += 1) {
    const name = POSE_CHANNELS[c];
    const keys = definition.keys.filter((key) => key.values[name] !== undefined);
    if (keys.length === 0) continue;
    tracks.push({
      channel: c,
      times: Float32Array.from(keys, (key) => key.t),
      values: Float32Array.from(keys, (key) => key.values[name] ?? 0),
      eases: Uint8Array.from(keys, (key) => EASE_CODES[key.ease]),
    });
  }
  return { id: definition.id, durationSec: definition.durationSec, loop: definition.loop, tracks };
}

function sampleTrack(track: ChannelTrack, t: number): number {
  const { times, values, eases } = track;
  const last = times.length - 1;
  if (t <= times[0]) return values[0];
  if (t >= times[last]) return values[last];
  for (let i = 1; i <= last; i += 1) {
    if (t <= times[i]) {
      const span = times[i] - times[i - 1];
      const u = span > 0 ? (t - times[i - 1]) / span : 1;
      return values[i - 1] + (values[i] - values[i - 1]) * applyEase(eases[i], u);
    }
  }
  return values[last];
}

function addChannel(pose: SkeletonPose, channel: number, v: number): void {
  switch (POSE_CHANNELS[channel]) {
    case 'pelvisX': pose.pelvis.offsetX += v; break;
    case 'pelvisY': pose.pelvis.offsetY += v; break;
    case 'pelvisRoll': pose.pelvis.roll += v; break;
    case 'hipShiftX': pose.pelvis.hipShiftX += v; break;
    case 'pelvisSquashX': pose.pelvis.squashX += v; break;
    case 'pelvisSquashY': pose.pelvis.squashY += v; break;
    case 'torsoLean': pose.torso.lean += v; break;
    case 'torsoBreathe': pose.torso.breatheScale += v; break;
    case 'headTilt': pose.head.tilt += v; break;
    case 'headNod': pose.head.nod += v; break;
    case 'leftShoulder': pose.leftArm.shoulderAngle += v; break;
    case 'leftElbow': pose.leftArm.elbowAngle += v; break;
    case 'leftWrist': pose.leftArm.wristAngle += v; break;
    case 'rightShoulder': pose.rightArm.shoulderAngle += v; break;
    case 'rightElbow': pose.rightArm.elbowAngle += v; break;
    case 'rightWrist': pose.rightArm.wristAngle += v; break;
    case 'leftHip': pose.leftLeg.hipAngle += v; break;
    case 'leftKnee': pose.leftLeg.kneeAngle += v; break;
    case 'leftAnkle': pose.leftLeg.ankleAngle += v; break;
    case 'leftFootY': pose.leftLeg.footOffsetY += v; break;
    case 'rightHip': pose.rightLeg.hipAngle += v; break;
    case 'rightKnee': pose.rightLeg.kneeAngle += v; break;
    case 'rightAnkle': pose.rightLeg.ankleAngle += v; break;
    case 'rightFootY': pose.rightLeg.footOffsetY += v; break;
    default: break;
  }
}

/** Adds the clip's channels at `timeSec` on top of `pose` (clips hold offsets around the procedural pose). */
export function sampleClipAdditive(clip: Readonly<CompiledPoseClip>, timeSec: number, weight: number, pose: SkeletonPose): void {
  if (weight <= 0) return;
  const t = clip.loop ? ((timeSec % clip.durationSec) + clip.durationSec) % clip.durationSec : Math.min(timeSec, clip.durationSec);
  for (let i = 0; i < clip.tracks.length; i += 1) {
    const track = clip.tracks[i];
    addChannel(pose, track.channel, sampleTrack(track, t) * weight);
  }
}

/** Slow breathing: the torso stretches a little (and the shoulders / head ride on it). */
export function applyBreathing(pose: SkeletonPose, elapsedSec: number, amount: number): void {
  const phase = (elapsedSec / CHARACTER_RIG.BREATH_PERIOD_SEC) * Math.PI * 2;
  pose.torso.breatheScale *= 1 + Math.sin(phase) * CHARACTER_RIG.BREATH_SCALE * amount;
}

/**
 * Picks the pose of the current state and cross-fades (CHARACTER_RIG.CROSS_FADE_MS) from the last drawn pose
 * whenever the state changes, so idle -> brewing -> dancing never pops.
 */
export class RigAnimator {
  private state: RigAnimState = 'idle';
  private fadeT = 1;
  private readonly fadeFrom = createSkeletonPose();
  private readonly lastOutput = createSkeletonPose();
  private hasOutput = false;

  get currentState(): RigAnimState {
    return this.state;
  }

  reset(): void {
    this.fadeT = 1;
    this.hasOutput = false;
  }

  /** `target` is this frame's pose for `state`; it is blended in place and returned. */
  resolve(state: RigAnimState, target: SkeletonPose, dtSec: number): SkeletonPose {
    if (state !== this.state) {
      this.state = state;
      if (this.hasOutput) {
        copySkeletonPose(this.lastOutput, this.fadeFrom);
        this.fadeT = 0;
      }
    }
    if (this.fadeT < 1) {
      this.fadeT = Math.min(1, this.fadeT + (Math.max(0, dtSec) * 1000) / CHARACTER_RIG.CROSS_FADE_MS);
      blendSkeletonPose(this.fadeFrom, target, easeInOutCubic(this.fadeT), target);
    }
    copySkeletonPose(target, this.lastOutput);
    this.hasOutput = true;
    return target;
  }
}

// -----------------------------------------------------------------------------
// Built-in clips (offsets added on top of the procedural pose)
// -----------------------------------------------------------------------------

/** Standing idle: slow weight shift from foot to foot with a soft knee and a tiny head counter-tilt. */
export const IDLE_STAND_CLIP = compilePoseClip({
  id: 'idleStand',
  durationSec: 4,
  loop: true,
  keys: [
    { t: 0, ease: 'linear', values: { pelvisX: 0, pelvisRoll: 0, headTilt: 0, leftFootY: 0, rightFootY: 0 } },
    { t: 1, ease: 'easeInOut', values: { pelvisX: 1.4, pelvisRoll: 0.022, headTilt: -0.012, leftFootY: -1.5, rightFootY: 0 } },
    { t: 2, ease: 'easeInOut', values: { pelvisX: 0, pelvisRoll: 0, headTilt: 0, leftFootY: 0, rightFootY: 0 } },
    { t: 3, ease: 'easeInOut', values: { pelvisX: -1.4, pelvisRoll: -0.022, headTilt: 0.012, leftFootY: 0, rightFootY: -1.5 } },
    { t: 4, ease: 'easeInOut', values: { pelvisX: 0, pelvisRoll: 0, headTilt: 0, leftFootY: 0, rightFootY: 0 } },
  ],
});

/** Working at the counter: light rhythmic bounce of the hips. */
export const BREWING_BOUNCE_CLIP = compilePoseClip({
  id: 'brewingBounce',
  durationSec: 0.8,
  loop: true,
  keys: [
    { t: 0, ease: 'linear', values: { pelvisRoll: 0, pelvisSquashY: 0 } },
    { t: 0.2, ease: 'easeInOut', values: { pelvisRoll: 0.03, pelvisSquashY: -0.012 } },
    { t: 0.4, ease: 'easeInOut', values: { pelvisRoll: 0, pelvisSquashY: 0 } },
    { t: 0.6, ease: 'easeInOut', values: { pelvisRoll: -0.03, pelvisSquashY: -0.012 } },
    { t: 0.8, ease: 'easeInOut', values: { pelvisRoll: 0, pelvisSquashY: 0 } },
  ],
});
