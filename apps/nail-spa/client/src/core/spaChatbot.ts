import { STAGE_GUIDE_KEYWORDS } from '@shared/constants/services';
import { translate } from '../i18n';
import { commentHasAnyPhrase } from '@shared/core/commentParser';
import type { ChatbotSettings, Language, Viewer } from '@shared/core/types';

/**
 * Rule-based host assistant ("AI Bot"): answers greetings, menu and price questions,
 * plus admin-defined FAQ entries. Runs fully offline, no API keys.
 */

const GREETING_PHRASES = ['xin chao', 'chao', 'hello', 'hi', 'helo', 'alo'];
const MENU_PHRASES = ['menu', 'dich vu', 'gia', 'bao nhieu', 'price', 'how', 'lam sao', 'cach nao'];
const THANKS_PHRASES = ['cam on', 'thanks', 'thank you', 'dep qua', 'xinh qua', 'love'];

interface ChatbotIntent {
  phrases: string[];
  replyKey: string;
  fallback: string;
}

const BUILT_IN_INTENTS: ChatbotIntent[] = [
  { phrases: MENU_PHRASES, replyKey: 'chatbot.menuReply', fallback: 'Mọi dịch vụ đều miễn phí: bình luận {{keywords}} nha!' },
  { phrases: GREETING_PHRASES, replyKey: 'chatbot.greetReply', fallback: 'Chào {{name}} ơi! Bình luận "nail hong" để làm móng nha 💅' },
  { phrases: THANKS_PHRASES, replyKey: 'chatbot.thanksReply', fallback: 'Cảm ơn {{name}} nhiều nha 💖' },
];

export class SpaChatbot {
  private lastReplyAtByViewer = new Map<string, number>();
  private lastGlobalReplyAt = 0;

  public reply(viewer: Viewer, text: string, settings: ChatbotSettings, language: Language, nowMs: number): string | null {
    if (this.isCoolingDown(viewer.id, settings.replyCooldownMs, nowMs)) return null;
    const answer = this.findAnswer(viewer, text, settings, language);
    if (!answer) return null;
    this.lastReplyAtByViewer.set(viewer.id, nowMs);
    this.lastGlobalReplyAt = nowMs;
    return answer;
  }

  private isCoolingDown(viewerId: string, cooldownMs: number, nowMs: number): boolean {
    const globalGapMs = cooldownMs / 3;
    if (nowMs - this.lastGlobalReplyAt < globalGapMs) return true;
    const lastForViewer = this.lastReplyAtByViewer.get(viewerId) ?? 0;
    return nowMs - lastForViewer < cooldownMs;
  }

  private findAnswer(viewer: Viewer, text: string, settings: ChatbotSettings, language: Language): string | null {
    const customFaq = settings.faqs.find((faq) => faq.keyword.trim() && commentHasAnyPhrase(text, [faq.keyword]));
    if (customFaq) return customFaq.reply.replace('{name}', viewer.nickname);

    const intent = BUILT_IN_INTENTS.find((candidate) => commentHasAnyPhrase(text, candidate.phrases));
    if (!intent) return null;
    const keywords = STAGE_GUIDE_KEYWORDS.slice(0, 3)
      .map((entry, index) => `"${index + 1}" (${entry.keyword})`)
      .join(', ');
    return translate(language, intent.replyKey, intent.fallback, {
      name: viewer.nickname,
      keywords,
      persona: settings.personaName,
    });
  }
}
