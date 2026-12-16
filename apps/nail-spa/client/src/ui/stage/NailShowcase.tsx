import React from 'react';
import { useTranslation } from 'react-i18next';
import { STAGE_DOCK } from '@shared/constants/stage';
import { getService } from '@shared/core/serviceProgress';
import type { CompletedCard } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';
import { GLASS_CARD, GLASS_CHIP, INK_TEXT, ROSE_GOLD_TEXT } from './stageGlass';

/** Thumb → pinky swatch heights, like a tiny hand of painted nails. */
const NAIL_SWATCH_HEIGHTS_PX = [14, 18, 20, 18, 15];

/** Bottom dock, right 38%: the latest finished hand / toe nail sets of today. */
export const NailShowcase: React.FC = () => {
  const { t } = useTranslation();
  const shelf = useSpaStore((state) => state.snapshot.nailShelf);
  const cards = shelf.slice(0, STAGE_DOCK.SHOWCASE_CARDS);
  const emptySlots = STAGE_DOCK.SHOWCASE_CARDS - cards.length;

  return (
    <div className={`h-full flex-[38] min-w-0 px-2.5 py-2 flex flex-col ${GLASS_CARD}`}>
      <span className={`font-display font-bold text-[16px] leading-tight ${INK_TEXT}`}>{t('stage.showcaseTitle', '💅 Mẫu vừa xong')}</span>
      <div className="mt-1.5 flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-1.5">
        {cards.map((card) => (
          <ShowcaseCard key={card.ticketId} card={card} />
        ))}
        {Array.from({ length: Math.max(0, emptySlots) }, (_, index) => (
          <div key={`empty_${index}`} className="rounded-xl border border-dashed border-[#C98C82]/40" />
        ))}
      </div>
    </div>
  );
};

const ShowcaseCard: React.FC<{ card: CompletedCard }> = ({ card }) => {
  const { t } = useTranslation();
  const service = getService(card.serviceId);
  return (
    <div className={`min-w-0 flex items-center gap-1.5 px-1.5 animate-[shelf-pop_0.45s_ease-out] ${GLASS_CHIP}`}>
      <div className="flex items-end gap-[2px] h-[22px] shrink-0">
        {service.colors.map((color, index) => (
          <span
            key={`${color}_${index}`}
            className="w-[7px] rounded-t-full border border-black/10"
            style={{ background: color, height: NAIL_SWATCH_HEIGHTS_PX[index] }}
          />
        ))}
      </div>
      <div className="min-w-0 leading-tight">
        <div className={`text-[12.5px] font-black truncate ${INK_TEXT}`}>{card.nickname}</div>
        <div className={`text-[11.5px] font-extrabold truncate ${ROSE_GOLD_TEXT}`}>
          {service.emoji} {t(`services.${service.id}`, service.id)}
        </div>
      </div>
    </div>
  );
};
