import confetti from 'canvas-confetti';
import { Crown, Sparkles, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ROUND_END_DISPLAY_SECONDS } from '../../../shared/constants/clashConfig';
import { TEAM_PRESETS } from '../../../shared/constants/presets';
import type { LiveVoteState, TeamPresetConfig, ViewerSummary } from '../../../shared/types/clash';
import { useI18n } from '../i18n';
import { useClashStore } from '../store/clashStore';
import { ViewerAvatar } from './ViewerAvatar';

const CHAMPION_GOLD = '#FFD700';
const DRAW_ACCENT = '#CBD5E1';
const URGENT_COUNTDOWN_THRESHOLD = 3;
const VICTORY_BG_IMAGE_URL = '/assets/victory-bg.webp';

interface PodiumStyle {
  rankLabel: string;
  medal: string;
  avatarSizePx: number;
  ringColor: string;
  ringWidthPx: number;
  pedestalHeightClass: string;
  pedestalWidthClass: string;
  elevationClass: string;
  animClass: string;
  borderColor: string;
  badgeBg: string;
  badgeText: string;
  pedestalGradient: string;
}

const PODIUM_STYLES: Record<0 | 1 | 2, PodiumStyle> = {
  0: {
    rankLabel: '#1 MVP',
    medal: '👑',
    avatarSizePx: 88,
    ringColor: CHAMPION_GOLD,
    ringWidthPx: 4,
    pedestalHeightClass: 'h-[104px]',
    pedestalWidthClass: 'w-[182px]',
    elevationClass: '-translate-y-7',
    animClass: 'animate-victory-podium-1',
    borderColor: 'rgba(255, 215, 0, 0.85)',
    badgeBg: 'linear-gradient(90deg, #F59E0B 0%, #FFD700 50%, #FDE047 100%)',
    badgeText: '#111827',
    pedestalGradient:
      'linear-gradient(180deg, rgba(255, 215, 0, 0.34) 0%, rgba(161, 98, 7, 0.28) 48%, rgba(15, 23, 42, 0.92) 100%)',
  },
  1: {
    rankLabel: '#2',
    medal: '🥈',
    avatarSizePx: 68,
    ringColor: '#E2E8F0',
    ringWidthPx: 3,
    pedestalHeightClass: 'h-[82px]',
    pedestalWidthClass: 'w-[152px]',
    elevationClass: 'translate-y-0',
    animClass: 'animate-victory-podium-2',
    borderColor: 'rgba(226, 232, 240, 0.72)',
    badgeBg: 'linear-gradient(90deg, #94A3B8 0%, #E2E8F0 100%)',
    badgeText: '#0F172A',
    pedestalGradient:
      'linear-gradient(180deg, rgba(226, 232, 240, 0.24) 0%, rgba(51, 65, 85, 0.42) 55%, rgba(15, 23, 42, 0.92) 100%)',
  },
  2: {
    rankLabel: '#3',
    medal: '🥉',
    avatarSizePx: 68,
    ringColor: '#D97706',
    ringWidthPx: 3,
    pedestalHeightClass: 'h-[70px]',
    pedestalWidthClass: 'w-[148px]',
    elevationClass: 'translate-y-0',
    animClass: 'animate-victory-podium-3',
    borderColor: 'rgba(217, 119, 6, 0.75)',
    badgeBg: 'linear-gradient(90deg, #B45309 0%, #F59E0B 100%)',
    badgeText: '#FFFBEB',
    pedestalGradient:
      'linear-gradient(180deg, rgba(217, 119, 6, 0.26) 0%, rgba(120, 53, 15, 0.36) 55%, rgba(15, 23, 42, 0.92) 100%)',
  },
};

function launchCelebrationFireworks(winnerColor: string): () => void {
  const palette = [winnerColor, CHAMPION_GOLD, '#FFFFFF'];
  const timers: number[] = [];

  confetti({
    particleCount: 90,
    spread: 105,
    startVelocity: 42,
    origin: { x: 0.5, y: 0.36 },
    colors: palette,
    disableForReducedMotion: true,
  });

  timers.push(
    window.setTimeout(() => {
      confetti({
        particleCount: 48,
        angle: 62,
        spread: 58,
        startVelocity: 54,
        origin: { x: 0.12, y: 0.82 },
        colors: palette,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 48,
        angle: 118,
        spread: 58,
        startVelocity: 54,
        origin: { x: 0.88, y: 0.82 },
        colors: palette,
        disableForReducedMotion: true,
      });
    }, 180)
  );

  timers.push(
    window.setTimeout(() => {
      confetti({
        particleCount: 42,
        angle: 70,
        spread: 64,
        startVelocity: 48,
        origin: { x: 0.22, y: 0.78 },
        colors: palette,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 42,
        angle: 110,
        spread: 64,
        startVelocity: 48,
        origin: { x: 0.78, y: 0.78 },
        colors: palette,
        disableForReducedMotion: true,
      });
    }, 520)
  );

  return () => {
    for (const timer of timers) {
      window.clearTimeout(timer);
    }
  };
}

const StageBackdrop: React.FC<{ winnerColor: string }> = ({ winnerColor }) => {
  const [hasBgError, setHasBgError] = useState(false);

  return (
    <>
      {/* Full-bleed 720x1280 background image with gentle 10s Ken Burns zoom (1.0 -> 1.06) */}
      {!hasBgError && (
        <img
          src={VICTORY_BG_IMAGE_URL}
          alt=""
          aria-hidden="true"
          onError={() => setHasBgError(true)}
          className="absolute inset-0 w-full h-full object-cover animate-victory-ken-burns pointer-events-none"
        />
      )}

      {/* Layer 1: Winner team color tint (opacity 0.35, mix-blend-mode: screen) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${winnerColor} 0%, ${winnerColor}66 48%, transparent 85%)`,
          opacity: 0.35,
          mixBlendMode: 'screen',
        }}
      />

      {/* Layer 2: Edge vignette darkening toward all 4 sides (rgba(0,0,0,0.65)) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(0, 0, 0, 0.14) 20%, rgba(0, 0, 0, 0.65) 100%)',
        }}
      />

      {/* Opening impact flash */}
      <div
        className="absolute inset-0 bg-white pointer-events-none animate-victory-flash"
        style={{ mixBlendMode: 'overlay' }}
      />
    </>
  );
};

const HeroVictoryBanner: React.FC<{
  roundNumber: number;
  title: string;
  isDraw: boolean;
  winnerColor: string;
}> = ({ roundNumber, title, isDraw, winnerColor }) => {
  const { t } = useI18n();

  return (
    <div className="w-full flex flex-col items-center animate-victory-slam">
      {/* Top Champion Tag */}
      <div
        className="inline-flex items-center gap-2 px-4 py-1 rounded-full border text-[12px] font-black tracking-[0.22em] uppercase text-yellow-300 shadow-lg mb-2.5"
        style={{
          borderColor: `${CHAMPION_GOLD}99`,
          backgroundColor: 'rgba(10, 14, 32, 0.85)',
          boxShadow: `0 0 18px ${winnerColor}66`,
        }}
      >
        <Trophy className="w-3.5 h-3.5 text-yellow-300" />
        <span>{t('victory.roundComplete', { round: roundNumber })}</span>
        <span className="text-white/50">•</span>
        <span className="text-white">{isDraw ? t('victory.drawTitle') : t('victory.badge')}</span>
      </div>

      {/* Skewed Esports Ribbon (no flat rounded box) */}
      <div className="relative w-full max-w-[590px] flex items-center justify-center">
        {/* Accent wing bars */}
        <div
          className="absolute inset-x-6 h-[5px] -top-1.5 -skew-x-12 rounded-full opacity-90"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${CHAMPION_GOLD} 30%, #ffffff 50%, ${winnerColor} 75%, transparent 100%)`,
          }}
        />
        <div
          className="absolute inset-x-10 h-[4px] -bottom-1.5 -skew-x-12 rounded-full opacity-90"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${winnerColor} 25%, #ffffff 50%, ${CHAMPION_GOLD} 75%, transparent 100%)`,
          }}
        />

        <div
          className="relative w-full py-3.5 px-8 -skew-x-12 overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.85)]"
          style={{
            background: `linear-gradient(100deg, transparent 0%, ${winnerColor}CC 16%, rgba(8, 12, 28, 0.94) 50%, ${winnerColor}CC 84%, transparent 100%)`,
            boxShadow: `0 0 42px ${winnerColor}66`,
          }}
        >
          {/* Shimmer light sweep across the ribbon */}
          <div
            className="absolute inset-y-0 w-28 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-victory-shimmer pointer-events-none"
          />

          <div className="skew-x-12 flex items-center justify-center">
            <h1
              className="text-[48px] leading-none font-black italic uppercase tracking-wider text-center bg-clip-text text-transparent"
              style={{
                backgroundImage: isDraw
                  ? 'linear-gradient(180deg, #FFFFFF 15%, #CBD5E1 90%)'
                  : `linear-gradient(180deg, #FFFFFF 22%, ${CHAMPION_GOLD} 62%, ${winnerColor} 100%)`,
                filter: `drop-shadow(0 0 18px ${winnerColor}) drop-shadow(0 4px 0 rgba(0,0,0,0.9))`,
              }}
            >
              {title}
            </h1>
          </div>
        </div>
      </div>
    </div>
  );
};

const FinalDominanceBar: React.FC<{
  preset: TeamPresetConfig;
  clashPosition: number;
  leftScore: number;
  rightScore: number;
}> = ({ preset, clashPosition, leftScore, rightScore }) => {
  const { tp, resolveTeamName } = useI18n();
  const leftPercent = Math.round(Math.max(0, Math.min(100, clashPosition)));
  const rightPercent = 100 - leftPercent;

  return (
    <div className="w-full max-w-[540px] mt-3 px-2 animate-victory-dominance">
      {/* Labels: Team Name + % + Total Points */}
      <div className="flex items-center justify-between text-[13px] font-black tracking-wide mb-1.5">
        <div className="flex items-center gap-2">
          <span
            className="px-2 py-0.5 rounded text-white text-[11px] uppercase"
            style={{ backgroundColor: preset.leftTeam.primaryColor }}
          >
            {resolveTeamName(preset.leftTeam)}
          </span>
          <span className="text-white text-[16px] font-mono">{leftPercent}%</span>
          <span className="text-slate-300 text-[12px] font-bold">
            ({tp('hud.points', leftScore, { count: leftScore })})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-300 text-[12px] font-bold">
            ({tp('hud.points', rightScore, { count: rightScore })})
          </span>
          <span className="text-white text-[16px] font-mono">{rightPercent}%</span>
          <span
            className="px-2 py-0.5 rounded text-white text-[11px] uppercase"
            style={{ backgroundColor: preset.rightTeam.primaryColor }}
          >
            {resolveTeamName(preset.rightTeam)}
          </span>
        </div>
      </div>

      {/* Dual Dominance Progress Bar */}
      <div className="relative h-4 w-full rounded-full overflow-hidden bg-slate-950/90 border border-white/25 shadow-inner flex">
        <div
          className="h-full transition-[width] duration-500 ease-out"
          style={{
            width: `${leftPercent}%`,
            background: `linear-gradient(90deg, ${preset.leftTeam.primaryColor} 0%, ${preset.leftTeam.secondaryColor} 100%)`,
          }}
        />
        <div className="w-[3px] h-full bg-white shadow-[0_0_8px_#ffffff] shrink-0" />
        <div
          className="h-full flex-1"
          style={{
            background: `linear-gradient(90deg, ${preset.rightTeam.secondaryColor} 0%, ${preset.rightTeam.primaryColor} 100%)`,
          }}
        />
      </div>
    </div>
  );
};

const PodiumSlot: React.FC<{
  mvp: ViewerSummary;
  rankIndex: 0 | 1 | 2;
  pointsLabel: string;
}> = ({ mvp, rankIndex, pointsLabel }) => {
  const style = PODIUM_STYLES[rankIndex];
  const isChampion = rankIndex === 0;

  return (
    <div
      className={`flex flex-col items-center ${style.elevationClass} ${style.animClass}`}
    >
      {/* Avatar Cluster */}
      <div className="relative flex flex-col items-center mb-2">
        {/* Crown + Sparkle Burst for #1 MVP */}
        {isChampion && (
          <div className="relative flex items-center justify-center mb-1">
            <Sparkles className="w-11 h-11 text-yellow-300 absolute -top-2 pointer-events-none animate-victory-sparkle" />
            <div className="animate-victory-crown drop-shadow-[0_0_12px_rgba(255,215,0,0.95)]">
              <Crown className="w-8 h-8 text-yellow-300 fill-yellow-400" />
            </div>
          </div>
        )}

        {/* Rotating Halo Behind #1 Avatar */}
        <div className="relative flex items-center justify-center">
          {isChampion && (
            <div
              className="absolute -inset-3 rounded-full opacity-75 animate-victory-sunburst pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(255,215,0,0.9), transparent 30%, rgba(255,255,255,0.8) 50%, transparent 80%, rgba(255,215,0,0.9))',
                maskImage: 'radial-gradient(circle, transparent 58%, black 60%)',
                WebkitMaskImage: 'radial-gradient(circle, transparent 58%, black 60%)',
              }}
            />
          )}

          <div
            className="rounded-full p-0.5"
            style={{
              boxShadow: isChampion
                ? '0 0 28px rgba(255, 215, 0, 0.85)'
                : `0 0 14px ${style.ringColor}66`,
            }}
          >
            <ViewerAvatar
              src={mvp.avatarUrl}
              name={mvp.nickname}
              seed={mvp.username}
              sizePx={style.avatarSizePx}
              ringColor={style.ringColor}
              ringWidthPx={style.ringWidthPx}
            />
          </div>

          <span
            className="absolute -bottom-2 px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wider shadow-lg border border-white/60 whitespace-nowrap"
            style={{
              background: style.badgeBg,
              color: style.badgeText,
            }}
          >
            {style.medal} {style.rankLabel}
          </span>
        </div>
      </div>

      {/* Glassmorphic Tiered Pedestal */}
      <div
        className={`relative ${style.pedestalWidthClass} ${style.pedestalHeightClass} rounded-t-2xl border-t-2 border-x backdrop-blur-md flex flex-col items-center justify-center px-2.5 pt-2 overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.65)]`}
        style={{
          borderColor: style.borderColor,
          background: style.pedestalGradient,
        }}
      >
        {isChampion && (
          <div className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-yellow-200/30 to-transparent animate-victory-shimmer pointer-events-none" />
        )}

        <span
          className={`relative z-10 w-full truncate text-center font-black text-white drop-shadow ${
            isChampion ? 'text-[16px]' : 'text-[14px]'
          }`}
        >
          {mvp.nickname}
        </span>

        <span
          className={`relative z-10 mt-1.5 px-2.5 py-0.5 rounded-full font-black tracking-wide whitespace-nowrap ${
            isChampion
              ? 'bg-yellow-400 text-slate-950 text-[13px] shadow-[0_0_12px_rgba(255,215,0,0.75)]'
              : 'bg-slate-950/75 text-yellow-300 border border-white/15 text-[12px]'
          }`}
        >
          {pointsLabel}
        </span>
      </div>
    </div>
  );
};

const MvpPodium: React.FC<{
  contributors: ViewerSummary[];
  pointsFormatter: (pts: number) => string;
  title: string;
  emptyText: string;
}> = ({ contributors, pointsFormatter, title, emptyText }) => {
  // Podium display order: #2 (Left) — #1 (Center) — #3 (Right), gracefully centered for < 3
  const slots: Array<{ mvp: ViewerSummary; rankIndex: 0 | 1 | 2 }> = [];
  if (contributors[1]) slots.push({ mvp: contributors[1], rankIndex: 1 });
  if (contributors[0]) slots.push({ mvp: contributors[0], rankIndex: 0 });
  if (contributors[2]) slots.push({ mvp: contributors[2], rankIndex: 2 });

  return (
    <div className="w-full max-w-[600px] flex flex-col items-center">
      <div className="px-4 py-1 rounded-full bg-slate-950/75 border border-yellow-400/40 text-[12px] font-black uppercase tracking-[0.2em] text-yellow-300 shadow mb-8 animate-victory-dominance">
        {title}
      </div>

      {slots.length === 0 ? (
        <div className="w-full max-w-[380px] py-8 px-4 rounded-2xl bg-slate-900/75 border border-white/15 text-center text-slate-300 text-sm font-semibold animate-victory-podium-1">
          {emptyText}
        </div>
      ) : (
        <div className="w-full flex items-end justify-center gap-3 pt-2">
          {slots.map(({ mvp, rankIndex }) => (
            <PodiumSlot
              key={`${mvp.id}_${rankIndex}`}
              mvp={mvp}
              rankIndex={rankIndex}
              pointsLabel={pointsFormatter(mvp.totalPoints)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const LiveVotePanel: React.FC<{ liveVote: LiveVoteState }> = ({ liveVote }) => {
  const { t, tp, resolvePresetName } = useI18n();
  const maxVotes = liveVote.options.reduce((max, opt) => Math.max(max, opt.votes), 0);

  return (
    <div className="w-full max-w-[540px] rounded-2xl px-4 py-2.5 bg-slate-950/82 border border-white/20 backdrop-blur-md shadow-xl animate-victory-countdown">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[12px] font-black tracking-widest uppercase text-yellow-300">
          {t('victory.voteTitle')}
        </span>
        <span className="text-[11px] font-bold text-slate-300">{t('victory.voteHint')}</span>
      </div>

      <div className="space-y-1.5">
        {liveVote.options.map((opt) => {
          const hasVotes = opt.votes > 0;
          const percent =
            liveVote.totalVotes > 0 ? Math.round((opt.votes / liveVote.totalVotes) * 100) : 0;
          const isLeading = maxVotes > 0 && opt.votes === maxVotes;
          const presetConfig = TEAM_PRESETS[opt.presetId];
          const optionLabel = presetConfig ? resolvePresetName(presetConfig) : opt.label;

          return (
            <div
              key={`${opt.index}_${opt.presetId}`}
              className={`relative h-7 rounded-xl overflow-hidden border flex items-center justify-between px-2.5 ${
                isLeading ? 'border-yellow-300 bg-slate-900/90' : 'border-white/15 bg-slate-900/65'
              }`}
            >
              {/* Vote proportion progress fill */}
              <div
                className="absolute inset-y-0 left-0 transition-[width] duration-300 ease-out opacity-45"
                style={{
                  width: `${percent}%`,
                  background: `linear-gradient(90deg, ${opt.leftColor} 0%, ${opt.rightColor} 100%)`,
                }}
              />

              <div className="relative z-10 flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-md bg-yellow-400 text-slate-950 text-[12px] font-black flex items-center justify-center shrink-0">
                  {opt.index}
                </span>
                <span className="truncate text-[13px] font-black text-white tracking-wide">
                  {optionLabel}
                </span>
              </div>

              <div className="relative z-10 flex items-center gap-1.5 shrink-0">
                {/* No "0 votes": an empty option shows a quiet dash instead. */}
                {hasVotes ? (
                  <span className="text-[11px] font-extrabold text-yellow-300">
                    {tp('victory.votes', opt.votes, { count: opt.votes })}
                  </span>
                ) : (
                  <span className="text-[11px] font-extrabold text-slate-500">–</span>
                )}
                {hasVotes && (
                  <span className="text-[11px] font-mono font-bold text-slate-300">
                    ({percent}%)
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const NextRoundCountdownBar: React.FC<{
  secondsRemaining: number;
  winnerColor: string;
}> = ({ secondsRemaining, winnerColor }) => {
  const { t } = useI18n();
  const displaySeconds = Math.max(0, Math.ceil(secondsRemaining));
  const isUrgent = displaySeconds > 0 && displaySeconds <= URGENT_COUNTDOWN_THRESHOLD;
  const progressPercent = Math.max(
    0,
    Math.min(100, (secondsRemaining / ROUND_END_DISPLAY_SECONDS) * 100)
  );

  return (
    <div className="w-full max-w-[340px] animate-victory-countdown">
      <div
        className={`rounded-2xl px-5 py-2.5 bg-slate-950/88 border backdrop-blur-md shadow-xl transition-colors ${
          isUrgent ? 'border-rose-400' : 'border-white/20'
        }`}
      >
        <div className="flex items-center justify-center gap-2 mb-1.5">
          <span className="text-[12px] font-black tracking-widest uppercase text-slate-200">
            {t('victory.nextRoundIn', { seconds: displaySeconds })}
          </span>
          {isUrgent && (
            <span className="text-[16px] font-black font-mono text-rose-400 animate-ping">
              !
            </span>
          )}
        </div>

        <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-150 ease-linear"
            style={{
              width: `${progressPercent}%`,
              background: isUrgent
                ? 'linear-gradient(90deg, #F43F5E 0%, #FACC15 100%)'
                : `linear-gradient(90deg, ${winnerColor} 0%, ${CHAMPION_GOLD} 100%)`,
            }}
          />
        </div>
      </div>
    </div>
  );
};

/**
 * Esports / Anime Arcade Champion Victory Overlay:
 * Constrained strictly inside the 9:16 TikTok LIVE Safe Zone (12%–78% height).
 */
export const VictoryOverlay: React.FC = () => {
  const roundStatus = useClashStore((s) => s.roundStatus);
  const roundNumber = useClashStore((s) => s.roundNumber);
  const lastRoundWinner = useClashStore((s) => s.lastRoundWinner);
  const roundEndCountdown = useClashStore((s) => s.roundEndCountdown);
  const topRoundContributors = useClashStore((s) => s.topRoundContributors);
  const clashPosition = useClashStore((s) => s.clashPosition);
  const leftScore = useClashStore((s) => s.leftScore);
  const rightScore = useClashStore((s) => s.rightScore);
  const winStreakEnabled = useClashStore((s) => s.gameplayConfig.winStreakEnabled);
  const winStreak = useClashStore((s) => s.winStreak);
  const streakBrokenInfo = useClashStore((s) => s.streakBrokenInfo);
  const liveVoteEnabled = useClashStore((s) => s.socialConfig.liveVoteEnabled);
  const liveVote = useClashStore((s) => s.liveVote);
  const getActivePreset = useClashStore((s) => s.getActivePreset);

  const preset = getActivePreset();
  const { t, tp, resolveTeamName } = useI18n();

  const isDraw = lastRoundWinner === null;
  const isLeft = lastRoundWinner === 'LEFT';
  const winnerTeam = isLeft ? preset.leftTeam : preset.rightTeam;
  const winnerColor = isDraw ? DRAW_ACCENT : winnerTeam.primaryColor;

  useEffect(() => {
    if (roundStatus !== 'ROUND_END') return;
    return launchCelebrationFireworks(winnerColor);
  }, [roundStatus, roundNumber, winnerColor]);

  if (roundStatus !== 'ROUND_END') {
    return null;
  }

  const bannerTitle = isDraw
    ? t('victory.drawTitle')
    : t('victory.teamWins', { team: resolveTeamName(winnerTeam) });
  const brokenTeam =
    streakBrokenInfo?.brokenSide === 'left' ? preset.leftTeam : preset.rightTeam;
  const brokenTeamName = resolveTeamName(brokenTeam);
  const showWinStreak = winStreakEnabled && !isDraw && !streakBrokenInfo && winStreak.count >= 2;
  const showStreakBroken = winStreakEnabled && !isDraw && Boolean(streakBrokenInfo);

  return (
    <div
      key={`victory-round-${roundNumber}-${lastRoundWinner ?? 'draw'}`}
      className="absolute inset-0 z-50 bg-slate-950 select-none overflow-hidden"
    >
      <StageBackdrop winnerColor={winnerColor} />

      {/* TikTok LIVE Safe Zone (12% to 78% of 1280px stage height) */}
      <div className="absolute inset-x-0 top-[12%] bottom-[22%] flex flex-col items-center justify-between px-5 py-2">
        <div className="w-full flex flex-col items-center">
          <HeroVictoryBanner
            roundNumber={roundNumber}
            title={bannerTitle}
            isDraw={isDraw}
            winnerColor={winnerColor}
          />

          {/* Win Streak / Streak Broken Highlight Badge */}
          {showStreakBroken && streakBrokenInfo && (
            <div className="mt-2.5 flex items-center gap-2 px-4 py-1 rounded-full bg-gradient-to-r from-rose-600 via-red-600 to-amber-500 border-2 border-yellow-300 shadow-[0_0_24px_rgba(244,63,94,0.85)] animate-victory-slam">
              <span className="text-[14px] font-black uppercase tracking-wider text-white">
                {t('victory.streakBroken')}
              </span>
              <span className="text-[12px] font-bold text-yellow-200">
                {t('victory.streakBrokenDetail', {
                  team: brokenTeamName,
                  count: streakBrokenInfo.brokenCount,
                })}
              </span>
            </div>
          )}

          {showWinStreak && (
            <div className="mt-2.5 px-4 py-1 rounded-full bg-gradient-to-r from-orange-600 via-amber-500 to-yellow-400 border-2 border-white/80 shadow-[0_0_22px_rgba(249,115,22,0.85)] animate-victory-dominance">
              <span className="text-[14px] font-black uppercase tracking-wider text-slate-950">
                {t('victory.winStreak', { count: winStreak.count })}
              </span>
            </div>
          )}

          <FinalDominanceBar
            preset={preset}
            clashPosition={clashPosition}
            leftScore={leftScore}
            rightScore={rightScore}
          />
        </div>

        <MvpPodium
          contributors={topRoundContributors}
          pointsFormatter={(pts) => tp('hud.points', pts, { count: pts })}
          title={t('victory.topMvpTitle')}
          emptyText={t('victory.noRankedPlayers')}
        />

        {liveVoteEnabled && liveVote && <LiveVotePanel liveVote={liveVote} />}

        <NextRoundCountdownBar
          secondsRemaining={roundEndCountdown}
          winnerColor={winnerColor}
        />
      </div>
    </div>
  );
};
