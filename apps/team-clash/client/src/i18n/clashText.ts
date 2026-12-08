import type { PushTier } from '../../../shared/types/clash';
import { useClashStore } from '../store/clashStore';
import type { GiftMenuKey } from '../utils/giftCatalog';

export type ClashLanguage = 'EN' | 'VI';

/**
 * Every viewer-facing string of the stage lives here so the whole overlay switches language
 * together. English is the default (`language: 'EN'` in the store); VI is kept in sync for the
 * admin language toggle.
 */
export interface ClashText {
  live: string;
  tapToEnableSound: string;
  round: (roundNumber: number) => string;
  /** Accessible label for the series score (rounds won by each team). */
  seriesScore: (leftName: string, leftWins: number, rightName: string, rightWins: number) => string;
  edgeWarning: string;
  /** Join hint, rendered as: {guidanceType} [KEY] {guidanceFor} TEAM ⚔️ … */
  guidanceType: string;
  guidanceFor: string;
  pushHint: (key: string) => string;
  topTeam: (teamName: string) => string;
  points: (value: number) => string;
  teamWins: (teamName: string) => string;
  roundComplete: (roundNumber: number) => string;
  victoryBadge: string;
  victorySubtitle: string;
  drawTitle: string;
  drawSubtitle: string;
  roundMvpTitle: string;
  noRankedPlayers: string;
  nextRoundIn: string;
  nextRoundShort: (seconds: number) => string;
  /** Small title above the pre-round countdown digits. */
  countdownTitle: (roundNumber: number) => string;
  /** Burst shown when the countdown reaches 0 and pushes unlock. */
  roundStartBanner: string;
  feverSweepTitle: string;
  feverPowerBadge: (mult: number) => string;
  winStreakBadge: (count: number) => string;
  winStreakVictoryBadge: (count: number) => string;
  streakBrokenBadge: string;
  streakBrokenDetail: (teamName: string, count: number) => string;
  followBuffMessage: (username: string, percent: string) => string;
  shareBuffMessage: (username: string, percent: string) => string;
  voteNextRoundTitle: string;
  voteHint: string;
  voteCountLabel: (count: number) => string;
  giftSent: string;
  pushPercent: (percent: number) => string;
  coins: (value: number) => string;
  giftTierTitle: { SMALL: string; MEDIUM: string; LARGE: string };
  boostPanelTitle: string;
  boostEffect: (tier: PushTier, percent: number) => string;
  /** Label over the damage number of a top-tier gift. */
  critical: string;
}

const EN_TEXT: ClashText = {
  live: 'LIVE',
  tapToEnableSound: 'TAP TO ENABLE SOUND',
  round: (roundNumber) => `ROUND ${roundNumber}`,
  seriesScore: (leftName, leftWins, rightName, rightWins) =>
    `Rounds won: ${leftName} ${leftWins} - ${rightWins} ${rightName}`,
  edgeWarning: '⚠️ ABOUT TO BE PUSHED OUT! TURN IT AROUND!',
  guidanceType: 'Type',
  guidanceFor: 'for',
  pushHint: (key) => `Type "${key}" to push!`,
  topTeam: (teamName) => `TOP ${teamName}`,
  points: (value) => `${value} ${value === 1 ? 'pt' : 'pts'}`,
  teamWins: (teamName) => `${teamName} WINS!`,
  roundComplete: (roundNumber) => `ROUND ${roundNumber} COMPLETE`,
  victoryBadge: '🏆 VICTORY 🏆',
  victorySubtitle: 'What a round!',
  drawTitle: 'DRAW!',
  drawSubtitle: 'Perfectly even – no point this round',
  roundMvpTitle: '⭐ TOP 3 ROUND MVPs ⭐',
  noRankedPlayers: 'No ranked players yet',
  nextRoundIn: 'Next round starts in:',
  nextRoundShort: (seconds) => `NEXT ROUND IN ${seconds}s`,
  countdownTitle: (roundNumber) => `ROUND ${roundNumber} — GET READY!`,
  roundStartBanner: 'FIGHT!',
  feverSweepTitle: '🔥 FEVER TIME — X2 POWER! 🔥',
  feverPowerBadge: (mult) => `🔥 X${mult} POWER`,
  winStreakBadge: (count) =>
    count >= 5 ? `🔥 ${count} WINS (UNSTOPPABLE!)` : `🔥 ${count} WINS`,
  winStreakVictoryBadge: (count) => `🔥 ${count} WIN STREAK!`,
  streakBrokenBadge: '💥 STREAK BROKEN!',
  streakBrokenDetail: (teamName, count) => `Ended ${teamName}'s ${count}-win streak!`,
  followBuffMessage: (username, percent) => `🌟 ${username} FOLLOWED! (+${percent}% Support)`,
  shareBuffMessage: (username, percent) =>
    `📢 ${username} CALLED REINFORCEMENTS! (+${percent}%)`,
  voteNextRoundTitle: '🗳️ VOTE NEXT ROUND',
  voteHint: 'Comment 1, 2 or 3!',
  voteCountLabel: (count) => `${count} ${count === 1 ? 'vote' : 'votes'}`,
  giftSent: 'sent',
  pushPercent: (percent) => `+${percent}% Push`,
  coins: (value) => `(${value} ${value === 1 ? 'coin' : 'coins'})`,
  giftTierTitle: { SMALL: 'DONATE PUSH', MEDIUM: 'SUPER BEAM', LARGE: 'ULTIMATE CLASH' },
  boostPanelTitle: 'POWER-UPS',
  boostEffect: (tier, percent) => (tier === 'LARGE' ? `+${percent}% ULT` : `+${percent}%`),
  critical: 'CRITICAL!',
};

const VI_TEXT: ClashText = {
  live: 'LIVE',
  tapToEnableSound: 'CHẠM ĐỂ BẬT ÂM THANH',
  round: (roundNumber) => `HIỆP ${roundNumber}`,
  seriesScore: (leftName, leftWins, rightName, rightWins) =>
    `Số hiệp thắng: ${leftName} ${leftWins} - ${rightWins} ${rightName}`,
  edgeWarning: '⚠️ NGUY CƠ BỊ ÉP SÂN! LẬT KÈO NGAY!',
  guidanceType: 'Gõ',
  guidanceFor: 'theo',
  pushHint: (key) => `Gõ "${key}" để đẩy!`,
  topTeam: (teamName) => `TOP ${teamName}`,
  points: (value) => `${value} điểm`,
  teamWins: (teamName) => `${teamName} THẮNG!`,
  roundComplete: (roundNumber) => `HOÀN TẤT HIỆP ${roundNumber}`,
  victoryBadge: '🏆 CHIẾN THẮNG 🏆',
  victorySubtitle: 'Chiến thắng hiệp đấu ngoạn mục!',
  drawTitle: 'HÒA!',
  drawSubtitle: 'Cân tài cân sức – hiệp này không ai được điểm',
  roundMvpTitle: '⭐ TOP 3 CHIẾN THẦN CỦA HIỆP ⭐',
  noRankedPlayers: 'Chưa có người chơi xếp hạng',
  nextRoundIn: 'Tự động sang hiệp mới sau:',
  nextRoundShort: (seconds) => `HIỆP TIẾP SAU ${seconds}s`,
  countdownTitle: (roundNumber) => `HIỆP ${roundNumber} — CHUẨN BỊ!`,
  roundStartBanner: 'BẮT ĐẦU!',
  feverSweepTitle: '🔥 FEVER TIME — X2 SỨC MẠNH! 🔥',
  feverPowerBadge: (mult) => `🔥 X${mult} SỨC MẠNH`,
  winStreakBadge: (count) =>
    count >= 5 ? `🔥 ${count} THẮNG (BẤT BẠI!)` : `🔥 ${count} THẮNG`,
  winStreakVictoryBadge: (count) => `🔥 CHUỖI ${count} TRẬN THẮNG!`,
  streakBrokenBadge: '💥 STREAK BROKEN!',
  streakBrokenDetail: (teamName, count) => `Chấm dứt chuỗi ${count} trận thắng của ${teamName}!`,
  followBuffMessage: (username, percent) => `🌟 ${username} VỪA FOLLOW! (+${percent}% Hỗ Trợ)`,
  shareBuffMessage: (username, percent) =>
    `📢 ${username} GỌI VIỆN BINH! (+${percent}%)`,
  voteNextRoundTitle: '🗳️ BÌNH CHỌN HIỆP SAU',
  voteHint: 'Bình luận 1, 2 hoặc 3!',
  voteCountLabel: (count) => `${count} phiếu`,
  giftSent: 'vừa tặng',
  pushPercent: (percent) => `+${percent}% Lực Đẩy`,
  coins: (value) => `(${value} xu)`,
  giftTierTitle: { SMALL: 'DONATE PUSH', MEDIUM: 'SUPER BEAM', LARGE: 'ULTIMATE CLASH' },
  boostPanelTitle: 'POWER-UPS',
  boostEffect: (tier, percent) => (tier === 'LARGE' ? `+${percent}% ULT` : `+${percent}%`),
  critical: 'CHÍ MẠNG!',
};

const TEXT_BY_LANGUAGE: Record<ClashLanguage, ClashText> = {
  EN: EN_TEXT,
  VI: VI_TEXT,
};

export function getClashText(language: ClashLanguage): ClashText {
  return TEXT_BY_LANGUAGE[language] ?? VI_TEXT;
}

/** Strings for the language currently selected by the host (re-renders on change). */
export function useClashText(): ClashText {
  return getClashText(useClashStore((s) => s.language));
}
