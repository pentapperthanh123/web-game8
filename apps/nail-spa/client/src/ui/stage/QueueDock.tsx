import React from 'react';
import { useTranslation } from 'react-i18next';
import { STAGE_DOCK } from '@shared/constants/stage';
import { getService } from '@shared/core/serviceProgress';
import { useNow } from '../../hooks/useNow';
import { selectQueue, useSpaStore } from '../../store/spaStore';
import { GLASS_CARD, GLASS_CHIP, INK_TEXT, ROSE_GOLD_TEXT } from './stageGlass';
import { ViewerAvatar } from './ViewerAvatar';

const STATUS_REFRESH_MS = 1000;
const AVATAR_SIZE_PX = 44;

/** Bottom dock, left 62%: the next guests with their service and whether they are walking in or seated. */
export const QueueDock: React.FC = () => {
  const { t } = useTranslation();
  const queue = useSpaStore(selectQueue);
  const now = useNow(STATUS_REFRESH_MS, queue.length > 0);
  const visible = queue.slice(0, STAGE_DOCK.QUEUE_CARDS);
  const hiddenCount = queue.length - visible.length;

  return (
    <div className={`h-full flex-[62] min-w-0 px-2.5 py-2 flex flex-col ${GLASS_CARD}`}>
      <div className="flex items-center justify-between">
        <span className={`font-display font-bold text-[16px] leading-tight ${INK_TEXT}`}>{t('stage.queueTitle', 'Hàng chờ')}</span>
        <span className={`text-[14px] font-extrabold ${ROSE_GOLD_TEXT}`}>{hiddenCount > 0 ? `+${hiddenCount}` : queue.length}</span>
      </div>
      {visible.length === 0 ? (
        <div className={`flex-1 flex items-center justify-center text-center text-[15px] font-extrabold ${ROSE_GOLD_TEXT}`}>
          {t('stage.queueEmpty', 'Chưa có ai — vào nhanh nè!')}
        </div>
      ) : (
        <div className="mt-1.5 flex-1 min-h-0 grid grid-cols-4 gap-1.5">
          {visible.map((customer) => {
            const isEntering = now - customer.queuedAt < STAGE_DOCK.ENTERING_MS;
            return (
              <div key={customer.ticketId} className={`min-w-0 flex flex-col items-center justify-center gap-0.5 px-1 ${GLASS_CHIP}`}>
                <div className="relative">
                  <ViewerAvatar nickname={customer.viewer.nickname} avatarUrl={customer.viewer.avatarUrl} sizePx={AVATAR_SIZE_PX} />
                  <span className="absolute -right-1.5 -bottom-1 text-[17px] leading-none">{getService(customer.serviceId).emoji}</span>
                  {customer.isVip && <span className="absolute -left-1 -top-1.5 text-[13px] leading-none">👑</span>}
                </div>
                <span className={`w-full text-center text-[13px] font-extrabold leading-tight truncate ${INK_TEXT}`}>{customer.viewer.nickname}</span>
                <span
                  className={`px-1.5 rounded-full text-[11.5px] font-black leading-[17px] ${
                    isEntering ? 'bg-[#FDE3C8] text-[#9A5B2E]' : 'bg-[#F6D6DF] text-[#8E4A5C]'
                  }`}
                >
                  {isEntering ? t('stage.statusEntering', 'Đang vào') : t('stage.statusWaiting', 'Đang chờ')}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
