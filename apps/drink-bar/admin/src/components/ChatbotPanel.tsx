import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Filter,
  History,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CHATBOT_PROVIDER_ORDER,
  CHATBOT_PROVIDER_PRESETS,
  CHATBOT_RULES,
} from '@shared/config';
import { getMessages } from '@shared/i18n';
import type {
  ChatbotConfig,
  ChatbotProvider,
  ChatbotProviderSlot,
  ChatbotReplyLogEntry,
  ChatbotTriggerMode,
  Language,
} from '@shared/types';
import {
  loadServerChatbotConfig,
  saveServerChatbotConfig,
  triggerTestChatbotReply,
} from '../services/adminBridge';
import { ChatbotProviderCard } from './ChatbotProviderCard';

interface ChatbotPanelProps {
  language: Language;
  chatbotConfig: ChatbotConfig;
  recentReplies: readonly ChatbotReplyLogEntry[];
  onChangeChatbotConfig: (next: ChatbotConfig) => void;
}

type EnvKeyStatus = Partial<Record<ChatbotProvider, boolean>>;

const CONFIG_SAVE_DEBOUNCE_MS = 450;

function getDefaultPersonaForLanguage(language: Language): string {
  return language === 'EN'
    ? CHATBOT_RULES.DEFAULT_PERSONA_EN
    : CHATBOT_RULES.DEFAULT_PERSONA_VI;
}

function formatTime(ts: number): string {
  const date = new Date(ts);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function ensureProviderSlots(cfg: ChatbotConfig): ChatbotProviderSlot[] {
  if (Array.isArray(cfg.providers) && cfg.providers.length > 0) {
    return cfg.providers;
  }
  const preset = CHATBOT_PROVIDER_PRESETS[cfg.provider] ?? CHATBOT_PROVIDER_PRESETS.gemini;
  return [
    {
      id: `slot_${cfg.provider}_0`,
      provider: cfg.provider,
      enabled: true,
      model: cfg.model || preset.defaultModel,
      baseUrl: cfg.baseUrl || preset.defaultBaseUrl,
      apiKey: cfg.apiKey ?? '',
    },
  ];
}

function pickNextPresetProvider(existing: readonly ChatbotProviderSlot[]): ChatbotProvider {
  const used = new Set(existing.map((s) => s.provider));
  const unused = CHATBOT_PROVIDER_ORDER.find((id) => !used.has(id));
  return unused ?? 'openrouter';
}

export const ChatbotPanel: React.FC<ChatbotPanelProps> = ({
  language,
  chatbotConfig,
  recentReplies,
  onChangeChatbotConfig,
}) => {
  const msg = getMessages(language);
  const [envStatus, setEnvStatus] = useState<EnvKeyStatus>({});
  const [testUsername, setTestUsername] = useState<string>('Minh Anh');
  const [testComment, setTestComment] = useState<string>('');
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [localTestLogs, setLocalTestLogs] = useState<ChatbotReplyLogEntry[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    void loadServerChatbotConfig().then(({ envStatus: serverEnv }) => {
      if (isMounted) {
        setEnvStatus(serverEnv);
      }
    });
    return () => {
      isMounted = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const slots = ensureProviderSlots(chatbotConfig);

  const persistToServer = async (next: ChatbotConfig) => {
    const masked = await saveServerChatbotConfig(next);
    onChangeChatbotConfig(masked);
  };

  const commitConfig = (next: ChatbotConfig, immediate = false) => {
    onChangeChatbotConfig(next);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      void persistToServer(next);
      return;
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistToServer(next);
    }, CONFIG_SAVE_DEBOUNCE_MS);
  };

  const commitSlots = (nextSlots: ChatbotProviderSlot[], immediate = false) => {
    const primary = nextSlots.find((s) => s.enabled) ?? nextSlots[0];
    commitConfig(
      {
        ...chatbotConfig,
        provider: primary?.provider ?? chatbotConfig.provider,
        model: primary?.model ?? chatbotConfig.model,
        baseUrl: primary?.baseUrl ?? chatbotConfig.baseUrl,
        apiKey: primary?.apiKey ?? '',
        providers: nextSlots,
      },
      immediate
    );
  };

  const handleAddProvider = () => {
    if (slots.length >= CHATBOT_RULES.MAX_PROVIDER_SLOTS) return;
    const nextProvider = pickNextPresetProvider(slots);
    const preset = CHATBOT_PROVIDER_PRESETS[nextProvider];
    const nextSlot: ChatbotProviderSlot = {
      id: `slot_${nextProvider}_${Date.now()}`,
      provider: nextProvider,
      enabled: true,
      model: preset.defaultModel,
      baseUrl: preset.defaultBaseUrl,
      apiKey: '',
    };
    commitSlots([...slots, nextSlot], true);
  };

  const handleMoveSlot = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= slots.length) return;
    const copy = [...slots];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    commitSlots(copy, true);
  };

  const handleRemoveSlot = (index: number) => {
    if (slots.length <= 1) return;
    commitSlots(
      slots.filter((_, i) => i !== index),
      true
    );
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanComment = testComment.trim();
    if (!cleanComment || isTesting) return;
    const cleanUser = testUsername.trim() || 'Minh Anh';
    setIsTesting(true);
    setTestError(null);
    const result = await triggerTestChatbotReply(cleanUser, cleanComment, chatbotConfig, language);
    setIsTesting(false);
    if (!result.ok || !result.reply) {
      setTestError(result.error || 'UNKNOWN_ERROR');
      return;
    }
    setTestComment('');
    const entry: ChatbotReplyLogEntry = {
      id: `test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      username: cleanUser,
      comment: cleanComment,
      reply: result.reply,
      provider: result.provider ?? chatbotConfig.provider,
      model: result.model,
      isTest: true,
    };
    setLocalTestLogs((prev) => [entry, ...prev].slice(0, CHATBOT_RULES.MAX_RECENT_LOGS));
  };

  const readyEnvProviders = CHATBOT_PROVIDER_ORDER.filter((id) => Boolean(envStatus[id]));
  const hasAnyReadySlot = slots.some((slot) => {
    if (!slot.enabled) return false;
    const preset = CHATBOT_PROVIDER_PRESETS[slot.provider];
    return (
      !preset.requiresApiKey ||
      Boolean(slot.apiKey?.trim()) ||
      Boolean(slot.hasStoredKey) ||
      Boolean(envStatus[slot.provider])
    );
  });

  const triggerMode = chatbotConfig.triggerMode ?? CHATBOT_RULES.DEFAULT_TRIGGER_MODE;

  return (
    <section className="bar-panel p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[#3B2820]/12">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[12px] bg-[#D9F0F6] border-[2.5px] border-[#3B2820] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-[#235463]" strokeWidth={2.6} />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-[15px] leading-tight text-[#3B2820] truncate">
              {msg.chatbotTitle}
            </h2>
            <p className="text-[11px] font-bold text-[#7A5F52] truncate">
              {msg.chatbotSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => commitConfig({ ...chatbotConfig, enabled: !chatbotConfig.enabled }, true)}
          aria-pressed={chatbotConfig.enabled}
          className={`bar-btn px-3 py-1 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            chatbotConfig.enabled
              ? 'bg-[#A6D3A0] hover:bg-[#93C78C] text-[#1D4B28]'
              : 'bg-[#FFFDF9] hover:bg-[#F5E8D8] text-[#6B5044]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{chatbotConfig.enabled ? msg.chatbotEnabledLabel : msg.chatbotDisabledLabel}</span>
        </button>
      </div>

      {/* Security & Env status banner */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className={`flex-1 min-w-[220px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 text-[11px] font-bold ${
            hasAnyReadySlot
              ? 'bg-[#EAF7E8] border-[#78B671] text-[#1D4B28]'
              : 'bg-[#FFF4D6] border-[#E0A94E] text-[#7A4400]'
          }`}
        >
          {hasAnyReadySlot ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="truncate">
            {readyEnvProviders.length > 0
              ? `${msg.chatbotEnvDetectedPrefix} ${readyEnvProviders.map((id) => CHATBOT_PROVIDER_PRESETS[id].label).join(', ')}`
              : msg.chatbotServerKeyMissing}
          </span>
        </div>

        <div className="px-2.5 py-1.5 rounded-xl bg-[#EEF6F8] border-2 border-[#7FB4C4] text-[10px] font-black text-[#235463] inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{msg.chatbotSavedOnServerBadge}</span>
        </div>
      </div>

      {/* Pluggable Provider Chain */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="block text-[10px] font-black uppercase tracking-wide text-[#7A5F52]">
              {msg.chatbotProvidersChainLabel}
            </span>
            <p className="text-[10px] font-semibold text-[#8C7062]">
              {msg.chatbotProvidersChainHint}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddProvider}
            disabled={slots.length >= CHATBOT_RULES.MAX_PROVIDER_SLOTS}
            className="bar-btn px-2.5 py-1 bg-[#D9F0F6] hover:bg-[#C3E7F0] text-[#235463] text-[11px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{msg.chatbotAddProviderBtn}</span>
          </button>
        </div>

        <div className="space-y-2">
          {slots.map((slot, index) => (
            <ChatbotProviderCard
              key={slot.id}
              slot={slot}
              index={index}
              total={slots.length}
              language={language}
              envConfigured={Boolean(envStatus[slot.provider])}
              onChange={(updated, immediate) =>
                commitSlots(
                  slots.map((item, i) => (i === index ? updated : item)),
                  immediate
                )
              }
              onMove={handleMoveSlot}
              onRemove={handleRemoveSlot}
            />
          ))}
        </div>
      </div>

      {/* Trigger Filter & Cooldowns */}
      <div className="p-2.5 rounded-xl bg-[#FFFDF9] border-2 border-[#3B2820]/15 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[#7A5F52]">
          <Filter className="w-3.5 h-3.5" />
          <span>{msg.chatbotTriggerModeLabel}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={triggerMode}
            onChange={(e) =>
              commitConfig(
                { ...chatbotConfig, triggerMode: e.target.value as ChatbotTriggerMode },
                true
              )
            }
            className="px-2.5 py-1.5 rounded-xl bg-[#FFF8EE] border-2 border-[#3B2820] text-[12px] font-bold text-[#3B2820]"
          >
            <option value="all_non_order">{msg.chatbotTriggerAll}</option>
            <option value="questions_only">{msg.chatbotTriggerQuestions}</option>
            <option value="mention_only">{msg.chatbotTriggerMentions}</option>
          </select>

          <label className="inline-flex items-center gap-2 text-[11px] font-bold text-[#3B2820] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={chatbotConfig.ignoreEmojiOnly ?? true}
              onChange={(e) =>
                commitConfig({ ...chatbotConfig, ignoreEmojiOnly: e.target.checked }, true)
              }
              className="w-4 h-4 accent-[#3B2820]"
            />
            <span>{msg.chatbotIgnoreEmojiLabel}</span>
          </label>
        </div>

        {triggerMode === 'mention_only' && (
          <label className="block space-y-1">
            <span className="block text-[10px] font-black text-[#7A5F52]">
              {msg.chatbotMentionKeywordsLabel}
            </span>
            <input
              type="text"
              value={chatbotConfig.mentionKeywords ?? CHATBOT_RULES.DEFAULT_MENTION_KEYWORDS}
              onChange={(e) => commitConfig({ ...chatbotConfig, mentionKeywords: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border-2 border-[#3B2820]/50 text-[12px] font-bold text-[#3B2820]"
            />
          </label>
        )}

        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1">
            <span className="block text-[10px] font-black text-[#7A5F52] truncate">
              {msg.chatbotGlobalCooldownLabel}
            </span>
            <input
              type="number"
              min={CHATBOT_RULES.MIN_COOLDOWN_SEC}
              max={CHATBOT_RULES.MAX_COOLDOWN_SEC}
              value={chatbotConfig.globalCooldownSec}
              onChange={(e) =>
                commitConfig({
                  ...chatbotConfig,
                  globalCooldownSec:
                    Number(e.target.value) || CHATBOT_RULES.DEFAULT_GLOBAL_COOLDOWN_SEC,
                })
              }
              className="w-full px-2 py-1 rounded-xl bg-white border-2 border-[#3B2820]/50 text-[12px] font-bold text-[#3B2820]"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-black text-[#7A5F52] truncate">
              {msg.chatbotPerUserCooldownLabel}
            </span>
            <input
              type="number"
              min={CHATBOT_RULES.MIN_COOLDOWN_SEC}
              max={CHATBOT_RULES.MAX_COOLDOWN_SEC}
              value={chatbotConfig.perUserCooldownSec}
              onChange={(e) =>
                commitConfig({
                  ...chatbotConfig,
                  perUserCooldownSec:
                    Number(e.target.value) || CHATBOT_RULES.DEFAULT_PER_USER_COOLDOWN_SEC,
                })
              }
              className="w-full px-2 py-1 rounded-xl bg-white border-2 border-[#3B2820]/50 text-[12px] font-bold text-[#3B2820]"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-black text-[#7A5F52] truncate">
              {msg.chatbotMaxCharsLabel}
            </span>
            <input
              type="number"
              min={CHATBOT_RULES.MIN_REPLY_CHARS}
              max={CHATBOT_RULES.MAX_REPLY_CHARS}
              value={chatbotConfig.maxReplyChars}
              onChange={(e) =>
                commitConfig({
                  ...chatbotConfig,
                  maxReplyChars: Number(e.target.value) || CHATBOT_RULES.DEFAULT_MAX_REPLY_CHARS,
                })
              }
              className="w-full px-2 py-1 rounded-xl bg-white border-2 border-[#3B2820]/50 text-[12px] font-bold text-[#3B2820]"
            />
          </label>
        </div>

      </div>

      {/* Persona Prompt */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-wide text-[#7A5F52]">
            {msg.chatbotPersonaLabel}
          </span>
          <button
            type="button"
            onClick={() =>
              commitConfig(
                { ...chatbotConfig, personaPrompt: getDefaultPersonaForLanguage(language) },
                true
              )
            }
            className="inline-flex items-center gap-1 text-[10px] font-black text-[#7A5F52] hover:text-[#3B2820] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{msg.chatbotResetPersona}</span>
          </button>
        </div>
        <textarea
          rows={3}
          value={chatbotConfig.personaPrompt}
          onChange={(e) => commitConfig({ ...chatbotConfig, personaPrompt: e.target.value })}
          className="w-full px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border-2 border-[#3B2820] text-[12px] font-semibold text-[#3B2820] resize-y"
        />
      </div>

      {/* Test Chat Simulator */}
      <form onSubmit={handleSendTest} className="pt-2 border-t-2 border-[#3B2820]/10 space-y-1.5">
        <span className="block text-[10px] font-black uppercase tracking-wide text-[#7A5F52]">
          {msg.chatbotTestTitle}
        </span>
        <div className="flex flex-col sm:flex-row gap-1.5">
          <input
            type="text"
            value={testUsername}
            onChange={(e) => setTestUsername(e.target.value)}
            placeholder={msg.chatbotTestUserPlaceholder}
            className="sm:w-32 px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border-2 border-[#3B2820] text-[12px] font-bold text-[#3B2820]"
          />
          <input
            type="text"
            value={testComment}
            onChange={(e) => setTestComment(e.target.value)}
            placeholder={msg.chatbotTestCommentPlaceholder}
            className="flex-1 px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border-2 border-[#3B2820] text-[12px] font-bold text-[#3B2820]"
          />
          <button
            type="submit"
            disabled={!testComment.trim() || isTesting}
            className="bar-btn px-3 py-1.5 bg-[#FFE7B3] hover:bg-[#FDD889] text-[#3B2820] text-[12px] font-black inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isTesting ? msg.chatbotTestSending : msg.chatbotTestSendBtn}</span>
          </button>
        </div>
        {testError && (
          <p className="text-[11px] font-bold text-[#8E2536] bg-[#FAD7DC]/70 px-2.5 py-1 rounded-lg border border-[#C95C6E]">
            {testError}
          </p>
        )}
      </form>

      {/* Recent Replies Log */}
      <div className="pt-2 border-t-2 border-[#3B2820]/10 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[#7A5F52]">
          <History className="w-3.5 h-3.5" />
          <span>{msg.chatbotRecentLogsLabel}</span>
        </div>
        {localTestLogs.length === 0 && recentReplies.length === 0 ? (
          <p className="text-[11px] font-semibold text-[#8C7062] italic">{msg.chatbotNoLogsYet}</p>
        ) : (
          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
            {[...localTestLogs, ...recentReplies].slice(0, 12).map((entry) => (
              <div
                key={entry.id}
                className="px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border-2 border-[#3B2820]/15 text-[11px] space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-black text-[#7A5F52]">
                  <span className="truncate">
                    {entry.username}: “{entry.comment}”
                  </span>
                  <span className="shrink-0">
                    [{entry.provider}
                    {entry.model ? `/${entry.model}` : ''}] · {formatTime(entry.timestamp)}
                  </span>
                </div>
                <p className="font-bold text-[#3B2820]">↳ {entry.reply}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
