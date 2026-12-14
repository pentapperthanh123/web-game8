import { CONNECTOR_DEFAULTS } from '../connectorConfig.js';
import { LIVE_PLATFORM, type NormalizedLiveEvent, type NormalizedUser } from '../types.js';

const YOUTUBE_WATCH_BASE = 'https://www.youtube.com';
const YOUTUBE_INNERTUBE_ENDPOINT = 'https://www.youtube.com/youtubei/v1/live_chat/get_live_chat';
const YOUTUBE_DEFAULT_CLIENT_VERSION = '2.20241120.01.00';
const YOUTUBE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MEMBERSHIP_GIFT_COINS = 500;

export interface ParsedYouTubeTarget {
  videoId?: string;
  channelId?: string;
  handle?: string;
  watchUrl: string;
}

export interface InnertubeLiveContext {
  apiKey: string;
  clientVersion: string;
  visitorData?: string;
  continuation: string;
  videoId?: string;
  title?: string;
  channelTitle?: string;
  isLive: boolean;
}

export interface InnertubeChatBatch {
  actions: Record<string, unknown>[];
  nextContinuation?: string;
  timeoutMs: number;
  isEnded: boolean;
}

const SYMBOL_TO_CURRENCY: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:CA\$|CAD)/i, 'CAD'],
  [/^(?:A\$|AUD)/i, 'AUD'],
  [/^(?:NT\$|TWD)/i, 'TWD'],
  [/^(?:S\$|SGD)/i, 'SGD'],
  [/^(?:HK\$|HKD)/i, 'HKD'],
  [/^(?:RM|MYR)/i, 'MYR'],
  [/^(?:Rp|IDR)/i, 'IDR'],
  [/^(?:PHP|₱)/i, 'PHP'],
  [/^(?:THB|฿)/i, 'THB'],
  [/^(?:₫|VND)/i, 'VND'],
  [/^(?:€|EUR)/i, 'EUR'],
  [/^(?:£|GBP)/i, 'GBP'],
  [/^(?:¥|JPY)/i, 'JPY'],
  [/^(?:₩|KRW)/i, 'KRW'],
  [/^(?:\$|US\$|USD)/i, 'USD'],
];

/**
 * Parses YouTube video IDs, live URLs, channel IDs, and @handles into a resolvable watch URL.
 */
export function parseYouTubeTarget(rawInput: string): ParsedYouTubeTarget {
  const trimmed = rawInput.trim();

  const vParam = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (vParam) {
    return { videoId: vParam[1], watchUrl: `${YOUTUBE_WATCH_BASE}/watch?v=${vParam[1]}` };
  }

  const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) {
    return { videoId: shortMatch[1], watchUrl: `${YOUTUBE_WATCH_BASE}/watch?v=${shortMatch[1]}` };
  }

  const liveMatch = trimmed.match(/youtube\.com\/(?:live|shorts)\/([a-zA-Z0-9_-]{11})/);
  if (liveMatch) {
    return { videoId: liveMatch[1], watchUrl: `${YOUTUBE_WATCH_BASE}/watch?v=${liveMatch[1]}` };
  }

  const handleMatch = trimmed.match(/youtube\.com\/(@[a-zA-Z0-9_.-]+)/i);
  if (handleMatch) {
    const handle = handleMatch[1];
    return { handle, watchUrl: `${YOUTUBE_WATCH_BASE}/${handle}/live` };
  }

  if (trimmed.startsWith('@')) {
    const handle = trimmed.split(/[/?#]/)[0];
    return { handle, watchUrl: `${YOUTUBE_WATCH_BASE}/${handle}/live` };
  }

  const channelMatch = trimmed.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,})/);
  if (channelMatch) {
    return {
      channelId: channelMatch[1],
      watchUrl: `${YOUTUBE_WATCH_BASE}/channel/${channelMatch[1]}/live`,
    };
  }

  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return { channelId: trimmed, watchUrl: `${YOUTUBE_WATCH_BASE}/channel/${trimmed}/live` };
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed, watchUrl: `${YOUTUBE_WATCH_BASE}/watch?v=${trimmed}` };
  }

  const normalizedHandle = `@${trimmed.replace(/^\/+/, '')}`;
  return { handle: normalizedHandle, watchUrl: `${YOUTUBE_WATCH_BASE}/${normalizedHandle}/live` };
}

/**
 * Parses Super Chat / Super Sticker price text (e.g. "$5.00", "50.000 ₫", "NT$150") into amount + currency.
 */
export function parseYouTubeAmount(rawText: string): { amount: number; currency: string } {
  const cleaned = rawText.replace(/\u00a0/g, ' ').trim();
  let currency = 'USD';

  for (const [pattern, code] of SYMBOL_TO_CURRENCY) {
    if (pattern.test(cleaned) || (code === 'VND' && /₫|VND/i.test(cleaned))) {
      currency = code;
      break;
    }
  }

  const numericPart = cleaned.replace(/[^0-9.,]/g, '');
  if (!numericPart) {
    return { amount: 1, currency };
  }

  // VND / IDR commonly use dots as thousands separators without decimals ("50.000")
  const hasCommaAndDot = numericPart.includes(',') && numericPart.includes('.');
  let normalized = numericPart;
  if (hasCommaAndDot) {
    const lastDot = numericPart.lastIndexOf('.');
    const lastComma = numericPart.lastIndexOf(',');
    normalized = lastComma > lastDot
      ? numericPart.replace(/\./g, '').replace(',', '.')
      : numericPart.replace(/,/g, '');
  } else if (currency === 'VND' || currency === 'IDR' || currency === 'KRW' || currency === 'JPY') {
    normalized = numericPart.replace(/[.,]/g, '');
  } else {
    normalized = numericPart.replace(/,/g, '');
  }

  const parsed = Number(normalized);
  return {
    amount: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
    currency,
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function extractRegexGroup(html: string, pattern: RegExp): string | undefined {
  const match = html.match(pattern);
  return match?.[1];
}

function extractBalancedJson(html: string, marker: string): Record<string, unknown> | undefined {
  const idx = html.indexOf(marker);
  if (idx === -1) return undefined;

  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return undefined;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1)) as Record<string, unknown>;
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}

function findContinuationRecursive(node: unknown, depth = 0): string | undefined {
  if (depth > 12 || !node || typeof node !== 'object') return undefined;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findContinuationRecursive(item, depth + 1);
      if (found) return found;
    }
    return undefined;
  }

  const obj = node as Record<string, unknown>;
  const reload = asRecord(obj.reloadContinuationData);
  if (typeof reload?.continuation === 'string') return reload.continuation;

  const invalidation = asRecord(obj.invalidationContinuationData);
  if (typeof invalidation?.continuation === 'string') return invalidation.continuation;

  const timed = asRecord(obj.timedContinuationData);
  if (typeof timed?.continuation === 'string') return timed.continuation;

  for (const key of Object.keys(obj)) {
    const found = findContinuationRecursive(obj[key], depth + 1);
    if (found) return found;
  }
  return undefined;
}

function readTextRuns(textObj: unknown): string {
  const obj = asRecord(textObj);
  if (!obj) return '';
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (!Array.isArray(obj.runs)) return '';

  return obj.runs
    .map((part) => {
      const run = asRecord(part);
      if (!run) return '';
      if (typeof run.text === 'string') return run.text;
      const emoji = asRecord(run.emoji);
      if (Array.isArray(emoji?.shortcuts) && typeof emoji.shortcuts[0] === 'string') {
        return emoji.shortcuts[0];
      }
      return '';
    })
    .join('');
}

function buildAuthorFromRenderer(renderer: Record<string, unknown>): NormalizedUser {
  const channelId = typeof renderer.authorExternalChannelId === 'string'
    ? renderer.authorExternalChannelId
    : 'yt_viewer';
  const nickname = readTextRuns(renderer.authorName) || 'YouTube Viewer';
  const photo = asRecord(renderer.authorPhoto);
  const thumbnails = Array.isArray(photo?.thumbnails) ? photo.thumbnails : [];
  const lastThumb = asRecord(thumbnails[thumbnails.length - 1]);
  const avatarUrl = typeof lastThumb?.url === 'string' ? lastThumb.url : undefined;
  const badges = Array.isArray(renderer.authorBadges) ? renderer.authorBadges : [];
  const isMemberOrMod = badges.length > 0;

  return {
    id: channelId,
    username: channelId,
    nickname,
    avatarUrl,
    isFollower: isMemberOrMod,
    followRole: isMemberOrMod ? 1 : 0,
  };
}

/**
 * Fetches YouTube watch page HTML and extracts the Innertube Live Chat session parameters.
 */
export async function fetchInnertubeLiveContext(rawTarget: string): Promise<InnertubeLiveContext> {
  const target = parseYouTubeTarget(rawTarget);
  const response = await fetch(target.watchUrl, {
    headers: {
      'User-Agent': YOUTUBE_USER_AGENT,
      'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
    },
    signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`YouTube returned HTTP ${response.status}`);
  }

  const html = await response.text();
  const apiKey = extractRegexGroup(html, /"INNERTUBE_API_KEY":"([^"]+)"/) ?? '';
  const clientVersion =
    extractRegexGroup(html, /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) ?? YOUTUBE_DEFAULT_CLIENT_VERSION;
  const visitorData = extractRegexGroup(html, /"visitorData":"([^"]+)"/);

  const playerResponse = extractBalancedJson(html, 'var ytInitialPlayerResponse =');
  const videoDetails = asRecord(playerResponse?.videoDetails);
  const videoId =
    (typeof videoDetails?.videoId === 'string' ? videoDetails.videoId : undefined) ?? target.videoId;
  const title = typeof videoDetails?.title === 'string' ? videoDetails.title : undefined;
  const channelTitle = typeof videoDetails?.author === 'string' ? videoDetails.author : undefined;
  const isLive = Boolean(videoDetails?.isLiveContent) && Boolean(videoDetails?.isLive ?? true);

  const initialData = extractBalancedJson(html, 'var ytInitialData =');
  const contents = asRecord(initialData?.contents);
  const twoCol = asRecord(contents?.twoColumnWatchNextResults);
  const liveChatRoot = asRecord(asRecord(twoCol?.conversationBar)?.liveChatRenderer);
  const continuation = findContinuationRecursive(liveChatRoot) ?? '';

  return {
    apiKey,
    clientVersion,
    visitorData,
    continuation,
    videoId,
    title,
    channelTitle,
    isLive: Boolean(continuation) && isLive,
  };
}

/**
 * Polls the next batch of live chat actions from YouTube Innertube without requiring a Data API key.
 */
export async function fetchInnertubeChatBatch(
  ctx: Pick<InnertubeLiveContext, 'apiKey' | 'clientVersion' | 'visitorData'>,
  continuation: string
): Promise<InnertubeChatBatch> {
  const response = await fetch(`${YOUTUBE_INNERTUBE_ENDPOINT}?key=${encodeURIComponent(ctx.apiKey)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': YOUTUBE_USER_AGENT,
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: ctx.clientVersion,
          ...(ctx.visitorData ? { visitorData: ctx.visitorData } : {}),
        },
      },
      continuation,
    }),
    signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`YouTube Innertube returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const contContents = asRecord(data.continuationContents);
  const liveChatCont = asRecord(contContents?.liveChatContinuation);

  if (!liveChatCont) {
    return {
      actions: [],
      timeoutMs: CONNECTOR_DEFAULTS.POLL_INTERVAL_DEFAULT_MS,
      isEnded: true,
    };
  }

  const rawActions = Array.isArray(liveChatCont.actions) ? liveChatCont.actions : [];
  const actions = rawActions.map(asRecord).filter((a): a is Record<string, unknown> => Boolean(a));

  const continuations = Array.isArray(liveChatCont.continuations) ? liveChatCont.continuations : [];
  const firstCont = asRecord(continuations[0]);
  const contData =
    asRecord(firstCont?.invalidationContinuationData) ??
    asRecord(firstCont?.timedContinuationData) ??
    asRecord(firstCont?.reloadContinuationData);

  const nextContinuation = typeof contData?.continuation === 'string' ? contData.continuation : undefined;
  const rawTimeout = Number(contData?.timeoutMs);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= CONNECTOR_DEFAULTS.POLL_INTERVAL_MIN_MS
      ? rawTimeout
      : CONNECTOR_DEFAULTS.POLL_INTERVAL_DEFAULT_MS;

  return {
    actions,
    nextContinuation,
    timeoutMs,
    isEnded: !nextContinuation,
  };
}

/**
 * Converts a single Innertube `liveChatContinuation` action into zero or more normalized live events.
 */
export function mapInnertubeActionToEvents(
  action: Record<string, unknown>,
  connectorId: string
): NormalizedLiveEvent[] {
  const addItem = asRecord(action.addChatItemAction);
  const item = asRecord(addItem?.item);
  if (!item) return [];

  const textRenderer = asRecord(item.liveChatTextMessageRenderer);
  if (textRenderer) {
    const text = readTextRuns(textRenderer.message).trim();
    if (!text) return [];
    return [
      {
        type: 'CHAT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId,
        timestamp: Date.now(),
        eventId: typeof textRenderer.id === 'string' ? textRenderer.id : undefined,
        user: buildAuthorFromRenderer(textRenderer),
        text,
      },
    ];
  }

  const paidRenderer = asRecord(item.liveChatPaidMessageRenderer);
  if (paidRenderer) {
    const user = buildAuthorFromRenderer(paidRenderer);
    const priceText = readTextRuns(paidRenderer.purchaseAmountText) || '$1';
    const { amount, currency } = parseYouTubeAmount(priceText);
    const eventId = typeof paidRenderer.id === 'string' ? paidRenderer.id : undefined;
    const events: NormalizedLiveEvent[] = [
      {
        type: 'GIFT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId,
        timestamp: Date.now(),
        eventId,
        user,
        giftId: `yt_superchat_${currency}`,
        giftName: `Super Chat (${priceText})`,
        rawAmount: amount,
        currency,
        repeatCount: 1,
        isStreakEnd: true,
      },
    ];
    const messageText = readTextRuns(paidRenderer.message).trim();
    if (messageText) {
      events.push({
        type: 'CHAT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId,
        timestamp: Date.now(),
        eventId: eventId ? `${eventId}_chat` : undefined,
        user,
        text: messageText,
      });
    }
    return events;
  }

  const stickerRenderer = asRecord(item.liveChatPaidStickerRenderer);
  if (stickerRenderer) {
    const priceText = readTextRuns(stickerRenderer.purchaseAmountText) || '$1';
    const { amount, currency } = parseYouTubeAmount(priceText);
    const stickerMeta = asRecord(asRecord(stickerRenderer.sticker)?.accessibility);
    const label = typeof asRecord(stickerMeta?.accessibilityData)?.label === 'string'
      ? String(asRecord(stickerMeta?.accessibilityData)?.label)
      : 'Super Sticker';

    return [
      {
        type: 'GIFT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId,
        timestamp: Date.now(),
        eventId: typeof stickerRenderer.id === 'string' ? stickerRenderer.id : undefined,
        user: buildAuthorFromRenderer(stickerRenderer),
        giftId: 'yt_supersticker',
        giftName: `${label} (${priceText})`,
        rawAmount: amount,
        currency,
        repeatCount: 1,
        isStreakEnd: true,
      },
    ];
  }

  const membershipRenderer = asRecord(item.liveChatMembershipItemRenderer);
  if (membershipRenderer) {
    return [
      {
        type: 'FOLLOW',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId,
        timestamp: Date.now(),
        eventId: typeof membershipRenderer.id === 'string' ? membershipRenderer.id : undefined,
        user: buildAuthorFromRenderer(membershipRenderer),
      },
    ];
  }

  const giftSubRenderer = asRecord(item.liveChatSponsorshipsGiftPurchaseAnnouncementRenderer);
  if (giftSubRenderer) {
    const header = asRecord(giftSubRenderer.header);
    const giftHeader = asRecord(header?.liveChatSponsorshipsHeaderRenderer);
    if (!giftHeader) return [];
    const primaryText = readTextRuns(giftHeader.primaryText);
    const countMatch = primaryText.match(/(\d+)/);
    const giftCount = countMatch ? Math.max(1, Number(countMatch[1])) : 1;

    return [
      {
        type: 'GIFT',
        platform: LIVE_PLATFORM.YOUTUBE,
        connectorId,
        timestamp: Date.now(),
        eventId: typeof giftSubRenderer.id === 'string' ? giftSubRenderer.id : undefined,
        user: buildAuthorFromRenderer({
          ...giftHeader,
          authorExternalChannelId: giftSubRenderer.authorExternalChannelId,
        }),
        giftId: 'yt_membership_gift',
        giftName: `Gifted ${giftCount} Memberships`,
        coinValue: giftCount * MEMBERSHIP_GIFT_COINS,
        repeatCount: giftCount,
        isStreakEnd: true,
      },
    ];
  }

  return [];
}
