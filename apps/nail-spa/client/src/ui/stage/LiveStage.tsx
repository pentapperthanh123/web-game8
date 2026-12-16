import React from 'react';
import { AMBIANCE_LIGHTING, THEMES } from '@shared/constants/themes';
import { useResolvedAmbiance } from '../../hooks/useResolvedAmbiance';
import { SpaCanvas } from '../../scene/SpaCanvas';
import { useSpaStore } from '../../store/spaStore';
import { LiveActivityPill } from './LiveActivityPill';
import { NailShowcase } from './NailShowcase';
import { QueueDock } from './QueueDock';
import { DebugBadge } from './StageBanners';
import { StageBrandCard } from './StageBrandCard';

type StageStyle = React.CSSProperties & Record<`--spa-${string}`, string>;

/**
 * Live 3D spa stage in three bands of the 9:16 frame:
 * - top 3% - 12%: brand card + keyword board (left), live activity pill (right);
 * - middle 12% - 83%: no UI at all, the salon and the characters stay fully visible;
 * - bottom dock 83% - 96%: guest queue (62%) and nail showcase (38%), under the TikTok comment stream.
 * Fills its parent (`100% x 100%`): full viewport in the Mirror route, CSS-scaled in the admin preview.
 */
export const LiveStage: React.FC = () => {
  const themeId = useSpaStore((state) => state.snapshot.settings.themeId);
  const isDebug3d = useSpaStore((state) => state.snapshot.settings.isDebug3d);
  // The admin preview hides the info panels unless its "show info" toggle is on; Mirror / OBS follow the setting
  const isStageHudVisible = useSpaStore(
    (state) => state.snapshot.settings.isStageHudVisible && (!state.isEmbedded || state.isPreviewHudVisible),
  );
  const theme = THEMES[themeId];
  const ambiance = AMBIANCE_LIGHTING[useResolvedAmbiance()];
  const style: StageStyle = {
    background: `linear-gradient(180deg, ${ambiance.stageGradient[0]} 0%, ${ambiance.stageGradient[1]} 100%)`,
    '--spa-primary': theme.uiPrimary,
    '--spa-accent': theme.uiAccent,
    '--spa-surface': theme.uiSurface,
    '--spa-ink': theme.uiInk,
  };

  return (
    <div className="relative w-full h-full overflow-hidden select-none font-body" style={style}>
      <SpaCanvas />
      <div className="absolute inset-0 pointer-events-none">
        {isStageHudVisible && (
          <>
            <StageBrandCard />
            <LiveActivityPill />
            <div className="absolute left-4 right-4 top-[83%] h-[13%] flex gap-2">
              <QueueDock />
              <NailShowcase />
            </div>
          </>
        )}
        {isDebug3d && <DebugBadge />}
      </div>
    </div>
  );
};
