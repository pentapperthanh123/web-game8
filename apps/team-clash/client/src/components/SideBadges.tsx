import React from 'react';
import type { TeamId, ViewerSummary } from '../../../shared/types/clash';
import { useI18n } from '../i18n';
import { getEffectivePreset, useClashStore } from '../store/clashStore';
import { ViewerAvatar } from './ViewerAvatar';

const MAX_LEADERBOARD_ROWS = 3;
const LEADERBOARD_CARD_BG = 'rgba(12, 16, 28, 0.78)';
const GOLD_RING_COLOR = '#FACC15';

interface RankBadgeStyle {
  rankLabel: string;
  badgeClass: string;
  rowClass: string;
  avatarSizePx: number;
}

const RANK_STYLE_BY_INDEX: Record<number, RankBadgeStyle> = {
  0: {
    rankLabel: '1',
    badgeClass: 'bg-amber-400 text-slate-950',
    rowClass: 'bg-amber-400/15 border border-amber-400/55 shadow-[inset_0_0_12px_rgba(251,191,36,0.12)]',
    avatarSizePx: 36,
  },
  1: {
    rankLabel: '2',
    badgeClass: 'bg-slate-200 text-slate-900',
    rowClass: 'bg-white/[0.05] border border-white/10',
    avatarSizePx: 34,
  },
  2: {
    rankLabel: '3',
    badgeClass: 'bg-orange-400 text-slate-950',
    rowClass: 'bg-white/[0.04] border border-white/10',
    avatarSizePx: 34,
  },
};

const DEFAULT_RANK_STYLE: RankBadgeStyle = RANK_STYLE_BY_INDEX[2];

interface LeaderboardRowProps {
  index: number;
  user: ViewerSummary;
  isLeft: boolean;
  teamColor: string;
  pointsLabel: string;
}

const LeaderboardRow: React.FC<LeaderboardRowProps> = ({
  index,
  user,
  isLeft,
  teamColor,
  pointsLabel,
}) => {
  const rankStyle = RANK_STYLE_BY_INDEX[index] ?? DEFAULT_RANK_STYLE;
  const directionClass = isLeft ? 'flex-row text-left' : 'flex-row-reverse text-right';
  const badgePosClass = isLeft ? '-top-1 -left-1' : '-top-1 -right-1';
  const ringColor = index === 0 ? GOLD_RING_COLOR : teamColor;

  return (
    <div
      className={`w-full min-h-[44px] px-2 py-1 rounded-[10px] flex items-center gap-2 ${directionClass} ${rankStyle.rowClass}`}
    >
      <div className="relative shrink-0">
        <ViewerAvatar
          src={user.avatarUrl}
          name={user.nickname}
          seed={user.username}
          sizePx={rankStyle.avatarSizePx}
          ringColor={ringColor}
          ringWidthPx={2}
        />
        <span
          className={`absolute ${badgePosClass} w-[17px] h-[17px] rounded-full flex items-center justify-center text-[10px] leading-none font-black border border-slate-950 shadow-sm ${rankStyle.badgeClass}`}
        >
          {rankStyle.rankLabel}
        </span>
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center leading-tight">
        <span className="w-full truncate text-[13px] leading-[1.25] font-extrabold text-white">
          {user.nickname}
        </span>
        <span className="text-[11px] leading-[1.15] font-black text-yellow-300">
          {pointsLabel}
        </span>
      </div>
    </div>
  );
};

interface TeamTopCardProps {
  side: TeamId;
  teamName: string;
  color: string;
  contributors: ViewerSummary[];
}

const TeamTopCard: React.FC<TeamTopCardProps> = ({ side, teamName, color, contributors }) => {
  const { t, tp } = useI18n();
  const isLeft = side === 'LEFT';
  const visibleRows = contributors.slice(0, MAX_LEADERBOARD_ROWS);

  return (
    <div
      className="w-[266px] rounded-[14px] border-2 overflow-hidden backdrop-blur-sm shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
      style={{ borderColor: color, backgroundColor: LEADERBOARD_CARD_BG }}
    >
      <div
        className="w-full py-1 px-3 text-center text-[12px] leading-tight font-black tracking-widest uppercase text-white"
        style={{ backgroundColor: color }}
      >
        {t('hud.topTeam', { team: teamName })}
      </div>

      {visibleRows.length > 0 && (
        <div className="p-1.5 flex flex-col gap-1.5">
          {visibleRows.map((user, index) => (
            <LeaderboardRow
              key={user.id}
              index={index}
              user={user}
              isLeft={isLeft}
              teamColor={color}
              pointsLabel={tp('hud.points', user.totalPoints, { count: user.totalPoints })}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/** Unified top-3 leaderboard cards per team, symmetrically framed below TopHUD. */
export const SideBadges: React.FC = () => {
  const topLeft = useClashStore((s) => s.topLeftContributors);
  const topRight = useClashStore((s) => s.topRightContributors);
  const preset = useClashStore((s) => getEffectivePreset(s.activePresetId, s.customPreset));
  const { resolveTeamName } = useI18n();

  if (topLeft.length === 0 && topRight.length === 0) {
    return null;
  }

  return (
    <div className="absolute inset-x-0 top-[196px] pointer-events-none z-20 flex justify-between items-start px-3">
      <TeamTopCard
        side="LEFT"
        teamName={resolveTeamName(preset.leftTeam)}
        color={preset.leftTeam.primaryColor}
        contributors={topLeft}
      />
      <TeamTopCard
        side="RIGHT"
        teamName={resolveTeamName(preset.rightTeam)}
        color={preset.rightTeam.primaryColor}
        contributors={topRight}
      />
    </div>
  );
};
