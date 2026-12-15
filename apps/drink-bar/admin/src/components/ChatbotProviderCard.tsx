import React, { useState } from 'react';
import { Activity, ArrowDown, ArrowUp, CheckCircle2, KeyRound, Trash2, XCircle } from 'lucide-react';
import { CHATBOT_PROVIDER_ORDER, CHATBOT_PROVIDER_PRESETS } from '@shared/config';
import { getMessages } from '@shared/i18n';
import type { ChatbotProvider, ChatbotProviderSlot, Language } from '@shared/types';
import {
  pingChatbotProvider,
  type ChatbotProviderPingResult,
} from '../services/adminBridge';

interface ChatbotProviderCardProps {
  slot: ChatbotProviderSlot;
  index: number;
  total: number;
  language: Language;
  envConfigured: boolean;
  onChange: (updated: ChatbotProviderSlot, immediate?: boolean) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
}

export const ChatbotProviderCard: React.FC<ChatbotProviderCardProps> = ({
  slot,
  index,
  total,
  language,
  envConfigured,
  onChange,
  onMove,
  onRemove,
}) => {
  const msg = getMessages(language);
  const preset = CHATBOT_PROVIDER_PRESETS[slot.provider];
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [pingResult, setPingResult] = useState<ChatbotProviderPingResult | null>(null);

  const handleProviderSelect = (nextProvider: ChatbotProvider) => {
    const nextPreset = CHATBOT_PROVIDER_PRESETS[nextProvider];
    const shouldSwapModel =
      !slot.model.trim() || slot.model.trim() === preset.defaultModel;
    const shouldSwapBaseUrl =
      !slot.baseUrl?.trim() || slot.baseUrl.trim() === preset.defaultBaseUrl;

    setPingResult(null);
    onChange(
      {
        ...slot,
        provider: nextProvider,
        model: shouldSwapModel ? nextPreset.defaultModel : slot.model,
        baseUrl: shouldSwapBaseUrl ? nextPreset.defaultBaseUrl : slot.baseUrl,
      },
      true
    );
  };

  const handlePing = async () => {
    setIsPinging(true);
    setPingResult(null);
    const result = await pingChatbotProvider(slot);
    setPingResult(result);
    setIsPinging(false);
  };

  let apiKeyPlaceholder = msg.chatbotApiKeyPlaceholder;
  if (slot.hasStoredKey) {
    apiKeyPlaceholder = `•••••••• (${msg.chatbotStoredKeyBadge})`;
  } else if (!preset.requiresApiKey || envConfigured) {
    apiKeyPlaceholder = msg.chatbotNoKeyNeeded;
  }

  return (
    <div
      className={`p-2.5 rounded-xl border-2 space-y-2 transition-colors ${
        slot.enabled
          ? 'bg-[#FFFDF9] border-[#3B2820]'
          : 'bg-[#F5EFE6]/70 border-[#3B2820]/30 opacity-75'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <input
            type="checkbox"
            checked={slot.enabled}
            onChange={(e) => onChange({ ...slot, enabled: e.target.checked }, true)}
            className="w-4 h-4 accent-[#3B2820] cursor-pointer"
          />
          <span className="px-1.5 py-0.5 rounded-md bg-[#FFE7B3] border border-[#3B2820] text-[10px] font-black text-[#3B2820]">
            #{index + 1}
          </span>
          <select
            value={slot.provider}
            onChange={(e) => handleProviderSelect(e.target.value as ChatbotProvider)}
            className="px-2 py-1 rounded-lg bg-[#FFF8EE] border-2 border-[#3B2820] text-[12px] font-bold text-[#3B2820]"
          >
            {CHATBOT_PROVIDER_ORDER.map((id) => (
              <option key={id} value={id}>
                {CHATBOT_PROVIDER_PRESETS[id].label}
              </option>
            ))}
          </select>
          {envConfigured && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#EAF7E8] border border-[#78B671] text-[10px] font-black text-[#1D4B28]">
              .env
            </span>
          )}
          {slot.hasStoredKey && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#D9F0F6] border border-[#5B9EB0] text-[10px] font-black text-[#235463] inline-flex items-center gap-1">
              <KeyRound className="w-2.5 h-2.5" />
              <span>{msg.chatbotStoredKeyBadge}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePing}
            disabled={isPinging}
            className="px-2 py-1 rounded-lg border-2 border-[#3B2820] bg-[#FFF8EE] hover:bg-[#FFE7B3] text-[10px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Activity className="w-3 h-3" />
            <span>{isPinging ? msg.chatbotTestingProvider : msg.chatbotTestProviderBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onMove(index, -1)}
            disabled={index === 0}
            title={msg.chatbotMoveUpLabel}
            className="p-1 rounded-lg border border-[#3B2820]/30 hover:bg-[#F5E8D8] disabled:opacity-35 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5 text-[#3B2820]" />
          </button>
          <button
            type="button"
            onClick={() => onMove(index, 1)}
            disabled={index >= total - 1}
            title={msg.chatbotMoveDownLabel}
            className="p-1 rounded-lg border border-[#3B2820]/30 hover:bg-[#F5E8D8] disabled:opacity-35 cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5 text-[#3B2820]" />
          </button>
          {total > 1 && (
            <button
              type="button"
              onClick={() => onRemove(index)}
              title={msg.chatbotRemoveProviderLabel}
              className="p-1 rounded-lg border border-[#8E2536]/30 hover:bg-[#FAD7DC] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#8E2536]" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="space-y-0.5">
          <span className="block text-[10px] font-black text-[#7A5F52]">
            {msg.chatbotModelLabel}
          </span>
          <input
            type="text"
            value={slot.model}
            onChange={(e) => onChange({ ...slot, model: e.target.value })}
            placeholder={preset.defaultModel}
            className="w-full px-2 py-1 rounded-lg bg-white border-2 border-[#3B2820]/35 text-[11px] font-bold text-[#3B2820]"
          />
        </label>

        <label className="space-y-0.5">
          <span className="block text-[10px] font-black text-[#7A5F52]">
            {msg.chatbotBaseUrlLabel}
          </span>
          <input
            type="text"
            value={slot.baseUrl ?? ''}
            onChange={(e) => onChange({ ...slot, baseUrl: e.target.value })}
            placeholder={preset.defaultBaseUrl}
            className="w-full px-2 py-1 rounded-lg bg-white border-2 border-[#3B2820]/35 text-[11px] font-semibold text-[#3B2820]"
          />
        </label>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-black text-[#7A5F52]">
              {msg.chatbotApiKeyLabel}
            </span>
            {slot.hasStoredKey && (
              <button
                type="button"
                onClick={() =>
                  onChange({ ...slot, apiKey: '', hasStoredKey: false, clearApiKey: true }, true)
                }
                className="text-[10px] font-black text-[#8E2536] hover:underline cursor-pointer"
              >
                {msg.chatbotClearKeyBtn}
              </button>
            )}
          </div>
          <input
            type="password"
            value={slot.apiKey ?? ''}
            onChange={(e) =>
              onChange({ ...slot, apiKey: e.target.value, clearApiKey: false })
            }
            placeholder={apiKeyPlaceholder}
            className="w-full px-2 py-1 rounded-lg bg-white border-2 border-[#3B2820]/35 text-[11px] font-bold text-[#3B2820]"
          />
        </div>
      </div>

      {pingResult && (
        <div
          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-bold border ${
            pingResult.ok
              ? 'bg-[#EAF7E8] border-[#78B671] text-[#1D4B28]'
              : 'bg-[#FAD7DC]/70 border-[#C95C6E] text-[#8E2536]'
          }`}
        >
          {pingResult.ok ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <XCircle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="truncate">
            {pingResult.ok
              ? `OK (${pingResult.latencyMs}ms) · ${pingResult.model} → “${pingResult.reply}”`
              : `${pingResult.error} (${pingResult.latencyMs}ms)`}
          </span>
        </div>
      )}
    </div>
  );
};
