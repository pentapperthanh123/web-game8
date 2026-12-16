import React from 'react';
import { useTranslation } from 'react-i18next';
import { STAGE_GUIDE_KEYWORDS } from '@shared/constants/services';
import { useSpaStore } from '../../store/spaStore';
import { GLASS_CARD, GLASS_CHIP, INK_TEXT, ROSE_GOLD_GRADIENT, ROSE_GOLD_TEXT } from './stageGlass';

/**
 * Top-left of the 9:16 frame (3% - 12%): shop name, open state with the number of guests in the salon,
 * and the free-comment keyword board (folds to one line from the admin "Đơn & Khách" tab).
 * TikTok LIVE compliant: free comment keywords only, no coin prices, no gift icons.
 */
export const StageBrandCard: React.FC = () => {
  const { t } = useTranslation();
  const isGuideVisible = useSpaStore((state) => state.snapshot.settings.isStageGuideVisible);
  const isPaused = useSpaStore((state) => state.snapshot.settings.isOrdersPaused);
  const guestCount = useSpaStore((state) => state.snapshot.queue.length + (state.snapshot.active ? 1 : 0));

  return (
    <div className={`absolute top-[3%] left-4 w-[392px] max-h-[9%] px-3 py-2 overflow-hidden ${GLASS_CARD}`}>
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[22px] leading-none">🌸</span>
        <span className={`font-display font-bold text-[21px] leading-tight truncate ${INK_TEXT}`}>{t('stage.shopName', 'Tiệm Nail & Spa')}</span>
        <span className={`ml-auto shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 ${GLASS_CHIP} text-[14px] font-extrabold ${INK_TEXT}`}>
          <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-[#C9A6AE]' : 'bg-[#5CC48A] animate-pulse'}`} />
          {isPaused ? t('stage.closedNow', 'Tạm nghỉ') : t('stage.openNow', 'Mở cửa')}
          <span className="opacity-60">•</span>
          {t('stage.guestCount', '{{count}} khách', { count: guestCount })}
        </span>
      </div>
      {isGuideVisible ? (
        <div className="mt-1.5 grid grid-cols-3 gap-1">
          {STAGE_GUIDE_KEYWORDS.map(({ keyword }, index) => (
            <div key={keyword} className={`flex items-center gap-1 pl-[3px] pr-1.5 py-[3px] min-w-0 ${GLASS_CHIP}`}>
              {/* Menu number: commenting just this number books the service (see commentParser) */}
              <span className={`w-[19px] h-[19px] shrink-0 rounded-full ${ROSE_GOLD_GRADIENT} text-white text-[12.5px] font-black leading-[19px] text-center`}>
                {index + 1}
              </span>
              <span className={`font-display font-bold text-[14px] leading-tight truncate ${INK_TEXT}`}>{keyword}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className={`mt-1 text-[14px] font-extrabold truncate ${ROSE_GOLD_TEXT}`}>{t('stage.keywordHintCollapsed', '💬 Gõ số 1–{{max}} hoặc từ khóa để đặt lịch — miễn phí', { max: STAGE_GUIDE_KEYWORDS.length })}</div>
      )}
    </div>
  );
};
