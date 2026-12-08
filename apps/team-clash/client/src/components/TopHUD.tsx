import React, { useMemo } from 'react';
import { getTeamPortrait } from '../engine/characterPortrait';
import { getEffectivePreset, useClashStore } from '../store/clashStore';
import { ViewerAvatar } from './ViewerAvatar';
import { useI18n } from '../i18n';

/** Rounds won by one team; replays a bump animation whenever the count changes. */
const SeriesWins: React.FC<{ wins: number; color: string; side: 'LEFT' | 'RIGHT' }> = ({
  wins,
  color,
  side,
}) => (
  <span
    className={`flex items-center gap-1 px-2 py-0.5 rounded-full border-2 border-white/80 shadow-md text-[15px] font-black text-white ${
      side === 'LEFT' ? 'flex-row' : 'flex-row-reverse'
    }`}
    style={{ backgroundColor: color }}
  >
    <span className="text-[13px]">🏆</span>
    <span key={wins} className="inline-block min-w-[10px] text-center animate-amount-bump">
      {wins}
    </span>
  </span>
);

export const TopHUD: React.FC = () => {
  const leftScore = useClashStore((s) => s.leftScore);
  const rightScore = useClashStore((s) => s.rightScore);
  const roundTimeRemaining = useClashStore((s) => s.roundTimeRemaining);
  const seriesScore = useClashStore((s) => s.seriesScore);
  const roundNumber = useClashStore((s) => s.roundNumber);
  const roundStatus = useClashStore((s) => s.roundStatus);
  const isStrobeWarning = useClashStore((s) => s.isStrobeWarning);
  const isFeverActive = useClashStore((s) => s.isFeverActive);
  const feverMultiplier = useClashStore((s) => s.gameplayConfig.feverMultiplier);
  const winStreakEnabled = useClashStore((s) => s.gameplayConfig.winStreakEnabled);
  const winStreak = useClashStore((s) => s.winStreak);
  const recentLeftContributors = useClashStore((s) => s.recentLeftContributors);
  const recentRightContributors = useClashStore((s) => s.recentRightContributors);
  const preset = useClashStore((s) => getEffectivePreset(s.activePresetId, s.customPreset));
  const { t, tp, resolveTeamName } = useI18n();
  const leftTeamName = resolveTeamName(preset.leftTeam);
  const rightTeamName = resolveTeamName(preset.rightTeam);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const mm = mins.toString().padStart(2, '0');
    const ss = secs.toString().padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const leftPortrait = useMemo(() => getTeamPortrait(preset, 'LEFT'), [preset]);
  const rightPortrait = useMemo(() => getTeamPortrait(preset, 'RIGHT'), [preset]);

  const leftMvp = recentLeftContributors[0];
  const rightMvp = recentRightContributors[0];
  const showLeftStreak =
    winStreakEnabled && winStreak.side === 'left' && winStreak.count >= 2;
  const showRightStreak =
    winStreakEnabled && winStreak.side === 'right' && winStreak.count >= 2;

  return (
    <div className="absolute top-0 left-0 right-0 h-[150px] z-30 pointer-events-none px-4 pt-3 flex flex-col justify-between">
      {/* Top Banner Row */}
      <div className="flex items-start justify-between">
        {/* Left Team Pill + Optional Win Streak */}
        <div className="flex flex-col items-start">
          <div
            className="flex items-center space-x-2 px-3 py-1.5 rounded-full shadow-lg border border-white/30 backdrop-blur-md"
            style={{ backgroundColor: preset.leftTeam.primaryColor + 'D9' }}
          >
            <ViewerAvatar
              src={leftMvp ? leftMvp.avatarUrl : leftPortrait}
              name={leftMvp?.nickname ?? leftTeamName}
              seed={leftMvp?.username ?? leftTeamName}
              sizePx={32}
              ringColor={preset.leftTeam.primaryColor}
              ringWidthPx={1}
            />
            <span className="font-extrabold text-sm tracking-wider text-white">
              {leftTeamName}
            </span>
            <span className="bg-black/40 px-2.5 py-0.5 rounded-full font-black text-base text-yellow-300">
              {leftScore}
            </span>
          </div>
          {showLeftStreak && (
            <div className="mt-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 border border-yellow-300 text-white text-[11px] font-black tracking-wider shadow-[0_0_12px_rgba(249,115,22,0.8)] animate-pulse whitespace-nowrap">
              {winStreak.count >= 5
                ? t('hud.winStreakUnstoppable', { count: winStreak.count })
                : tp('hud.winStreak', winStreak.count, { count: winStreak.count })}
            </div>
          )}
        </div>

        {/* Center Live, Match Counter & Fever Power Pill */}
        <div className="flex flex-col items-center">
          <div className="flex items-center space-x-1.5 bg-red-600 px-3 py-0.5 rounded-full text-white font-black text-xs tracking-wider shadow-md animate-pulse">
            <span className="w-2 h-2 rounded-full bg-white inline-block"></span>
            <span>{t('hud.live')}</span>
          </div>

          <div
            className={`mt-1 px-3 py-0.5 rounded-full border text-center backdrop-blur-sm ${
              isFeverActive && roundStatus === 'PLAYING'
                ? 'bg-orange-950/85 border-yellow-400 shadow-[0_0_14px_rgba(251,146,60,0.8)]'
                : 'bg-black/60 border-white/20'
            }`}
          >
            <span className="text-xl font-black text-white tracking-widest font-mono">
              {formatTimer(roundTimeRemaining)}
            </span>
          </div>

          {/* Fever Time Blinking X2 POWER tag right under timer */}
          {isFeverActive && roundStatus === 'PLAYING' && (
            <div className="mt-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 via-orange-600 to-rose-600 border border-yellow-300 text-white text-[11px] font-black tracking-widest shadow-[0_0_14px_rgba(249,115,22,0.9)] animate-pulse whitespace-nowrap">
              {t('hud.feverPower', { mult: feverMultiplier })}
            </div>
          )}

          {/* Series score: rounds won by each team, in team colors */}
          <div
            className="mt-1 flex items-center gap-1.5"
            aria-label={t('hud.seriesScore', {
              leftName: leftTeamName,
              leftWins: seriesScore.left,
              rightName: rightTeamName,
              rightWins: seriesScore.right,
            })}
          >
            <SeriesWins wins={seriesScore.left} color={preset.leftTeam.primaryColor} side="LEFT" />
            <span className="px-2 py-0.5 rounded-full bg-black/60 text-[11px] font-black tracking-widest text-white">
              {t('hud.round', { round: roundNumber })}
            </span>
            <SeriesWins wins={seriesScore.right} color={preset.rightTeam.primaryColor} side="RIGHT" />
          </div>
        </div>

        {/* Right Team Pill + Optional Win Streak */}
        <div className="flex flex-col items-end">
          <div
            className="flex items-center space-x-2 px-3 py-1.5 rounded-full shadow-lg border border-white/30 backdrop-blur-md"
            style={{ backgroundColor: preset.rightTeam.primaryColor + 'D9' }}
          >
            <span className="bg-black/40 px-2.5 py-0.5 rounded-full font-black text-base text-yellow-300">
              {rightScore}
            </span>
            <span className="font-extrabold text-sm tracking-wider text-white">
              {rightTeamName}
            </span>
            <ViewerAvatar
              src={rightMvp ? rightMvp.avatarUrl : rightPortrait}
              name={rightMvp?.nickname ?? rightTeamName}
              seed={rightMvp?.username ?? rightTeamName}
              sizePx={32}
              ringColor={preset.rightTeam.primaryColor}
              ringWidthPx={1}
            />
          </div>
          {showRightStreak && (
            <div className="mt-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 border border-yellow-300 text-white text-[11px] font-black tracking-wider shadow-[0_0_12px_rgba(249,115,22,0.8)] animate-pulse whitespace-nowrap">
              {winStreak.count >= 5
                ? t('hud.winStreakUnstoppable', { count: winStreak.count })
                : tp('hud.winStreak', winStreak.count, { count: winStreak.count })}
            </div>
          )}
        </div>
      </div>

      {/* Warning Strobe Banner when clash is near edge */}
      {isStrobeWarning && (
        <div className="mx-auto bg-red-600/90 text-white font-black text-xs px-4 py-1 rounded-full uppercase tracking-widest animate-bounce shadow-lg border border-yellow-300">
          {t('hud.edgeWarning')}
        </div>
      )}
    </div>
  );
};
