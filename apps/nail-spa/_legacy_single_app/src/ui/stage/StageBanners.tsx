import React, { useEffect, useRef } from 'react';
import { useModelSourceSummary } from '../../hooks/useModelSourceSummary';
import { debugStats } from '../../scene/debugStats';

const DEBUG_REFRESH_MS = 500;

/** Debug 3D badge: FPS, draw calls, triangles and where each model came from. */
export const DebugBadge: React.FC = () => {
  const textRef = useRef<HTMLPreElement>(null);
  const modelSummary = useModelSourceSummary();

  useEffect(() => {
    const timer = setInterval(() => {
      if (!textRef.current) return;
      textRef.current.textContent = `FPS ${debugStats.fps} · calls ${debugStats.drawCalls} · tris ${debugStats.triangles}`;
    }, DEBUG_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="absolute left-4 top-[300px] rounded-xl bg-black/70 text-[#B8FFCF] px-3 py-2 font-mono text-[13px] leading-snug pointer-events-none">
      <pre ref={textRef} className="m-0">FPS …</pre>
      <pre className="m-0 whitespace-pre-wrap">{modelSummary}</pre>
    </div>
  );
};
