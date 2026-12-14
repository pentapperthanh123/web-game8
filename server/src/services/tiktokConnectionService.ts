import dotenv from 'dotenv';
import path from 'node:path';
import { refreshGiftCatalog } from './giftCatalogService.js';
import { findGiftRule } from '../utils/giftConfigSanitizer.js';
import { getRandomChampion } from '../constants/apps/web-game1/champions.js';
import {
  DEFAULT_TIKTOK_USERNAME,
  PipelineStatsSummary,
  SimulationResult,
  TIKTOK_CHECK_STATUS,
  TikTokCheckResult,
  TikTokCheckStatusCode,
  TIKTOK_PIPELINE_CONSTANTS,
  TikTokSimulationType,
} from '../constants/tiktok.js';
import { ServerContext } from '../types/serverState.js';
import { TIKTOK_RECONNECT } from '../constants/tiktokReconnect.js';
import { OPS_ALERT_KIND } from '../constants/liveOps.js';
import { ModerationService } from '../moderation/moderationService.js';
import { getErrorMessage, parseCommentCommand } from '../utils/payloadSanitizers.js';
import { ChatRateLimiter } from './chatRateLimiter.js';
import { createConnectionDowntimeTracker } from './connectionDowntimeTracker.js';
import { DuelService } from './duelService.js';
import {
  buildTikTokEventKey,
  EventDeduper,
  TIKTOK_DEDUPE_EVENT_TYPE,
  TikTokDedupeEventType,
  TikTokEventIdentity,
} from './eventDeduper.js';
import { OpsAlertService } from './opsAlertService.js';
import { DEFAULT_SESSION_LOG_DIRECTORY, SessionLogger } from './sessionLogger.js';
import { SESSION_END_REASON, SESSION_LOG_CONSTANTS } from '../constants/sessionLog.js';
import { LIVE_PLATFORM, type NormalizedLiveEvent } from '../connectors/types.js';
import { TikTokLivePipeline } from './tiktokLivePipeline.js';
import { WebcastPushConnection, simplifyObject } from 'tiktok-live-connector/legacy';

interface ProtoMessageRaw {
  method: string;
  payload?: unknown;
  decodedData?: {
    data?: Record<string, unknown>;
  };
}

interface ProtoFetchResultRaw {
  messages?: ProtoMessageRaw[];
}

interface RawGiftDetails {
  type?: number;
  combo?: boolean;
  diamondCount?: number;
  name?: string;
}

function readRawGiftDetails(rawGift: unknown): RawGiftDetails | null {
  if (!rawGift || typeof rawGift !== 'object') return null;
  const gift = rawGift as Record<string, unknown>;
  return {
    type: typeof gift.type === 'number' ? gift.type : undefined,
    combo: typeof gift.combo === 'boolean' ? gift.combo : undefined,
    diamondCount: typeof gift.diamondCount === 'number' ? gift.diamondCount : undefined,
    name: typeof gift.name === 'string' && gift.name.length > 0 ? gift.name : undefined,
  };
}

/**
 * Restore what the gift pipeline needs from the raw proto gift: `giftType` decides whether a gift is a combo
 * (streak) gift. Without it every combo tick (e.g. Rose x1 in progress + Rose x1 final) counts as a new gift.
 */
function applyRawGiftDetails(simplifiedObj: Record<string, unknown>, raw: RawGiftDetails): void {
  if (typeof simplifiedObj.giftType !== 'number') {
    if (typeof raw.type === 'number') {
      simplifiedObj.giftType = raw.type;
    } else if (raw.combo) {
      simplifiedObj.giftType = TIKTOK_PIPELINE_CONSTANTS.STREAK_GIFT_TYPE;
    }
  }
  if (typeof simplifiedObj.diamondCount !== 'number' && typeof raw.diamondCount === 'number' && raw.diamondCount > 0) {
    simplifiedObj.diamondCount = raw.diamondCount;
  }
  if (typeof simplifiedObj.giftName !== 'string' && raw.name) {
    simplifiedObj.giftName = raw.name;
  }
}

// Defensive runtime patch for tiktok-live-connector@2.5.0 legacy adapter
// Prevents TypeError: Cannot read properties of undefined (reading 'map') when ranksList / emotes is missing
(WebcastPushConnection.prototype as unknown as Record<string, unknown>).processProtoMessageFetchResult = async function (
  fetchResult: ProtoFetchResultRaw
): Promise<void> {
  if (!fetchResult?.messages || !Array.isArray(fetchResult.messages)) return;

  const instance = this as unknown as {
    emit: (event: string, ...args: unknown[]) => boolean;
    disconnect: () => Promise<void>;
    availableGifts?: Array<{ id: string | number }>;
  };

  fetchResult.messages.forEach((message) => {
    try {
      instance.emit('rawData', message.method, message.payload);
    } catch {
      // Ignore rawData emit error
    }
  });

  fetchResult.messages.forEach((message) => {
    try {
      const data = (message.decodedData?.data || {}) as Record<string, unknown>;

      // Safeguard missing arrays that legacy data-converter assumes are always present
      if (message.method === 'WebcastRoomUserSeqMessage' && !Array.isArray(data.ranksList)) {
        data.ranksList = [];
      }
      if (message.method === 'WebcastChatMessage' && !Array.isArray(data.emotes)) {
        data.emotes = [];
      }
      if (message.method === 'WebcastEmoteChatMessage' && !Array.isArray(data.emoteList)) {
        data.emoteList = [];
      }
      if (message.method === 'WebcastLinkMicBattle' && (!data.anchorsInfo || typeof data.anchorsInfo !== 'object')) {
        data.anchorsInfo = {};
      }

      // Extract avatar URL from raw proto user before simplifyObject deletes `data.user`
      const rawUser = data.user as Record<string, unknown> | undefined;
      const preservedAvatar = extractAvatarUrlFromTikTokEvent(rawUser);
      // Proto v3 carries gift details in `gift` (type / combo / diamondCount); the legacy converter only reads
      // `giftDetails` and then overwrites `gift`, so keep the raw details before simplifying
      const rawGiftDetails =
        message.method === 'WebcastGiftMessage' ? readRawGiftDetails(data.gift) : null;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const simplifiedObj = simplifyObject(message.method as any, data) as Record<string, unknown>;
      if (preservedAvatar && !simplifiedObj.profilePictureUrl) {
        simplifiedObj.profilePictureUrl = preservedAvatar;
      }
      if (rawGiftDetails) {
        applyRawGiftDetails(simplifiedObj, rawGiftDetails);
      }
      instance.emit('decodedData', message.method, simplifiedObj, message.payload);

      switch (message.method) {
        case 'WebcastControlMessage': {
          const action = (message.decodedData?.data as Record<string, unknown> | undefined)?.action;
          if (typeof action === 'number' && [3, 4].includes(action)) {
            instance.emit('streamEnd', { action });
            void instance.disconnect().catch(() => {});
          }
          break;
        }
        case 'WebcastRoomUserSeqMessage':
          instance.emit('roomUser', simplifiedObj);
          break;
        case 'WebcastChatMessage':
          if (!simplifiedObj.comment && typeof simplifiedObj.content === 'string') {
            simplifiedObj.comment = simplifiedObj.content;
          }
          instance.emit('chat', simplifiedObj);
          break;
        case 'WebcastMemberMessage':
          instance.emit('member', simplifiedObj);
          break;
        case 'WebcastGiftMessage': {
          if (Array.isArray(instance.availableGifts) && simplifiedObj.giftId) {
            simplifiedObj.extendedGiftInfo = instance.availableGifts.find((x) => x.id === simplifiedObj.giftId);
          }
          instance.emit('gift', simplifiedObj);
          break;
        }
        case 'WebcastSocialMessage': {
          instance.emit('social', simplifiedObj);
          const displayType = typeof simplifiedObj.displayType === 'string' ? simplifiedObj.displayType : '';
          if (displayType.includes('follow')) instance.emit('follow', simplifiedObj);
          if (displayType.includes('share')) instance.emit('share', simplifiedObj);
          break;
        }
        case 'WebcastLikeMessage':
          if (simplifiedObj.likeCount === undefined && typeof simplifiedObj.count === 'number') {
            simplifiedObj.likeCount = simplifiedObj.count;
          }
          instance.emit('like', simplifiedObj);
          break;
        case 'WebcastQuestionNewMessage':
          instance.emit('questionNew', simplifiedObj);
          break;
        case 'WebcastLinkMicBattle':
          instance.emit('linkMicBattle', simplifiedObj);
          break;
        case 'WebcastLinkMicArmies':
          instance.emit('linkMicArmies', simplifiedObj);
          break;
        case 'WebcastLiveIntroMessage':
          instance.emit('liveIntro', simplifiedObj);
          break;
        case 'WebcastEmoteChatMessage':
          instance.emit('emote', simplifiedObj);
          break;
        case 'WebcastBarrageMessage': {
          instance.emit('barrage', simplifiedObj);
          const content = simplifiedObj.content as Record<string, unknown> | undefined;
          const commonBarrage = simplifiedObj.commonBarrageContent as Record<string, unknown> | undefined;
          const displayTypes = [
            content?.displayType,
            commonBarrage?.displayType,
            simplifiedObj.displayType,
          ]
            .filter((v: unknown): v is string => typeof v === 'string' && v.length > 0)
            .map((v) => v.toLowerCase());
          if (displayTypes.some((v) => v.includes('ttlive_superfan_commentnotif_superfanjoined'))) {
            instance.emit('superFanJoin', simplifiedObj);
          } else if (displayTypes.some((v) => v.includes('ttlive_superfan'))) {
            instance.emit('superFan', simplifiedObj);
          }
          break;
        }
        case 'WebcastEnvelopeMessage': {
          instance.emit('envelope', simplifiedObj);
          const dt = typeof simplifiedObj.displayType === 'string' ? simplifiedObj.displayType.toLowerCase() : '';
          const envInfo = simplifiedObj.envelopeInfo as Record<string, unknown> | undefined;
          if (dt.includes('ttlive_superfanbox') || envInfo?.businessType === 19) {
            instance.emit('superFanBox', simplifiedObj);
          }
          break;
        }
      }
    } catch (msgErr: unknown) {
      console.warn(
        `[TikTok Live] Skipped malformed ${message.method} message:`,
        getErrorMessage(msgErr, 'Failed to parse message')
      );
    }
  });
};

const VALID_SIM_ACTIONS: readonly TikTokSimulationType[] = [
  'chat',
  'like',
  'gift',
  'follow',
  'share',
];

const OFFLINE_ERROR_MARKERS = [
  '19881007',
  'user_not_found',
  'LIVE has ended',
  'offline',
  'UserOffline',
] as const;

function isOfflineOrNotFoundError(rawMessage: string): boolean {
  return OFFLINE_ERROR_MARKERS.some((marker) => rawMessage.includes(marker));
}

function formatTikTokErrorMessage(rawMessage: string, username: string): string {
  if (rawMessage.includes('19881007') || rawMessage.includes('user_not_found')) {
    return `Kênh @${username} chưa phát Live (hoặc không tìm thấy TikTok ID)`;
  }
  if (rawMessage.includes('LIVE has ended') || rawMessage.includes('offline') || rawMessage.includes('UserOffline')) {
    return `Kênh @${username} hiện chưa phát Live`;
  }
  if (rawMessage.includes('blocked') || rawMessage.includes('SlardarWAF') || rawMessage.includes('403')) {
    return `TikTok chặn truy cập tạm thời (cần thử lại sau)`;
  }
  if (rawMessage.includes('timeout') || rawMessage.includes('ETIMEDOUT') || rawMessage.includes('ECONNRESET')) {
    return `Quá thời gian chờ phản hồi từ TikTok (Timeout). Đang tự động kết nối lại...`;
  }
  return rawMessage;
}

function cleanTikTokInput(input: string): { cleanUsername: string; directRoomId?: string } {
  let trimmed = input.trim();
  const roomParamMatch = trimmed.match(/[?&]room_id=(\d{15,22})/i);
  const urlMatch = trimmed.match(/tiktok\.com\/@([^/?#]+)/i);
  if (urlMatch) {
    trimmed = urlMatch[1];
  } else if (roomParamMatch) {
    return { cleanUsername: roomParamMatch[1], directRoomId: roomParamMatch[1] };
  }
  if (TIKTOK_RECONNECT.ROOM_ID_REGEX.test(trimmed)) {
    return { cleanUsername: trimmed, directRoomId: trimmed };
  }
  const cleanUsername = trimmed.replace(/^@+/, '').replace(/\/+$/, '');
  if (roomParamMatch && cleanUsername) {
    return { cleanUsername, directRoomId: roomParamMatch[1] };
  }
  return { cleanUsername };
}

function resolveEffectiveTikTokUsername(username: string, stateUsername?: string): string {
  if (!TIKTOK_RECONNECT.ROOM_ID_REGEX.test(username)) {
    return username || DEFAULT_TIKTOK_USERNAME;
  }
  if (stateUsername && !TIKTOK_RECONNECT.ROOM_ID_REGEX.test(stateUsername)) {
    return stateUsername;
  }
  return DEFAULT_TIKTOK_USERNAME;
}

function resolveTikTokSessionId(): string | undefined {
  dotenv.config({ path: path.resolve(process.cwd(), 'server', '.env'), override: true });
  dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });
  const sessionId = process.env.TIKTOK_SESSION_ID?.trim();
  return sessionId && sessionId.length > 0 ? sessionId : undefined;
}

function createPushConnection(
  username: string,
  sessionId: string | undefined,
  options: { processInitialData: boolean; fetchRoomInfoOnConnect: boolean }
): WebcastPushConnection {
  return new WebcastPushConnection(username, {
    processInitialData: options.processInitialData,
    fetchRoomInfoOnConnect: options.fetchRoomInfoOnConnect,
    enableExtendedGiftInfo: false,
    wsClientOptions: {
      perMessageDeflate: false,
    },
    ...(sessionId
      ? {
          session: {
            cookie: {
              type: 'cookie' as const,
              value: {
                sessionId,
                ttTargetIdc: TIKTOK_RECONNECT.SESSION_IDC,
              },
            },
          },
        }
      : {}),
  });
}

interface ResolvedRoomSnapshot {
  roomId?: string;
  rawStatus?: number;
  isLive: boolean;
  title?: string;
  streamerNickname?: string;
  viewerCount?: number;
}

async function resolveRoomSnapshot(
  connection: WebcastPushConnection,
  explicitRoomId?: string
): Promise<ResolvedRoomSnapshot> {
  let rawData: Record<string, unknown> | undefined;
  let fetchError: unknown = null;
  try {
    const info = (await connection.fetchRoomInfo(explicitRoomId)) as Record<string, unknown> | undefined;
    rawData = info?.data && typeof info.data === 'object' ? (info.data as Record<string, unknown>) : info;
  } catch (err: unknown) {
    fetchError = err;
  }

  const rawStatus = typeof rawData?.status === 'number' ? rawData.status : undefined;
  let isLive = false;
  if (rawStatus === TIKTOK_RECONNECT.ROOM_STATUS_LIVE) {
    isLive = true;
  } else if (rawStatus === TIKTOK_RECONNECT.ROOM_STATUS_ENDED) {
    isLive = false;
  } else if (!explicitRoomId) {
    isLive = await connection.fetchIsLive().catch(() => false);
    if (!isLive && fetchError && !isOfflineOrNotFoundError(getErrorMessage(fetchError, ''))) {
      throw fetchError;
    }
  } else if (fetchError) {
    throw fetchError;
  }

  const rawId = rawData?.id_str;
  let resolvedId =
    typeof rawId === 'string' && rawId.length > 0
      ? rawId
      : typeof rawData?.id === 'number' || typeof rawData?.id === 'string'
        ? String(rawData.id)
        : explicitRoomId;

  if (isLive && !resolvedId) {
    resolvedId = await connection.fetchRoomId().catch(() => undefined);
  }

  const owner =
    rawData?.owner && typeof rawData.owner === 'object' ? (rawData.owner as Record<string, unknown>) : null;

  return {
    roomId: isLive || explicitRoomId ? resolvedId : undefined,
    rawStatus,
    isLive,
    title: typeof rawData?.title === 'string' ? rawData.title : undefined,
    streamerNickname: typeof owner?.nickname === 'string' ? owner.nickname : undefined,
    viewerCount: typeof rawData?.user_count === 'number' ? rawData.user_count : undefined,
  };
}

export interface TikTokConnectionService {
  getStats: () => PipelineStatsSummary;
  resetStats: () => PipelineStatsSummary;
  getPipeline: () => TikTokLivePipeline;
  setNormalizedEventListener: (listener: ((event: NormalizedLiveEvent) => void) | null) => void;
  updateScoreHint: (leftScore: number, rightScore: number) => void;
  runSimulation: (rawPayload: unknown) => SimulationResult | null;
  connectToRoom: (rawUsername: string) => { cleanUsername: string };
  checkConnection: (rawUsername?: string) => Promise<TikTokCheckResult>;
  disconnectFromRoom: () => void;
  disconnectOnShutdown: () => void;
}

export interface TikTokConnectionDeps {
  moderation: ModerationService;
  opsAlerts: OpsAlertService;
}

function resolveMemberFollowerInfo(data: unknown): {
  followRole: number;
  isFollower: boolean;
} {
  if (!data || typeof data !== 'object') {
    return { followRole: 0, isFollower: false };
  }
  const obj = data as {
    followRole?: unknown;
    followInfo?: { followStatus?: unknown };
    isSubscriber?: unknown;
    teamMemberLevel?: unknown;
  };
  const rawRole = obj.followRole ?? obj.followInfo?.followStatus;
  const parsedRole = rawRole !== undefined && rawRole !== null ? Number(rawRole) : 0;
  const followRole = Number.isFinite(parsedRole) ? parsedRole : 0;
  const teamLevel = Number(obj.teamMemberLevel ?? 0);
  const isFollower =
    followRole >= 1 ||
    Boolean(obj.isSubscriber) ||
    (Number.isFinite(teamLevel) && teamLevel > 0);
  return { followRole, isFollower };
}

function firstHttpUrl(candidate: unknown): string | undefined {
  if (typeof candidate === 'string' && candidate.startsWith('http')) {
    return candidate;
  }
  if (Array.isArray(candidate)) {
    return candidate.find((item): item is string => typeof item === 'string' && item.startsWith('http'));
  }
  if (candidate && typeof candidate === 'object') {
    const obj = candidate as { urlList?: unknown; url_list?: unknown };
    return firstHttpUrl(obj.urlList) ?? firstHttpUrl(obj.url_list);
  }
  return undefined;
}

/**
 * Viewer avatar from a raw or simplified TikTok event.
 */
const extractAvatarUrlFromTikTokEvent = (data: unknown): string | undefined => {
  if (!data || typeof data !== 'object') return undefined;
  const raw = data as {
    profilePictureUrl?: unknown;
    userDetails?: { profilePictureUrls?: unknown };
    avatarLarge?: unknown;
    avatarMedium?: unknown;
    avatarThumb?: unknown;
    avatar_large?: unknown;
    avatar_medium?: unknown;
    avatar_thumb?: unknown;
    user?: unknown;
  };
  const candidates = [
    raw.profilePictureUrl,
    raw.userDetails?.profilePictureUrls,
    raw.avatarLarge,
    raw.avatarMedium,
    raw.avatarThumb,
    raw.avatar_large,
    raw.avatar_medium,
    raw.avatar_thumb,
    raw.user ? extractAvatarUrlFromTikTokEvent(raw.user) : undefined,
  ];
  for (const candidate of candidates) {
    const url = firstHttpUrl(candidate);
    if (url) return url;
  }
  return undefined;
};

const extractFansLevelFromTikTokEvent = (data: unknown): number => {
  if (!data || typeof data !== 'object') return 0;
  const raw = data as Record<string, unknown>;
  const fansClub = raw.fansClub as Record<string, unknown> | undefined;
  if (fansClub && typeof fansClub.fansLevel === 'number' && fansClub.fansLevel > 0) {
    return fansClub.fansLevel;
  }
  if (typeof raw.fansLevel === 'number' && raw.fansLevel > 0) {
    return raw.fansLevel;
  }
  if (typeof raw.badgeLevel === 'number' && raw.badgeLevel > 0) {
    return raw.badgeLevel;
  }
  if (Array.isArray(raw.userBadges)) {
    for (const badge of raw.userBadges) {
      if (badge && typeof badge === 'object' && typeof (badge as Record<string, unknown>).level === 'number') {
        const lvl = (badge as Record<string, unknown>).level as number;
        if (lvl > 0) return lvl;
      }
    }
  }
  return 0;
};

/**
 * Creates the TikTok Live connection, event pipeline, and simulation service.
 */
export function createTikTokConnectionService(
  ctx: ServerContext,
  duelService: DuelService,
  deps: TikTokConnectionDeps
): TikTokConnectionService {
  const eventDeduper = new EventDeduper();
  let normalizedEventListener: ((event: NormalizedLiveEvent) => void) | null = null;
  const emitNormalized = (event: NormalizedLiveEvent): void => {
    normalizedEventListener?.(event);
  };
  // Real TikTok events only (simulations from the admin portal are not logged)
  const sessionLogger = new SessionLogger(DEFAULT_SESSION_LOG_DIRECTORY);
  const downtimeTracker = createConnectionDowntimeTracker({
    opsAlerts: deps.opsAlerts,
    getUsername: () => ctx.state.tiktokUsername,
  });

  const parseCommentWithAliases = (comment: string) => {
    const parsed = parseCommentCommand(comment, ctx.state.teamConfig.activeTeams);
    if (parsed.champion) return parsed;
    const aliasChampion = deps.moderation.findAliasChampion(comment);
    return aliasChampion ? { ...parsed, champion: aliasChampion } : parsed;
  };

  const tiktokPipeline = new TikTokLivePipeline({
    getActiveTeams: () => ctx.state.teamConfig.activeTeams,
    getParticipationRules: () => ctx.state.participationRuleConfig,
    findGiftRule: (giftId, giftName) => findGiftRule(ctx.state.giftConfig, giftId, giftName),
    parseComment: parseCommentWithAliases,
    getRandomChampionName: () => getRandomChampion().name,
    onDuelContribution: (team, deltaPercent, event) =>
      duelService.applyDuelContribution(team, deltaPercent, event),
    emit: (eventName, payload) => {
      ctx.io.emit(eventName, payload);
    },
    textModerator: deps.moderation.createViewerTextModerator(() => ctx.state.casterConfig),
    summonLimiter: new ChatRateLimiter(() => ctx.state.chatLimitConfig),
    getDuplicateEventCount: () => eventDeduper.getDuplicateCount(),
  });

  /** True when the connector delivered this exact event already (retry / reconnect replay). */
  const isDuplicateEvent = (eventType: TikTokDedupeEventType, identity: TikTokEventIdentity): boolean =>
    eventDeduper.isDuplicate(buildTikTokEventKey(eventType, identity), Date.now());

  const getStats = (): PipelineStatsSummary => tiktokPipeline.getStats();

  const resetStats = (): PipelineStatsSummary => {
    eventDeduper.reset();
    tiktokPipeline.resetSessionTrackers();
    const stats = tiktokPipeline.getStats();
    ctx.io.emit('tiktok:pipeline-stats', stats);
    return stats;
  };

  const updateScoreHint = (leftScore: number, rightScore: number): void => {
    tiktokPipeline.updateTeamScoreBalance(leftScore, rightScore);
  };

  const runSimulation = (rawPayload: unknown): SimulationResult | null => {
    if (!rawPayload || typeof rawPayload !== 'object') return null;
    const src = rawPayload as Record<string, unknown>;
    const action = typeof src.action === 'string' ? (src.action as TikTokSimulationType) : null;
    if (!action || !VALID_SIM_ACTIONS.includes(action)) return null;

    const uniqueId = typeof src.uniqueId === 'string' ? src.uniqueId : undefined;
    const nickname =
      typeof src.nickname === 'string' && src.nickname.trim() ? src.nickname.trim() : 'Fan_Test';
    const explicitTeam =
      src.explicitTeam === 'BLG' || src.explicitTeam === 'GENG' ? src.explicitTeam : undefined;

    let outcome: SimulationResult;

    switch (action) {
      case 'chat': {
        const comment = typeof src.comment === 'string' ? src.comment : '';
        const userAvatarUrl =
          typeof src.userAvatarUrl === 'string' ? src.userAvatarUrl : undefined;
        const res = tiktokPipeline.handleChat({ uniqueId, nickname, userAvatarUrl, comment });
        outcome = {
          accepted: !res.blockedReason,
          action,
          team: res.team,
          source: res.source,
          championName: res.championName,
          reason: res.blockedReason,
          stats: tiktokPipeline.getStats(),
        };
        break;
      }
      case 'gift': {
        const giftId =
          typeof src.giftId === 'string' || typeof src.giftId === 'number' ? src.giftId : undefined;
        const res = tiktokPipeline.handleGift({
          uniqueId,
          nickname,
          giftId,
          giftName: typeof src.giftName === 'string' ? src.giftName : 'Hoa Hồng',
          diamondCount: typeof src.diamondCount === 'number' ? src.diamondCount : 1,
          giftType:
            typeof src.giftType === 'number'
              ? src.giftType
              : TIKTOK_PIPELINE_CONSTANTS.STREAK_GIFT_TYPE,
          repeatCount: typeof src.repeatCount === 'number' ? src.repeatCount : 1,
          repeatEnd: typeof src.repeatEnd === 'boolean' ? src.repeatEnd : false,
          explicitTeam,
        });
        outcome = {
          accepted: res.accepted,
          action,
          team: res.team,
          source: res.source,
          deltaCoins: res.deltaCoins,
          streakCount: res.streakCount,
          reason: res.reason,
          stats: tiktokPipeline.getStats(),
        };
        break;
      }
      case 'like': {
        const res = tiktokPipeline.handleLike({
          uniqueId,
          nickname,
          likeCount: typeof src.likeCount === 'number' ? src.likeCount : 5,
          explicitTeam,
        });
        outcome = {
          accepted: true,
          action,
          team: res.team,
          source: res.source,
          stats: tiktokPipeline.getStats(),
        };
        break;
      }
      case 'follow': {
        const res = tiktokPipeline.handleFollow({ uniqueId, nickname, explicitTeam });
        outcome = {
          accepted: res.accepted,
          action,
          team: res.team,
          source: res.source,
          championName: res.championName,
          reason: res.reason,
          stats: tiktokPipeline.getStats(),
        };
        break;
      }
      case 'share': {
        const res = tiktokPipeline.handleShare({ uniqueId, nickname, explicitTeam });
        outcome = {
          accepted: res.accepted,
          action,
          team: res.team,
          source: res.source,
          reason: res.reason,
          stats: tiktokPipeline.getStats(),
        };
        break;
      }
    }

    ctx.io.emit('tiktok:pipeline-stats', outcome.stats);
    return outcome;
  };

  const attachRoomListeners = (connection: WebcastPushConnection): void => {
    connection.on('chat', (data) => {
      try {
        if (isDuplicateEvent(TIKTOK_DEDUPE_EVENT_TYPE.CHAT, data)) return;
        const uniqueId = String(data.uniqueId || data.userId || 'anonymous');
        const nickname = String(data.nickname || uniqueId);
        const comment = String(data.comment || data.content || '').trim();
        // TikTok's own delivery delay (comment sent → reached this server); our pipeline adds ~ms.
        const sentAtMs = Number(data.createTime);
        const lagLabel = sentAtMs > 0 ? ` (TikTok→server ${Date.now() - sentAtMs}ms)` : '';
        console.log(`[TikTok Live] 💬 Chat from @${uniqueId}: "${comment}"${lagLabel}`);
        // A viewer who followed before this live is only known as a follower from the chat event itself
        const { followRole, isFollower } = resolveMemberFollowerInfo(data);
        tiktokPipeline.handleChat({
          uniqueId,
          nickname,
          userAvatarUrl: extractAvatarUrlFromTikTokEvent(data),
          comment,
          fansLevel: extractFansLevelFromTikTokEvent(data),
          followRole,
          isFollower,
        });
        emitNormalized({
          type: 'CHAT',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          eventId: typeof data.msgId === 'string' ? data.msgId : undefined,
          user: {
            id: uniqueId,
            username: uniqueId,
            nickname,
            avatarUrl: extractAvatarUrlFromTikTokEvent(data),
            fansLevel: extractFansLevelFromTikTokEvent(data),
            followRole,
            isFollower,
          },
          text: comment,
        });
        ctx.io.emit('tiktok:pipeline-stats', tiktokPipeline.getStats());
      } catch (err: unknown) {
        console.error('[TikTok Live] Error processing chat event:', getErrorMessage(err, 'unknown'));
      }
    });

    connection.on('gift', (data) => {
      try {
        if (isDuplicateEvent(TIKTOK_DEDUPE_EVENT_TYPE.GIFT, data)) return;
        const uniqueId = String(data.uniqueId || data.userId || 'anonymous');
        const nickname = String(data.nickname || uniqueId);
        const giftId = data.giftId || (data.gift as Record<string, unknown> | undefined)?.gift_id || '';
        const giftName = data.giftName || (data.extendedGiftInfo as Record<string, unknown> | undefined)?.name || 'Gift';
        const isRose =
          String(giftId) === '5655' ||
          /rose|hoa\s*h[ồo]ng/i.test(giftName);
        const resolvedDiamondCount =
          typeof data.diamondCount === 'number' && data.diamondCount > 0
            ? data.diamondCount
            : typeof (data.extendedGiftInfo as Record<string, unknown> | undefined)?.diamond_count === 'number'
              ? ((data.extendedGiftInfo as Record<string, unknown>).diamond_count as number)
              : isRose
                ? 1
                : 1;
        console.log(
          `[TikTok Live] 🎁 Gift from @${uniqueId}: ${giftName} x${data.repeatCount || 1} (${resolvedDiamondCount} coins, giftType=${String(data.giftType)}, repeatEnd=${String(data.repeatEnd)})`
        );
        sessionLogger.logGift({
          uniqueId,
          nickname,
          giftName: String(giftName),
          diamondCount: resolvedDiamondCount,
          repeatCount: typeof data.repeatCount === 'number' ? data.repeatCount : undefined,
          giftType: typeof data.giftType === 'number' ? data.giftType : undefined,
          repeatEnd: data.repeatEnd === true,
        });
        tiktokPipeline.handleGift({
          uniqueId,
          nickname,
          userAvatarUrl: extractAvatarUrlFromTikTokEvent(data),
          giftId,
          giftName,
          diamondCount: resolvedDiamondCount,
          giftType: data.giftType,
          repeatCount: data.repeatCount,
          repeatEnd: data.repeatEnd,
          fansLevel: extractFansLevelFromTikTokEvent(data),
        });
        emitNormalized({
          type: 'GIFT',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          eventId: typeof data.msgId === 'string' ? data.msgId : undefined,
          user: {
            id: uniqueId,
            username: uniqueId,
            nickname,
            avatarUrl: extractAvatarUrlFromTikTokEvent(data),
            fansLevel: extractFansLevelFromTikTokEvent(data),
          },
          giftId,
          giftName: String(giftName),
          coinValue: resolvedDiamondCount,
          giftType: typeof data.giftType === 'number' ? data.giftType : undefined,
          repeatCount: typeof data.repeatCount === 'number' ? data.repeatCount : 1,
          isStreakEnd: Boolean(data.repeatEnd),
        });
        ctx.io.emit('tiktok:pipeline-stats', tiktokPipeline.getStats());
      } catch (err: unknown) {
        console.error('[TikTok Live] Error processing gift event:', getErrorMessage(err, 'unknown'));
      }
    });

    connection.on('like', (data) => {
      try {
        if (isDuplicateEvent(TIKTOK_DEDUPE_EVENT_TYPE.LIKE, data)) return;
        const uniqueId = String(data.uniqueId || data.userId || 'anonymous');
        const nickname = String(data.nickname || uniqueId);
        const rawCount = typeof data.likeCount === 'number' ? data.likeCount : typeof data.count === 'number' ? data.count : 1;
        tiktokPipeline.handleLike({
          uniqueId,
          nickname,
          userAvatarUrl: extractAvatarUrlFromTikTokEvent(data),
          likeCount: rawCount,
        });
        emitNormalized({
          type: 'LIKE',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          eventId: typeof data.msgId === 'string' ? data.msgId : undefined,
          user: {
            id: uniqueId,
            username: uniqueId,
            nickname,
            avatarUrl: extractAvatarUrlFromTikTokEvent(data),
          },
          count: rawCount,
        });
      } catch (err: unknown) {
        console.error('[TikTok Live] Error processing like event:', getErrorMessage(err, 'unknown'));
      }
    });

    connection.on('follow', (data) => {
      try {
        if (isDuplicateEvent(TIKTOK_DEDUPE_EVENT_TYPE.FOLLOW, data)) return;
        const followerId = String(data.uniqueId || data.userId || SESSION_LOG_CONSTANTS.FALLBACK_USER_ID);
        sessionLogger.logFollow({ uniqueId: followerId, nickname: String(data.nickname || followerId) });
        tiktokPipeline.handleFollow({
          uniqueId: data.uniqueId,
          nickname: data.nickname,
        });
        emitNormalized({
          type: 'FOLLOW',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          eventId: typeof data.msgId === 'string' ? data.msgId : undefined,
          user: {
            id: followerId,
            username: String(data.uniqueId || followerId),
            nickname: String(data.nickname || followerId),
          },
        });
        ctx.io.emit('tiktok:pipeline-stats', tiktokPipeline.getStats());
      } catch (err: unknown) {
        console.error('[TikTok Live] Error processing follow event:', getErrorMessage(err, 'unknown'));
      }
    });

    connection.on('share', (data) => {
      try {
        if (isDuplicateEvent(TIKTOK_DEDUPE_EVENT_TYPE.SHARE, data)) return;
        tiktokPipeline.handleShare({
          uniqueId: data.uniqueId,
          nickname: data.nickname,
        });
        emitNormalized({
          type: 'SHARE',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          eventId: typeof data.msgId === 'string' ? data.msgId : undefined,
          user: {
            id: String(data.uniqueId || 'anonymous'),
            username: String(data.uniqueId || 'anonymous'),
            nickname: String(data.nickname || data.uniqueId || 'Sharer'),
          },
        });
        ctx.io.emit('tiktok:pipeline-stats', tiktokPipeline.getStats());
      } catch (err: unknown) {
        console.error('[TikTok Live] Error processing share event:', getErrorMessage(err, 'unknown'));
      }
    });

    connection.on('member', (data) => {
      try {
        const uniqueId = String(data?.uniqueId || data?.userId || '').trim().toLowerCase();
        const userName = String(data?.nickname || uniqueId || 'Khách');
        const { followRole, isFollower } = resolveMemberFollowerInfo(data);
        ctx.io.emit('game:join', {
          uniqueId: uniqueId || undefined,
          userName,
          followRole,
          isFollower,
        });
        emitNormalized({
          type: 'JOIN',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          user: {
            id: uniqueId || 'anonymous',
            username: uniqueId || 'anonymous',
            nickname: userName,
            followRole,
            isFollower,
          },
        });
      } catch {
        // Non-critical viewer join event
      }
    });

    connection.on('superFanJoin', (data) => {
      try {
        const raw = data as {
          uniqueId?: unknown;
          userId?: unknown;
          nickname?: unknown;
          user?: { uniqueId?: unknown; userId?: unknown; nickname?: unknown };
        } | null;
        const uniqueId = String(
          raw?.uniqueId || raw?.user?.uniqueId || raw?.userId || raw?.user?.userId || ''
        )
          .trim()
          .toLowerCase();
        const userName = String(raw?.nickname || raw?.user?.nickname || uniqueId || 'Khách');
        ctx.io.emit('game:join', {
          uniqueId: uniqueId || undefined,
          userName,
          followRole: 1,
          isFollower: true,
        });
        emitNormalized({
          type: 'JOIN',
          platform: LIVE_PLATFORM.TIKTOK,
          connectorId: LIVE_PLATFORM.TIKTOK,
          timestamp: Date.now(),
          user: {
            id: uniqueId || 'anonymous',
            username: uniqueId || 'anonymous',
            nickname: userName,
            followRole: 1,
            isFollower: true,
          },
        });
      } catch {
        // Non-critical super-fan join event
      }
    });

    connection.on('roomUser', (data) => {
      try {
        const viewerCount = Number(data?.viewerCount);
        const rawRanks = Array.isArray((data as { ranksList?: unknown[] } | undefined)?.ranksList)
          ? (data as { ranksList: Array<{ user?: { uniqueId?: string; id?: string | number } }> }).ranksList
          : [];
        const topViewerIds = rawRanks
          .map((entry) => String(entry?.user?.uniqueId || entry?.user?.id || '').trim().toLowerCase())
          .filter(Boolean);

        if ((Number.isFinite(viewerCount) && viewerCount > 0) || topViewerIds.length > 0) {
          ctx.io.emit('game:join', {
            viewerCount: Number.isFinite(viewerCount) && viewerCount > 0 ? viewerCount : undefined,
            topViewerIds: topViewerIds.length > 0 ? topViewerIds : undefined,
          });
          emitNormalized({
            type: 'ROOM_STATS',
            platform: LIVE_PLATFORM.TIKTOK,
            connectorId: LIVE_PLATFORM.TIKTOK,
            timestamp: Date.now(),
            viewerCount: Number.isFinite(viewerCount) && viewerCount > 0 ? viewerCount : undefined,
            topViewerIds: topViewerIds.length > 0 ? topViewerIds : undefined,
          });
        }
      } catch {
        // Non-critical room user count event
      }
    });
  };

  const reconnectState: { timer: NodeJS.Timeout | null; isConnectionWanted: boolean } = {
    timer: null,
    isConnectionWanted: false,
  };

  const emitStatus = (extra: Record<string, unknown> = {}): void => {
    ctx.io.emit('tiktok:status', {
      status: ctx.state.connectionStatus,
      username: ctx.state.tiktokUsername,
      roomId: ctx.state.tiktokRoomId || lastResolvedRoomId || undefined,
      attempt: ctx.state.reconnectAttempt,
      nextRetryAt: ctx.state.nextRetryAt,
      error: ctx.state.lastErrorMessage || undefined,
      ...extra,
    });
  };

  const cancelPendingReconnect = (): void => {
    if (reconnectState.timer) {
      clearTimeout(reconnectState.timer);
      reconnectState.timer = null;
    }
    ctx.state.reconnectAttempt = 0;
    ctx.state.nextRetryAt = null;
  };

  const releaseConnection = (): void => {
    const connection = ctx.state.tiktokConnection;
    if (!connection) return;
    ctx.state.tiktokConnection = null;
    connection.removeAllListeners();
    try {
      connection.disconnect();
    } catch (err: unknown) {
      console.warn('[TikTok Live] Error while releasing connection:', getErrorMessage(err, 'unknown'));
    }
  };

  const computeReconnectDelayMs = (attempt: number): number => {
    const exponent = Math.max(0, attempt - 1);
    const baseDelay = Math.min(
      TIKTOK_RECONNECT.BASE_DELAY_MS * TIKTOK_RECONNECT.BACKOFF_FACTOR ** exponent,
      TIKTOK_RECONNECT.MAX_DELAY_MS
    );
    const jitterFactor = 1 + (Math.random() * 2 - 1) * TIKTOK_RECONNECT.JITTER_RATIO;
    return Math.round(baseDelay * jitterFactor);
  };

  let lastResolvedRoomId: string | undefined = undefined;
  let explicitDirectRoomId: string | undefined = undefined;
  let connectedAtMs = 0;

  const clearTrackedRoomId = (): void => {
    lastResolvedRoomId = undefined;
    ctx.state.tiktokRoomId = undefined;
  };

  // Forward declaration so openConnection and scheduleReconnect can reference each other.
  let openConnection: (username: string, directRoomId?: string) => Promise<void> = async () => undefined;

  const scheduleReconnect = (
    reason: string,
    options: { clearRoomId?: boolean; delayOverrideMs?: number } = {}
  ): void => {
    if (!reconnectState.isConnectionWanted || reconnectState.timer) return;
    if (options.clearRoomId || !explicitDirectRoomId) {
      clearTrackedRoomId();
    }
    downtimeTracker.markDown(reason);
    releaseConnection();
    ctx.state.reconnectAttempt += 1;
    const delayMs = options.delayOverrideMs ?? computeReconnectDelayMs(ctx.state.reconnectAttempt);
    ctx.state.nextRetryAt = Date.now() + delayMs;
    ctx.state.connectionStatus = 'RECONNECTING';
    ctx.state.lastErrorMessage = reason;
    console.warn(
      `[TikTok Live] ${reason}. Reconnect attempt ${ctx.state.reconnectAttempt} in ${delayMs}ms`
    );
    emitStatus({ error: reason, roomId: explicitDirectRoomId });
    reconnectState.timer = setTimeout(() => {
      reconnectState.timer = null;
      void openConnection(ctx.state.tiktokUsername, explicitDirectRoomId);
    }, delayMs);
  };

  const attachLifecycleListeners = (connection: WebcastPushConnection): void => {
    const isCurrent = (): boolean => ctx.state.tiktokConnection === connection;
    connection.on('disconnected', () => {
      if (!isCurrent() || !reconnectState.isConnectionWanted) return;
      scheduleReconnect('Mất kết nối TikTok LIVE — đang tự kết nối lại...', {
        clearRoomId: !explicitDirectRoomId,
      });
    });
    connection.on('streamEnd', () => {
      if (!isCurrent()) return;
      const isFreshHandshakeStaleEnd =
        !explicitDirectRoomId &&
        (connectedAtMs === 0 || Date.now() - connectedAtMs <= TIKTOK_RECONNECT.STALE_STREAM_END_GRACE_MS);

      clearTrackedRoomId();
      if (isFreshHandshakeStaleEnd && reconnectState.isConnectionWanted) {
        console.warn(
          `[TikTok Live] Stale streamEnd received during connect for @${ctx.state.tiktokUsername}. Re-resolving active room...`
        );
        scheduleReconnect('Phòng live cũ vừa đóng — đang tự dò lại phòng LIVE mới...', {
          clearRoomId: true,
          delayOverrideMs: TIKTOK_RECONNECT.LIVE_POLL_DELAY_MS,
        });
        return;
      }

      void deps.opsAlerts.sendOpsAlert(OPS_ALERT_KIND.STREAM_END, `@${ctx.state.tiktokUsername}`);
      console.log(`[TikTok Live] Stream ended for @${ctx.state.tiktokUsername}. Stopping auto-reconnect.`);
      sessionLogger.endSession(SESSION_END_REASON.STREAM_END);
      reconnectState.isConnectionWanted = false;
      cancelPendingReconnect();
      downtimeTracker.cancel();
      releaseConnection();
      ctx.state.connectionStatus = 'DISCONNECTED';
      ctx.state.lastErrorMessage = 'Phiên LIVE TikTok đã kết thúc';
      emitStatus({ roomId: undefined });
    });
    connection.on('error', (err: unknown) => {
      console.error('[TikTok Live] Connection error event:', getErrorMessage(err, 'unknown'));
    });
  };

  const handleConnectSuccess = (connection: WebcastPushConnection, roomId: string): void => {
    if (ctx.state.tiktokConnection !== connection) return;
    connectedAtMs = Date.now();
    cancelPendingReconnect();
    downtimeTracker.markUp();
    ctx.state.connectionStatus = 'CONNECTED';
    const verifiedRoomId = roomId || lastResolvedRoomId;
    lastResolvedRoomId = verifiedRoomId;
    ctx.state.tiktokRoomId = verifiedRoomId;
    ctx.state.lastErrorMessage = '';
    console.log(`[TikTok Live] Connected to room ID: ${verifiedRoomId}`);
    emitStatus({ roomId: verifiedRoomId });
    // Real gift names / prices / icons for the admin gift config
    void refreshGiftCatalog(ctx);
  };

  const handleConnectFailure = (connection: WebcastPushConnection, err: unknown): void => {
    if (ctx.state.tiktokConnection !== connection || !reconnectState.isConnectionWanted) return;
    const rawMessage = getErrorMessage(err, 'Failed to connect to TikTok Live room');
    const userFriendlyError = formatTikTokErrorMessage(rawMessage, ctx.state.tiktokUsername);
    console.error(`[TikTok Live] Connection error: ${rawMessage}`);

    if (!explicitDirectRoomId) {
      clearTrackedRoomId();
    }

    if (isOfflineOrNotFoundError(rawMessage)) {
      if (ctx.state.reconnectAttempt >= TIKTOK_RECONNECT.MAX_OFFLINE_WAIT_ATTEMPTS) {
        console.warn(
          `[TikTok Live] Channel stayed offline after ${ctx.state.reconnectAttempt} checks. Halting auto-wait.`
        );
        sessionLogger.endSession(SESSION_END_REASON.OFFLINE_TIMEOUT);
        reconnectState.isConnectionWanted = false;
        cancelPendingReconnect();
        releaseConnection();
        ctx.state.connectionStatus = 'DISCONNECTED';
        ctx.state.lastErrorMessage = userFriendlyError;
        emitStatus({ error: userFriendlyError, roomId: undefined });
        return;
      }

      const waitSeconds = Math.round(TIKTOK_RECONNECT.LIVE_POLL_DELAY_MS / 1000);
      scheduleReconnect(
        `Kênh @${ctx.state.tiktokUsername} chưa bật LIVE — đang tự dò mỗi ${waitSeconds}s để vào ngay khi lên sóng...`,
        {
          clearRoomId: !explicitDirectRoomId,
          delayOverrideMs: TIKTOK_RECONNECT.LIVE_POLL_DELAY_MS,
        }
      );
      return;
    }

    scheduleReconnect(userFriendlyError, { clearRoomId: !explicitDirectRoomId });
  };

  openConnection = async (username: string, directRoomId?: string): Promise<void> => {
    releaseConnection();
    connectedAtMs = 0;
    const effectiveUsername = resolveEffectiveTikTokUsername(username, ctx.state.tiktokUsername);
    const sessionId = resolveTikTokSessionId();
    let targetRoomId = directRoomId;
    const connection = createPushConnection(effectiveUsername, sessionId, {
      processInitialData: true,
      fetchRoomInfoOnConnect: true,
    });
    const isStillActive = (): boolean =>
      ctx.state.tiktokConnection === connection && reconnectState.isConnectionWanted;

    ctx.state.tiktokConnection = connection;
    attachRoomListeners(connection);
    attachLifecycleListeners(connection);

    if (!targetRoomId) {
      clearTrackedRoomId();
      try {
        const snapshot = await resolveRoomSnapshot(connection);
        if (!isStillActive()) return;

        if (!snapshot.isLive || !snapshot.roomId) {
          handleConnectFailure(connection, new Error('LIVE has ended'));
          return;
        }
        targetRoomId = snapshot.roomId;
      } catch (err: unknown) {
        if (!isStillActive()) return;
        handleConnectFailure(connection, err);
        return;
      }
    }

    lastResolvedRoomId = targetRoomId;
    ctx.state.tiktokRoomId = targetRoomId;
    emitStatus({ roomId: targetRoomId });
    // Opened before connect() so the connector's first batch is logged too; a reconnect keeps the open file
    sessionLogger.startSession({ username: effectiveUsername, roomId: targetRoomId });

    connection
      .connect(targetRoomId)
      .then((roomState) => {
        if (!isStillActive()) {
          try {
            void connection.disconnect();
          } catch {
            // Ignore cleanup error for superseded connection
          }
          return;
        }
        handleConnectSuccess(connection, roomState?.roomId || targetRoomId || '');
      })
      .catch((err: unknown) => {
        if (!isStillActive()) return;
        handleConnectFailure(connection, err);
      });
  };

  const connectToRoom = (rawUsername: string): { cleanUsername: string } => {
    const { cleanUsername, directRoomId } = cleanTikTokInput(rawUsername);
    sessionLogger.endSession(SESSION_END_REASON.ROOM_SWITCH);
    cancelPendingReconnect();
    downtimeTracker.cancel();
    reconnectState.isConnectionWanted = true;
    explicitDirectRoomId = directRoomId;
    lastResolvedRoomId = directRoomId;

    if (directRoomId && (!ctx.state.tiktokUsername || TIKTOK_RECONNECT.ROOM_ID_REGEX.test(ctx.state.tiktokUsername))) {
      ctx.state.tiktokUsername = DEFAULT_TIKTOK_USERNAME;
    } else if (!directRoomId && cleanUsername) {
      ctx.state.tiktokUsername = cleanUsername;
    }
    ctx.state.tiktokRoomId = directRoomId;
    ctx.state.connectionStatus = 'CONNECTING';
    ctx.state.lastErrorMessage = '';
    emitStatus({ roomId: directRoomId });

    resetStats();
    void openConnection(ctx.state.tiktokUsername, directRoomId);
    return { cleanUsername: ctx.state.tiktokUsername };
  };

  const disconnectFromRoom = (): void => {
    sessionLogger.endSession(SESSION_END_REASON.MANUAL_DISCONNECT);
    explicitDirectRoomId = undefined;
    clearTrackedRoomId();
    reconnectState.isConnectionWanted = false;
    cancelPendingReconnect();
    downtimeTracker.cancel();
    releaseConnection();
    ctx.state.connectionStatus = 'DISCONNECTED';
    ctx.state.lastErrorMessage = '';
    emitStatus({ roomId: undefined });
  };

  const disconnectOnShutdown = (): void => {
    sessionLogger.endSession(SESSION_END_REASON.SERVER_SHUTDOWN);
    reconnectState.isConnectionWanted = false;
    cancelPendingReconnect();
    downtimeTracker.cancel();
    releaseConnection();
  };

  const checkConnection = async (rawUsername?: string): Promise<TikTokCheckResult> => {
    const targetInput = rawUsername && rawUsername.trim() ? rawUsername.trim() : ctx.state.tiktokUsername;
    const { cleanUsername, directRoomId } = cleanTikTokInput(targetInput);
    const startMs = Date.now();
    const connectorVersion = TIKTOK_RECONNECT.CONNECTOR_VERSION;
    const checkedAt = Date.now();

    if (!cleanUsername) {
      return {
        success: false,
        status: TIKTOK_CHECK_STATUS.ERROR,
        username: '',
        isLive: false,
        latencyMs: 0,
        connectorVersion,
        message: 'Vui lòng nhập Username hoặc Link livestream TikTok để kiểm tra cấu hình.',
        checkedAt,
      };
    }

    const hasActiveConnection = Boolean(
      ctx.state.tiktokConnection && ctx.state.connectionStatus === 'CONNECTED'
    );

    try {
      const sessionId = resolveTikTokSessionId();
      const effectiveProbeUser = resolveEffectiveTikTokUsername(cleanUsername, ctx.state.tiktokUsername);
      const probeConnection = createPushConnection(effectiveProbeUser, sessionId, {
        processInitialData: false,
        fetchRoomInfoOnConnect: false,
      });

      const snapshot = await resolveRoomSnapshot(probeConnection, directRoomId);
      const latencyMs = Date.now() - startMs;
      const rawStatus = snapshot.rawStatus ?? (snapshot.isLive ? TIKTOK_RECONNECT.ROOM_STATUS_LIVE : TIKTOK_RECONNECT.ROOM_STATUS_ENDED);

      if (snapshot.isLive && snapshot.roomId) {
        lastResolvedRoomId = snapshot.roomId;
        ctx.state.tiktokRoomId = snapshot.roomId;
        return {
          success: true,
          status: TIKTOK_CHECK_STATUS.LIVE,
          username: cleanUsername,
          roomId: snapshot.roomId,
          title: snapshot.title,
          streamerNickname: snapshot.streamerNickname,
          viewerCount: snapshot.viewerCount,
          isLive: true,
          latencyMs,
          connectorVersion,
          message: `Kênh @${cleanUsername} đang PHÁT TRỰC TIẾP! Cấu hình tiktok-live-connector sẵn sàng bắt tương tác.`,
          checkedAt,
          details: {
            rawStatus,
            activeSessionStatus: ctx.state.connectionStatus,
            hasActiveConnection,
            activeRoomId: hasActiveConnection ? snapshot.roomId : undefined,
          },
        };
      }

      if (!hasActiveConnection) {
        clearTrackedRoomId();
      }

      return {
        success: true,
        status: TIKTOK_CHECK_STATUS.OFFLINE,
        username: cleanUsername,
        roomId: undefined,
        title: snapshot.title,
        streamerNickname: snapshot.streamerNickname,
        viewerCount: 0,
        isLive: false,
        latencyMs,
        connectorVersion,
        message: `Kênh @${cleanUsername} tồn tại nhưng đang NGOẠI TUYẾN (Chưa phát Live). Hãy bật Live trên TikTok hoặc bấm [Kết nối LIVE] để tự chờ lên sóng.`,
        checkedAt,
        details: {
          rawStatus,
          activeSessionStatus: ctx.state.connectionStatus,
          hasActiveConnection,
        },
      };
    } catch (err: unknown) {
      const latencyMs = Date.now() - startMs;
      const rawMessage = getErrorMessage(err, 'Lỗi không xác định khi kết nối TikTok Live API');
      let status: TikTokCheckStatusCode = TIKTOK_CHECK_STATUS.ERROR;
      let message = rawMessage;

      if (isOfflineOrNotFoundError(rawMessage)) {
        status = TIKTOK_CHECK_STATUS.OFFLINE;
        message = `Kênh @${cleanUsername} hiện đang NGOẠI TUYẾN (Chưa phát Live trên TikTok). Thư viện tiktok-live-connector kết nối tốt. Bấm [Kết nối LIVE] để tự dò khi bạn lên sóng.`;
      } else if (
        rawMessage.includes('blocked') ||
        rawMessage.includes('SlardarWAF') ||
        rawMessage.includes('403')
      ) {
        status = TIKTOK_CHECK_STATUS.BLOCKED;
        message = `TikTok tạm thời chặn IP / WAF (do gửi request dồn dập hoặc cần Captcha). Thử lại sau 2-3 phút hoặc cấu hình TIKTOK_SESSION_ID.`;
      } else if (
        rawMessage.includes('timeout') ||
        rawMessage.includes('ETIMEDOUT') ||
        rawMessage.includes('ECONNRESET')
      ) {
        status = TIKTOK_CHECK_STATUS.ERROR;
        message = `Quá thời gian kết nối (Timeout) đến máy chủ TikTok. Kiểm tra kết nối mạng của máy chủ.`;
      } else {
        message = formatTikTokErrorMessage(rawMessage, cleanUsername);
      }

      return {
        success: status === TIKTOK_CHECK_STATUS.OFFLINE,
        status,
        username: cleanUsername,
        isLive: false,
        latencyMs,
        connectorVersion,
        message,
        checkedAt,
        details: {
          activeSessionStatus: ctx.state.connectionStatus,
          hasActiveConnection,
        },
      };
    }
  };

  return {
    getStats,
    resetStats,
    getPipeline: () => tiktokPipeline,
    setNormalizedEventListener: (listener) => {
      normalizedEventListener = listener;
    },
    updateScoreHint,
    runSimulation,
    connectToRoom,
    checkConnection,
    disconnectFromRoom,
    disconnectOnShutdown,
  };
}
