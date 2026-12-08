import { create } from 'zustand';
import {
  CHAT_PUSH_SHAKE,
  CHAT_PUSH_TIER,
  CHAT_RATE_LIMIT_PER_USER_MS,
  CLASH_CENTER_POSITION,
  CLASH_POSITION_LERP_FACTOR,
  CLASH_POSITION_SNAP_EPSILON,
  DEFAULT_GAMEPLAY_CONFIG,
  DEFAULT_PUSH_MULTIPLIERS,
  DEFAULT_ROUND_DURATION_SECONDS,
  DEFAULT_SOCIAL_CONFIG,
  FLASH_KEYWORD_CONFIG,
  LIKE_BARRAGE_CONFIG,
  LOBBY_SCREEN,
  MAX_ROUND_COUNTDOWN_SECONDS,
  MIN_ROUND_COUNTDOWN_SECONDS,
  ROUND_END_DISPLAY_SECONDS,
  SHIELD_CONFIG,
  SOCIAL_BUFF_POINTS,
  STROBE_WARNING_THRESHOLDS,
  VFX_CONFIG,
} from '../../../shared/constants/clashConfig';
import { normalizeLanguage, type ClashLanguage } from '../../../shared/i18n';
import { DEFAULT_PRESET_ID, TEAM_PRESETS } from '../../../shared/constants/presets';
import type {
  ClashMatchState,
  CutInBannerItem,
  GameplayConfig,
  GiftAlertItem,
  LiveVoteState,
  PushMultipliers,
  PushResult,
  PushTier,
  ShieldEventKind,
  SocialBuffConfig,
  SocialBuffToastItem,
  StreakBrokenInfo,
  TeamId,
  TeamPresetConfig,
  TeamShieldState,
  ViewerSummary,
  VoteOption,
  WinStreakState,
} from '../../../shared/types/clash';
import type { NormalizedViewer } from '../../../shared/types/events';
import { resolveGiftPushPercent, resolveGiftTier } from '../utils/giftCatalog';
import { audioService } from '../services/audioService';
import {
  clampLikeBarrageTarget,
  createBarrageStep,
  isFlashKeywordMatch,
  pickFlashKeyword,
  rollBarrageShotPush,
  stepBarrageShots,
} from './arenaMechanics';
import { useGiftTallyStore } from './giftTallyStore';

interface ClashStoreState extends ClashMatchState {
  pushMultipliers: PushMultipliers;
  userTeamMap: Map<string, TeamId>;
  userScoreMap: Map<string, ViewerSummary>;
  lastChatTimes: Map<string, number>;
  /** Push % each viewer's likes have added this round (capped by likePushMaxPerUserPerRound). */
  roundLikePush: Map<string, number>;
  /**
   * Anti-abuse Follow registry for this live session (immutable TikTok userId / uniqueId).
   * To scale with Redis across workers: SADD followed_users:{roomId} {userId} + EXPIRE 86400 (24h).
   */
  followedUserIds: Set<string>;
  /**
   * Anti-spam Share cooldown map (userId -> last accepted share timestamp ms).
   * To scale with Redis: SET share_cd:{roomId}:{userId} 1 EX {shareCooldownSeconds} NX.
   */
  shareCooldownMap: Map<string, number>;
  /** Live Vote choice map per userId during ROUND_END (1 vote per user; re-voting updates choice). */
  roundVoteByUser: Map<string, 1 | 2 | 3>;
  screenShake: number; // 0 to 1 intensity (decays exponentially)
  lastCountdownTickSecond: number;
  dominantLeader: TeamId | null;
  lastComebackCalloutTime: number;
  isFeverForced: boolean;
  leftCaptainTakeoverSeq: number;
  rightCaptainTakeoverSeq: number;
  leftShieldEventSeq: number;
  leftShieldEventKind: ShieldEventKind | null;
  rightShieldEventSeq: number;
  rightShieldEventKind: ShieldEventKind | null;
  /** Highest-scoring viewers of the current round, per team (fresh copies for React). */
  topLeftContributors: ViewerSummary[];
  topRightContributors: ViewerSummary[];
  /** LOBBY early joiners who already picked a side (newest last, capped per side). */
  lobbyJoinersLeft: ViewerSummary[];
  lobbyJoinersRight: ViewerSummary[];
  /** Like Barrage meter per team (likes collected toward the next volley). */
  leftLikeCharge: number;
  rightLikeCharge: number;
  /** Volley orbs still to fire per team, and the time until the next one. */
  leftBarrageShotsLeft: number;
  rightBarrageShotsLeft: number;
  leftBarrageShotTimer: number;
  rightBarrageShotTimer: number;
  /** Ever-increasing event counters the canvas watches: volley started / one orb fired. */
  leftLikeBarrageSeq: number;
  rightLikeBarrageSeq: number;
  leftBarrageShotSeq: number;
  rightBarrageShotSeq: number;
  /** Flash Keyword mystery box: the live word (null = no box) and its remaining lifetime. */
  flashKeywordWord: string | null;
  flashKeywordRemaining: number;
  /** Seconds of PLAYING until the next box drops. */
  flashKeywordCooldown: number;
  flashKeywordSpawnSeq: number;
  /** Bumped when a viewer claims the box; team & nickname of that viewer. */
  flashKeywordClaimSeq: number;
  flashKeywordClaimTeam: TeamId;
  flashKeywordClaimUser: string;
  // Actions
  getActivePreset: () => TeamPresetConfig;
  getActivePushMultiplier: () => number;
  handleChat: (user: NormalizedViewer, text: string, explicitTeam?: TeamId) => PushResult | null;
  handleLike: (user: NormalizedViewer, count: number, explicitTeam?: TeamId) => PushResult | null;
  handleGift: (
    user: NormalizedViewer,
    giftName: string,
    coinValue: number,
    repeatCount: number,
    explicitTeam?: TeamId
  ) => PushResult | null;
  handleFollow: (user: NormalizedViewer, explicitTeam?: TeamId) => PushResult | null;
  handleShare: (user: NormalizedViewer, explicitTeam?: TeamId) => PushResult | null;
  handleJoin: (user: NormalizedViewer) => void;
  tickGameLoop: (deltaSeconds: number) => void;
  startRound: () => void;
  pauseRound: () => void;
  resetRound: () => void;
  resetMatch: () => void;
  rebalance5050: () => void;
  dramaBoost: () => void;
  triggerTestDangerZone: (side?: TeamId) => void;
  toggleDangerZone: () => void;
  triggerTestVictory: (winner: TeamId) => void;
  setGameplayConfig: (config: Partial<GameplayConfig>) => void;
  setSocialConfig: (config: Partial<SocialBuffConfig>) => void;
  resetFollowCache: () => void;
  simulateRandomVotes: (count?: number) => void;
  triggerFeverNow: () => void;
  testSwapCaptain: (side?: TeamId) => void;
  resetWinStreak: () => void;
  addTestStreak: (side?: TeamId) => void;
  setPreset: (presetId: string) => void;
  setCustomPreset: (preset: TeamPresetConfig) => void;
  setLanguage: (lang: ClashLanguage | string) => void;
  setRoundDuration: (seconds: number) => void;
  setPushMultipliers: (multipliers: Partial<PushMultipliers>) => void;
  triggerScreenShake: (intensity: number) => void;
  /** Adds likes to a team's Like Barrage meter; a full meter queues a volley. */
  chargeLikeBarrage: (team: TeamId, likeCount: number) => void;
  /** Admin test / timer: drops a Flash Keyword box now (only while PLAYING). */
  spawnFlashKeyword: () => void;
  claimFlashKeyword: (user: NormalizedViewer, team: TeamId) => PushResult | null;
}

const DEFAULT_INITIAL_STATE: ClashMatchState = {
  roundNumber: 1,
  seriesScore: { left: 0, right: 0 },
  // Fresh page opens on the intro LOBBY; the host's Start runs the "5..1 → FIGHT!" countdown.
  roundStatus: 'LOBBY',
  roundTimeRemaining: DEFAULT_ROUND_DURATION_SECONDS,
  roundDurationSeconds: DEFAULT_ROUND_DURATION_SECONDS,
  clashPosition: 50.0,
  targetPosition: 50.0,
  leftScore: 0,
  rightScore: 0,
  activePresetId: DEFAULT_PRESET_ID,
  language: 'en',
  recentLeftContributors: [],
  recentRightContributors: [],
  topRoundContributors: [],
  recentGiftAlerts: [],
  activeCutIn: null,
  lastRoundWinner: null,
  roundEndCountdown: ROUND_END_DISPLAY_SECONDS,
  roundCountdownRemaining: 0,
  neutralEnergySurge: 0,
  isStrobeWarning: false,
  gameplayConfig: { ...DEFAULT_GAMEPLAY_CONFIG },
  isFeverActive: false,
  feverBannerTimestamp: 0,
  winStreak: { side: null, count: 0 },
  streakBrokenInfo: null,
  shields: {
    left: { shieldActive: false, shieldTimer: 0, shieldUsedThisRound: false },
    right: { shieldActive: false, shieldTimer: 0, shieldUsedThisRound: false },
  },
  socialConfig: { ...DEFAULT_SOCIAL_CONFIG },
  activeSocialToast: null,
  uniqueFollowerCount: 0,
  liveVote: null,
};

export function getEffectivePreset(
  activePresetId: string,
  customPreset?: TeamPresetConfig
): TeamPresetConfig {
  if (customPreset && activePresetId === 'custom') {
    return customPreset;
  }
  return TEAM_PRESETS[activePresetId] ?? TEAM_PRESETS[DEFAULT_PRESET_ID];
}

const TEAM_TOP_LIMIT = 3;
const RECENT_CONTRIBUTOR_LIMIT = 3;
const GIFT_SHAKE_BY_TIER: Record<PushTier, number> = {
  SMALL: 0.15,
  MEDIUM: 0.55,
  LARGE: 1.0,
};
const TEST_DANGER_LEFT_POS = 14;
const TEST_DANGER_RIGHT_POS = 86;
const TEST_DANGER_TIME_SECONDS = 15;
const TEST_VICTORY_LEFT_POS = 68;
const TEST_VICTORY_RIGHT_POS = 32;
const COMEBACK_LEAD_MARGIN = 8;
const COMEBACK_COOLDOWN_MS = 6000;
const CAPTAIN_TEST_NAMES = ['SieuNhan_PK', 'ChienThan_Live', 'Boss_Cuoi', 'Thanh_Giong_99'];
/** Reused per tick for the Like Barrage volleys (no allocation in the game loop). */
const LEFT_BARRAGE_STEP = createBarrageStep();
const RIGHT_BARRAGE_STEP = createBarrageStep();

/** Like Barrage meters, volleys and the Flash Keyword box all start fresh each round. */
const ARENA_MECHANICS_ROUND_RESET = {
  leftLikeCharge: 0,
  rightLikeCharge: 0,
  leftBarrageShotsLeft: 0,
  rightBarrageShotsLeft: 0,
  leftBarrageShotTimer: 0,
  rightBarrageShotTimer: 0,
  flashKeywordWord: null,
  flashKeywordRemaining: 0,
  flashKeywordCooldown: FLASH_KEYWORD_CONFIG.INTERVAL_SEC,
} as const;

function createDefaultShields(): { left: TeamShieldState; right: TeamShieldState } {
  return {
    left: { shieldActive: false, shieldTimer: 0, shieldUsedThisRound: false },
    right: { shieldActive: false, shieldTimer: 0, shieldUsedThisRound: false },
  };
}

function isBlockedByDefenderShield(
  attackerTeam: TeamId,
  shields: { left: TeamShieldState; right: TeamShieldState }
): boolean {
  if (attackerTeam === 'RIGHT') return shields.left.shieldActive;
  return shields.right.shieldActive;
}

function stepShieldTimer(shield: TeamShieldState, deltaSeconds: number): TeamShieldState {
  if (!shield.shieldActive) return shield;
  const nextTimer = Math.max(0, shield.shieldTimer - deltaSeconds);
  if (nextTimer <= 0) {
    return { shieldActive: false, shieldTimer: 0, shieldUsedThisRound: shield.shieldUsedThisRound };
  }
  return { shieldActive: true, shieldTimer: nextTimer, shieldUsedThisRound: shield.shieldUsedThisRound };
}

function clampCountdownSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_GAMEPLAY_CONFIG.countdownSeconds;
  return Math.max(
    MIN_ROUND_COUNTDOWN_SECONDS,
    Math.min(MAX_ROUND_COUNTDOWN_SECONDS, Math.round(seconds))
  );
}

/** Fields that put the match into the pre-round COUNTDOWN (pushes stay locked until PLAYING). */
function buildCountdownEntry(
  gameplayConfig: GameplayConfig
): Pick<ClashStoreState, 'roundStatus' | 'roundCountdownRemaining' | 'lastCountdownTickSecond'> {
  return {
    roundStatus: 'COUNTDOWN' as const,
    roundCountdownRemaining: clampCountdownSeconds(gameplayConfig.countdownSeconds),
    lastCountdownTickSecond: -1,
  };
}

/** Adds (or moves to the end) a lobby joiner, keeping only the newest few per side. */
function appendLobbyJoiner(list: ViewerSummary[], user: NormalizedViewer, team: TeamId): ViewerSummary[] {
  const joiner: ViewerSummary = {
    id: user.id,
    username: user.username,
    nickname: user.nickname || user.username,
    avatarUrl: user.avatarUrl,
    team,
    totalPoints: 0,
  };
  const next = list.filter((entry) => entry.id !== user.id);
  next.push(joiner);
  return next.length > LOBBY_SCREEN.MAX_JOINERS_PER_SIDE
    ? next.slice(next.length - LOBBY_SCREEN.MAX_JOINERS_PER_SIDE)
    : next;
}

function resolveStableUserId(user: NormalizedViewer): string {
  // Always prioritize immutable TikTok userId, falling back to uniqueId or username.
  return (user.id || user.uniqueId || user.username || '').trim().toLowerCase();
}

function resolveSocialBuffTeam(
  stableUserId: string,
  explicitTeam: TeamId | undefined,
  userTeamMap: Map<string, TeamId>,
  clashPosition: number
): TeamId {
  const existing = explicitTeam ?? userTeamMap.get(stableUserId);
  if (existing) {
    userTeamMap.set(stableUserId, existing);
    return existing;
  }

  // Help the underdog team (or pick randomly at 50–50) to keep matches exciting.
  let targetTeam: TeamId;
  if (clashPosition > CLASH_CENTER_POSITION) {
    targetTeam = 'RIGHT';
  } else if (clashPosition < CLASH_CENTER_POSITION) {
    targetTeam = 'LEFT';
  } else {
    targetTeam = Math.random() < 0.5 ? 'LEFT' : 'RIGHT';
  }
  userTeamMap.set(stableUserId, targetTeam);
  return targetTeam;
}

function buildVoteState(
  activePresetId: string,
  customPreset?: TeamPresetConfig
): LiveVoteState {
  const pool: TeamPresetConfig[] = Object.values(TEAM_PRESETS);
  if (customPreset) {
    pool.push(customPreset);
  }

  // Exclude the preset just played first; shuffle candidates; fill to 3 if needed.
  const others = pool.filter((p) => p.id !== activePresetId);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = others[i];
    others[i] = others[j];
    others[j] = tmp;
  }

  const chosen = others.slice(0, 3);
  if (chosen.length < 3) {
    const current = pool.find((p) => p.id === activePresetId);
    if (current) chosen.push(current);
  }

  const options: VoteOption[] = chosen.map((preset, idx) => ({
    index: (idx + 1) as 1 | 2 | 3,
    presetId: preset.id,
    label: preset.name,
    leftColor: preset.leftTeam.primaryColor,
    rightColor: preset.rightTeam.primaryColor,
    votes: 0,
    customPreset: preset.id === 'custom' ? preset : undefined,
  }));

  return { options, totalVotes: 0 };
}

function pickWinningVoteOption(liveVote: LiveVoteState | null): VoteOption | null {
  if (!liveVote || liveVote.totalVotes <= 0 || liveVote.options.length === 0) return null;
  let maxVotes = 0;
  for (const opt of liveVote.options) {
    if (opt.votes > maxVotes) maxVotes = opt.votes;
  }
  if (maxVotes <= 0) return null;

  const tied = liveVote.options.filter((opt) => opt.votes === maxVotes);
  return tied[Math.floor(Math.random() * tied.length)] ?? null;
}

function resolveWinStreakTransition(
  prevStreak: WinStreakState,
  winner: TeamId | null,
  winStreakEnabled: boolean
): { winStreak: WinStreakState; streakBrokenInfo: StreakBrokenInfo | null } {
  if (!winStreakEnabled) {
    return { winStreak: { side: null, count: 0 }, streakBrokenInfo: null };
  }
  if (winner === null) {
    return { winStreak: prevStreak, streakBrokenInfo: null };
  }

  const winnerSide: 'left' | 'right' = winner === 'LEFT' ? 'left' : 'right';
  if (prevStreak.side === winnerSide) {
    return {
      winStreak: { side: winnerSide, count: prevStreak.count + 1 },
      streakBrokenInfo: null,
    };
  }

  const isBroken = prevStreak.side !== null && prevStreak.count >= 2;
  const streakBrokenInfo: StreakBrokenInfo | null = isBroken
    ? { brokenSide: prevStreak.side!, brokenCount: prevStreak.count }
    : null;

  return {
    winStreak: { side: winnerSide, count: 1 },
    streakBrokenInfo,
  };
}

function getOrCreateSummary(
  scoreMap: Map<string, ViewerSummary>,
  user: NormalizedViewer,
  team: TeamId
): ViewerSummary {
  const existing = scoreMap.get(user.id);
  if (existing) {
    // Keep the freshest profile data (late avatar / renamed viewer).
    existing.nickname = user.nickname || existing.nickname;
    existing.avatarUrl = user.avatarUrl || existing.avatarUrl;
    existing.team = team;
    return existing;
  }

  const created: ViewerSummary = {
    id: user.id,
    username: user.username,
    nickname: user.nickname || user.username,
    avatarUrl: user.avatarUrl,
    team,
    totalPoints: 0,
  };
  scoreMap.set(user.id, created);
  return created;
}

/** Single pass top-N for one team; returns copies so list rows re-render when points change. */
function computeTeamTop(scoreMap: Map<string, ViewerSummary>, team: TeamId): ViewerSummary[] {
  const top: ViewerSummary[] = [];
  for (const summary of scoreMap.values()) {
    if (summary.team !== team) continue;
    let insertAt = top.length;
    while (insertAt > 0 && top[insertAt - 1].totalPoints < summary.totalPoints) {
      insertAt--;
    }
    if (insertAt >= TEAM_TOP_LIMIT) continue;
    top.splice(insertAt, 0, summary);
    if (top.length > TEAM_TOP_LIMIT) top.pop();
  }
  return top.map((summary) => ({ ...summary }));
}

function updateContributorList(
  currentList: ViewerSummary[],
  contributor: ViewerSummary
): ViewerSummary[] {
  const filtered = currentList.filter((item) => item.id !== contributor.id);
  return [{ ...contributor }, ...filtered].slice(0, RECENT_CONTRIBUTOR_LIMIT);
}

export const useClashStore = create<ClashStoreState>()((set, get) => ({
  ...DEFAULT_INITIAL_STATE,
  pushMultipliers: { ...DEFAULT_PUSH_MULTIPLIERS },
  userTeamMap: new Map<string, TeamId>(),
  userScoreMap: new Map<string, ViewerSummary>(),
  lastChatTimes: new Map<string, number>(),
  roundLikePush: new Map<string, number>(),
  followedUserIds: new Set<string>(),
  shareCooldownMap: new Map<string, number>(),
  roundVoteByUser: new Map<string, 1 | 2 | 3>(),
  screenShake: 0,
  lastCountdownTickSecond: -1,
  dominantLeader: null,
  lastComebackCalloutTime: 0,
  isFeverForced: false,
  leftCaptainTakeoverSeq: 0,
  rightCaptainTakeoverSeq: 0,
  leftShieldEventSeq: 0,
  leftShieldEventKind: null,
  rightShieldEventSeq: 0,
  rightShieldEventKind: null,
  topLeftContributors: [],
  topRightContributors: [],
  lobbyJoinersLeft: [],
  lobbyJoinersRight: [],
  ...ARENA_MECHANICS_ROUND_RESET,
  leftLikeBarrageSeq: 0,
  rightLikeBarrageSeq: 0,
  leftBarrageShotSeq: 0,
  rightBarrageShotSeq: 0,
  flashKeywordSpawnSeq: 0,
  flashKeywordClaimSeq: 0,
  flashKeywordClaimTeam: 'LEFT',
  flashKeywordClaimUser: '',

  getActivePreset: () => {
    const { activePresetId, customPreset } = get();
    return getEffectivePreset(activePresetId, customPreset);
  },

  getActivePushMultiplier: () => {
    const { isFeverActive, gameplayConfig } = get();
    if (!isFeverActive || !gameplayConfig.feverEnabled) return 1;
    return Math.max(1, gameplayConfig.feverMultiplier);
  },

  handleChat: (user: NormalizedViewer, text: string, explicitTeam?: TeamId) => {
    const trimmed = text.trim().toLowerCase();

    // During VICTORY (ROUND_END), comments "1", "2", "3" cast/change the viewer's Live Vote.
    if (get().roundStatus === 'ROUND_END') {
      const { socialConfig, liveVote, roundVoteByUser } = get();
      if (!socialConfig.liveVoteEnabled || !liveVote) return null;

      if (trimmed !== '1' && trimmed !== '2' && trimmed !== '3') return null;
      const choice = Number(trimmed) as 1 | 2 | 3;
      const validOption = liveVote.options.find((opt) => opt.index === choice);
      if (!validOption) return null;

      const voterId = resolveStableUserId(user);
      if (!voterId) return null;

      const previousChoice = roundVoteByUser.get(voterId);
      if (previousChoice === choice) return null;

      roundVoteByUser.set(voterId, choice);
      const nextOptions = liveVote.options.map((opt) => {
        if (opt.index === choice) return { ...opt, votes: opt.votes + 1 };
        if (previousChoice !== undefined && opt.index === previousChoice) {
          return { ...opt, votes: Math.max(0, opt.votes - 1) };
        }
        return opt;
      });
      const totalVotes = nextOptions.reduce((sum, opt) => sum + opt.votes, 0);
      set({ liveVote: { options: nextOptions, totalVotes } });
      return null;
    }

    const { roundStatus } = get();
    // Only PLAYING accepts pushes (LOBBY only queues early joiners; WAITING / COUNTDOWN locked).
    if (roundStatus !== 'PLAYING' && roundStatus !== 'LOBBY') {
      return null;
    }

    const { userTeamMap, lastChatTimes, pushMultipliers } = get();
    const preset = get().getActivePreset();
    const now = Date.now();

    // Flash Keyword: the first viewer who already has a side and types the word claims the box.
    if (roundStatus === 'PLAYING' && isFlashKeywordMatch(get().flashKeywordWord, trimmed)) {
      const claimTeam = explicitTeam ?? userTeamMap.get(user.id);
      return claimTeam ? get().claimFlashKeyword(user, claimTeam) : null;
    }

    // Determine target team by explicitTeam, keyword, or existing user team
    let detectedTeam: TeamId | null = explicitTeam ?? null;
    if (!detectedTeam) {
      if (preset.leftTeam.keywords.includes(trimmed)) {
        detectedTeam = 'LEFT';
      } else if (preset.rightTeam.keywords.includes(trimmed)) {
        detectedTeam = 'RIGHT';
      } else {
        detectedTeam = userTeamMap.get(user.id) ?? null;
      }
    }

    if (!detectedTeam) {
      return null;
    }

    // Persist choice to userTeamMap
    userTeamMap.set(user.id, detectedTeam);

    // LOBBY: show the viewer as an early joiner of their side (and auto-start if enabled).
    if (roundStatus === 'LOBBY') {
      const joinedTeam = detectedTeam;
      set((state) =>
        joinedTeam === 'LEFT'
          ? { lobbyJoinersLeft: appendLobbyJoiner(state.lobbyJoinersLeft, user, joinedTeam) }
          : { lobbyJoinersRight: appendLobbyJoiner(state.lobbyJoinersRight, user, joinedTeam) }
      );
      if (get().gameplayConfig.lobbyAutoStart) {
        get().startRound();
      }
      return null;
    }

    // Anti-spam rate limit per user. Only accepted pushes start a new window, so comments
    // sent during the cooldown don't keep extending it.
    const lastChat = lastChatTimes.get(user.id) ?? 0;
    if (now - lastChat < CHAT_RATE_LIMIT_PER_USER_MS) {
      return null;
    }
    lastChatTimes.set(user.id, now);

    // Apply push force (multiplied by Fever Time X2 when active; blocked if opponent's shield is active)
    const activeMult = get().getActivePushMultiplier();
    const deltaPush = pushMultipliers.chatPush * activeMult;
    const rawPushAmount = detectedTeam === 'LEFT' ? deltaPush : -deltaPush;
    const isBlockedByShield = isBlockedByDefenderShield(detectedTeam, get().shields);
    const pushAmount = isBlockedByShield ? 0 : rawPushAmount;

    // Track contributor & check Live Captain takeover
    const scoreMap = get().userScoreMap;
    const prevTop =
      detectedTeam === 'LEFT' ? get().topLeftContributors[0] : get().topRightContributors[0];
    const currentSummary = getOrCreateSummary(scoreMap, user, detectedTeam);
    currentSummary.totalPoints += 1;
    const teamTop = computeTeamTop(scoreMap, detectedTeam);
    const nextTop = teamTop[0];
    const hasCaptainChanged =
      get().gameplayConfig.captainEnabled &&
      Boolean(prevTop && nextTop && prevTop.id !== nextTop.id);
    if (hasCaptainChanged) {
      audioService.playCaptainChangeSfx();
    }

    set((state) => {
      const nextTarget = Math.max(0, Math.min(100, state.targetPosition + pushAmount));
      const nextRecent =
        detectedTeam === 'LEFT'
          ? updateContributorList(state.recentLeftContributors, currentSummary)
          : updateContributorList(state.recentRightContributors, currentSummary);

      return {
        targetPosition: nextTarget,
        leftScore: detectedTeam === 'LEFT' ? state.leftScore + 1 : state.leftScore,
        rightScore: detectedTeam === 'RIGHT' ? state.rightScore + 1 : state.rightScore,
        recentLeftContributors:
          detectedTeam === 'LEFT' ? nextRecent : state.recentLeftContributors,
        recentRightContributors:
          detectedTeam === 'RIGHT' ? nextRecent : state.recentRightContributors,
        topLeftContributors: detectedTeam === 'LEFT' ? teamTop : state.topLeftContributors,
        topRightContributors: detectedTeam === 'RIGHT' ? teamTop : state.topRightContributors,
        leftCaptainTakeoverSeq:
          hasCaptainChanged && detectedTeam === 'LEFT'
            ? state.leftCaptainTakeoverSeq + 1
            : state.leftCaptainTakeoverSeq,
        rightCaptainTakeoverSeq:
          hasCaptainChanged && detectedTeam === 'RIGHT'
            ? state.rightCaptainTakeoverSeq + 1
            : state.rightCaptainTakeoverSeq,
        screenShake: isBlockedByShield
          ? state.screenShake
          : Math.max(state.screenShake, CHAT_PUSH_SHAKE),
      };
    });

    if (isBlockedByShield) {
      return null;
    }

    return {
      team: detectedTeam,
      amount: deltaPush,
      multiplierApplied: activeMult,
      tier: CHAT_PUSH_TIER,
      source: 'CHAT',
      viewer: { ...currentSummary },
    };
  },

  handleLike: (user: NormalizedViewer, count: number, explicitTeam?: TeamId) => {
    const { roundStatus } = get();
    // Only PLAYING accepts pushes: WAITING waits for the host's Start, COUNTDOWN is locked.
    if (roundStatus !== 'PLAYING') {
      return null;
    }

    const { userTeamMap, pushMultipliers } = get();

    let assignedTeam = explicitTeam || userTeamMap.get(user.id);
    if (explicitTeam && !userTeamMap.has(user.id)) {
      userTeamMap.set(user.id, explicitTeam);
    }
    const likeBatchCount = Math.max(1, count);

    if (!assignedTeam) {
      set((state) => ({
        neutralEnergySurge: Math.min(100, state.neutralEnergySurge + likeBatchCount * 0.5),
      }));
      return null;
    }

    // Like Barrage meter counts every like, even after this viewer's like-push cap is reached.
    if (get().gameplayConfig.likeBarrageEnabled) {
      get().chargeLikeBarrage(assignedTeam, likeBatchCount);
    }

    // Likes are free: cap base like contribution per round, then scale by Fever multiplier.
    const roundLikePush = get().roundLikePush;
    const usedLikePush = roundLikePush.get(user.id) ?? 0;
    const baseLikeDelta = Math.min(
      likeBatchCount * pushMultipliers.likePush,
      Math.max(0, pushMultipliers.likePushMaxPerUserPerRound - usedLikePush)
    );
    if (baseLikeDelta <= 0) {
      return null;
    }
    roundLikePush.set(user.id, usedLikePush + baseLikeDelta);

    const activeMult = get().getActivePushMultiplier();
    const likeDelta = baseLikeDelta * activeMult;
    const likeSummary = get().userScoreMap.get(user.id);
    const isBlockedByShield = isBlockedByDefenderShield(assignedTeam, get().shields);

    const pushAmount = isBlockedByShield ? 0 : assignedTeam === 'LEFT' ? likeDelta : -likeDelta;
    set((state) => {
      const nextTarget = Math.max(0, Math.min(100, state.targetPosition + pushAmount));
      return {
        targetPosition: nextTarget,
        leftScore: assignedTeam === 'LEFT' ? state.leftScore + likeBatchCount : state.leftScore,
        rightScore: assignedTeam === 'RIGHT' ? state.rightScore + likeBatchCount : state.rightScore,
      };
    });

    if (isBlockedByShield) {
      return null;
    }

    return {
      team: assignedTeam,
      amount: likeDelta,
      multiplierApplied: activeMult,
      tier: 'SMALL',
      source: 'LIKE',
      viewer: {
        id: user.id,
        username: user.username,
        nickname: user.nickname || likeSummary?.nickname || user.username,
        avatarUrl: user.avatarUrl || likeSummary?.avatarUrl,
        team: assignedTeam,
        totalPoints: likeSummary?.totalPoints ?? 0,
      },
    };
  },

  handleGift: (
    user: NormalizedViewer,
    giftName: string,
    coinValue: number,
    repeatCount: number,
    explicitTeam?: TeamId
  ) => {
    const { roundStatus } = get();
    // Only PLAYING accepts pushes: WAITING waits for the host's Start, COUNTDOWN is locked.
    if (roundStatus !== 'PLAYING') {
      return null;
    }

    const { userTeamMap, pushMultipliers } = get();

    let assignedTeam = explicitTeam || userTeamMap.get(user.id);
    if (!assignedTeam) {
      // Default to team based on explicitTeam or left if unassigned
      assignedTeam = 'LEFT';
      userTeamMap.set(user.id, assignedTeam);
    } else if (explicitTeam && explicitTeam !== userTeamMap.get(user.id)) {
      assignedTeam = explicitTeam;
      userTeamMap.set(user.id, explicitTeam);
    }

    const safeRepeatCount = Math.max(1, repeatCount);
    const totalCoins = Math.max(1, coinValue) * safeRepeatCount;
    // Push scales with coins & active Fever Time multiplier; high-tier power-ups shatter shields!
    const tier = resolveGiftTier(totalCoins);
    const activeMult = get().getActivePushMultiplier();
    const pushBonus = resolveGiftPushPercent(totalCoins, pushMultipliers) * activeMult;
    const defenderKey = assignedTeam === 'LEFT' ? 'right' : 'left';
    const isHighTierBreak = tier === 'LARGE' || pushBonus >= SHIELD_CONFIG.BREAK_MIN_PUSH_PERCENT;
    const didBreakShield = isHighTierBreak && get().shields[defenderKey].shieldActive;

    const effectiveBonus = didBreakShield ? SHIELD_CONFIG.BREAK_LIGHT_PUSH_PERCENT : pushBonus;
    const shakeIntensity = didBreakShield
      ? Math.max(GIFT_SHAKE_BY_TIER[tier], SHIELD_CONFIG.BREAK_SCREEN_SHAKE)
      : GIFT_SHAKE_BY_TIER[tier];

    if (didBreakShield) {
      audioService.playShieldBreakSfx();
    }

    const pushAmount = assignedTeam === 'LEFT' ? effectiveBonus : -effectiveBonus;

    // Track points & check Live Captain takeover
    const scoreMap = get().userScoreMap;
    const prevTop =
      assignedTeam === 'LEFT' ? get().topLeftContributors[0] : get().topRightContributors[0];
    const currentSummary = getOrCreateSummary(scoreMap, user, assignedTeam);
    currentSummary.totalPoints += totalCoins * 10;
    const teamTop = computeTeamTop(scoreMap, assignedTeam);
    const nextTop = teamTop[0];
    const hasCaptainChanged =
      get().gameplayConfig.captainEnabled &&
      Boolean(prevTop && nextTop && prevTop.id !== nextTop.id);
    if (hasCaptainChanged) {
      audioService.playCaptainChangeSfx();
    }

    const preset = get().getActivePreset();
    const teamObj = assignedTeam === 'LEFT' ? preset.leftTeam : preset.rightTeam;
    const alertItem: GiftAlertItem = {
      id: `gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      username: user.username,
      nickname: user.nickname || currentSummary.nickname || user.username,
      avatarUrl: user.avatarUrl || currentSummary.avatarUrl,
      team: assignedTeam,
      teamName: teamObj.name,
      teamColor: teamObj.primaryColor,
      giftName,
      coinValue: Math.max(1, coinValue),
      repeatCount: safeRepeatCount,
      tier,
      pushPercent: pushBonus,
      timestamp: Date.now(),
    };

    const nextCutIn: CutInBannerItem | null =
      tier === 'MEDIUM' || tier === 'LARGE'
        ? {
            id: `cutin_${alertItem.id}`,
            team: assignedTeam,
            teamName: teamObj.name,
            teamColor: teamObj.primaryColor,
            secondaryColor: teamObj.secondaryColor,
            nickname: alertItem.nickname,
            username: alertItem.username,
            avatarUrl: alertItem.avatarUrl,
            giftName,
            repeatCount: safeRepeatCount,
            tier,
            timestamp: alertItem.timestamp,
          }
        : null;

    set((state) => {
      const nextTarget = Math.max(0, Math.min(100, state.targetPosition + pushAmount));
      const nextRecent =
        assignedTeam === 'LEFT'
          ? updateContributorList(state.recentLeftContributors, currentSummary)
          : updateContributorList(state.recentRightContributors, currentSummary);

      let nextShields = state.shields;
      let nextLeftShieldSeq = state.leftShieldEventSeq;
      let nextLeftShieldKind = state.leftShieldEventKind;
      let nextRightShieldSeq = state.rightShieldEventSeq;
      let nextRightShieldKind = state.rightShieldEventKind;

      if (didBreakShield) {
        if (defenderKey === 'left') {
          nextShields = {
            ...state.shields,
            left: { ...state.shields.left, shieldActive: false, shieldTimer: 0 },
          };
          nextLeftShieldSeq += 1;
          nextLeftShieldKind = 'BROKEN';
        } else {
          nextShields = {
            ...state.shields,
            right: { ...state.shields.right, shieldActive: false, shieldTimer: 0 },
          };
          nextRightShieldSeq += 1;
          nextRightShieldKind = 'BROKEN';
        }
      }

      return {
        targetPosition: nextTarget,
        leftScore:
          assignedTeam === 'LEFT' ? state.leftScore + totalCoins * 5 : state.leftScore,
        rightScore:
          assignedTeam === 'RIGHT' ? state.rightScore + totalCoins * 5 : state.rightScore,
        recentLeftContributors:
          assignedTeam === 'LEFT' ? nextRecent : state.recentLeftContributors,
        recentRightContributors:
          assignedTeam === 'RIGHT' ? nextRecent : state.recentRightContributors,
        topLeftContributors: assignedTeam === 'LEFT' ? teamTop : state.topLeftContributors,
        topRightContributors: assignedTeam === 'RIGHT' ? teamTop : state.topRightContributors,
        leftCaptainTakeoverSeq:
          hasCaptainChanged && assignedTeam === 'LEFT'
            ? state.leftCaptainTakeoverSeq + 1
            : state.leftCaptainTakeoverSeq,
        rightCaptainTakeoverSeq:
          hasCaptainChanged && assignedTeam === 'RIGHT'
            ? state.rightCaptainTakeoverSeq + 1
            : state.rightCaptainTakeoverSeq,
        shields: nextShields,
        leftShieldEventSeq: nextLeftShieldSeq,
        leftShieldEventKind: nextLeftShieldKind,
        rightShieldEventSeq: nextRightShieldSeq,
        rightShieldEventKind: nextRightShieldKind,
        recentGiftAlerts: [alertItem, ...state.recentGiftAlerts].slice(0, 3),
        activeCutIn: nextCutIn ?? state.activeCutIn,
        screenShake: Math.max(state.screenShake, shakeIntensity),
      };
    });

    return {
      team: assignedTeam,
      amount: effectiveBonus,
      multiplierApplied: activeMult,
      tier,
      source: 'GIFT',
      viewer: { ...currentSummary },
      giftName,
      giftCount: safeRepeatCount,
    };
  },

  handleFollow: (user: NormalizedViewer, explicitTeam?: TeamId) => {
    const { socialConfig, roundStatus, followedUserIds } = get();
    if (!socialConfig.followEnabled) return null;
    // Only PLAYING accepts pushes: WAITING waits for the host's Start, COUNTDOWN is locked.
    if (roundStatus !== 'PLAYING') return null;

    const stableUserId = resolveStableUserId(user);
    if (!stableUserId) return null;

    // Anti-Abuse check: ignore repeated Follow/Unfollow->Follow from the same userId in this session.
    // (For Redis persistence: `SADD followed_users:{roomId} {stableUserId}` + `EXPIRE 86400`)
    if (followedUserIds.has(stableUserId)) {
      return null;
    }
    followedUserIds.add(stableUserId);

    const state = get();
    const targetTeam = resolveSocialBuffTeam(
      stableUserId,
      explicitTeam,
      state.userTeamMap,
      state.clashPosition
    );
    const activeMult = state.getActivePushMultiplier();
    const pushDelta = Math.max(0.5, socialConfig.followPushPercent) * activeMult;
    const pushAmount = targetTeam === 'LEFT' ? pushDelta : -pushDelta;

    // Award points & check Live Captain takeover
    const scoreMap = state.userScoreMap;
    const prevTop =
      targetTeam === 'LEFT' ? state.topLeftContributors[0] : state.topRightContributors[0];
    const summary = getOrCreateSummary(scoreMap, user, targetTeam);
    summary.totalPoints += SOCIAL_BUFF_POINTS.FOLLOW;
    const teamTop = computeTeamTop(scoreMap, targetTeam);
    const nextTop = teamTop[0];
    const hasCaptainChanged =
      state.gameplayConfig.captainEnabled &&
      Boolean(prevTop && nextTop && prevTop.id !== nextTop.id);

    const preset = state.getActivePreset();
    const teamColor =
      targetTeam === 'LEFT' ? preset.leftTeam.primaryColor : preset.rightTeam.primaryColor;

    const toast: SocialBuffToastItem = {
      id: `follow_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      source: 'FOLLOW',
      team: targetTeam,
      teamColor,
      nickname: summary.nickname,
      username: summary.username,
      avatarUrl: summary.avatarUrl,
      pushPercent: pushDelta,
      timestamp: Date.now(),
    };

    audioService.playFollowBuffSfx();
    if (hasCaptainChanged) {
      audioService.playCaptainChangeSfx();
    }

    set((prev) => {
      const nextRecent =
        targetTeam === 'LEFT'
          ? updateContributorList(prev.recentLeftContributors, summary)
          : updateContributorList(prev.recentRightContributors, summary);
      return {
        targetPosition: Math.max(0, Math.min(100, prev.targetPosition + pushAmount)),
        leftScore:
          targetTeam === 'LEFT' ? prev.leftScore + SOCIAL_BUFF_POINTS.FOLLOW : prev.leftScore,
        rightScore:
          targetTeam === 'RIGHT' ? prev.rightScore + SOCIAL_BUFF_POINTS.FOLLOW : prev.rightScore,
        recentLeftContributors: targetTeam === 'LEFT' ? nextRecent : prev.recentLeftContributors,
        recentRightContributors: targetTeam === 'RIGHT' ? nextRecent : prev.recentRightContributors,
        topLeftContributors: targetTeam === 'LEFT' ? teamTop : prev.topLeftContributors,
        topRightContributors: targetTeam === 'RIGHT' ? teamTop : prev.topRightContributors,
        leftCaptainTakeoverSeq:
          hasCaptainChanged && targetTeam === 'LEFT'
            ? prev.leftCaptainTakeoverSeq + 1
            : prev.leftCaptainTakeoverSeq,
        rightCaptainTakeoverSeq:
          hasCaptainChanged && targetTeam === 'RIGHT'
            ? prev.rightCaptainTakeoverSeq + 1
            : prev.rightCaptainTakeoverSeq,
        activeSocialToast: toast,
        uniqueFollowerCount: followedUserIds.size,
        screenShake: Math.max(prev.screenShake, 0.25),
      };
    });

    return {
      team: targetTeam,
      amount: pushDelta,
      multiplierApplied: activeMult,
      tier: 'MEDIUM',
      source: 'FOLLOW',
      viewer: { ...summary },
    };
  },

  handleShare: (user: NormalizedViewer, explicitTeam?: TeamId) => {
    const { socialConfig, roundStatus, shareCooldownMap } = get();
    if (!socialConfig.shareEnabled) return null;
    // Only PLAYING accepts pushes: WAITING waits for the host's Start, COUNTDOWN is locked.
    if (roundStatus !== 'PLAYING') return null;

    const stableUserId = resolveStableUserId(user);
    if (!stableUserId) return null;

    // Anti-Spam Cooldown check: 1 share buff per userId every `shareCooldownSeconds` (default 300s).
    // (For Redis persistence: `SET share_cd:{roomId}:{stableUserId} 1 EX {shareCooldownSeconds} NX`)
    const now = Date.now();
    const cooldownMs = Math.max(1000, socialConfig.shareCooldownSeconds * 1000);
    const lastShareAt = shareCooldownMap.get(stableUserId);
    if (lastShareAt !== undefined && now - lastShareAt < cooldownMs) {
      return null;
    }
    shareCooldownMap.set(stableUserId, now);

    const state = get();
    const targetTeam = resolveSocialBuffTeam(
      stableUserId,
      explicitTeam,
      state.userTeamMap,
      state.clashPosition
    );
    const activeMult = state.getActivePushMultiplier();
    const pushDelta = Math.max(0.5, socialConfig.sharePushPercent) * activeMult;
    const pushAmount = targetTeam === 'LEFT' ? pushDelta : -pushDelta;

    const scoreMap = state.userScoreMap;
    const prevTop =
      targetTeam === 'LEFT' ? state.topLeftContributors[0] : state.topRightContributors[0];
    const summary = getOrCreateSummary(scoreMap, user, targetTeam);
    summary.totalPoints += SOCIAL_BUFF_POINTS.SHARE;
    const teamTop = computeTeamTop(scoreMap, targetTeam);
    const nextTop = teamTop[0];
    const hasCaptainChanged =
      state.gameplayConfig.captainEnabled &&
      Boolean(prevTop && nextTop && prevTop.id !== nextTop.id);

    const preset = state.getActivePreset();
    const teamColor =
      targetTeam === 'LEFT' ? preset.leftTeam.primaryColor : preset.rightTeam.primaryColor;

    const toast: SocialBuffToastItem = {
      id: `share_${now}_${Math.random().toString(36).slice(2, 6)}`,
      source: 'SHARE',
      team: targetTeam,
      teamColor,
      nickname: summary.nickname,
      username: summary.username,
      avatarUrl: summary.avatarUrl,
      pushPercent: pushDelta,
      timestamp: now,
    };

    audioService.playShareBuffSfx();
    if (hasCaptainChanged) {
      audioService.playCaptainChangeSfx();
    }

    set((prev) => {
      const nextRecent =
        targetTeam === 'LEFT'
          ? updateContributorList(prev.recentLeftContributors, summary)
          : updateContributorList(prev.recentRightContributors, summary);
      return {
        targetPosition: Math.max(0, Math.min(100, prev.targetPosition + pushAmount)),
        leftScore:
          targetTeam === 'LEFT' ? prev.leftScore + SOCIAL_BUFF_POINTS.SHARE : prev.leftScore,
        rightScore:
          targetTeam === 'RIGHT' ? prev.rightScore + SOCIAL_BUFF_POINTS.SHARE : prev.rightScore,
        recentLeftContributors: targetTeam === 'LEFT' ? nextRecent : prev.recentLeftContributors,
        recentRightContributors: targetTeam === 'RIGHT' ? nextRecent : prev.recentRightContributors,
        topLeftContributors: targetTeam === 'LEFT' ? teamTop : prev.topLeftContributors,
        topRightContributors: targetTeam === 'RIGHT' ? teamTop : prev.topRightContributors,
        leftCaptainTakeoverSeq:
          hasCaptainChanged && targetTeam === 'LEFT'
            ? prev.leftCaptainTakeoverSeq + 1
            : prev.leftCaptainTakeoverSeq,
        rightCaptainTakeoverSeq:
          hasCaptainChanged && targetTeam === 'RIGHT'
            ? prev.rightCaptainTakeoverSeq + 1
            : prev.rightCaptainTakeoverSeq,
        activeSocialToast: toast,
        screenShake: Math.max(prev.screenShake, 0.4),
      };
    });

    return {
      team: targetTeam,
      amount: pushDelta,
      multiplierApplied: activeMult,
      tier: 'MEDIUM',
      source: 'SHARE',
      viewer: { ...summary },
    };
  },

  handleJoin: (_user: NormalizedViewer) => {
    // Lightweight join handling: increase neutral atmosphere without clutter
    set((state) => ({
      neutralEnergySurge: Math.min(100, state.neutralEnergySurge + 0.1),
    }));
  },

  tickGameLoop: (deltaSeconds: number) => {
    const {
      roundStatus,
      clashPosition,
      targetPosition,
      roundTimeRemaining,
      roundEndCountdown,
      roundCountdownRemaining,
    } = get();

    // 1. Lerp clashPosition towards targetPosition (snap at the end so a 0/100 knockout lands on time)
    const lerpedPos = clashPosition + (targetPosition - clashPosition) * CLASH_POSITION_LERP_FACTOR;
    const nextClashPos =
      Math.abs(targetPosition - lerpedPos) < CLASH_POSITION_SNAP_EPSILON ? targetPosition : lerpedPos;

    // 2. Danger Zone check: boundary < 20% or > 80%, OR final 15 seconds while PLAYING
    const isEdgeWarning =
      nextClashPos >= STROBE_WARNING_THRESHOLDS.RIGHT_CRITICAL ||
      nextClashPos <= STROBE_WARNING_THRESHOLDS.LEFT_CRITICAL;

    // 3. Exponential Screen Shake decay (snappy impact, smooth tail)
    const currentShake = get().screenShake;
    const rawShake =
      currentShake > VFX_CONFIG.SHAKE_MIN_CUTOFF
        ? currentShake * Math.exp(-VFX_CONFIG.SHAKE_EXPONENTIAL_DECAY_RATE * deltaSeconds)
        : 0;
    const nextShake = rawShake < VFX_CONFIG.SHAKE_MIN_CUTOFF ? 0 : rawShake;

    // Pre-round COUNTDOWN: beep on every whole second, then FIGHT! and unlock pushes.
    if (roundStatus === 'COUNTDOWN') {
      const nextCountdown = roundCountdownRemaining - deltaSeconds;
      if (nextCountdown <= 0) {
        set({
          roundStatus: 'PLAYING',
          roundCountdownRemaining: 0,
          clashPosition: nextClashPos,
          screenShake: nextShake,
          lastCountdownTickSecond: -1,
        });
        // Only the FIGHT! impact here: the on-screen 5-4-3-2-1 already counted down, so no
        // "3, 2, 1, FIGHT!" announcer voice. BGM / clash hum restart in App's PLAYING effect.
        audioService.playRoundStartImpact();
        return;
      }

      const wholeSecond = Math.ceil(nextCountdown);
      let nextTickSecond = get().lastCountdownTickSecond;
      if (wholeSecond !== nextTickSecond) {
        nextTickSecond = wholeSecond;
        audioService.playRoundCountdownBeep(wholeSecond);
      }
      set({
        clashPosition: nextClashPos,
        roundCountdownRemaining: nextCountdown,
        screenShake: nextShake,
        lastCountdownTickSecond: nextTickSecond,
      });
      return;
    }

    // Check round over condition during PLAYING
    if (roundStatus === 'PLAYING') {
      const isKnockout = nextClashPos >= 100 || nextClashPos <= 0;
      const isTimeOut = roundTimeRemaining <= 0;

      if (isKnockout || isTimeOut) {
        // Winner by the real (target) position, not the lerped orb, so last-second pushes count.
        // Dead center: tie-break on round activity score; still equal = draw, nobody scores.
        const { leftScore, rightScore } = get();
        const finalPos = isKnockout ? nextClashPos : targetPosition;
        let winner: TeamId | null = null;
        if (finalPos > CLASH_CENTER_POSITION) winner = 'LEFT';
        else if (finalPos < CLASH_CENTER_POSITION) winner = 'RIGHT';
        else if (leftScore !== rightScore) winner = leftScore > rightScore ? 'LEFT' : 'RIGHT';
        const sortedMVPs = Array.from(get().userScoreMap.values())
          .sort((a: ViewerSummary, b: ViewerSummary) => b.totalPoints - a.totalPoints)
          .slice(0, 3);

        const streakResult = resolveWinStreakTransition(
          get().winStreak,
          winner,
          get().gameplayConfig.winStreakEnabled
        );
        if (streakResult.streakBrokenInfo) {
          audioService.playStreakBrokenSfx();
        }

        get().roundVoteByUser.clear();
        const nextLiveVote = get().socialConfig.liveVoteEnabled
          ? buildVoteState(get().activePresetId, get().customPreset)
          : null;

        set((state) => ({
          clashPosition: nextClashPos,
          isStrobeWarning: false,
          isFeverActive: false,
          isFeverForced: false,
          shields: {
            left: { ...state.shields.left, shieldActive: false, shieldTimer: 0 },
            right: { ...state.shields.right, shieldActive: false, shieldTimer: 0 },
          },
          activeCutIn: null,
          activeSocialToast: null,
          // The box and any volley in flight end with the round.
          flashKeywordWord: null,
          flashKeywordRemaining: 0,
          leftBarrageShotsLeft: 0,
          rightBarrageShotsLeft: 0,
          screenShake: nextShake,
          lastCountdownTickSecond: -1,
          roundStatus: 'ROUND_END',
          lastRoundWinner: winner,
          roundEndCountdown: ROUND_END_DISPLAY_SECONDS,
          topRoundContributors: sortedMVPs,
          winStreak: streakResult.winStreak,
          streakBrokenInfo: streakResult.streakBrokenInfo,
          liveVote: nextLiveVote,
          seriesScore: {
            left: winner === 'LEFT' ? state.seriesScore.left + 1 : state.seriesScore.left,
            right: winner === 'RIGHT' ? state.seriesScore.right + 1 : state.seriesScore.right,
          },
        }));
        return;
      }

      // Decrement match timer & update Fever Time (<= threshold seconds) + Last-Stand Energy Shields
      const nextTime = Math.max(0, roundTimeRemaining - deltaSeconds);
      const { gameplayConfig, isFeverActive: wasFeverActive, isFeverForced } = get();

      let nextLeftShield = stepShieldTimer(get().shields.left, deltaSeconds);
      let nextRightShield = stepShieldTimer(get().shields.right, deltaSeconds);
      let nextTargetPos = targetPosition;
      let nextLeftShieldSeq = get().leftShieldEventSeq;
      let nextLeftShieldKind = get().leftShieldEventKind;
      let nextRightShieldSeq = get().rightShieldEventSeq;
      let nextRightShieldKind = get().rightShieldEventKind;

      if (gameplayConfig.lastStandShieldEnabled) {
        if (
          nextClashPos <= SHIELD_CONFIG.LEFT_TRIGGER_POS &&
          !nextLeftShield.shieldUsedThisRound &&
          !nextLeftShield.shieldActive
        ) {
          nextLeftShield = {
            shieldActive: true,
            shieldTimer: SHIELD_CONFIG.DURATION_SECONDS,
            shieldUsedThisRound: true,
          };
          nextLeftShieldSeq += 1;
          nextLeftShieldKind = 'ACTIVATED';
          nextTargetPos = Math.max(nextTargetPos, nextClashPos);
          audioService.playShieldActivateSfx();
        }

        if (
          nextClashPos >= SHIELD_CONFIG.RIGHT_TRIGGER_POS &&
          !nextRightShield.shieldUsedThisRound &&
          !nextRightShield.shieldActive
        ) {
          nextRightShield = {
            shieldActive: true,
            shieldTimer: SHIELD_CONFIG.DURATION_SECONDS,
            shieldUsedThisRound: true,
          };
          nextRightShieldSeq += 1;
          nextRightShieldKind = 'ACTIVATED';
          nextTargetPos = Math.min(nextTargetPos, nextClashPos);
          audioService.playShieldActivateSfx();
        }
      }
      const nextFeverActive =
        gameplayConfig.feverEnabled &&
        (isFeverForced || nextTime <= gameplayConfig.feverThresholdSeconds);
      let nextFeverBannerTs = get().feverBannerTimestamp;
      if (nextFeverActive && !wasFeverActive) {
        nextFeverBannerTs = Date.now();
        audioService.playFeverActivateSfx();
      }

      const isTimeDanger = nextTime <= VFX_CONFIG.DANGER_ZONE_TIME_SECONDS;
      const isWarning = isEdgeWarning || isTimeDanger;
      const isBgmHype = isWarning || nextFeverActive || nextTime <= VFX_CONFIG.BGM_HYPE_TIME_SECONDS;
      audioService.setBgmHypeMode(isBgmHype);

      // Detect dramatic lead flip for "COMEBACK!" announcer callout
      let nextLeader = get().dominantLeader;
      let nextComebackTime = get().lastComebackCalloutTime;
      const nowMs = Date.now();
      let currentSideLeader: TeamId | null = null;
      if (nextClashPos >= CLASH_CENTER_POSITION + COMEBACK_LEAD_MARGIN) {
        currentSideLeader = 'LEFT';
      } else if (nextClashPos <= CLASH_CENTER_POSITION - COMEBACK_LEAD_MARGIN) {
        currentSideLeader = 'RIGHT';
      }
      if (currentSideLeader) {
        if (
          nextLeader !== null &&
          nextLeader !== currentSideLeader &&
          nowMs - nextComebackTime >= COMEBACK_COOLDOWN_MS
        ) {
          nextComebackTime = nowMs;
          audioService.announce('COMEBACK');
        }
        nextLeader = currentSideLeader;
      }

      // Trigger 10-second heartbeat + countdown tick-tock & voice callouts
      let nextCountdownTick = get().lastCountdownTickSecond;
      if (nextTime > 0 && nextTime <= VFX_CONFIG.COUNTDOWN_TICK_SECONDS) {
        const wholeSecond = Math.ceil(nextTime);
        if (wholeSecond !== nextCountdownTick && wholeSecond >= 1) {
          nextCountdownTick = wholeSecond;
          audioService.playCountdownTick(wholeSecond);
        }
      }

      const nowAlerts = get().recentGiftAlerts;
      const validAlerts =
        nowAlerts.length > 0
          ? nowAlerts.filter((a) => nowMs - a.timestamp < 3800)
          : nowAlerts;

      const currentCutIn = get().activeCutIn;
      const nextCutIn =
        currentCutIn && nowMs - currentCutIn.timestamp < VFX_CONFIG.CUT_IN_DURATION_MS
          ? currentCutIn
          : null;

      const currentSocialToast = get().activeSocialToast;
      const nextSocialToast =
        currentSocialToast &&
        nowMs - currentSocialToast.timestamp < VFX_CONFIG.SOCIAL_TOAST_DURATION_MS
          ? currentSocialToast
          : null;

      // Like Barrage volleys: every fired orb pushes a little (an opposing shield blocks it).
      const leftVolley = stepBarrageShots(
        get().leftBarrageShotsLeft,
        get().leftBarrageShotTimer,
        deltaSeconds,
        LEFT_BARRAGE_STEP
      );
      const rightVolley = stepBarrageShots(
        get().rightBarrageShotsLeft,
        get().rightBarrageShotTimer,
        deltaSeconds,
        RIGHT_BARRAGE_STEP
      );
      for (let i = 0; i < leftVolley.shotsFired; i++) {
        if (!nextRightShield.shieldActive) nextTargetPos += rollBarrageShotPush();
        audioService.playPushSound('SMALL', 'LEFT', 'LIKE');
      }
      for (let i = 0; i < rightVolley.shotsFired; i++) {
        if (!nextLeftShield.shieldActive) nextTargetPos -= rollBarrageShotPush();
        audioService.playPushSound('SMALL', 'RIGHT', 'LIKE');
      }
      nextTargetPos = Math.max(0, Math.min(100, nextTargetPos));
      const volleyShake =
        leftVolley.shotsFired + rightVolley.shotsFired > 0
          ? Math.max(nextShake, LIKE_BARRAGE_CONFIG.SHOT_SCREEN_SHAKE)
          : nextShake;

      // Flash Keyword box: expires after its lifetime; a new one drops every INTERVAL_SEC.
      let nextKeywordWord = get().flashKeywordWord;
      let nextKeywordRemaining = get().flashKeywordRemaining;
      let nextKeywordCooldown = Math.max(0, get().flashKeywordCooldown - deltaSeconds);
      let nextKeywordSpawnSeq = get().flashKeywordSpawnSeq;
      if (nextKeywordWord !== null) {
        nextKeywordRemaining = Math.max(0, nextKeywordRemaining - deltaSeconds);
        if (nextKeywordRemaining <= 0) nextKeywordWord = null;
      } else if (gameplayConfig.flashKeywordEnabled && nextKeywordCooldown <= 0) {
        nextKeywordWord = pickFlashKeyword(get().getActivePreset(), null);
        nextKeywordRemaining = FLASH_KEYWORD_CONFIG.LIFETIME_SEC;
        nextKeywordCooldown = FLASH_KEYWORD_CONFIG.INTERVAL_SEC;
        nextKeywordSpawnSeq += 1;
        audioService.playKeywordSpawnSfx();
      }

      set({
        clashPosition: nextClashPos,
        targetPosition: nextTargetPos,
        roundTimeRemaining: nextTime,
        isStrobeWarning: isWarning,
        isFeverActive: nextFeverActive,
        feverBannerTimestamp: nextFeverBannerTs,
        shields: {
          left: nextLeftShield,
          right: nextRightShield,
        },
        leftShieldEventSeq: nextLeftShieldSeq,
        leftShieldEventKind: nextLeftShieldKind,
        rightShieldEventSeq: nextRightShieldSeq,
        rightShieldEventKind: nextRightShieldKind,
        lastCountdownTickSecond: nextCountdownTick,
        dominantLeader: nextLeader,
        lastComebackCalloutTime: nextComebackTime,
        recentGiftAlerts: validAlerts,
        activeCutIn: nextCutIn,
        activeSocialToast: nextSocialToast,
        screenShake: volleyShake,
        leftBarrageShotsLeft: leftVolley.shotsLeft,
        rightBarrageShotsLeft: rightVolley.shotsLeft,
        leftBarrageShotTimer: leftVolley.timer,
        rightBarrageShotTimer: rightVolley.timer,
        leftBarrageShotSeq: get().leftBarrageShotSeq + leftVolley.shotsFired,
        rightBarrageShotSeq: get().rightBarrageShotSeq + rightVolley.shotsFired,
        flashKeywordWord: nextKeywordWord,
        flashKeywordRemaining: nextKeywordRemaining,
        flashKeywordCooldown: nextKeywordCooldown,
        flashKeywordSpawnSeq: nextKeywordSpawnSeq,
      });
      return;
    }

    // If ROUND_END: count down 5 seconds to next round
    if (roundStatus === 'ROUND_END') {
      const nextCountdown = roundEndCountdown - deltaSeconds;
      if (nextCountdown <= 0) {
        // Start next round automatically
        get().resetRound();
        return;
      }

      set({
        clashPosition: nextClashPos,
        roundEndCountdown: nextCountdown,
        screenShake: nextShake,
      });
    }
  },

  resetRound: () => {
    // Points are per round: MVPs and TOP lists must not carry over.
    get().userScoreMap.clear();
    get().roundLikePush.clear();

    // Apply winning Live Vote preset if enabled and at least 1 vote was cast.
    const { socialConfig, liveVote, activePresetId, customPreset } = get();
    let nextPresetId = activePresetId;
    let nextCustomPreset = customPreset;
    let nextWinStreak = get().winStreak;

    if (socialConfig.liveVoteEnabled) {
      const winningOption = pickWinningVoteOption(liveVote);
      if (winningOption) {
        nextPresetId = winningOption.presetId;
        if (winningOption.customPreset) {
          nextCustomPreset = winningOption.customPreset;
        }
        if (nextPresetId !== activePresetId) {
          nextWinStreak = { side: null, count: 0 };
        }
      }
    }
    get().roundVoteByUser.clear();

    set((state) => ({
      ...buildCountdownEntry(state.gameplayConfig),
      roundNumber: state.roundNumber + 1,
      roundTimeRemaining: state.roundDurationSeconds,
      clashPosition: 50.0,
      targetPosition: 50.0,
      leftScore: 0,
      rightScore: 0,
      activePresetId: nextPresetId,
      customPreset: nextCustomPreset,
      winStreak: nextWinStreak,
      recentLeftContributors: [],
      recentRightContributors: [],
      topLeftContributors: [],
      topRightContributors: [],
      topRoundContributors: [],
      lastRoundWinner: null,
      roundEndCountdown: ROUND_END_DISPLAY_SECONDS,
      isStrobeWarning: false,
      isFeverActive: false,
      isFeverForced: false,
      feverBannerTimestamp: 0,
      screenShake: 0,
      dominantLeader: null,
      leftCaptainTakeoverSeq: 0,
      rightCaptainTakeoverSeq: 0,
      shields: createDefaultShields(),
      leftShieldEventKind: null,
      rightShieldEventKind: null,
      streakBrokenInfo: null,
      activeCutIn: null,
      activeSocialToast: null,
      liveVote: null,
      ...ARENA_MECHANICS_ROUND_RESET,
    }));
  },

  resetMatch: () => {
    get().userScoreMap.clear();
    get().userTeamMap.clear();
    get().lastChatTimes.clear();
    get().roundLikePush.clear();
    get().roundVoteByUser.clear();
    useGiftTallyStore.getState().reset();
    audioService.stopBattleGroove();
    audioService.stopClashHum();
    set((state) => ({
      // A brand-new match goes back to the intro LOBBY; the host's Start runs the countdown.
      roundStatus: 'LOBBY',
      roundCountdownRemaining: 0,
      lastCountdownTickSecond: -1,
      lobbyJoinersLeft: [],
      lobbyJoinersRight: [],
      roundNumber: 1,
      seriesScore: { left: 0, right: 0 },
      roundTimeRemaining: state.roundDurationSeconds,
      clashPosition: 50.0,
      targetPosition: 50.0,
      leftScore: 0,
      rightScore: 0,
      recentLeftContributors: [],
      recentRightContributors: [],
      topLeftContributors: [],
      topRightContributors: [],
      topRoundContributors: [],
      lastRoundWinner: null,
      roundEndCountdown: 0,
      isStrobeWarning: false,
      isFeverActive: false,
      isFeverForced: false,
      feverBannerTimestamp: 0,
      winStreak: { side: null, count: 0 },
      streakBrokenInfo: null,
      neutralEnergySurge: 0,
      screenShake: 0,
      dominantLeader: null,
      leftCaptainTakeoverSeq: 0,
      rightCaptainTakeoverSeq: 0,
      shields: createDefaultShields(),
      leftShieldEventKind: null,
      rightShieldEventKind: null,
      recentGiftAlerts: [],
      activeCutIn: null,
      activeSocialToast: null,
      liveVote: null,
      ...ARENA_MECHANICS_ROUND_RESET,
    }));
  },

  startRound: () => {
    const { roundStatus } = get();
    // Start during the win screen = skip straight to the next round (which opens with COUNTDOWN).
    if (roundStatus === 'ROUND_END') {
      get().resetRound();
      return;
    }
    // LOBBY → first round; WAITING → resume (beam position, scores and timer are kept).
    if (roundStatus !== 'LOBBY' && roundStatus !== 'WAITING') return;
    set((state) => ({
      ...buildCountdownEntry(state.gameplayConfig),
      lobbyJoinersLeft: [],
      lobbyJoinersRight: [],
    }));
  },

  pauseRound: () => {
    set({ roundStatus: 'WAITING', roundCountdownRemaining: 0 });
    audioService.stopBattleGroove();
    audioService.stopClashHum();
  },

  rebalance5050: () => {
    set({
      targetPosition: 50.0,
      clashPosition: 50.0,
    });
  },

  dramaBoost: () => {
    // Invert position to give trailing team instant advantage
    set((state) => {
      const invertedTarget = 100 - state.targetPosition;
      return {
        targetPosition: invertedTarget,
        screenShake: 0.8,
      };
    });
  },

  triggerTestDangerZone: (side?: TeamId) => {
    set((state) => {
      let targetPos = TEST_DANGER_LEFT_POS;
      if (side === 'RIGHT') {
        targetPos = TEST_DANGER_RIGHT_POS;
      } else if (!side && state.clashPosition <= STROBE_WARNING_THRESHOLDS.LEFT_CRITICAL) {
        targetPos = TEST_DANGER_RIGHT_POS;
      }

      return {
        roundStatus: 'PLAYING',
        clashPosition: targetPos,
        targetPosition: targetPos,
        roundTimeRemaining: Math.min(state.roundTimeRemaining, TEST_DANGER_TIME_SECONDS),
        isStrobeWarning: true,
        screenShake: Math.max(state.screenShake, 0.45),
        lastCountdownTickSecond: -1,
      };
    });
  },

  toggleDangerZone: () => {
    const state = get();
    const isCurrentlyInDanger =
      state.isStrobeWarning || state.roundTimeRemaining <= VFX_CONFIG.DANGER_ZONE_TIME_SECONDS;

    if (isCurrentlyInDanger) {
      audioService.setBgmHypeMode(false);
      set({
        clashPosition: CLASH_CENTER_POSITION,
        targetPosition: CLASH_CENTER_POSITION,
        roundTimeRemaining: Math.max(60, state.roundDurationSeconds),
        isStrobeWarning: false,
        lastCountdownTickSecond: -1,
      });
      return;
    }

    audioService.setBgmHypeMode(true);
    set({
      roundStatus: 'PLAYING',
      clashPosition: TEST_DANGER_LEFT_POS,
      targetPosition: TEST_DANGER_LEFT_POS,
      roundTimeRemaining: TEST_DANGER_TIME_SECONDS,
      isStrobeWarning: true,
      screenShake: Math.max(state.screenShake, 0.5),
      lastCountdownTickSecond: -1,
    });
  },

  triggerTestVictory: (winner: TeamId) => {
    const isLeftWin = winner === 'LEFT';
    const mockPosition = isLeftWin ? TEST_VICTORY_LEFT_POS : TEST_VICTORY_RIGHT_POS;
    const mockLeftScore = isLeftWin ? 1480 : 860;
    const mockRightScore = isLeftWin ? 890 : 1540;

    const mockMvps: ViewerSummary[] = isLeftWin
      ? [
          {
            id: 'mock_mvp_1',
            username: 'Mai_Mai_Yeu',
            nickname: 'Mai_Mai_Yeu',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Mai_Mai_Yeu',
            team: 'LEFT',
            totalPoints: 520,
          },
          {
            id: 'mock_mvp_2',
            username: 'Linh_Cute99',
            nickname: 'Linh_Cute99',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Linh_Cute99',
            team: 'LEFT',
            totalPoints: 345,
          },
          {
            id: 'mock_mvp_3',
            username: 'Quoc_Bao9x',
            nickname: 'Quoc_Bao9x',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Quoc_Bao9x',
            team: 'RIGHT',
            totalPoints: 260,
          },
        ]
      : [
          {
            id: 'mock_mvp_1',
            username: 'Duy_Kameha',
            nickname: 'Duy_Kameha',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Duy_Kameha',
            team: 'RIGHT',
            totalPoints: 580,
          },
          {
            id: 'mock_mvp_2',
            username: 'AnhTuan_HN',
            nickname: 'AnhTuan_HN',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AnhTuan_HN',
            team: 'RIGHT',
            totalPoints: 390,
          },
          {
            id: 'mock_mvp_3',
            username: 'Thao_Nguyen',
            nickname: 'Thao_Nguyen',
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Thao_Nguyen',
            team: 'LEFT',
            totalPoints: 275,
          },
        ];

    const streakResult = resolveWinStreakTransition(
      get().winStreak,
      winner,
      get().gameplayConfig.winStreakEnabled
    );
    if (streakResult.streakBrokenInfo) {
      audioService.playStreakBrokenSfx();
    }

    get().roundVoteByUser.clear();
    const nextLiveVote = get().socialConfig.liveVoteEnabled
      ? buildVoteState(get().activePresetId, get().customPreset)
      : null;

    set((state) => ({
      roundStatus: 'ROUND_END',
      lastRoundWinner: winner,
      clashPosition: mockPosition,
      targetPosition: mockPosition,
      leftScore: mockLeftScore,
      rightScore: mockRightScore,
      topRoundContributors: mockMvps,
      roundEndCountdown: ROUND_END_DISPLAY_SECONDS,
      isStrobeWarning: false,
      isFeverActive: false,
      isFeverForced: false,
      activeCutIn: null,
      activeSocialToast: null,
      screenShake: 0,
      lastCountdownTickSecond: -1,
      winStreak: streakResult.winStreak,
      streakBrokenInfo: streakResult.streakBrokenInfo,
      liveVote: nextLiveVote,
      seriesScore: {
        left: isLeftWin ? state.seriesScore.left + 1 : state.seriesScore.left,
        right: !isLeftWin ? state.seriesScore.right + 1 : state.seriesScore.right,
      },
    }));
  },

  setSocialConfig: (config: Partial<SocialBuffConfig>) => {
    set((state) => {
      const nextSocial: SocialBuffConfig = { ...state.socialConfig, ...config };
      let nextLiveVote = state.liveVote;
      if (!nextSocial.liveVoteEnabled) {
        nextLiveVote = null;
      } else if (state.roundStatus === 'ROUND_END' && !state.liveVote) {
        nextLiveVote = buildVoteState(state.activePresetId, state.customPreset);
      }
      return {
        socialConfig: nextSocial,
        liveVote: nextLiveVote,
      };
    });
  },

  resetFollowCache: () => {
    get().followedUserIds.clear();
    set({ uniqueFollowerCount: 0 });
  },

  simulateRandomVotes: (count = 15) => {
    if (get().roundStatus !== 'ROUND_END') {
      get().triggerTestVictory('LEFT');
    }
    if (!get().socialConfig.liveVoteEnabled) {
      get().setSocialConfig({ liveVoteEnabled: true });
    }
    const liveVote = get().liveVote;
    if (!liveVote || liveVote.options.length === 0) return;

    const batchTag = Date.now();
    for (let i = 0; i < count; i++) {
      const optionIndex = (Math.floor(Math.random() * liveVote.options.length) + 1) as 1 | 2 | 3;
      get().handleChat(
        {
          id: `sim_voter_${batchTag}_${i}`,
          username: `Voter_${i + 1}`,
          nickname: `Voter_${i + 1}`,
        },
        String(optionIndex)
      );
    }
  },

  setGameplayConfig: (config: Partial<GameplayConfig>) => {
    set((state) => {
      const merged: GameplayConfig = { ...state.gameplayConfig, ...config };
      const nextConfig: GameplayConfig = {
        ...merged,
        countdownSeconds: clampCountdownSeconds(merged.countdownSeconds),
        likeBarrageTarget: clampLikeBarrageTarget(merged.likeBarrageTarget),
      };
      const nextFeverActive =
        nextConfig.feverEnabled &&
        state.roundStatus === 'PLAYING' &&
        (state.isFeverForced || state.roundTimeRemaining <= nextConfig.feverThresholdSeconds);
      return {
        gameplayConfig: nextConfig,
        isFeverActive: nextFeverActive,
        winStreak: nextConfig.winStreakEnabled ? state.winStreak : { side: null, count: 0 },
        // Switching a mechanic off clears what it has on screen.
        flashKeywordWord: nextConfig.flashKeywordEnabled ? state.flashKeywordWord : null,
        leftLikeCharge: nextConfig.likeBarrageEnabled ? state.leftLikeCharge : 0,
        rightLikeCharge: nextConfig.likeBarrageEnabled ? state.rightLikeCharge : 0,
        leftBarrageShotsLeft: nextConfig.likeBarrageEnabled ? state.leftBarrageShotsLeft : 0,
        rightBarrageShotsLeft: nextConfig.likeBarrageEnabled ? state.rightBarrageShotsLeft : 0,
        shields: nextConfig.lastStandShieldEnabled
          ? state.shields
          : {
              left: { ...state.shields.left, shieldActive: false, shieldTimer: 0 },
              right: { ...state.shields.right, shieldActive: false, shieldTimer: 0 },
            },
      };
    });
  },

  triggerFeverNow: () => {
    const state = get();
    const threshold = Math.max(5, state.gameplayConfig.feverThresholdSeconds);
    const nextConfig: GameplayConfig = { ...state.gameplayConfig, feverEnabled: true };
    audioService.playFeverActivateSfx();
    audioService.setBgmHypeMode(true);
    set({
      gameplayConfig: nextConfig,
      roundStatus: 'PLAYING',
      roundTimeRemaining: Math.min(state.roundTimeRemaining, threshold),
      isFeverActive: true,
      isFeverForced: true,
      feverBannerTimestamp: Date.now(),
      screenShake: Math.max(state.screenShake, 0.45),
    });
  },

  testSwapCaptain: (side?: TeamId) => {
    const state = get();
    const targetSide: TeamId =
      side ?? (state.leftCaptainTakeoverSeq <= state.rightCaptainTakeoverSeq ? 'LEFT' : 'RIGHT');
    const scoreMap = state.userScoreMap;
    const currentList =
      targetSide === 'LEFT' ? state.topLeftContributors : state.topRightContributors;
    const topPoints = currentList[0]?.totalPoints ?? 100;
    const nextSeq =
      (targetSide === 'LEFT' ? state.leftCaptainTakeoverSeq : state.rightCaptainTakeoverSeq) + 1;
    const mockName =
      CAPTAIN_TEST_NAMES[(nextSeq - 1) % CAPTAIN_TEST_NAMES.length] ?? 'New_Captain';
    const mockId = `test_captain_${targetSide}_${nextSeq}`;

    const summary = getOrCreateSummary(
      scoreMap,
      {
        id: mockId,
        username: mockName,
        nickname: mockName,
        avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${mockName}_${nextSeq}`,
      },
      targetSide
    );
    summary.totalPoints = topPoints + 50;
    const teamTop = computeTeamTop(scoreMap, targetSide);

    audioService.playCaptainChangeSfx();
    set((prev) => ({
      topLeftContributors: targetSide === 'LEFT' ? teamTop : prev.topLeftContributors,
      topRightContributors: targetSide === 'RIGHT' ? teamTop : prev.topRightContributors,
      leftCaptainTakeoverSeq:
        targetSide === 'LEFT' ? prev.leftCaptainTakeoverSeq + 1 : prev.leftCaptainTakeoverSeq,
      rightCaptainTakeoverSeq:
        targetSide === 'RIGHT' ? prev.rightCaptainTakeoverSeq + 1 : prev.rightCaptainTakeoverSeq,
    }));
  },

  resetWinStreak: () => {
    set({
      winStreak: { side: null, count: 0 },
      streakBrokenInfo: null,
    });
  },

  addTestStreak: (side?: TeamId) => {
    set((state) => {
      let targetSide: 'left' | 'right' = state.winStreak.side ?? 'left';
      if (side === 'LEFT') {
        targetSide = 'left';
      } else if (side === 'RIGHT') {
        targetSide = 'right';
      }
      const nextCount = state.winStreak.side === targetSide ? state.winStreak.count + 1 : 2;
      return {
        gameplayConfig: { ...state.gameplayConfig, winStreakEnabled: true },
        winStreak: { side: targetSide, count: nextCount },
        streakBrokenInfo: null,
      };
    });
  },

  setPreset: (presetId: string) => {
    set({
      activePresetId: presetId,
      winStreak: { side: null, count: 0 },
      streakBrokenInfo: null,
    });
  },

  setCustomPreset: (preset: TeamPresetConfig) => {
    set({
      activePresetId: 'custom',
      customPreset: preset,
      winStreak: { side: null, count: 0 },
      streakBrokenInfo: null,
    });
  },

  setLanguage: (lang: ClashLanguage | string) => {
    set({ language: normalizeLanguage(lang) });
  },

  setRoundDuration: (seconds: number) => {
    set({
      roundDurationSeconds: seconds,
      roundTimeRemaining: seconds,
      lastCountdownTickSecond: -1,
    });
  },

  setPushMultipliers: (multipliers: Partial<PushMultipliers>) => {
    set((state) => ({
      pushMultipliers: { ...state.pushMultipliers, ...multipliers },
    }));
  },

  chargeLikeBarrage: (team: TeamId, likeCount: number) => {
    const { gameplayConfig, leftLikeCharge, rightLikeCharge } = get();
    const target = clampLikeBarrageTarget(gameplayConfig.likeBarrageTarget);
    const isLeft = team === 'LEFT';
    const charged = (isLeft ? leftLikeCharge : rightLikeCharge) + Math.max(0, likeCount);
    if (charged < target) {
      set(isLeft ? { leftLikeCharge: charged } : { rightLikeCharge: charged });
      return;
    }

    // Full meter: back to 0 and queue a volley (stacks onto one that is still firing).
    audioService.playLikeBarrageSfx();
    set((state) =>
      isLeft
        ? {
            leftLikeCharge: 0,
            leftBarrageShotsLeft: state.leftBarrageShotsLeft + LIKE_BARRAGE_CONFIG.SHOT_COUNT,
            leftLikeBarrageSeq: state.leftLikeBarrageSeq + 1,
          }
        : {
            rightLikeCharge: 0,
            rightBarrageShotsLeft: state.rightBarrageShotsLeft + LIKE_BARRAGE_CONFIG.SHOT_COUNT,
            rightLikeBarrageSeq: state.rightLikeBarrageSeq + 1,
          }
    );
  },

  spawnFlashKeyword: () => {
    if (get().roundStatus !== 'PLAYING') return;
    audioService.playKeywordSpawnSfx();
    set((state) => ({
      flashKeywordWord: pickFlashKeyword(state.getActivePreset(), state.flashKeywordWord),
      flashKeywordRemaining: FLASH_KEYWORD_CONFIG.LIFETIME_SEC,
      flashKeywordCooldown: FLASH_KEYWORD_CONFIG.INTERVAL_SEC,
      flashKeywordSpawnSeq: state.flashKeywordSpawnSeq + 1,
    }));
  },

  claimFlashKeyword: (user: NormalizedViewer, team: TeamId) => {
    const state = get();
    if (state.flashKeywordWord === null) return null;
    state.userTeamMap.set(user.id, team);

    const pushDelta = FLASH_KEYWORD_CONFIG.PUSH_PERCENT;
    const pushAmount = team === 'LEFT' ? pushDelta : -pushDelta;
    const prevTop = team === 'LEFT' ? state.topLeftContributors[0] : state.topRightContributors[0];
    const summary = getOrCreateSummary(state.userScoreMap, user, team);
    summary.totalPoints += FLASH_KEYWORD_CONFIG.CLAIM_POINTS;
    const teamTop = computeTeamTop(state.userScoreMap, team);
    const nextTop = teamTop[0];
    const hasCaptainChanged =
      state.gameplayConfig.captainEnabled &&
      Boolean(prevTop && nextTop && prevTop.id !== nextTop.id);

    audioService.playKeywordClaimSfx();
    if (hasCaptainChanged) {
      audioService.playCaptainChangeSfx();
    }

    set((prev) => {
      const isLeft = team === 'LEFT';
      const nextRecent = isLeft
        ? updateContributorList(prev.recentLeftContributors, summary)
        : updateContributorList(prev.recentRightContributors, summary);
      const points = FLASH_KEYWORD_CONFIG.CLAIM_POINTS;
      return {
        targetPosition: Math.max(0, Math.min(100, prev.targetPosition + pushAmount)),
        leftScore: isLeft ? prev.leftScore + points : prev.leftScore,
        rightScore: isLeft ? prev.rightScore : prev.rightScore + points,
        recentLeftContributors: isLeft ? nextRecent : prev.recentLeftContributors,
        recentRightContributors: isLeft ? prev.recentRightContributors : nextRecent,
        topLeftContributors: isLeft ? teamTop : prev.topLeftContributors,
        topRightContributors: isLeft ? prev.topRightContributors : teamTop,
        leftCaptainTakeoverSeq:
          hasCaptainChanged && isLeft ? prev.leftCaptainTakeoverSeq + 1 : prev.leftCaptainTakeoverSeq,
        rightCaptainTakeoverSeq:
          hasCaptainChanged && !isLeft
            ? prev.rightCaptainTakeoverSeq + 1
            : prev.rightCaptainTakeoverSeq,
        flashKeywordWord: null,
        flashKeywordRemaining: 0,
        flashKeywordClaimSeq: prev.flashKeywordClaimSeq + 1,
        flashKeywordClaimTeam: team,
        flashKeywordClaimUser: summary.nickname,
        screenShake: Math.max(prev.screenShake, FLASH_KEYWORD_CONFIG.CLAIM_SCREEN_SHAKE),
      };
    });

    return {
      team,
      amount: pushDelta,
      multiplierApplied: 1,
      tier: 'MEDIUM',
      source: 'KEYWORD',
      viewer: { ...summary },
    };
  },

  triggerScreenShake: (intensity: number) => {
    set({ screenShake: Math.min(1.0, intensity) });
  },
}));
