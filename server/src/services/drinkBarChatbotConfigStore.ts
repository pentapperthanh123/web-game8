import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChatbotProvider, ChatbotProviderSlot } from './drinkBarChatbotLlm.js';

export interface StoredChatbotSlot extends ChatbotProviderSlot {
  hasStoredKey?: boolean;
  clearApiKey?: boolean;
}

export interface StoredChatbotConfig {
  enabled: boolean;
  provider: ChatbotProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string;
  providers?: StoredChatbotSlot[];
  personaPrompt: string;
  globalCooldownSec: number;
  perUserCooldownSec: number;
  maxReplyChars: number;
  replyToGreetings: boolean;
  triggerMode?: 'all_non_order' | 'questions_only' | 'mention_only';
  mentionKeywords?: string;
  ignoreEmojiOnly?: boolean;
  updatedAt?: number;
}

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(CURRENT_DIR, '../../data');
const CONFIG_FILE_PATH = path.join(DATA_DIR, 'drinkbar-chatbot-config.json');

/** Read persisted chatbot config (including server-stored API keys) from disk. */
export function loadRawChatbotConfigFromDisk(): StoredChatbotConfig | null {
  if (!existsSync(CONFIG_FILE_PATH)) return null;
  try {
    const raw = readFileSync(CONFIG_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredChatbotConfig> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as StoredChatbotConfig;
  } catch {
    return null;
  }
}

/** Return a UI-safe copy of the config with raw API keys stripped and `hasStoredKey` flags set. */
export function maskChatbotConfigForUi(cfg: StoredChatbotConfig): StoredChatbotConfig {
  const maskedProviders: StoredChatbotSlot[] | undefined = Array.isArray(cfg.providers)
    ? cfg.providers.map((slot) => ({
        id: slot.id,
        provider: slot.provider,
        enabled: slot.enabled,
        model: slot.model,
        baseUrl: slot.baseUrl,
        apiKey: '',
        hasStoredKey: Boolean(slot.apiKey?.trim()),
      }))
    : undefined;

  return {
    ...cfg,
    apiKey: '',
    providers: maskedProviders,
  };
}

/** Persist chatbot config to disk, preserving stored slot keys when UI leaves inputs blank. */
export function saveChatbotConfigToDisk(incoming: StoredChatbotConfig): StoredChatbotConfig {
  const existing = loadRawChatbotConfigFromDisk();
  const prevKeyBySlotId = new Map<string, string>();
  const prevKeyByProvider = new Map<ChatbotProvider, string>();

  if (existing?.providers) {
    for (const prevSlot of existing.providers) {
      const k = prevSlot.apiKey?.trim();
      if (!k) continue;
      prevKeyBySlotId.set(prevSlot.id, k);
      if (!prevKeyByProvider.has(prevSlot.provider)) {
        prevKeyByProvider.set(prevSlot.provider, k);
      }
    }
  } else if (existing?.apiKey?.trim()) {
    prevKeyByProvider.set(existing.provider, existing.apiKey.trim());
  }

  const resolvedProviders: StoredChatbotSlot[] | undefined = Array.isArray(incoming.providers)
    ? incoming.providers.map((slot) => {
        let nextKey = '';
        if (!slot.clearApiKey) {
          const inlineKey = slot.apiKey?.trim();
          nextKey =
            inlineKey ||
            prevKeyBySlotId.get(slot.id) ||
            prevKeyByProvider.get(slot.provider) ||
            '';
        }
        return {
          id: slot.id,
          provider: slot.provider,
          enabled: slot.enabled,
          model: slot.model,
          baseUrl: slot.baseUrl,
          apiKey: nextKey,
        };
      })
    : undefined;

  const firstKey = resolvedProviders?.find((s) => s.enabled && s.apiKey)?.apiKey ?? '';
  const nextStored: StoredChatbotConfig = {
    ...incoming,
    apiKey: firstKey || (incoming.apiKey?.trim() ?? ''),
    providers: resolvedProviders,
    updatedAt: incoming.updatedAt || Date.now(),
  };

  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
  writeFileSync(CONFIG_FILE_PATH, JSON.stringify(nextStored, null, 2), 'utf8');
  return maskChatbotConfigForUi(nextStored);
}

/** Hydrate incoming provider slots with stored keys from disk (never exposed to browser). */
export function hydrateSlotsWithStoredKeys(
  slots: readonly ChatbotProviderSlot[] | undefined
): ChatbotProviderSlot[] | undefined {
  const stored = loadRawChatbotConfigFromDisk();
  if (!stored) {
    return slots ? [...slots] : undefined;
  }

  const sourceSlots = Array.isArray(slots) && slots.length > 0 ? slots : stored.providers;
  if (!Array.isArray(sourceSlots) || sourceSlots.length === 0) {
    return undefined;
  }

  const storedById = new Map<string, string>();
  const storedByProvider = new Map<ChatbotProvider, string>();
  for (const s of stored.providers ?? []) {
    const k = s.apiKey?.trim();
    if (!k) continue;
    storedById.set(s.id, k);
    if (!storedByProvider.has(s.provider)) {
      storedByProvider.set(s.provider, k);
    }
  }

  return sourceSlots.map((slot) => {
    const inlineKey = slot.apiKey?.trim();
    const resolvedKey =
      inlineKey || storedById.get(slot.id) || storedByProvider.get(slot.provider) || '';
    return {
      ...slot,
      apiKey: resolvedKey,
    };
  });
}
