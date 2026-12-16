import React from 'react';
import { useTranslation } from 'react-i18next';
import { Power, Users, Zap } from 'lucide-react';
import { BOT_PACE_ORDER } from '../../core/autoBot';
import { SERVICE_CATEGORY_FILTERS } from '../../constants/services';
import { queueEngine } from '../../core/spaRuntime';
import type { BotPace, ServiceCategoryFilter } from '../../core/types';
import { getServicesByFilter } from '../../core/virtualGuests';
import { useAdminStore } from '../../store/adminStore';
import { useSpaStore } from '../../store/spaStore';
import { setBotFilter, setBotPace, toggleAutoBot } from '../adminActions';
import { PanelCard, Segmented } from '../controls/ToggleChip';

/** Auto-Bot Spa: 1-click test orders by category, plus a bot that keeps sending viewer comments. */
export const AutoBotSpaPanel: React.FC = () => {
  const { t } = useTranslation();
  const botFilter = useAdminStore((state) => state.botFilter);
  const botPace = useAdminStore((state) => state.botPace);
  const isBotRunning = useAdminStore((state) => state.isBotRunning);
  const isPaused = useSpaStore((state) => state.snapshot.settings.isOrdersPaused);
  const services = getServicesByFilter(botFilter);

  return (
    <PanelCard
      icon={Zap}
      title={t('admin.bot.title', 'Auto-Bot Spa (1-Click Order)')}
      subtitle={isPaused ? t('admin.bot.pausedHint', 'Đang Nghỉ Live — đơn test sẽ bị bỏ qua') : t('admin.bot.subtitle', 'Bấm 1 chạm để đẩy đơn test ngay')}
      actions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => queueEngine.enqueueBulkTestOrders(4)}
            className="spa-btn px-2 py-1 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer bg-[#FAD1E0] hover:bg-[#F5BDD2] text-[#3D1F2C]"
          >
            <Users className="w-3 h-3" />
            {t('admin.bot.addFour', '+4 Khách Vào Chờ')}
          </button>
          <button
            type="button"
            onClick={toggleAutoBot}
            aria-pressed={isBotRunning}
            className={`spa-btn px-2.5 py-1 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer ${isBotRunning ? 'bg-[#CBEAD2] text-[#245B3A]' : 'bg-[#FFFDFB] text-[#7A5A66]'}`}
          >
            <Power className="w-3 h-3" />
            {isBotRunning ? t('admin.bot.stop', 'Tắt Bot') : t('admin.bot.start', 'Bật Bot')}
          </button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<ServiceCategoryFilter> options={SERVICE_CATEGORY_FILTERS} value={botFilter} getLabel={(option) => t(`categories.${option}`, option)} onChange={setBotFilter} />
        <Segmented<BotPace> options={BOT_PACE_ORDER} value={botPace} getLabel={(option) => t(`pace.${option}`, option)} onChange={setBotPace} />
      </div>
      <div className="grid grid-cols-3 xl:grid-cols-4 gap-1.5">
        {services.map((service) => (
          <button
            key={service.id}
            type="button"
            onClick={() => queueEngine.enqueueTestOrder(service.id)}
            className="spa-btn bg-white hover:bg-[#FFF0F5] px-2 py-1.5 text-left cursor-pointer min-w-0"
          >
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-base leading-none">{service.emoji}</span>
              <span className="font-display font-bold text-[12px] text-[#3D1F2C] truncate">{t(`services.${service.id}`, service.id)}</span>
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              {service.category === 'nail' &&
                service.colors.map((color, index) => <span key={`${color}_${index}`} className="w-2 h-2 rounded-full border border-black/15" style={{ background: color }} />)}
              <span className="text-[10px] font-extrabold text-[#8A6673] truncate">“{service.keywords[0]}”</span>
            </div>
          </button>
        ))}
      </div>
    </PanelCard>
  );
};
