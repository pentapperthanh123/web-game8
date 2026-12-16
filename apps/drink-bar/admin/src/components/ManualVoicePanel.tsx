import React, { useState } from 'react';
import { History, MessageSquareQuote, Send, Volume2, VolumeX } from 'lucide-react';
import {
  DRINK_BAR_STORAGE_KEYS,
  GAMEPLAY_LIMITS,
} from '@shared/config';
import { getMessages } from '@shared/i18n';
import type { Language } from '@shared/types';
import { triggerSpeakCustomText } from '../services/adminBridge';

interface ManualVoicePanelProps {
  language: Language;
  ttsEnabled: boolean;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function loadSavedHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(DRINK_BAR_STORAGE_KEYS.MANUAL_TTS_HISTORY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return isStringArray(parsed)
      ? parsed.slice(0, GAMEPLAY_LIMITS.MANUAL_TTS_HISTORY_LIMIT)
      : [];
  } catch {
    return [];
  }
}

function persistHistory(items: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DRINK_BAR_STORAGE_KEYS.MANUAL_TTS_HISTORY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export const ManualVoicePanel: React.FC<ManualVoicePanelProps> = ({
  language,
  ttsEnabled,
}) => {
  const [speechInput, setSpeechInput] = useState<string>('');
  const [showBubble, setShowBubble] = useState<boolean>(true);
  const [recentPhrases, setRecentPhrases] = useState<string[]>(loadSavedHistory);

  const msg = getMessages(language);
  const presets = msg.manualTtsPresets;
  const trimmedInput = speechInput.trim();

  const speakAndRemember = (rawText: string, clearInputAfterSend: boolean) => {
    const clean = rawText.trim().slice(0, GAMEPLAY_LIMITS.MANUAL_TTS_MAX_CHARS).trim();
    if (!clean) return;
    triggerSpeakCustomText(clean, showBubble);
    setRecentPhrases((prev) => {
      const next = [clean, ...prev.filter((item) => item !== clean)].slice(
        0,
        GAMEPLAY_LIMITS.MANUAL_TTS_HISTORY_LIMIT
      );
      persistHistory(next);
      return next;
    });
    if (clearInputAfterSend) {
      setSpeechInput('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    speakAndRemember(speechInput, true);
  };

  return (
    <section className="bar-panel p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[#3B2820]/12">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[12px] bg-[#F4A6BE] border-[2.5px] border-[#3B2820] flex items-center justify-center shrink-0">
            <Volume2 className="w-4 h-4 text-[#3B2820]" strokeWidth={2.6} />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-[15px] leading-tight text-[#3B2820] truncate">
              {msg.manualTtsTitle}
            </h2>
            <p className="text-[11px] font-bold text-[#7A5F52] truncate">
              {msg.manualTtsSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowBubble((prev) => !prev)}
          aria-pressed={showBubble}
          className={`px-2.5 py-1 rounded-full border-[1.5px] border-[#3B2820] text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer transition-colors ${
            showBubble
              ? 'bg-[#CBEAD2] text-[#245B3A]'
              : 'bg-[#EFE0CC] text-[#7A5F52]'
          }`}
        >
          <MessageSquareQuote className="w-3 h-3 shrink-0" />
          <span>{msg.manualTtsShowBubbleLabel}</span>
        </button>
      </div>

      {!ttsEnabled && (
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-[#FAD7DC] border-[1.5px] border-[#8E2536]/40 text-[11px] font-black text-[#8E2536]">
          <VolumeX className="w-3.5 h-3.5 shrink-0" />
          <span>{msg.manualTtsMutedWarning}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={speechInput}
            maxLength={GAMEPLAY_LIMITS.MANUAL_TTS_MAX_CHARS}
            onChange={(e) => setSpeechInput(e.target.value)}
            placeholder={msg.manualTtsPlaceholder}
            className="w-full rounded-[12px] bg-[#FFFDF9] border-2 border-[#3B2820] px-3 py-1.5 pr-12 text-[12px] font-bold text-[#3B2820] placeholder:text-[#9A7F70] focus:outline-none focus:ring-2 focus:ring-[#F48BA3]"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-[#9A7F70] pointer-events-none">
            {speechInput.length}/{GAMEPLAY_LIMITS.MANUAL_TTS_MAX_CHARS}
          </span>
        </div>

        <button
          type="submit"
          disabled={!trimmedInput}
          className="bar-btn bg-[#F7C95B] hover:bg-[#F3BC3E] disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-1.5 text-[12px] font-black text-[#3B2820] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{msg.btnSpeakNow}</span>
        </button>
      </form>

      <div className="space-y-1.5">
        <p className="text-[10px] font-black uppercase tracking-wide text-[#7A5F52]">
          {msg.manualTtsPresetsLabel}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => speakAndRemember(phrase, false)}
              className="px-2.5 py-1 rounded-full bg-[#F9EFE2] hover:bg-[#FFF1C2] border-[1.5px] border-[#3B2820]/40 text-[10.5px] font-extrabold text-[#3B2820] text-left cursor-pointer transition-colors"
            >
              {phrase}
            </button>
          ))}
        </div>
      </div>

      {recentPhrases.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-[#3B2820]/10">
          <p className="text-[10px] font-black uppercase tracking-wide text-[#7A5F52] inline-flex items-center gap-1">
            <History className="w-3 h-3" />
            <span>{msg.manualTtsRecentLabel}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recentPhrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => speakAndRemember(phrase, false)}
                className="px-2.5 py-0.5 rounded-full bg-[#FFFDF9] hover:bg-[#D9F0F6] border-[1.5px] border-[#3B2820]/35 text-[10.5px] font-bold text-[#3B2820] max-w-full truncate cursor-pointer transition-colors"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
