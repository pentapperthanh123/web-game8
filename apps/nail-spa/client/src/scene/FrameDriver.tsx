import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { FRAME_INTERVAL_MS } from '@shared/constants/stage';
import { debugStats } from './debugStats';

const FRAME_SLACK_MS = 1;
const FPS_SAMPLE_MS = 1000;

/**
 * Locks rendering to a steady 30 FPS: the canvas runs with frameloop="demand" and this
 * driver invalidates exactly one frame per interval (every 2nd vsync on a 60 Hz screen).
 */
export function FrameDriver(): null {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    let rafId = 0;
    let lastFrameAt = performance.now();
    let sampleStartedAt = lastFrameAt;
    let framesInSample = 0;
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const sinceLast = now - lastFrameAt;
      if (sinceLast < FRAME_INTERVAL_MS - FRAME_SLACK_MS) return;
      lastFrameAt = now - (sinceLast % FRAME_INTERVAL_MS);
      framesInSample += 1;
      invalidate();
      if (now - sampleStartedAt >= FPS_SAMPLE_MS) {
        debugStats.fps = Math.round((framesInSample * 1000) / (now - sampleStartedAt));
        sampleStartedAt = now;
        framesInSample = 0;
      }
    };
    invalidate();
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [invalidate]);

  return null;
}
