import React from 'react';
import { useTranslation } from 'react-i18next';
import { getService, getSessionProgress, resolveStep } from '@shared/core/serviceProgress';
import { useNow } from '../../hooks/useNow';
import { selectActive, useSpaStore } from '../../store/spaStore';
import { GLASS_CARD, INK_TEXT, ROSE_GOLD_GRADIENT, ROSE_GOLD_TEXT } from './stageGlass';
import { ViewerAvatar } from './ViewerAvatar';

const PROGRESS_REFRESH_MS = 250;
const AVATAR_SIZE_PX = 46;

/** Top-right of the 9:16 frame: who is in the chair, the service and the step (e.g. "Sơn gel (3/4)"). */
export const LiveActivityPill: React.FC = () => {
  const { t } = useTranslation();
  const active = useSpaStore(selectActive);
  const now = useNow(PROGRESS_REFRESH_MS, Boolean(active));

  if (!active) {
    return (
      <div className={`absolute top-[3%] right-4 w-[276px] px-3 py-2.5 ${GLASS_CARD}`}>
        <div className={`font-display font-bold text-[17px] leading-tight ${INK_TEXT}`}>{t('stage.liveIdleTitle', '✨ Sẵn sàng đón khách')}</div>
        <div className={`text-[14px] font-extrabold leading-tight ${ROSE_GOLD_TEXT}`}>{t('stage.liveIdleHint', 'Gõ "nail hong" để lên ghế ngay!')}</div>
      </div>
    );
  }

  const service = getService(active.customer.serviceId);
  const progress = getSessionProgress(active, now);
  const step = resolveStep(service, progress);

  return (
    <div className={`absolute top-[3%] right-4 w-[276px] px-2.5 py-2 flex items-center gap-2 ${GLASS_CARD}`}>
      <ViewerAvatar nickname={active.customer.viewer.nickname} avatarUrl={active.customer.viewer.avatarUrl} sizePx={AVATAR_SIZE_PX} />
      <div className="flex-1 min-w-0">
        <div className={`font-display font-bold text-[17px] leading-tight truncate ${INK_TEXT}`}>
          ✨ @{active.customer.viewer.nickname}
          {active.customer.isVip && <span className="ml-1 text-[13px]">👑</span>}
        </div>
        <div className={`flex items-center gap-1 text-[14px] font-extrabold leading-tight ${ROSE_GOLD_TEXT}`}>
          <span className="truncate">
            {service.emoji} {t(`steps.${step.stepId}`, step.stepId)}
          </span>
          {/* The step count never truncates, the step name does */}
          <span className="shrink-0">
            ({step.stepIndex + 1}/{service.steps.length})
          </span>
        </div>
        <div className="mt-1 h-[6px] rounded-full bg-white/70 overflow-hidden">
          <div className={`h-full w-full origin-left ${ROSE_GOLD_GRADIENT} transition-transform duration-200 ease-linear`} style={{ transform: `scaleX(${progress})` }} />
        </div>
      </div>
    </div>
  );
};
