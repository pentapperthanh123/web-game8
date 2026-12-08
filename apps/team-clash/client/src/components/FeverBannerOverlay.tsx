import React, { useEffect, useState } from 'react';
import { VFX_CONFIG } from '../../../shared/constants/clashConfig';
import { useI18n } from '../i18n';
import { useClashStore } from '../store/clashStore';

/**
 * 1.2s fiery warning banner sweeping across the arena when Fever Time (X2 Power) activates.
 */
export const FeverBannerOverlay: React.FC = () => {
  const feverBannerTimestamp = useClashStore((s) => s.feverBannerTimestamp);
  const roundStatus = useClashStore((s) => s.roundStatus);
  const feverMultiplier = useClashStore((s) => s.gameplayConfig.feverMultiplier);
  const { t } = useI18n();
  const [visibleKey, setVisibleKey] = useState<number>(0);

  useEffect(() => {
    if (feverBannerTimestamp <= 0 || roundStatus !== 'PLAYING') {
      setVisibleKey(0);
      return;
    }

    setVisibleKey(feverBannerTimestamp);
    const timer = window.setTimeout(() => {
      setVisibleKey(0);
    }, VFX_CONFIG.FEVER_BANNER_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [feverBannerTimestamp, roundStatus]);

  if (visibleKey === 0) {
    return null;
  }

  const label = t('hud.feverSweep', { mult: feverMultiplier });

  return (
    <div
      key={visibleKey}
      className="absolute top-[226px] inset-x-[-16px] z-40 pointer-events-none"
    >
      <div
        className="w-full py-2.5 px-6 -rotate-2 border-y-[3px] border-yellow-300 shadow-[0_0_32px_rgba(249,115,22,0.85)] animate-fever-sweep flex items-center justify-center"
        style={{
          background:
            'linear-gradient(90deg, rgba(153,27,27,0.92) 0%, rgba(234,88,12,0.96) 50%, rgba(153,27,27,0.92) 100%)',
        }}
      >
        <span
          className="text-[28px] font-black italic uppercase tracking-wider text-yellow-200 whitespace-nowrap"
          style={{
            textShadow: '0 0 14px #fde047, 0 0 28px #f97316, 2px 2px 0 #1c1917',
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
};
