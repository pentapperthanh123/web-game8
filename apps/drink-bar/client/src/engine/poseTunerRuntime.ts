import { getDanceRoutineMs } from '@shared/danceCatalog';
import type { PoseTunerState } from '@shared/poseTuner';
import type { DanceStyle } from '@shared/types';

/**
 * Runtime holder for the Admin-only "Chỉnh Dáng Tay" (Manual Pose Tuner) state.
 * Kept in its own tiny module to avoid circular imports between the rig, dance motion and render loop.
 */
let activeState: PoseTunerState | null = null;
let resumeWallSec = 0;
let resumeLocalSec = 0;
let lastResumeStyle: DanceStyle | null = null;
let lastClockSec = 0;

function resolveRoutineDurationSec(style: DanceStyle): number {
  return Math.max(0.5, getDanceRoutineMs(style) / 1000);
}

export function setPoseTunerState(next: PoseTunerState | null): void {
  const prev = activeState;
  activeState = next ? { ...next, leftArm: { ...next.leftArm }, rightArm: { ...next.rightArm } } : null;

  if (!activeState || !activeState.enabled) {
    lastResumeStyle = null;
    return;
  }

  const routineSec = resolveRoutineDurationSec(activeState.danceStyle);
  const wasPlaying = Boolean(prev?.enabled && !prev.isPaused && prev.danceStyle === activeState.danceStyle);
  if (!activeState.isPaused && (!wasPlaying || lastResumeStyle !== activeState.danceStyle)) {
    resumeLocalSec = Math.max(0, Math.min(1, activeState.scrubRatio)) * routineSec;
    resumeWallSec = lastClockSec;
    lastResumeStyle = activeState.danceStyle;
  } else if (activeState.isPaused) {
    resumeLocalSec = Math.max(0, Math.min(1, activeState.scrubRatio)) * routineSec;
    resumeWallSec = lastClockSec;
    lastResumeStyle = activeState.danceStyle;
  }
}

export function getPoseTunerState(): Readonly<PoseTunerState> | null {
  return activeState;
}

export function isPoseTunerActive(): boolean {
  return Boolean(activeState?.enabled);
}

export function isPoseTunerDebugJointsVisible(): boolean {
  return Boolean(activeState?.enabled && activeState.debugJoints);
}

export function getPoseTunerDanceLocalSec(danceStyle: DanceStyle, nowSec: number): number | null {
  lastClockSec = nowSec;
  if (!activeState?.enabled) return null;

  const routineSec = resolveRoutineDurationSec(danceStyle);
  if (activeState.isPaused) {
    return Math.max(0, Math.min(1, activeState.scrubRatio)) * routineSec;
  }

  if (lastResumeStyle !== danceStyle) {
    resumeLocalSec = Math.max(0, Math.min(1, activeState.scrubRatio)) * routineSec;
    resumeWallSec = nowSec;
    lastResumeStyle = danceStyle;
  }

  const elapsedSinceResume = Math.max(0, nowSec - resumeWallSec);
  return (resumeLocalSec + elapsedSinceResume) % routineSec;
}
