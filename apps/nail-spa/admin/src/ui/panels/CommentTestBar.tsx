import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, Send, Shuffle } from 'lucide-react';
import { TEST_COMMENT_SAMPLES } from '@shared/constants/services';
import { STORAGE_KEYS } from '@shared/constants/stage';
import { normalizeComment } from '@shared/core/commentParser';
import { loadText, saveText } from '@shared/core/settingsStorage';
import { createRandomNickname } from '@shared/core/virtualGuests';
import { useSpaStore } from '../../store/spaStore';
import { sendTestComment } from '../adminActions';

const TEST_VIEWER_ID_PREFIX = 'test_';
const RECENT_LOG_COUNT = 3;

/** Thanh Test Bình Luận Khán Giả: send a fake viewer comment through the real comment parser. */
export const CommentTestBar: React.FC = () => {
  const { t } = useTranslation();
  const [nickname, setNickname] = useState(() => loadText(STORAGE_KEYS.TEST_VIEWER_NAME, createRandomNickname()));
  const [comment, setComment] = useState('');
  // Select the stable array, slice outside the selector (a new array per call would loop renders)
  const commentLog = useSpaStore((state) => state.snapshot.commentLog);
  const recentComments = commentLog.slice(0, RECENT_LOG_COUNT);

  const handleRename = () => {
    const next = createRandomNickname();
    setNickname(next);
    saveText(STORAGE_KEYS.TEST_VIEWER_NAME, next);
  };

  const sendComment = (text: string) => {
    const cleanName = nickname.trim() || createRandomNickname();
    if (!text.trim()) return;
    saveText(STORAGE_KEYS.TEST_VIEWER_NAME, cleanName);
    const viewer = { id: `${TEST_VIEWER_ID_PREFIX}${normalizeComment(cleanName).replace(/\s+/g, '_')}`, nickname: cleanName };
    sendTestComment(viewer, text);
    setComment('');
  };

  return (
    <section className="bar-panel px-3.5 py-3 space-y-2">
      <div className="flex items-center gap-1.5">
        <MessageCircle className="w-4 h-4 text-[#C5834B] shrink-0" />
        <span className="font-display font-bold text-[12px] uppercase tracking-wide text-[#3B2820]">{t('admin.test.title', 'Thử Cú Pháp Chat')}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          placeholder={t('admin.test.namePlaceholder', 'Tên khán giả')}
          className="w-[150px] px-2 py-1.5 rounded-xl border-2 border-[#3B2820] bg-white text-[11px] font-extrabold outline-none focus:ring-2 focus:ring-[#F7C95B]"
        />
        <button type="button" onClick={handleRename} className="bar-btn bg-[#FFF1C2] hover:bg-[#FCE397] px-2 py-1 text-[11px] font-black text-[#6B4A00] inline-flex items-center gap-1 cursor-pointer shrink-0">
          <Shuffle className="w-3 h-3" /> {t('admin.test.rename', 'Đổi tên')}
        </button>
        <input
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && sendComment(comment)}
          placeholder={t('admin.test.commentPlaceholder', 'Gõ bình luận: nail hong, goi dau bo ket, spa mat na…')}
          className="flex-1 min-w-0 px-2 py-1.5 rounded-xl border-2 border-[#3B2820] bg-white text-[11px] font-extrabold outline-none focus:ring-2 focus:ring-[#F7C95B]"
        />
        <button type="button" onClick={() => sendComment(comment)} className="bar-btn bg-[#F5C0C8] hover:bg-[#F09AA9] px-3 py-1 text-[11px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer shrink-0">
          <Send className="w-3 h-3" /> {t('admin.test.send', 'Gửi Comment')}
        </button>
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {TEST_COMMENT_SAMPLES.map((sample) => (
          <button key={sample} type="button" onClick={() => sendComment(sample)} className="px-2 py-0.5 rounded-full bg-white border-[1.5px] border-[#D8C2B0] hover:border-[#C5834B] text-[10.5px] font-extrabold text-[#3B2820] cursor-pointer">
            {sample}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 min-w-0">
          {recentComments.map((entry) => (
            <span key={entry.id} className={`text-[10px] font-extrabold truncate max-w-[180px] ${entry.matchedServiceId ? 'text-[#245B3A]' : 'text-[#7A5F52]'}`}>
              {entry.matchedServiceId ? '✓' : '·'} {entry.nickname}: {entry.text}
            </span>
          ))}
        </span>
      </div>
    </section>
  );
};
