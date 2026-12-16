import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, MessageSquareText, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_CHATBOT_REPLY_COOLDOWN_MS } from '@shared/core/settingsStorage';
import type { ChatbotFaq } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';
import { toggleSetting, updateChatbot } from '../adminActions';
import { PanelCard, ToggleChip } from '../controls/ToggleChip';

const COOLDOWN = { MIN_MS: 2000, MAX_MS: 20000, STEP_MS: 1000 } as const;
const MS_PER_SECOND = 1000;

/** AI Chatbot tab: persona, reply cooldown, custom keyword → reply FAQ and the reply log. */
export const ChatbotTab: React.FC = () => {
  const { t } = useTranslation();
  const settings = useSpaStore((state) => state.snapshot.settings);
  const chatbotLog = useSpaStore((state) => state.snapshot.chatbotLog);
  const chatbot = settings.chatbot;

  return (
    <>
      <PanelCard
        icon={Bot}
        title={t('admin.chatbot.title', 'AI Chatbot (tự trả lời bình luận)')}
        subtitle={t('admin.chatbot.subtitle', 'Chạy offline: chào hỏi, menu, câu hỏi giá — luôn nhắc dịch vụ miễn phí')}
        actions={<ToggleChip icon={Bot} label={settings.isChatbotEnabled ? t('admin.chatbot.on', 'Đang bật') : t('admin.chatbot.off', 'Đang tắt')} isActive={settings.isChatbotEnabled} activeTone="sky" onClick={() => toggleSetting('isChatbotEnabled')} />}
      >
        <label className="flex items-center gap-2 text-[11px] font-black text-[#7A5F52]">
          {t('admin.chatbot.persona', 'Tên nhân viên')}
          <input
            value={chatbot.personaName}
            onChange={(event) => updateChatbot({ personaName: event.target.value })}
            className="flex-1 px-2 py-1 rounded-lg border-2 border-[#3B2820] bg-white text-[11px] font-extrabold outline-none"
          />
        </label>
        <label className="flex items-center gap-2 text-[11px] font-black text-[#7A5F52]">
          {t('admin.chatbot.cooldown', 'Giãn cách trả lời')}
          <input
            type="range"
            min={COOLDOWN.MIN_MS}
            max={COOLDOWN.MAX_MS}
            step={COOLDOWN.STEP_MS}
            value={chatbot.replyCooldownMs || DEFAULT_CHATBOT_REPLY_COOLDOWN_MS}
            onChange={(event) => updateChatbot({ replyCooldownMs: Number(event.target.value) })}
            className="flex-1 accent-[#F7C95B]"
          />
          <span className="w-10 text-right text-[#3B2820]">{Math.round(chatbot.replyCooldownMs / MS_PER_SECOND)}s</span>
        </label>
      </PanelCard>
      <FaqEditor faqs={chatbot.faqs} />
      <PanelCard icon={MessageSquareText} title={t('admin.chatbot.logTitle', 'Câu trả lời gần đây')}>
        {chatbotLog.length === 0 && <p className="text-[11px] font-extrabold text-[#7A5F52]">{t('admin.chatbot.logEmpty', 'Chưa có câu trả lời nào — thử gửi "xin chao" hoặc "menu".')}</p>}
        <ul className="space-y-1">
          {chatbotLog.map((entry) => (
            <li key={entry.id} className="text-[11px] font-extrabold text-[#3B2820] rounded-lg bg-[#F9EFE2] px-2 py-1">
              {entry.text}
            </li>
          ))}
        </ul>
      </PanelCard>
    </>
  );
};

const FaqEditor: React.FC<{ faqs: ChatbotFaq[] }> = ({ faqs }) => {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const [reply, setReply] = useState('');

  const addFaq = () => {
    if (!keyword.trim() || !reply.trim()) return;
    updateChatbot({ faqs: [...faqs, { id: `faq_${Date.now()}`, keyword: keyword.trim(), reply: reply.trim() }] });
    setKeyword('');
    setReply('');
  };

  return (
    <PanelCard icon={Plus} title={t('admin.chatbot.faqTitle', 'Câu trả lời theo từ khóa')} subtitle={t('admin.chatbot.faqHint', 'Dùng {name} để chèn tên khán giả')}>
      <div className="flex gap-1.5">
        <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={t('admin.chatbot.faqKeyword', 'Từ khóa (vd: mo cua)')} className="w-[140px] px-2 py-1 rounded-lg border-2 border-[#3B2820] bg-white text-[11px] font-extrabold outline-none" />
        <input value={reply} onChange={(event) => setReply(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && addFaq()} placeholder={t('admin.chatbot.faqReply', 'Câu trả lời')} className="flex-1 px-2 py-1 rounded-lg border-2 border-[#3B2820] bg-white text-[11px] font-extrabold outline-none" />
        <button type="button" onClick={addFaq} className="bar-btn bg-[#CBEAD2] px-2 py-1 text-[11px] font-black text-[#245B3A] cursor-pointer">
          {t('admin.chatbot.faqAdd', 'Thêm')}
        </button>
      </div>
      <ul className="space-y-1">
        {faqs.map((faq) => (
          <li key={faq.id} className="flex items-center gap-2 text-[11px] font-extrabold rounded-lg bg-white border border-[#D8C2B0] px-2 py-1">
            <span className="text-[#C5834B] shrink-0">“{faq.keyword}”</span>
            <span className="flex-1 text-[#3B2820] truncate">{faq.reply}</span>
            <button type="button" aria-label={t('admin.chatbot.faqRemove', 'Xóa')} onClick={() => updateChatbot({ faqs: faqs.filter((item) => item.id !== faq.id) })} className="text-[#B3263A] cursor-pointer">
              <Trash2 className="w-3 h-3" />
            </button>
          </li>
        ))}
      </ul>
    </PanelCard>
  );
};
