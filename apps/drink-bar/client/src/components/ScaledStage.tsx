import React, { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { STAGE_METRICS } from '@shared/config';
import { getDrinkBarTheme } from '@shared/themes';
import { setStageLogicalHeight } from '../core/stageViewport';
import { selectActiveThemeId, useDrinkBarStore } from '../store/drinkBarStore';

interface ScaledStageProps {
  children: React.ReactNode;
}

interface ViewportStageLayout {
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  logicalHeight: number;
}

/** Pin the 720x1080 stage flush to the top edge on tall mobile viewports so no dead gap sits above the header. */
const TALL_VIEWPORT_TOP_SLACK_SHARE = 0;
const MIN_TALL_VIEWPORT_SLACK_PX = 2;
const GINGHAM_STRIPE_LOGICAL_PX = 22;
const LOBBY_MAT_SIDE_MARGIN_PX = 14.8;
const LOBBY_MAT_BOTTOM_MARGIN_PX = 12;
const LOBBY_MAT_RADIUS_PX = 26;
/** Aligns CSS repeating stripes (`backgroundOrigin: border-box`) with canvas `renderCustomerFloorMat` (`x = 22`, `(1080 - 842) % 44 = 18`). */
const LOBBY_MAT_STRIPE_OFFSET_X_PX = 7.2;
const LOBBY_MAT_STRIPE_OFFSET_Y_PX = -18;

function readViewportDimensions(containerEl: HTMLDivElement | null): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: STAGE_METRICS.WIDTH, height: STAGE_METRICS.HEIGHT };
  }
  const rect = containerEl?.getBoundingClientRect();
  const vv = window.visualViewport;
  const width =
    (rect && rect.width > 0 ? rect.width : 0) ||
    vv?.width ||
    document.documentElement.clientWidth ||
    window.innerWidth ||
    STAGE_METRICS.WIDTH;
  const height =
    (rect && rect.height > 0 ? rect.height : 0) ||
    vv?.height ||
    document.documentElement.clientHeight ||
    window.innerHeight ||
    STAGE_METRICS.HEIGHT;
  return { width, height };
}

function computeViewportStageLayout(width: number, height: number): ViewportStageLayout {
  const scale = Math.min(width / STAGE_METRICS.WIDTH, height / STAGE_METRICS.HEIGHT);
  const scaledWidth = STAGE_METRICS.WIDTH * scale;
  const scaledHeight = STAGE_METRICS.HEIGHT * scale;
  const extraY = Math.max(0, height - scaledHeight);
  const isTall = extraY > MIN_TALL_VIEWPORT_SLACK_PX;
  const topShare = isTall ? TALL_VIEWPORT_TOP_SLACK_SHARE : 0.5;
  const logicalHeight = isTall ? Math.max(STAGE_METRICS.HEIGHT, Math.round(height / scale)) : STAGE_METRICS.HEIGHT;
  return {
    width,
    height,
    scale,
    offsetX: Math.max(0, (width - scaledWidth) * 0.5),
    offsetY: extraY * topShare,
    logicalHeight,
  };
}

export const ScaledStage: React.FC<ScaledStageProps> = ({ children }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const themeId = useDrinkBarStore(selectActiveThemeId);
  const palette = getDrinkBarTheme(themeId).palette;

  const [layout, setLayout] = useState<ViewportStageLayout>(() => {
    const dims = readViewportDimensions(null);
    return computeViewportStageLayout(dims.width, dims.height);
  });

  useEffect(() => {
    setStageLogicalHeight(layout.logicalHeight);
  }, [layout.logicalHeight]);

  useEffect(() => {
    const updateScale = () => {
      const dims = readViewportDimensions(containerRef.current);
      const next = computeViewportStageLayout(dims.width, dims.height);
      setStageLogicalHeight(next.logicalHeight);
      setLayout(next);
    };

    updateScale();
    window.addEventListener('resize', updateScale);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateScale);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(updateScale);
      observer.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateScale);
      vv?.removeEventListener('resize', updateScale);
      observer?.disconnect();
    };
  }, []);

  const isExtendedLobby = layout.logicalHeight > STAGE_METRICS.HEIGHT;
  const matStripeDouble = GINGHAM_STRIPE_LOGICAL_PX * 2;
  const matGinghamPattern = [
    `repeating-linear-gradient(90deg, ${palette.matStripeV} 0px, ${palette.matStripeV} ${GINGHAM_STRIPE_LOGICAL_PX}px, transparent ${GINGHAM_STRIPE_LOGICAL_PX}px, transparent ${matStripeDouble}px)`,
    `repeating-linear-gradient(180deg, ${palette.matStripeH} 0px, ${palette.matStripeH} ${GINGHAM_STRIPE_LOGICAL_PX}px, transparent ${GINGHAM_STRIPE_LOGICAL_PX}px, transparent ${matStripeDouble}px)`,
  ].join(', ');

  return (
    <div
      ref={containerRef}
      style={{ backgroundColor: palette.wallEdge }}
      className="fixed inset-0 w-dvw h-dvh overflow-hidden select-none"
    >
      {/* Seamless theme wall extension above the 720x1080 stage when centered on wide/matched screens */}
      {layout.offsetY > 0 && (
        <div
          aria-hidden="true"
          style={{
            height: `${Math.ceil(layout.offsetY) + 1}px`,
            backgroundColor: palette.wallTop,
          }}
          className="absolute inset-x-0 top-0 pointer-events-none"
        />
      )}

      <div
        style={{
          width: `${STAGE_METRICS.WIDTH}px`,
          height: `${layout.logicalHeight}px`,
          transform: `translate(${layout.offsetX}px, ${layout.offsetY}px) scale(${layout.scale}, ${layout.scale})`,
          transformOrigin: 'top left',
          backgroundColor: palette.wallEdge,
        }}
        className="relative overflow-hidden shrink-0"
      >
        {/* Seamless rounded lobby mat continuation from y = 1080 down to screen bottom on tall mobile devices */}
        {isExtendedLobby && (
          <div
            aria-hidden="true"
            style={{
              left: `${LOBBY_MAT_SIDE_MARGIN_PX}px`,
              right: `${LOBBY_MAT_SIDE_MARGIN_PX}px`,
              top: `${STAGE_METRICS.HEIGHT - 1}px`,
              bottom: `${LOBBY_MAT_BOTTOM_MARGIN_PX}px`,
              backgroundColor: palette.matBottom,
              backgroundImage: matGinghamPattern,
              backgroundOrigin: 'border-box',
              backgroundPosition: `${LOBBY_MAT_STRIPE_OFFSET_X_PX}px ${LOBBY_MAT_STRIPE_OFFSET_Y_PX}px`,
              borderColor: palette.matRim,
              borderLeftWidth: '2.4px',
              borderRightWidth: '2.4px',
              borderBottomWidth: '2.4px',
              borderTopWidth: '0px',
              borderBottomLeftRadius: `${LOBBY_MAT_RADIUS_PX}px`,
              borderBottomRightRadius: `${LOBBY_MAT_RADIUS_PX}px`,
              boxShadow: '2px 4px 0 rgba(181, 115, 120, 0.16)',
            }}
            className="absolute z-10 pointer-events-none"
          >
            <span
              style={{
                borderColor: 'rgba(255, 255, 255, 0.95)',
                borderBottomLeftRadius: `${LOBBY_MAT_RADIUS_PX - 9}px`,
                borderBottomRightRadius: `${LOBBY_MAT_RADIUS_PX - 9}px`,
              }}
              className="absolute inset-x-[8px] top-0 bottom-[8px] border-x-[1.8px] border-b-[1.8px] border-dashed"
            />
            <Heart
              style={{ fill: palette.matCharmBottom }}
              className="absolute left-[20px] bottom-[14px] w-[12px] h-[12px] text-[#3B2820]"
              strokeWidth={2.4}
            />
            <Heart
              style={{ fill: palette.matCharmBottom }}
              className="absolute right-[20px] bottom-[14px] w-[12px] h-[12px] text-[#3B2820]"
              strokeWidth={2.4}
            />
          </div>
        )}

        {children}
      </div>
    </div>
  );
};
