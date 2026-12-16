import React, { useLayoutEffect, useRef, useState } from 'react';
import { STAGE_SIZE } from '@shared/constants/stage';

interface ScaledStageProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Renders children in a fixed 720x1280 box and scales it (transform only) to fit the parent.
 * The WebGL canvas inside measures offsetWidth, so it keeps rendering at native 720x1280.
 */
export const ScaledStage: React.FC<ScaledStageProps> = ({ children, className = '' }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const updateScale = () => {
      const nextScale = Math.min(host.clientWidth / STAGE_SIZE.WIDTH, host.clientHeight / STAGE_SIZE.HEIGHT);
      setScale(nextScale > 0 ? nextScale : 1);
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={hostRef} className={`relative w-full h-full overflow-hidden flex items-center justify-center ${className}`}>
      <div
        className="relative shrink-0 overflow-hidden"
        style={{
          width: STAGE_SIZE.WIDTH,
          height: STAGE_SIZE.HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {children}
      </div>
    </div>
  );
};
