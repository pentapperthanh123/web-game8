import { matchChatGreeting } from '@shared/chatGreeting';
import {
  CHATBOT_PROVIDER_ORDER,
  CHATBOT_PROVIDER_PRESETS,
  CHATBOT_RULES,
  DEFAULT_DRINK_BAR_CONFIG,
  DRINK_BAR_CHATBOT_ENDPOINTS,
  ROOM_JOIN_GREETING_RULES,
} from '@shared/config';
import type {
  ChatbotConfig,
  ChatbotProvider,
  ChatbotProviderSlot,
  ChatbotTriggerMode,
  Language,
} from '@shared/types';
import { validateTtsText } from '@tts-safety/ttsSafetyFilter';

export interface CommentChatbotContext {
  activeDrinkLabel?: string | null;
  waitingOrdersCount?: number;
  todayDoneCount?: number;
}

export interface CommentChatbotParams {
  userKey: string;
  nickname: string;
  comment: string;
  language: Language;
  chatbotConfig: ChatbotConfig;
  barContext?: CommentChatbotContext;
  isTest?: boolean;
}

export interface CommentChatbotResponse {
  ok: boolean;
  reply?: string;
  provider: ChatbotProvider;
  model?: string;
  error?: string;
}

const QUESTION_WORD_PATTERN =
  /(?:\?|\b(?:bao nhieu|may|gi|sao|nao|duoc khong|khong a|o dau|khi nao|tai sao|what|how|where|when|why|which)\b)/i;

const ALPHANUMERIC_CHAR = /[\p{L}\p{N}]/gu;

const lastGlobalReplyAtRef = { value: 0 };
const lastUserReplyAt = new Map<string, number>();
let isRequestInFlight = false;

function isKnownProvider(value: unknown): value is ChatbotProvider {
  return (
    typeof value === 'string' &&
    (CHATBOT_PROVIDER_ORDER as readonly string[]).includes(value)
  );
}

function isKnownTriggerMode(value: unknown): value is ChatbotTriggerMode {
  return (
    value === 'all_non_order' ||
    value === 'questions_only' ||
    value === 'mention_only'
  );
}

function foldVietnamese(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function pruneUserCooldownMap(): void {
  if (lastUserReplyAt.size <= CHATBOT_RULES.MAX_TRACKED_USERS) return;
  const overflow = lastUserReplyAt.size - CHATBOT_RULES.MAX_TRACKED_USERS;
  let removed = 0;
  for (const key of lastUserReplyAt.keys()) {
    lastUserReplyAt.delete(key);
    removed += 1;
    if (removed >= overflow) break;
  }
}

function normalizeProviderSlots(
  rawSlots: readonly ChatbotProviderSlot[] | undefined,
  fallbackProvider: ChatbotProvider,
  fallbackModel: string,
  fallbackBaseUrl?: string
): ChatbotProviderSlot[] {
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
    const preset = CHATBOT_PROVIDER_PRESETS[fallbackProvider];
    return [
      {
        id: `slot_${fallbackProvider}_primary`,
        provider: fallbackProvider,
        enabled: true,
        model: fallbackModel || preset.defaultModel,
        baseUrl: fallbackBaseUrl?.trim() || preset.defaultBaseUrl,
        apiKey: '',
      },
    ];
  }

  return rawSlots
    .filter((slot): slot is ChatbotProviderSlot => isKnownProvider(slot.provider))
    .slice(0, CHATBOT_RULES.MAX_PROVIDER_SLOTS)
    .map((slot, idx) => {
      const preset = CHATBOT_PROVIDER_PRESETS[slot.provider];
      return {
        id: slot.id?.trim() || `slot_${slot.provider}_${idx}`,
        provider: slot.provider,
        enabled: slot.enabled !== false,
        model: slot.model?.trim() || preset.defaultModel,
        baseUrl: slot.baseUrl?.trim() || preset.defaultBaseUrl,
        apiKey: '',
        hasStoredKey: Boolean(slot.hasStoredKey),
      };
    });
}

/** Merge config with defaults and strip raw API keys so client state/snapshots never carry secrets. */
export function resolveChatbotConfig(raw?: ChatbotConfig): ChatbotConfig {
  const base = DEFAULT_DRINK_BAR_CONFIG.chatbot!;
  if (!raw) return base;

  const primaryProvider: ChatbotProvider = isKnownProvider(raw.provider)
    ? raw.provider
    : base.provider;
  const primaryPreset = CHATBOT_PROVIDER_PRESETS[primaryProvider];
  const primaryModel = raw.model?.trim() || primaryPreset.defaultModel;
  const primaryBaseUrl = raw.baseUrl?.trim() || primaryPreset.defaultBaseUrl;
  const providers = normalizeProviderSlots(
    raw.providers,
    primaryProvider,
    primaryModel,
    primaryBaseUrl
  );
  const firstEnabled = providers.find((slot) => slot.enabled) ?? providers[0];

  return {
    ...base,
    ...raw,
    provider: firstEnabled?.provider ?? primaryProvider,
    model: firstEnabled?.model ?? primaryModel,
    baseUrl: firstEnabled?.baseUrl ?? primaryBaseUrl,
    apiKey: '',
    providers,
    triggerMode: isKnownTriggerMode(raw.triggerMode)
      ? raw.triggerMode
      : CHATBOT_RULES.DEFAULT_TRIGGER_MODE,
    mentionKeywords:
      typeof raw.mentionKeywords === 'string'
        ? raw.mentionKeywords
        : CHATBOT_RULES.DEFAULT_MENTION_KEYWORDS,
    ignoreEmojiOnly: raw.ignoreEmojiOnly ?? CHATBOT_RULES.DEFAULT_IGNORE_EMOJI_ONLY,
    globalCooldownSec: Math.max(
      CHATBOT_RULES.MIN_COOLDOWN_SEC,
      Math.min(CHATBOT_RULES.MAX_COOLDOWN_SEC, raw.globalCooldownSec ?? base.globalCooldownSec)
    ),
    perUserCooldownSec: Math.max(
      CHATBOT_RULES.MIN_COOLDOWN_SEC,
      Math.min(CHATBOT_RULES.MAX_COOLDOWN_SEC, raw.perUserCooldownSec ?? base.perUserCooldownSec)
    ),
    maxReplyChars: Math.max(
      CHATBOT_RULES.MIN_REPLY_CHARS,
      Math.min(CHATBOT_RULES.MAX_REPLY_CHARS, raw.maxReplyChars ?? base.maxReplyChars)
    ),
  };
}

/** Check whether comment content matches configured trigger filters (emoji, questions, mentions). */
export function matchesCommentTriggerFilter(
  comment: string,
  config: ChatbotConfig
): boolean {
  const trimmed = comment.trim();
  if (trimmed.length < 2) return false;

  if (config.ignoreEmojiOnly !== false) {
    const alnumCount = trimmed.match(ALPHANUMERIC_CHAR)?.length ?? 0;
    if (alnumCount < 2) {
      return false;
    }
  }

  const mode = config.triggerMode ?? CHATBOT_RULES.DEFAULT_TRIGGER_MODE;
  if (mode === 'all_non_order') {
    return true;
  }

  const folded = foldVietnamese(trimmed);
  if (mode === 'questions_only') {
    return QUESTION_WORD_PATTERN.test(folded);
  }

  const rawKeywords = config.mentionKeywords ?? CHATBOT_RULES.DEFAULT_MENTION_KEYWORDS;
  const keywords = rawKeywords
    .split(',')
    .map((k) => foldVietnamese(k))
    .filter((k) => k.length > 0);
  if (keywords.length === 0) return true;
  return keywords.some((kw) => folded.includes(kw));
}

/** Check whether a live viewer comment is eligible for AI chatbot reply. */
export function canTriggerChatbotForComment(
  userKey: string,
  nickname: string,
  comment: string,
  config: ChatbotConfig,
  now: number
): boolean {
  if (!config.enabled) return false;
  if (isRequestInFlight) return false;
  if (matchChatGreeting(comment)) return false;
  if (!matchesCommentTriggerFilter(comment, config)) return false;

  const cleanName = nickname.trim().toLowerCase();
  if (ROOM_JOIN_GREETING_RULES.IGNORED_NICKNAMES.includes(cleanName)) {
    return false;
  }

  const globalCooldownMs = config.globalCooldownSec * 1000;
  if (now - lastGlobalReplyAtRef.value < globalCooldownMs) {
    return false;
  }

  const prevUserAt = lastUserReplyAt.get(userKey) ?? 0;
  const perUserCooldownMs = config.perUserCooldownSec * 1000;
  if (now - prevUserAt < perUserCooldownMs) {
    return false;
  }

  return true;
}

/** Fetch server-persisted chatbot config once on stage boot so OBS works even without Admin open. */
export async function fetchServerChatbotConfig(): Promise<ChatbotConfig | null> {
  try {
    const res = await fetch(DRINK_BAR_CHATBOT_ENDPOINTS.CONFIG);
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; config?: ChatbotConfig | null };
    if (!data.ok || !data.config) return null;
    return resolveChatbotConfig(data.config);
  } catch {
    return null;
  }
}

/** Call backend/Vite AI endpoint and sanitize output for TTS + speech bubble. */
export async function requestChatbotReply(
  params: CommentChatbotParams
): Promise<CommentChatbotResponse> {
  const cfg = resolveChatbotConfig(params.chatbotConfig);
  const now = Date.now();

  if (!params.isTest) {
    if (!canTriggerChatbotForComment(params.userKey, params.nickname, params.comment, cfg, now)) {
      return { ok: false, provider: cfg.provider, error: 'COOLDOWN_OR_SKIPPED' };
    }
    lastGlobalReplyAtRef.value = now;
    lastUserReplyAt.set(params.userKey, now);
    pruneUserCooldownMap();
  }

  isRequestInFlight = true;
  try {
    const response = await fetch(DRINK_BAR_CHATBOT_ENDPOINTS.REPLY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: params.nickname,
        comment: params.comment,
        language: params.language,
        provider: cfg.provider,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        providers: cfg.providers,
        personaPrompt: cfg.personaPrompt,
        maxReplyChars: cfg.maxReplyChars,
        isTest: Boolean(params.isTest),
        barContext: params.barContext,
      }),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      reply?: string;
      provider?: ChatbotProvider;
      model?: string;
      error?: string;
    };

    const resolvedProvider = isKnownProvider(data.provider) ? data.provider : cfg.provider;
    if (!response.ok || !data.ok || !data.reply) {
      return {
        ok: false,
        provider: resolvedProvider,
        model: data.model,
        error: data.error || `HTTP_${response.status}`,
      };
    }

    const safety = validateTtsText(data.reply, { maxChars: cfg.maxReplyChars });
    if (!safety.allowed || !safety.cleanedText) {
      return {
        ok: false,
        provider: resolvedProvider,
        model: data.model,
        error: 'BLOCKED_BY_SAFETY_FILTER',
      };
    }

    return {
      ok: true,
      reply: safety.cleanedText,
      provider: resolvedProvider,
      model: data.model,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NETWORK_ERROR';
    return {
      ok: false,
      provider: cfg.provider,
      error: message,
    };
  } finally {
    isRequestInFlight = false;
  }
}
