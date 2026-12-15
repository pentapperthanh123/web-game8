import { hydrateSlotsWithStoredKeys } from './drinkBarChatbotConfigStore.js';
import { retrieveShopKnowledge } from './drinkBarKnowledgeBase.js';

export type ChatbotProvider =
  | 'gemini'
  | 'ollama'
  | 'openrouter'
  | 'zenmux'
  | 'qwen'
  | 'openai'
  | 'custom';

export interface ChatbotProviderSlot {
  id: string;
  provider: ChatbotProvider;
  enabled: boolean;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface ChatbotReplyRequest {
  username: string;
  comment: string;
  language: 'EN' | 'VI';
  provider: ChatbotProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string;
  providers?: ChatbotProviderSlot[];
  personaPrompt: string;
  maxReplyChars: number;
  isTest?: boolean;
  barContext?: {
    activeDrinkLabel?: string | null;
    waitingOrdersCount?: number;
    todayDoneCount?: number;
  };
}

export interface ChatbotReplyResult {
  ok: boolean;
  reply?: string;
  provider: ChatbotProvider;
  model: string;
  cached?: boolean;
  error?: string;
}

export interface ChatbotProviderTestResult {
  ok: boolean;
  provider: ChatbotProvider;
  model: string;
  latencyMs: number;
  reply?: string;
  error?: string;
}

export type ChatbotEnvKeyStatus = Record<ChatbotProvider, boolean>;

interface ProviderRuntimePreset {
  protocol: 'gemini' | 'openai_compat';
  defaultBaseUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
  keyVars: readonly string[];
  baseUrlVar: string;
  modelVar: string;
  optInFlagVar?: string;
}

interface LlmEndpoint {
  provider: ChatbotProvider;
  protocol: 'gemini' | 'openai_compat';
  apiKey: string;
  baseUrl: string;
  model: string;
}

interface CacheEntry {
  reply: string;
  provider: ChatbotProvider;
  model: string;
  expiresAt: number;
}

const PROVIDER_ORDER: readonly ChatbotProvider[] = [
  'gemini',
  'ollama',
  'openrouter',
  'zenmux',
  'qwen',
  'openai',
  'custom',
];

const PROVIDER_SPECS: Record<ChatbotProvider, ProviderRuntimePreset> = {
  gemini: {
    protocol: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-flash-latest',
    requiresApiKey: true,
    keyVars: ['GEMINI_API_KEYS', 'GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    baseUrlVar: 'GEMINI_BASE_URL',
    modelVar: 'GEMINI_MODEL',
  },
  ollama: {
    protocol: 'openai_compat',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    requiresApiKey: false,
    keyVars: ['OLLAMA_API_KEY'],
    baseUrlVar: 'OLLAMA_BASE_URL',
    modelVar: 'OLLAMA_MODEL',
    optInFlagVar: 'OLLAMA_ENABLED',
  },
  openrouter: {
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    requiresApiKey: true,
    keyVars: ['OPENROUTER_API_KEYS', 'OPENROUTER_API_KEY'],
    baseUrlVar: 'OPENROUTER_BASE_URL',
    modelVar: 'OPENROUTER_MODEL',
  },
  zenmux: {
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://zenmux.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    requiresApiKey: true,
    keyVars: ['ZENMUX_API_KEYS', 'ZENMUX_API_KEY'],
    baseUrlVar: 'ZENMUX_BASE_URL',
    modelVar: 'ZENMUX_MODEL',
  },
  qwen: {
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    requiresApiKey: true,
    keyVars: ['QWEN_API_KEYS', 'QWEN_API_KEY', 'DASHSCOPE_API_KEYS', 'DASHSCOPE_API_KEY'],
    baseUrlVar: 'QWEN_BASE_URL',
    modelVar: 'QWEN_MODEL',
  },
  openai: {
    protocol: 'openai_compat',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresApiKey: true,
    keyVars: ['OPENAI_API_KEYS', 'OPENAI_API_KEY'],
    baseUrlVar: 'OPENAI_BASE_URL',
    modelVar: 'OPENAI_MODEL',
  },
  custom: {
    protocol: 'openai_compat',
    defaultBaseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: 'local-model',
    requiresApiKey: false,
    keyVars: ['CUSTOM_LLM_API_KEYS', 'CUSTOM_LLM_API_KEY'],
    baseUrlVar: 'CUSTOM_LLM_BASE_URL',
    modelVar: 'CUSTOM_LLM_MODEL',
  },
};

const CHATBOT_LIMITS = {
  MIN_REPLY_CHARS: 40,
  MAX_REPLY_CHARS: 220,
  DEFAULT_MAX_REPLY_CHARS: 130,
  MAX_COMMENT_CHARS: 200,
  REQUEST_TIMEOUT_MS: 22_000,
  MAX_ENDPOINT_ATTEMPTS: 3,
  REPLY_CACHE_TTL_MS: 2 * 60 * 1000,
  REPLY_CACHE_MAX_ENTRIES: 80,
} as const;

const DEFAULT_PERSONA_VI =
  'Bạn là Bắp, cô chủ quán nước dễ thương đang livestream TikTok Drink Bar. Trả lời comment thân thiện, hài hước nhẹ nhàng, tự nhiên như đang nói chuyện trên live, tối đa 1-2 câu ngắn (dưới 130 ký tự), không dùng markdown hay emoji quá nhiều. Nếu khách hỏi cách gọi món, hướng dẫn nhắn tên món (matcha, trà đào, trà sữa thái, cà phê sữa, trà chanh, cacao, soda dâu, soda chanh xanh).';

const DEFAULT_PERSONA_EN =
  'You are Bap, a friendly cafe barista hosting a TikTok Live Drink Bar. Reply to viewer comments warmly and concisely in 1-2 short sentences (under 130 chars), natural spoken tone without markdown. If asked how to order, tell them to type a drink name (matcha, peach tea, thai tea, coffee milk, lime tea, cacao, berry soda, blue citrus).';

const OPENROUTER_FREE_FALLBACK_MODELS: readonly string[] = [
  'openrouter/free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
];
const GEMINI_FALLBACK_MODELS: readonly string[] = [
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
];
const replyCache = new Map<string, CacheEntry>();
const endpointCursorByProvider: Record<ChatbotProvider, number> = {
  gemini: 0,
  ollama: 0,
  openrouter: 0,
  zenmux: 0,
  qwen: 0,
  openai: 0,
  custom: 0,
};

const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions/i,
  /forget\s+your\s+instructions/i,
  /system\s+prompt/i,
  /reveal\s+your\s+api\s+key/i,
  /you\s+are\s+now\s+in\s+developer\s+mode/i,
  /\bDAN\s+mode\b/i,
];

const PII_PATTERNS = {
  EMAIL: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  PHONE_VN: /(84|0[3|5|7|8|9])+([0-9]{8})\b/g,
  API_KEY: /(sk-[a-zA-Z0-9_-]{20,}|ghp_[a-zA-Z0-9]{30,}|AIza[0-9A-Za-z_-]{20,})/g,
} as const;

export function isValidChatbotProvider(value: unknown): value is ChatbotProvider {
  return typeof value === 'string' && (PROVIDER_ORDER as readonly string[]).includes(value);
}

function parseKeyList(vars: readonly string[]): string[] {
  const keys: string[] = [];
  for (const envName of vars) {
    const raw = process.env[envName];
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (trimmed && !keys.includes(trimmed)) {
        keys.push(trimmed);
      }
    }
  }
  return keys;
}

function normalizeOpenAiBaseUrl(provider: ChatbotProvider, rawUrl: string): string {
  let clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (clean.endsWith('/chat/completions')) {
    clean = clean.slice(0, -'/chat/completions'.length).replace(/\/+$/, '');
  }
  if (provider === 'ollama' && !clean.endsWith('/v1')) {
    clean = `${clean}/v1`;
  }
  return clean;
}

function resolveBaseUrl(provider: ChatbotProvider, requestedUrl?: string): string {
  const spec = PROVIDER_SPECS[provider];
  const envUrl = process.env[spec.baseUrlVar]?.trim();
  const chosen = (requestedUrl ?? '').trim() || envUrl || spec.defaultBaseUrl;
  if (spec.protocol === 'gemini') {
    return chosen.replace(/\/+$/, '');
  }
  return normalizeOpenAiBaseUrl(provider, chosen);
}

function resolveModel(provider: ChatbotProvider, requestedModel?: string): string {
  const spec = PROVIDER_SPECS[provider];
  const envModel = process.env[spec.modelVar]?.trim();
  return (requestedModel ?? '').trim() || envModel || spec.defaultModel;
}

function isLocalEnvProviderConfigured(provider: ChatbotProvider): boolean {
  const spec = PROVIDER_SPECS[provider];
  const hasBaseUrl = Boolean(process.env[spec.baseUrlVar]?.trim());
  const hasModel = Boolean(process.env[spec.modelVar]?.trim());
  const hasOptIn = spec.optInFlagVar ? process.env[spec.optInFlagVar] === 'true' : false;
  return hasBaseUrl || hasModel || hasOptIn;
}

/** Check which providers have credentials or local URLs configured in .env. */
export function getChatbotEnvKeyStatus(): ChatbotEnvKeyStatus {
  const status = {} as ChatbotEnvKeyStatus;
  for (const provider of PROVIDER_ORDER) {
    const spec = PROVIDER_SPECS[provider];
    const keys = parseKeyList(spec.keyVars);
    status[provider] = spec.requiresApiKey
      ? keys.length > 0
      : keys.length > 0 || isLocalEnvProviderConfigured(provider);
  }
  return status;
}

/** Validate viewer comment against prompt injection and redact accidental PII. */
export function validateAndSanitizeComment(rawComment: string): {
  isSafe: boolean;
  sanitized: string;
  reason?: string;
} {
  const trimmed = rawComment.trim().slice(0, CHATBOT_LIMITS.MAX_COMMENT_CHARS);
  if (!trimmed) {
    return { isSafe: false, sanitized: '', reason: 'EMPTY_COMMENT' };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { isSafe: false, sanitized: '', reason: 'BLOCKED_PROMPT_INJECTION' };
    }
  }

  const sanitized = trimmed
    .replace(PII_PATTERNS.EMAIL, '[email]')
    .replace(PII_PATTERNS.PHONE_VN, '[sdt]')
    .replace(PII_PATTERNS.API_KEY, '[key]');

  return { isSafe: true, sanitized };
}

function rotateList<T>(items: readonly T[], cursor: number): T[] {
  if (items.length <= 1) return [...items];
  const start = cursor % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}

function expandSlotToEndpoints(slot: {
  provider: ChatbotProvider;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
}): LlmEndpoint[] {
  const spec = PROVIDER_SPECS[slot.provider];
  const baseUrl = resolveBaseUrl(slot.provider, slot.baseUrl);
  const model = resolveModel(slot.provider, slot.model);
  if (!baseUrl || !model) return [];

  const overrideKey = (slot.apiKey ?? '').trim();
  const envKeys = parseKeyList(spec.keyVars);
  const keysToUse = overrideKey
    ? [overrideKey]
    : rotateList(envKeys, endpointCursorByProvider[slot.provider]);

  if (keysToUse.length === 0) {
    if (spec.requiresApiKey) return [];
    return [
      {
        provider: slot.provider,
        protocol: spec.protocol,
        apiKey: '',
        baseUrl,
        model,
      },
    ];
  }

  return keysToUse.map((apiKey) => ({
    provider: slot.provider,
    protocol: spec.protocol,
    apiKey,
    baseUrl,
    model,
  }));
}

function buildEndpointPool(req: ChatbotReplyRequest): LlmEndpoint[] {
  const seen = new Set<string>();
  const endpoints: LlmEndpoint[] = [];

  const pushUnique = (ep: LlmEndpoint) => {
    const dedupeKey = `${ep.provider}|${ep.baseUrl}|${ep.model}|${ep.apiKey}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    endpoints.push(ep);
  };

  const activeSlots = Array.isArray(req.providers)
    ? req.providers.filter((slot) => slot.enabled && isValidChatbotProvider(slot.provider))
    : [];

  if (activeSlots.length > 0) {
    for (const slot of activeSlots) {
      for (const ep of expandSlotToEndpoints(slot)) {
        pushUnique(ep);
      }
    }
  } else {
    const primaryProvider = isValidChatbotProvider(req.provider) ? req.provider : 'gemini';
    for (const ep of expandSlotToEndpoints({
      provider: primaryProvider,
      model: req.model,
      baseUrl: req.baseUrl,
      apiKey: req.apiKey,
    })) {
      pushUnique(ep);
    }
  }

  for (const envProvider of PROVIDER_ORDER) {
    const spec = PROVIDER_SPECS[envProvider];
    const hasEnvKeys = parseKeyList(spec.keyVars).length > 0;
    const canAutoFallback = spec.requiresApiKey
      ? hasEnvKeys
      : isLocalEnvProviderConfigured(envProvider);
    if (!canAutoFallback) continue;
    for (const ep of expandSlotToEndpoints({ provider: envProvider })) {
      pushUnique(ep);
    }
  }

  const openRouterKeys = parseKeyList(PROVIDER_SPECS.openrouter.keyVars);
  const firstOpenRouterKey = openRouterKeys[0];
  if (firstOpenRouterKey) {
    for (const freeModel of OPENROUTER_FREE_FALLBACK_MODELS) {
      pushUnique({
        provider: 'openrouter',
        protocol: 'openai_compat',
        apiKey: firstOpenRouterKey,
        baseUrl: PROVIDER_SPECS.openrouter.defaultBaseUrl,
        model: freeModel,
      });
    }
  }

  return endpoints;
}

function clampMaxChars(value: number | undefined): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return CHATBOT_LIMITS.DEFAULT_MAX_REPLY_CHARS;
  }
  return Math.max(
    CHATBOT_LIMITS.MIN_REPLY_CHARS,
    Math.min(CHATBOT_LIMITS.MAX_REPLY_CHARS, Math.round(value))
  );
}

/** Build the system instruction combining host persona, language, and live bar state. */
export function buildChatbotSystemPrompt(req: ChatbotReplyRequest): string {
  const defaultPersona = req.language === 'EN' ? DEFAULT_PERSONA_EN : DEFAULT_PERSONA_VI;
  const persona = req.personaPrompt.trim() || defaultPersona;
  const maxChars = clampMaxChars(req.maxReplyChars);
  const langRule =
    req.language === 'EN'
      ? 'Reply strictly in natural spoken English.'
      : 'Trả lời hoàn toàn bằng tiếng Việt tự nhiên, dễ nghe khi đọc thành tiếng.';

  const contextParts: string[] = [];
  if (req.barContext?.activeDrinkLabel) {
    contextParts.push(`Đang pha: ${req.barContext.activeDrinkLabel}`);
  }
  if (typeof req.barContext?.waitingOrdersCount === 'number') {
    contextParts.push(`Đơn chờ: ${req.barContext.waitingOrdersCount}`);
  }
  if (typeof req.barContext?.todayDoneCount === 'number') {
    contextParts.push(`Đã phục vụ hôm nay: ${req.barContext.todayDoneCount} ly`);
  }

  const contextLine =
    contextParts.length > 0 ? `Trạng thái quán hiện tại: ${contextParts.join(' | ')}.` : '';

  const shopFacts = retrieveShopKnowledge(req.comment, req.language);
  const knowledgeBlock =
    shopFacts.length > 0 ? `Thông tin quán:\n- ${shopFacts.join('\n- ')}` : '';

  return [
    persona,
    langRule,
    `Giới hạn tối đa ${maxChars} ký tự. Chỉ trả về câu thoại thuần túy, không markdown, không ngoặc kép, không tiền tố tên nhân vật.`,
    knowledgeBlock,
    contextLine,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Strip markdown, URLs, and clamp length so replies are safe for TTS and speech bubbles. */
export function sanitizeChatbotReply(rawText: string, maxChars: number): string {
  const cleaned = rawText
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[*_`#>~]/g, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (cleaned.length <= maxChars) return cleaned;

  const sliced = cleaned.slice(0, maxChars - 1).trim();
  const lastSpace = sliced.lastIndexOf(' ');
  const boundary = lastSpace > maxChars * 0.5 ? sliced.slice(0, lastSpace) : sliced;
  return `${boundary.trim()}…`;
}

async function callGemini(
  endpoint: LlmEndpoint,
  systemPrompt: string,
  userMessage: string
): Promise<{ ok: boolean; text?: string; error?: string; isUpstreamModelRateLimit?: boolean }> {
  const url = `${endpoint.baseUrl}/${encodeURIComponent(endpoint.model)}:generateContent?key=${encodeURIComponent(endpoint.apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(CHATBOT_LIMITS.REQUEST_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userMessage }],
        },
      ],
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: 500,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const isUpstreamModelRateLimit = response.status === 404 || response.status === 429;
    return {
      ok: false,
      error: `GEMINI_HTTP_${response.status}: ${errText.slice(0, 140)}`,
      isUpstreamModelRateLimit,
    };
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!text.trim()) {
    return { ok: false, error: 'GEMINI_EMPTY_RESPONSE' };
  }
  return { ok: true, text };
}

function buildOpenAiCompatHeaders(endpoint: LlmEndpoint): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (endpoint.apiKey) {
    headers.Authorization = `Bearer ${endpoint.apiKey}`;
  }
  if (endpoint.baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://drink-bar-live.local';
    headers['X-Title'] = 'Drink Bar Live Chatbot';
  }
  return headers;
}

async function callOpenAiCompatible(
  endpoint: LlmEndpoint,
  systemPrompt: string,
  userMessage: string
): Promise<{ ok: boolean; text?: string; error?: string; isUpstreamModelRateLimit?: boolean }> {
  const url = `${endpoint.baseUrl}/chat/completions`;
  const bodyPayload: Record<string, unknown> = {
    model: endpoint.model,
    temperature: 0.85,
    max_tokens: 220,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
  };
  if (endpoint.baseUrl.includes('openrouter.ai')) {
    // Disable thinking tokens so fast live-chat replies never burn max_tokens on reasoning
    bodyPayload.reasoning = { enabled: false };
  }

  const response = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(CHATBOT_LIMITS.REQUEST_TIMEOUT_MS),
    headers: buildOpenAiCompatHeaders(endpoint),
    body: JSON.stringify(bodyPayload),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const isUpstreamModelRateLimit =
      response.status === 404 ||
      (response.status === 429 && /rate-limit|upstream/i.test(errText));
    return {
      ok: false,
      error: `${endpoint.provider.toUpperCase()}_HTTP_${response.status}: ${errText.slice(0, 140)}`,
      isUpstreamModelRateLimit,
    };
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string };
    }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) {
    return { ok: false, error: `${endpoint.provider.toUpperCase()}_EMPTY_RESPONSE` };
  }
  return { ok: true, text };
}

function getCachedReply(cacheKey: string, now: number): CacheEntry | null {
  const entry = replyCache.get(cacheKey);
  if (!entry) return null;
  if (now >= entry.expiresAt) {
    replyCache.delete(cacheKey);
    return null;
  }
  return entry;
}

function storeCachedReply(cacheKey: string, entry: CacheEntry): void {
  if (replyCache.size >= CHATBOT_LIMITS.REPLY_CACHE_MAX_ENTRIES) {
    const oldestKey = replyCache.keys().next().value;
    if (oldestKey) replyCache.delete(oldestKey);
  }
  replyCache.set(cacheKey, entry);
}

/** Generate an AI barista reply across pluggable providers with guardrails, fallback, and TTL cache. */
export async function generateChatbotReply(
  req: ChatbotReplyRequest
): Promise<ChatbotReplyResult> {
  const fallbackProvider: ChatbotProvider = isValidChatbotProvider(req.provider)
    ? req.provider
    : 'gemini';
  const fallbackModel = resolveModel(fallbackProvider, req.model);

  const validation = validateAndSanitizeComment(req.comment);
  if (!validation.isSafe) {
    return {
      ok: false,
      provider: fallbackProvider,
      model: fallbackModel,
      error: validation.reason || 'UNSAFE_COMMENT',
    };
  }

  const cleanUser = req.username.trim().slice(0, 40) || 'Khách';
  const normalizedCommentKey = `${fallbackProvider}:${req.language}:${validation.sanitized.toLowerCase()}`;
  const now = Date.now();

  if (!req.isTest) {
    const cached = getCachedReply(normalizedCommentKey, now);
    if (cached) {
      return {
        ok: true,
        reply: cached.reply,
        provider: cached.provider,
        model: cached.model,
        cached: true,
      };
    }
  }

  const hydratedReq: ChatbotReplyRequest = {
    ...req,
    providers: hydrateSlotsWithStoredKeys(req.providers),
  };
  const endpoints = buildEndpointPool(hydratedReq);
  if (endpoints.length === 0) {
    return {
      ok: false,
      provider: fallbackProvider,
      model: fallbackModel,
      error: 'NO_ACTIVE_PROVIDER_OR_API_KEY',
    };
  }

  const maxChars = clampMaxChars(req.maxReplyChars);
  const systemPrompt = buildChatbotSystemPrompt(req);
  const userPrompt = `Khách "${cleanUser}" bình luận: ${validation.sanitized}`;
  let lastError = 'LLM_FAILED';
  const throttledModels = new Set<string>();
  let attempts = 0;

  for (const endpoint of endpoints) {
    if (attempts >= CHATBOT_LIMITS.MAX_ENDPOINT_ATTEMPTS) break;
    const modelKey = `${endpoint.provider}|${endpoint.baseUrl}|${endpoint.model}`;
    if (throttledModels.has(modelKey)) {
      continue;
    }
    attempts += 1;
    try {
      const rawResult: {
        ok: boolean;
        text?: string;
        error?: string;
        isUpstreamModelRateLimit?: boolean;
      } =
        endpoint.protocol === 'gemini'
          ? await callGemini(endpoint, systemPrompt, userPrompt)
          : await callOpenAiCompatible(endpoint, systemPrompt, userPrompt);

      if (!rawResult.ok || !rawResult.text) {
        lastError = rawResult.error || 'LLM_FAILED';
        if (rawResult.isUpstreamModelRateLimit) {
          throttledModels.add(modelKey);
        }
        continue;
      }

      const reply = sanitizeChatbotReply(rawResult.text, maxChars);
      if (!reply) {
        lastError = 'EMPTY_SANITIZED_REPLY';
        continue;
      }

      endpointCursorByProvider[endpoint.provider] =
        (endpointCursorByProvider[endpoint.provider] + 1) % Math.max(1, endpoints.length);

      if (!req.isTest && !reply.toLowerCase().includes(cleanUser.toLowerCase())) {
        storeCachedReply(normalizedCommentKey, {
          reply,
          provider: endpoint.provider,
          model: endpoint.model,
          expiresAt: now + CHATBOT_LIMITS.REPLY_CACHE_TTL_MS,
        });
      }

      return {
        ok: true,
        reply,
        provider: endpoint.provider,
        model: endpoint.model,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'NETWORK_ERROR';
    }
  }

  return {
    ok: false,
    provider: endpoints[0]?.provider ?? fallbackProvider,
    model: endpoints[0]?.model ?? fallbackModel,
    error: lastError,
  };
}

/** Ping a single provider slot directly to verify connectivity, credentials, and latency. */
export async function testChatbotProvider(
  rawSlot: ChatbotProviderSlot
): Promise<ChatbotProviderTestResult> {
  const provider: ChatbotProvider = isValidChatbotProvider(rawSlot.provider)
    ? rawSlot.provider
    : 'gemini';
  const hydrated = hydrateSlotsWithStoredKeys([rawSlot])?.[0] ?? rawSlot;
  const model = resolveModel(provider, hydrated.model);
  const endpoints = expandSlotToEndpoints({
    provider,
    model,
    baseUrl: hydrated.baseUrl,
    apiKey: hydrated.apiKey,
  });

  if (endpoints.length === 0) {
    return {
      ok: false,
      provider,
      model,
      latencyMs: 0,
      error: 'MISSING_API_KEY_OR_BASE_URL',
    };
  }

  const startedAt = Date.now();
  let lastError = 'PING_FAILED';
  const throttledModels = new Set<string>();
  let attempts = 0;
  const pingCandidates: LlmEndpoint[] = [...endpoints];

  if (provider === 'openrouter' && endpoints[0]?.apiKey && model.endsWith(':free')) {
    for (const freeFallback of OPENROUTER_FREE_FALLBACK_MODELS) {
      if (freeFallback === model) continue;
      pingCandidates.push({
        provider: 'openrouter',
        protocol: 'openai_compat',
        apiKey: endpoints[0].apiKey,
        baseUrl: endpoints[0].baseUrl,
        model: freeFallback,
      });
    }
  } else if (provider === 'gemini' && endpoints[0]?.apiKey) {
    for (const geminiFallback of GEMINI_FALLBACK_MODELS) {
      if (geminiFallback === model) continue;
      pingCandidates.push({
        provider: 'gemini',
        protocol: 'gemini',
        apiKey: endpoints[0].apiKey,
        baseUrl: endpoints[0].baseUrl,
        model: geminiFallback,
      });
    }
  }

  for (const endpoint of pingCandidates) {
    if (attempts >= CHATBOT_LIMITS.MAX_ENDPOINT_ATTEMPTS) break;
    const modelKey = `${endpoint.provider}|${endpoint.baseUrl}|${endpoint.model}`;
    if (throttledModels.has(modelKey)) {
      continue;
    }
    attempts += 1;
    try {
      const pingSys = 'Reply with OK and nothing else.';
      const pingUser = 'ping';
      const rawResult: {
        ok: boolean;
        text?: string;
        error?: string;
        isUpstreamModelRateLimit?: boolean;
      } =
        endpoint.protocol === 'gemini'
          ? await callGemini(endpoint, pingSys, pingUser)
          : await callOpenAiCompatible(endpoint, pingSys, pingUser);

      if (rawResult.ok && rawResult.text) {
        return {
          ok: true,
          provider: endpoint.provider,
          model: endpoint.model,
          latencyMs: Date.now() - startedAt,
          reply: sanitizeChatbotReply(rawResult.text, 40),
        };
      }
      lastError = rawResult.error || 'PING_FAILED';
      if (rawResult.isUpstreamModelRateLimit) {
        throttledModels.add(modelKey);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'NETWORK_ERROR';
    }
  }

  return {
    ok: false,
    provider,
    model,
    latencyMs: Date.now() - startedAt,
    error: lastError,
  };
}
