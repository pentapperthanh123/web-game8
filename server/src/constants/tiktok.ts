import { TeamSlotKey } from './teams.js';

/** Tokens show the champion art; viewers' TikTok profile photos only when an admin turns this on. */
export const DEFAULT_USE_USER_AVATAR = false;

/** Default TikTok account username to connect when TIKTOK_USERNAME env var is unset. */
export const DEFAULT_TIKTOK_USERNAME = '';

export const TIKTOK_PIPELINE_CONSTANTS = {
  AFFINITY_TTL_MS: 4 * 60 * 60 * 1000,
  MAX_TRACKED_VIEWERS: 5000,
  GIFT_STREAK_TTL_MS: 45_000,
  MAX_TRACKED_STREAKS: 1000,
  MAX_FOLLOW_HISTORY: 8000,
  SHARE_COOLDOWN_MS: 15_000,
  AFFINITY_REMINDER_COOLDOWN_MS: 60_000,
  STREAK_GIFT_TYPE: 1,
  DEFAULT_UNIT_COINS: 1,
  MAX_LIKE_BATCH_CLAMP: 15,
  FOLLOW_FURY_GAIN: 10,
  SHARE_BURST_DAMAGE: 500,
  SHARE_HEAL_AMOUNT: 50,
  DUEL_CHAT_DELTA: 0.8,
  DUEL_LIKE_DELTA: 0.2,
  DUEL_FOLLOW_DELTA: 1.0,
  DUEL_SHARE_DELTA: 1.5,
  DUEL_GIFT_TIER_HIGH_COINS: 1000,
  DUEL_GIFT_TIER_MID_COINS: 50,
  DUEL_GIFT_DELTA_HIGH: 25.0,
  DUEL_GIFT_DELTA_MID: 10.0,
  DUEL_GIFT_DELTA_LOW: 3.0,
} as const;

/** Name used when a TikTok event carries neither nickname nor uniqueId. */
export const VIEWER_FALLBACK_NAME = {
  CHAT: 'Viewer',
  GIFT: 'Đại Gia',
  LIKE: 'Viewer',
  FOLLOW: 'Follower',
  SHARE: 'Sharer',
} as const;

export type AffinityResolutionSource = 'explicit' | 'affinity' | 'balanced_fallback';

export type TikTokSimulationType = 'chat' | 'like' | 'gift' | 'follow' | 'share';

export interface TeamScoreBalance {
  leftScore: number;
  rightScore: number;
}

export interface TikTokChatInput {
  platform?: string;
  uniqueId?: string;
  nickname?: string;
  userAvatarUrl?: string;
  comment: string;
  fansLevel?: number;
  /** TikTok follow relation to the host (0 none, 1 follower, 2 friend): unlocks follower perks in chat games. */
  followRole?: number;
  isFollower?: boolean;
}

export interface TikTokGiftInput {
  platform?: string;
  uniqueId?: string;
  nickname?: string;
  /** Donor's profile picture: shown on the gift card and the gift-finisher cinematic. */
  userAvatarUrl?: string;
  giftId?: string | number;
  giftName?: string;
  diamondCount?: number;
  giftType?: number;
  repeatCount?: number;
  repeatEnd?: boolean;
  explicitTeam?: TeamSlotKey;
  fansLevel?: number;
}

export interface TikTokLikeInput {
  platform?: string;
  uniqueId?: string;
  nickname?: string;
  userAvatarUrl?: string;
  likeCount?: number;
  explicitTeam?: TeamSlotKey;
}

export interface TikTokSocialInput {
  platform?: string;
  uniqueId?: string;
  nickname?: string;
  explicitTeam?: TeamSlotKey;
}

export interface PipelineStatsSummary {
  trackedAffinityCount: number;
  leftAffinityCount: number;
  rightAffinityCount: number;
  activeStreakCount: number;
  followCount: number;
  shareCount: number;
  blockedAntiSpamCount: number;
  /** Summon chat commands dropped by the per-viewer limits (incl. soft-muted viewers). */
  blockedSummonChatCount: number;
  softMutedViewerCount: number;
  /** TikTok events dropped as duplicates (same msgId within the dedupe window). */
  duplicateEventCount: number;
}

export interface SimulationResult {
  accepted: boolean;
  action: TikTokSimulationType;
  team?: TeamSlotKey;
  source?: AffinityResolutionSource;
  championName?: string;
  deltaCoins?: number;
  streakCount?: number;
  reason?: string;
  stats: PipelineStatsSummary;
}

export const TIKTOK_CHECK_STATUS = {
  LIVE: 'LIVE',
  OFFLINE: 'OFFLINE',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  BLOCKED: 'BLOCKED',
  ERROR: 'ERROR',
} as const;

export type TikTokCheckStatusCode = (typeof TIKTOK_CHECK_STATUS)[keyof typeof TIKTOK_CHECK_STATUS];

export interface TikTokCheckResult {
  success: boolean;
  status: TikTokCheckStatusCode;
  username: string;
  roomId?: string;
  title?: string;
  streamerNickname?: string;
  viewerCount?: number;
  isLive: boolean;
  latencyMs: number;
  connectorVersion: string;
  message: string;
  checkedAt: number;
  details?: {
    rawStatus?: number;
    activeSessionStatus: string;
    hasActiveConnection: boolean;
    activeRoomId?: string;
  };
}
