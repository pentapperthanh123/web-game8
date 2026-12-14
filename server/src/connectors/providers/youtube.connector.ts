import { getErrorMessage } from '../../utils/payloadSanitizers.js';
import { CONNECTOR_DEFAULTS } from '../connectorConfig.js';
import {
  LIVE_PLATFORM,
  type ConnectorCheckResult,
  type ConnectorConnectOptions,
  type ConnectorHooks,
  type ILiveConnector,
  type LiveConnectorMeta,
} from '../types.js';
import {
  fetchInnertubeChatBatch,
  fetchInnertubeLiveContext,
  mapInnertubeActionToEvents,
  parseYouTubeTarget,
  type InnertubeLiveContext,
} from './youtubeInnertube.js';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const MICROS_PER_UNIT = 1_000_000;
const INNERTUBE_RECONNECT_DELAY_MS = 5000;

interface YouTubeVideoSnippet {
  title?: string;
  channelTitle?: string;
}

interface YouTubeLiveStreamingDetails {
  activeLiveChatId?: string;
  concurrentViewers?: string;
}

interface YouTubeChatAuthor {
  channelId?: string;
  displayName?: string;
  profileImageUrl?: string;
  isChatSponsor?: boolean;
}

interface YouTubeChatSnippet {
  type?: string;
  displayMessage?: string;
  superChatDetails?: {
    amountMicros?: string;
    currency?: string;
  };
  superStickerDetails?: {
    amountMicros?: string;
    currency?: string;
    superStickerMetadata?: { altText?: string };
  };
}

interface YouTubeChatItem {
  id?: string;
  snippet?: YouTubeChatSnippet;
  authorDetails?: YouTubeChatAuthor;
}

/**
 * Dual-mode YouTube Live connector:
 * - Zero-config Innertube mode (default when no API key is set): supports `@handle`, `/live`, or `videoId` without quota limits.
 * - Official YouTube Data API v3 mode (when `YOUTUBE_API_KEY` or `config.apiKey` is provided).
 */
export class YouTubeConnector implements ILiveConnector {
  public readonly meta: LiveConnectorMeta;

  private pollTimer: NodeJS.Timeout | null = null;
  private isConnectionWanted = false;
  private activeTarget = '';
  private activeApiKey = '';
  private activeLiveChatId = '';
  private nextPageToken = '';
  private innertubeCtx: InnertubeLiveContext | null = null;
  private innertubeContinuation = '';
  private isInitialInnertubeBatch = true;
  private activeHooks: ConnectorHooks | null = null;

  constructor(customId: string = LIVE_PLATFORM.YOUTUBE) {
    this.meta = {
      id: customId,
      platform: LIVE_PLATFORM.YOUTUBE,
      label: 'YouTube Live',
      capabilities: ['chat', 'gift', 'follow', 'room_stats'],
      configFields: [
        {
          key: 'targetId',
          label: 'YouTube @handle / Live URL / Video ID',
          type: 'text',
          placeholder: 'https://youtube.com/@channel/live',
          required: true,
        },
        {
          key: 'apiKey',
          label: 'YouTube Data API v3 Key (optional)',
          type: 'password',
          placeholder: 'Leave blank for free Innertube mode',
        },
      ],
    };
  }

  public async connect(options: ConnectorConnectOptions, hooks: ConnectorHooks): Promise<void> {
    const target = options.targetId.trim();
    if (!target) {
      throw new Error('YouTube @handle, Live URL, or Video ID is required');
    }

    const apiKey = options.config?.apiKey?.trim() || process.env.YOUTUBE_API_KEY?.trim() || '';

    this.disconnect();
    this.isConnectionWanted = true;
    this.activeTarget = target;
    this.activeApiKey = apiKey;
    this.activeHooks = hooks;

    if (apiKey) {
      await this.connectDataApi(target, apiKey, hooks);
      return;
    }

    await this.connectInnertube(target, hooks);
  }

  public disconnect(): void {
    this.isConnectionWanted = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.activeLiveChatId = '';
    this.nextPageToken = '';
    this.innertubeCtx = null;
    this.innertubeContinuation = '';
    this.isInitialInnertubeBatch = true;
    this.activeHooks?.onStatus({ status: 'DISCONNECTED', targetId: this.activeTarget });
    this.activeHooks = null;
  }

  public async checkStatus(options: ConnectorConnectOptions): Promise<ConnectorCheckResult> {
    const startMs = Date.now();
    const apiKey = options.config?.apiKey?.trim() || process.env.YOUTUBE_API_KEY?.trim() || '';
    const targetId = options.targetId.trim();

    if (!targetId) {
      return {
        success: false,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId: '',
        isLive: false,
        status: 'ERROR',
        latencyMs: 0,
        message: 'YouTube @handle, Live URL, or Video ID is required.',
        checkedAt: Date.now(),
      };
    }

    try {
      if (apiKey) {
        const resolved = await this.resolveLiveBroadcast(targetId, apiKey);
        const isLive = Boolean(resolved.activeLiveChatId);
        return {
          success: true,
          connectorId: this.meta.id,
          platform: this.meta.platform,
          targetId,
          isLive,
          status: isLive ? 'LIVE' : 'OFFLINE',
          title: resolved.title,
          streamerNickname: resolved.channelTitle,
          viewerCount: resolved.viewerCount,
          latencyMs: Date.now() - startMs,
          message: isLive
            ? `YouTube Live "${resolved.title ?? targetId}" is active (Data API v3).`
            : 'No active YouTube live chat found for this target.',
          checkedAt: Date.now(),
        };
      }

      const ctx = await fetchInnertubeLiveContext(targetId);
      return {
        success: true,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId,
        isLive: ctx.isLive,
        status: ctx.isLive ? 'LIVE' : 'OFFLINE',
        title: ctx.title,
        streamerNickname: ctx.channelTitle,
        latencyMs: Date.now() - startMs,
        message: ctx.isLive
          ? `YouTube Live "${ctx.title ?? targetId}" is active (Innertube mode).`
          : 'Channel/video is offline or live chat is disabled.',
        checkedAt: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId,
        isLive: false,
        status: 'ERROR',
        latencyMs: Date.now() - startMs,
        message: getErrorMessage(error, 'Failed to check YouTube Live status'),
        checkedAt: Date.now(),
      };
    }
  }

  private async connectInnertube(target: string, hooks: ConnectorHooks): Promise<void> {
    const ctx = await fetchInnertubeLiveContext(target);
    if (!this.isConnectionWanted) return;

    if (!ctx.apiKey || !ctx.continuation) {
      throw new Error('Could not find active YouTube Live chat on this URL/channel');
    }

    this.innertubeCtx = ctx;
    this.innertubeContinuation = ctx.continuation;
    this.isInitialInnertubeBatch = true;

    hooks.onStatus({
      status: 'CONNECTED',
      targetId: target,
      roomId: ctx.videoId,
      error: '',
      attempt: 0,
      nextRetryAt: null,
    });

    this.scheduleNextInnertubePoll(0);
  }

  private scheduleNextInnertubePoll(delayMs: number): void {
    if (!this.isConnectionWanted) return;
    this.pollTimer = setTimeout(() => {
      void this.pollInnertubeMessages();
    }, delayMs);
  }

  private async pollInnertubeMessages(): Promise<void> {
    if (!this.isConnectionWanted || !this.innertubeCtx || !this.innertubeContinuation) return;

    let nextDelayMs: number = CONNECTOR_DEFAULTS.POLL_INTERVAL_DEFAULT_MS;
    try {
      const batch = await fetchInnertubeChatBatch(this.innertubeCtx, this.innertubeContinuation);
      if (!this.isConnectionWanted) return;

      if (this.isInitialInnertubeBatch) {
        // Skip historical replay messages that arrived before we connected
        this.isInitialInnertubeBatch = false;
      } else {
        for (const action of batch.actions) {
          for (const event of mapInnertubeActionToEvents(action, this.meta.id)) {
            this.activeHooks?.onEvent(event);
          }
        }
      }

      if (batch.nextContinuation) {
        this.innertubeContinuation = batch.nextContinuation;
        nextDelayMs = batch.timeoutMs;
      } else if (batch.isEnded) {
        this.activeHooks?.onStatus({
          status: 'RECONNECTING',
          targetId: this.activeTarget,
          error: 'YouTube chat session refreshed. Reconnecting...',
        });
        await this.refreshInnertubeSession();
        return;
      }
    } catch (error) {
      this.activeHooks?.onStatus({
        status: 'RECONNECTING',
        targetId: this.activeTarget,
        error: getErrorMessage(error, 'YouTube Innertube polling failed'),
      });
      nextDelayMs = INNERTUBE_RECONNECT_DELAY_MS;
    }

    this.scheduleNextInnertubePoll(nextDelayMs);
  }

  private async refreshInnertubeSession(): Promise<void> {
    if (!this.isConnectionWanted) return;
    try {
      const refreshed = await fetchInnertubeLiveContext(this.activeTarget);
      if (!this.isConnectionWanted) return;
      if (refreshed.apiKey && refreshed.continuation) {
        this.innertubeCtx = refreshed;
        this.innertubeContinuation = refreshed.continuation;
        this.isInitialInnertubeBatch = true;
        this.activeHooks?.onStatus({
          status: 'CONNECTED',
          targetId: this.activeTarget,
          roomId: refreshed.videoId,
          error: '',
        });
        this.scheduleNextInnertubePoll(CONNECTOR_DEFAULTS.POLL_INTERVAL_DEFAULT_MS);
        return;
      }
    } catch {
      // Retry on next cycle
    }
    this.scheduleNextInnertubePoll(INNERTUBE_RECONNECT_DELAY_MS);
  }

  private async connectDataApi(target: string, apiKey: string, hooks: ConnectorHooks): Promise<void> {
    const resolved = await this.resolveLiveBroadcast(target, apiKey);
    if (!this.isConnectionWanted) return;

    if (!resolved.activeLiveChatId) {
      throw new Error('YouTube video/channel does not have an active live chat');
    }

    this.activeLiveChatId = resolved.activeLiveChatId;
    hooks.onStatus({
      status: 'CONNECTED',
      targetId: target,
      roomId: resolved.videoId,
      error: '',
      attempt: 0,
      nextRetryAt: null,
    });

    if (typeof resolved.viewerCount === 'number' && resolved.viewerCount > 0) {
      hooks.onEvent({
        type: 'ROOM_STATS',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        viewerCount: resolved.viewerCount,
      });
    }

    this.scheduleNextDataApiPoll(0);
  }

  private async resolveLiveBroadcast(
    target: string,
    apiKey: string
  ): Promise<{
    videoId?: string;
    activeLiveChatId?: string;
    title?: string;
    channelTitle?: string;
    viewerCount?: number;
  }> {
    const parsed = parseYouTubeTarget(target);
    let videoId = parsed.videoId;

    if (!videoId && parsed.channelId) {
      const searchUrl = `${YOUTUBE_API_BASE}/search?part=id&channelId=${encodeURIComponent(parsed.channelId)}&eventType=live&type=video&key=${encodeURIComponent(apiKey)}`;
      const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS) });
      if (!searchRes.ok) {
        throw new Error(`YouTube search API returned HTTP ${searchRes.status}`);
      }
      const searchJson = (await searchRes.json()) as { items?: Array<{ id?: { videoId?: string } }> };
      videoId = searchJson.items?.[0]?.id?.videoId;
    }

    if (!videoId && parsed.handle) {
      const innertube = await fetchInnertubeLiveContext(target);
      videoId = innertube.videoId;
    }

    if (!videoId) return {};

    const videoUrl = `${YOUTUBE_API_BASE}/videos?part=liveStreamingDetails,snippet&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`;
    const videoRes = await fetch(videoUrl, { signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS) });
    if (!videoRes.ok) {
      throw new Error(`YouTube videos API returned HTTP ${videoRes.status}`);
    }
    const videoJson = (await videoRes.json()) as {
      items?: Array<{ snippet?: YouTubeVideoSnippet; liveStreamingDetails?: YouTubeLiveStreamingDetails }>;
    };
    const item = videoJson.items?.[0];
    if (!item) return {};

    const viewers = Number(item.liveStreamingDetails?.concurrentViewers);
    return {
      videoId,
      activeLiveChatId: item.liveStreamingDetails?.activeLiveChatId,
      title: item.snippet?.title,
      channelTitle: item.snippet?.channelTitle,
      viewerCount: Number.isFinite(viewers) ? viewers : undefined,
    };
  }

  private scheduleNextDataApiPoll(delayMs: number): void {
    if (!this.isConnectionWanted) return;
    this.pollTimer = setTimeout(() => {
      void this.pollDataApiMessages();
    }, delayMs);
  }

  private async pollDataApiMessages(): Promise<void> {
    if (!this.isConnectionWanted || !this.activeLiveChatId) return;

    let nextDelayMs: number = CONNECTOR_DEFAULTS.POLL_INTERVAL_DEFAULT_MS;
    try {
      const pageParam = this.nextPageToken ? `&pageToken=${encodeURIComponent(this.nextPageToken)}` : '';
      const url =
        `${YOUTUBE_API_BASE}/liveChat/messages?liveChatId=${encodeURIComponent(this.activeLiveChatId)}` +
        `&part=snippet,authorDetails&maxResults=${CONNECTOR_DEFAULTS.YOUTUBE_MAX_RESULTS}${pageParam}` +
        `&key=${encodeURIComponent(this.activeApiKey)}`;

      const res = await fetch(url, { signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS) });
      if (!res.ok) {
        throw new Error(`YouTube liveChat API returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        nextPageToken?: string;
        pollingIntervalMillis?: number;
        items?: YouTubeChatItem[];
      };

      const isInitialPage = !this.nextPageToken;
      if (data.nextPageToken) {
        this.nextPageToken = data.nextPageToken;
      }
      if (typeof data.pollingIntervalMillis === 'number' && data.pollingIntervalMillis >= CONNECTOR_DEFAULTS.POLL_INTERVAL_MIN_MS) {
        nextDelayMs = data.pollingIntervalMillis;
      }

      if (!isInitialPage) {
        for (const item of data.items ?? []) {
          this.dispatchDataApiItem(item);
        }
      }
    } catch (error) {
      this.activeHooks?.onStatus({
        status: 'RECONNECTING',
        targetId: this.activeTarget,
        error: getErrorMessage(error, 'YouTube polling failed'),
      });
    }

    this.scheduleNextDataApiPoll(nextDelayMs);
  }

  private dispatchDataApiItem(item: YouTubeChatItem): void {
    if (!this.activeHooks || !item.snippet || !item.authorDetails) return;
    const author = item.authorDetails;
    const channelId = author.channelId || 'yt_viewer';
    const displayName = author.displayName || 'YouTube Viewer';
    const user = {
      id: channelId,
      username: channelId,
      nickname: displayName,
      avatarUrl: author.profileImageUrl,
      isFollower: Boolean(author.isChatSponsor),
      followRole: author.isChatSponsor ? 1 : 0,
    };

    const eventType = item.snippet.type;
    if (eventType === 'textMessageEvent' && item.snippet.displayMessage) {
      this.activeHooks.onEvent({
        type: 'CHAT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: item.id,
        user,
        text: item.snippet.displayMessage,
      });
      return;
    }

    if (eventType === 'superChatEvent' && item.snippet.superChatDetails) {
      const sc = item.snippet.superChatDetails;
      const rawAmount = Number(sc.amountMicros || 0) / MICROS_PER_UNIT;
      this.activeHooks.onEvent({
        type: 'GIFT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: item.id,
        user,
        giftId: `yt_superchat_${sc.currency || 'USD'}`,
        giftName: `Super Chat (${sc.currency || 'USD'})`,
        rawAmount,
        currency: sc.currency || 'USD',
        repeatCount: 1,
        isStreakEnd: true,
      });
      if (item.snippet.displayMessage) {
        this.activeHooks.onEvent({
          type: 'CHAT',
          platform: LIVE_PLATFORM.YOUTUBE,
          connectorId: this.meta.id,
          timestamp: Date.now(),
          eventId: item.id ? `${item.id}_chat` : undefined,
          user,
          text: item.snippet.displayMessage,
        });
      }
      return;
    }

    if (eventType === 'superStickerEvent' && item.snippet.superStickerDetails) {
      const sticker = item.snippet.superStickerDetails;
      const rawAmount = Number(sticker.amountMicros || 0) / MICROS_PER_UNIT;
      this.activeHooks.onEvent({
        type: 'GIFT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: item.id,
        user,
        giftId: 'yt_supersticker',
        giftName: sticker.superStickerMetadata?.altText || 'Super Sticker',
        rawAmount,
        currency: sticker.currency || 'USD',
        repeatCount: 1,
        isStreakEnd: true,
      });
      return;
    }

    if (eventType === 'newSponsorEvent' || eventType === 'memberMilestoneChatEvent') {
      this.activeHooks.onEvent({
        type: 'FOLLOW',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: item.id,
        user,
      });
    }
  }
}
