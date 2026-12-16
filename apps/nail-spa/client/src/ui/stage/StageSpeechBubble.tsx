import React from 'react';
import { useSpaStore } from '../../store/spaStore';
import type { SpeechKind } from '@shared/core/types';

const KIND_ICON: Record<SpeechKind, string> = {
  greeting: '👋',
  chatbot: '🤖',
  order: '📝',
  done: '💖',
  system: '🌙',
};

/** Technician / AI Bot speech bubble (greetings, chatbot replies, order confirmations). */
export const StageSpeechBubble: React.FC = () => {
  const speech = useSpaStore((state) => state.snapshot.speech);
  const personaName = useSpaStore((state) => state.snapshot.settings.chatbot.personaName);
  if (!speech) return null;

  return (
    <div
      key={speech.id}
      className="absolute top-[100px] right-4 w-[330px] rounded-[22px] rounded-tr-[6px] bg-white/95 border-[3px] border-[var(--spa-ink)] shadow-[0_4px_0_var(--spa-ink)] px-3.5 py-2.5 animate-[bubble-in_0.35s_ease-out]"
    >
      <div className="text-[13px] font-black text-[var(--spa-primary)] uppercase tracking-wide">
        {KIND_ICON[speech.kind]} {personaName}
      </div>
      <div className="font-display font-bold text-[19px] leading-snug text-[var(--spa-ink)] break-words">{speech.text}</div>
    </div>
  );
};
