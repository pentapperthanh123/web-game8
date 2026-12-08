import type { ClashLanguage, TranslationKey } from '../i18n';

export type TeamId = 'LEFT' | 'RIGHT';

export type CharacterType =
  | 'girl'
  | 'boy'
  | 'cat'
  | 'dog'
  | 'red_fighter'
  | 'blue_fighter';

export interface TeamSideConfig {
  name: string;
  nameKey?: TranslationKey;
  customName?: string;
  subName: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  keywords: string[];
  avatarUrl?: string;
  characterType?: CharacterType;
}

export interface TeamPresetConfig {
  id: string;
  name: string;
  nameKey?: TranslationKey;
  leftTeam: TeamSideConfig;
  rightTeam: TeamSideConfig;
}

export interface ViewerSummary {
  id: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
  team: TeamId;
  totalPoints: number;
}

export type PushTier = 'SMALL' | 'MEDIUM' | 'LARGE';

/** KEYWORD = a viewer claimed the Flash Keyword mystery box. */
export type PushSource = 'CHAT' | 'LIKE' | 'GIFT' | 'FOLLOW' | 'SHARE' | 'KEYWORD';

/** What a single viewer action actually did to the clash (null when it was ignored). */
export interface PushResult {
  team: TeamId;
  /** Push applied, in percentage points of the clash bar. */
  amount: number;
  /** Active multiplier applied to this push (e.g. 2 during Fever Time, 1 normally). */
  multiplierApplied?: number;
  tier: PushTier;
  source: PushSource;
  viewer: ViewerSummary;
  giftName?: string;
  giftCount?: number;
}

/**
 * Match lifecycle: LOBBY (intro / how-to-play, before the match) → COUNTDOWN (5..1, pushes
 * locked) → PLAYING → ROUND_END (victory summary) → COUNTDOWN … WAITING = host paused a round.
 */
export type RoundStatus = 'LOBBY' | 'WAITING' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_END';

export interface GiftAlertItem {
  id: string;
  userId: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
  team: TeamId;
  teamName: string;
  teamColor: string;
  giftName: string;
  coinValue: number;
  repeatCount: number;
  tier: 'SMALL' | 'MEDIUM' | 'LARGE';
  pushPercent: number;
  timestamp: number;
}

export interface CutInBannerItem {
  id: string;
  team: TeamId;
  teamName: string;
  teamColor: string;
  secondaryColor: string;
  nickname: string;
  username: string;
  avatarUrl?: string;
  giftName: string;
  repeatCount: number;
  tier: 'MEDIUM' | 'LARGE';
  timestamp: number;
}

export interface GameplayConfig {
  feverEnabled: boolean;
  /** Seconds remaining threshold that activates Fever Time (default 30s). */
  feverThresholdSeconds: number;
  /** Push multiplier during Fever Time (default 2x). */
  feverMultiplier: number;
  captainEnabled: boolean;
  winStreakEnabled: boolean;
  /** Toggle visibility of the bottom-right Boost / Power-Ups panel on the live stage. */
  showBoostPanel: boolean;
  /** Length of the pre-round "5..1 → FIGHT!" countdown in seconds (default 5). */
  countdownSeconds: number;
  /** LOBBY: the first team comment ("G" / "B") starts the countdown without the host (default off). */
  lobbyAutoStart: boolean;
  /** Last-Stand Energy Shield auto-activates once per round at danger threshold. */
  lastStandShieldEnabled: boolean;
  /** Like Barrage: every `likeBarrageTarget` likes of a team fire a volley of energy orbs. */
  likeBarrageEnabled: boolean;
  likeBarrageTarget: number;
  /** Flash Keyword: a mystery box with a word drops mid-round; first viewer to type it wins a push. */
  flashKeywordEnabled: boolean;
}

export interface TeamShieldState {
  shieldActive: boolean;
  shieldTimer: number;
  shieldUsedThisRound: boolean;
}

export type ShieldEventKind = 'ACTIVATED' | 'BROKEN';

export interface SocialBuffConfig {
  followEnabled: boolean;
  followPushPercent: number;
  shareEnabled: boolean;
  sharePushPercent: number;
  /** Cooldown in seconds per userId for Share Buff (default 300s = 5 minutes). */
  shareCooldownSeconds: number;
  liveVoteEnabled: boolean;
}

export interface SocialBuffToastItem {
  id: string;
  source: 'FOLLOW' | 'SHARE';
  team: TeamId;
  teamColor: string;
  nickname: string;
  username: string;
  avatarUrl?: string;
  pushPercent: number;
  timestamp: number;
}

export interface VoteOption {
  index: 1 | 2 | 3;
  presetId: string;
  label: string;
  leftColor: string;
  rightColor: string;
  votes: number;
  customPreset?: TeamPresetConfig;
}

export interface LiveVoteState {
  options: VoteOption[];
  totalVotes: number;
}

export interface WinStreakState {
  side: 'left' | 'right' | null;
  count: number;
}

export interface StreakBrokenInfo {
  brokenSide: 'left' | 'right';
  brokenCount: number;
}

export interface ClashMatchState {
  roundNumber: number;
  seriesScore: {
    left: number;
    right: number;
  };
  roundStatus: RoundStatus;
  roundTimeRemaining: number; // in seconds
  roundDurationSeconds: number;
  clashPosition: number; // 0 (Right win) to 100 (Left win), initial 50
  targetPosition: number; // target lerp destination
  leftScore: number;
  rightScore: number;
  activePresetId: string;
  customPreset?: TeamPresetConfig;
  language: ClashLanguage;
  recentLeftContributors: ViewerSummary[];
  recentRightContributors: ViewerSummary[];
  topRoundContributors: ViewerSummary[];
  recentGiftAlerts: GiftAlertItem[];
  activeCutIn: CutInBannerItem | null;
  lastRoundWinner: TeamId | null;
  roundEndCountdown: number; // seconds
  /** Seconds left in the pre-round COUNTDOWN (0 outside of it). */
  roundCountdownRemaining: number;
  neutralEnergySurge: number;
  isStrobeWarning: boolean;
  /** Gameplay mechanics state */
  gameplayConfig: GameplayConfig;
  isFeverActive: boolean;
  /** Timestamp (ms) when Fever Time banner last fired (triggers 1.2s sweep overlay). */
  feverBannerTimestamp: number;
  winStreak: WinStreakState;
  streakBrokenInfo: StreakBrokenInfo | null;
  shields: {
    left: TeamShieldState;
    right: TeamShieldState;
  };
  /** Follow/Share anti-spam buff & Live Vote config/state */
  socialConfig: SocialBuffConfig;
  activeSocialToast: SocialBuffToastItem | null;
  uniqueFollowerCount: number;
  liveVote: LiveVoteState | null;
  /** Stage → Admin only: whether each SFX plays a real file or the synth fallback. */
  sfxAssetStatus?: SfxAssetStatusMap;
}

/** One entry of SFX_ASSET_IDS: the file `client/public/sfx/<id>.mp3`. */
export type SfxAssetId =
  | 'push'
  | 'powerup'
  | 'ultimate'
  | 'shield-up'
  | 'shield-break'
  | 'countdown'
  | 'start'
  | 'victory';

/** LOADING: still fetching/decoding; FILE: real .mp3 in use; SYNTH: built-in synth fallback. */
export type SfxSourceKind = 'LOADING' | 'FILE' | 'SYNTH';

export type SfxAssetStatusMap = Record<SfxAssetId, SfxSourceKind>;

export interface SoundConfig {
  masterVolume: number;
  bgmVolume: number;
  sfxVolume: number;
  clashHumVolume: number;
  announcerVolume: number;
  announcerEnabled: boolean;
  micModeEnabled: boolean;
  isMuted: boolean;
  youtubeUrl?: string;
}

export interface PushMultipliers {
  chatPush: number;
  likePush: number;
  /** Max push % one viewer's likes can add per round (likes are free, so they are capped). */
  likePushMaxPerUserPerRound: number;
  /** Push % per coin: a gift pushes totalCoins × this, so a x10 Rose combo = one 10-coin gift. */
  giftPushPerCoin: number;
}
