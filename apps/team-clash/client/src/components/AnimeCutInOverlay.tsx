import React from 'react';
import { useI18n, type TranslationKey } from '../i18n';
import { getEffectivePreset, useClashStore } from '../store/clashStore';
import { resolveGiftImage } from '../utils/giftCatalog';
import { ViewerAvatar } from './ViewerAvatar';

const CUT_IN_KEY_BY_TIER: Record<'MEDIUM' | 'LARGE', TranslationKey> = {
  MEDIUM: 'banner.superBeam',
  LARGE: 'banner.ultimate',
};

const BANNER_DARK_BASE = '#091526';
const BANNER_DARK_MID = '#0D1E36';
const ULTIMATE_BORDER_COLOR = '#FDE047';
const DEFAULT_BORDER_COLOR = '#FFFFFF';

/**
 * High-impact 1.4s diagonal Anime Cut-in Banner slashing across the 9:16 stage
 * whenever a Super Beam (5–29 coins) or Ultimate Clash (30+ coins) gift detonates.
 */
export const AnimeCutInOverlay: React.FC = () => {
  const cutIn = useClashStore((s) => s.activeCutIn);
  const preset = useClashStore((s) => getEffectivePreset(s.activePresetId, s.customPreset));
  const { t, resolveTeamName } = useI18n();

  if (!cutIn) {
    return null;
  }

  const isUltimate = cutIn.tier === 'LARGE';
  const isLeft = cutIn.team === 'LEFT';
  const titleText = t(CUT_IN_KEY_BY_TIER[cutIn.tier]);
  const liveTeamName = resolveTeamName(isLeft ? preset.leftTeam : preset.rightTeam);
  const slashAnimClass = isLeft ? 'animate-cutin-left' : 'animate-cutin-right';
  const giftImageUrl = resolveGiftImage(cutIn.giftName);

  const borderColor = isUltimate ? ULTIMATE_BORDER_COLOR : DEFAULT_BORDER_COLOR;
  const gradientAngle = isLeft ? 105 : 255;
  const teamDeepColor = `color-mix(in srgb, ${cutIn.teamColor} 62%, ${BANNER_DARK_BASE})`;

  return (
    <div
      key={cutIn.id}
      className="absolute top-[292px] inset-x-[-24px] z-40 pointer-events-none overflow-visible"
    >
      <div
        className={`relative -rotate-3 py-3 px-8 border-y-[4px] shadow-[0_0_40px_rgba(0,0,0,0.9)] overflow-hidden ${slashAnimClass}`}
        style={{
          borderColor,
          background: `linear-gradient(${gradientAngle}deg, ${BANNER_DARK_BASE} 0%, ${BANNER_DARK_MID} 42%, ${teamDeepColor} 100%)`,
          boxShadow: `0 0 36px ${cutIn.teamColor}, inset 0 1px 0 rgba(255, 255, 255, 0.35)`,
        }}
      >
        {/* Glossy Top Half Highlight */}
        <div
          className="absolute inset-x-0 top-0 h-1/2 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.05) 60%, rgba(255, 255, 255, 0) 100%)',
          }}
        />

        {/* Two Wide Soft Diagonal Sheen Streaks (opacity ~0.1, zero text clutter) */}
        <div className="absolute -top-[70%] left-[18%] w-[120px] h-[240%] -skew-x-[28deg] bg-white opacity-[0.10] pointer-events-none" />
        <div className="absolute -top-[70%] left-[35%] w-[64px] h-[240%] -skew-x-[28deg] bg-white opacity-[0.07] pointer-events-none" />

        {/* Bright Edge Flash Bars */}
        <div className="absolute inset-x-0 top-0 h-[3px] bg-white/90" />
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/90" />

        <div
          className={`relative z-10 flex items-center justify-center gap-4 px-4 ${
            isLeft ? 'flex-row' : 'flex-row-reverse'
          }`}
        >
          {/* Zoomed Donor Avatar */}
          <div className="relative shrink-0 animate-cutin-avatar">
            <div
              className="rounded-full p-1 shadow-[0_0_24px_rgba(255,255,255,0.85)]"
              style={{
                background: `linear-gradient(135deg, #ffffff, ${cutIn.teamColor})`,
              }}
            >
              <ViewerAvatar
                src={cutIn.avatarUrl}
                name={cutIn.nickname}
                seed={cutIn.username}
                sizePx={isUltimate ? 86 : 74}
                ringColor={isUltimate ? '#FDE047' : '#FFFFFF'}
                ringWidthPx={3}
              />
            </div>
            <span
              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider text-white border border-white shadow-lg whitespace-nowrap"
              style={{ backgroundColor: cutIn.teamColor }}
            >
              {liveTeamName}
            </span>
          </div>

          {/* Glowing Anime Impact Text + Donor & Gift Info */}
          <div
            className={`flex flex-col min-w-0 ${
              isLeft ? 'items-start text-left' : 'items-end text-right'
            }`}
          >
            <div
              className={`font-black italic tracking-wider uppercase leading-none whitespace-nowrap ${
                isUltimate ? 'text-[38px] text-yellow-300' : 'text-[32px] text-white'
              }`}
              style={{
                textShadow: isUltimate
                  ? `0 0 18px #FDE047, 0 0 36px ${cutIn.teamColor}, 3px 3px 0 #09090b`
                  : `0 0 16px #FFFFFF, 0 0 28px ${cutIn.teamColor}, 3px 3px 0 #09090b`,
              }}
            >
              {titleText}
            </div>

            <div className="mt-1.5 flex items-center gap-2 max-w-[440px]">
              <span className="truncate text-[20px] font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                {cutIn.nickname}
              </span>
              <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/75 border border-white/40 text-[14px] font-extrabold text-yellow-300 whitespace-nowrap">
                {giftImageUrl ? (
                  <img
                    src={giftImageUrl}
                    alt={cutIn.giftName}
                    className="w-5 h-5 object-contain shrink-0"
                  />
                ) : (
                  <span>🎁</span>
                )}
                <span>
                  {cutIn.giftName}
                  {cutIn.repeatCount > 1 ? ` ×${cutIn.repeatCount}` : ''}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
