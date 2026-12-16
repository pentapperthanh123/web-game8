import React from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, History, Route } from 'lucide-react';
import { getService } from '@shared/core/serviceProgress';
import type { GraphicsLevel } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';
import { toggleSetting, updateSettings } from '../adminActions';
import { PanelCard, Segmented, ToggleChip } from '../controls/ToggleChip';
import { CharacterModelCard } from './CharacterModelCard';
import { TechnicianClipCard } from './TechnicianClipCard';

const GRAPHICS_LEVELS: GraphicsLevel[] = ['eco', 'high'];
const LOCALE_BY_LANGUAGE = { vi: 'vi-VN', en: 'en-US' } as const;

/** FPS of the game client window that runs the engine (sampled there once a second). */
function useHostFps(): number | null {
  const fps = useSpaStore((state) => state.telemetry.fps);
  const lastStateAt = useSpaStore((state) => state.lastStateAt);
  return lastStateAt > 0 && fps > 0 ? fps : null;
}

const PerformanceCard: React.FC = () => {
  const { t } = useTranslation();
  const fps = useHostFps();
  const graphicsLevel = useSpaStore((state) => state.snapshot.settings.graphicsLevel);
  const isNavDebugVisible = useSpaStore((state) => state.snapshot.settings.isNavDebugVisible);

  return (
    <PanelCard icon={Gauge} title={t('admin.system.title', 'Hệ Thống')} subtitle={t('admin.system.subtitle', 'Khóa 30 FPS, khung 720x1280')}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="px-3 py-1 rounded-xl bg-[#1F1A1C] text-[#B8FFCF] font-mono text-[13px] font-bold">
          {fps === null ? t('admin.system.fpsUnknown', 'FPS —') : t('admin.system.fps', 'FPS {{fps}}', { fps })}
        </div>
        <Segmented<GraphicsLevel>
          options={GRAPHICS_LEVELS}
          value={graphicsLevel}
          getLabel={(level) => t(`admin.system.graphics.${level}`, level)}
          onChange={(level) => updateSettings({ graphicsLevel: level })}
        />
        <ToggleChip
          icon={Route}
          label={t('admin.system.navDebug', 'Hiện Khung Va Chạm (Debug)')}
          isActive={isNavDebugVisible}
          activeTone="pink"
          onClick={() => toggleSetting('isNavDebugVisible')}
        />
      </div>
    </PanelCard>
  );
};

const ServedLogCard: React.FC = () => {
  const { t } = useTranslation();
  const completed = useSpaStore((state) => state.snapshot.completed);
  const servedCount = useSpaStore((state) => state.snapshot.servedCount);
  const language = useSpaStore((state) => state.snapshot.settings.language);

  return (
    <PanelCard icon={History} title={t('admin.system.logTitle', 'Lịch sử khách đã phục vụ')} subtitle={t('admin.system.logTotal', 'Tổng: {{count}} khách', { count: servedCount })}>
      {completed.length === 0 ? (
        <p className="text-[11px] font-extrabold text-[#7A5F52]">{t('admin.system.logEmpty', 'Chưa có khách nào xong trong phiên này.')}</p>
      ) : (
        <ul className="space-y-1">
          {completed.map((card) => {
            const service = getService(card.serviceId);
            return (
              <li key={card.ticketId} className="flex items-center gap-2 text-[11px] font-extrabold text-[#3B2820]">
                <span className="w-12 shrink-0 text-[#7A5F52]">
                  {new Date(card.finishedAt).toLocaleTimeString(LOCALE_BY_LANGUAGE[language], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="truncate">{card.nickname}</span>
                <span className="ml-auto shrink-0">
                  {service.emoji} {t(`services.${service.id}`, service.id)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </PanelCard>
  );
};

/** "Hệ Thống & Lịch Sử": FPS, graphics level, served log, character / model and the clip tester. */
export const SystemTab: React.FC = () => (
  <>
    <PerformanceCard />
    <ServedLogCard />
    <CharacterModelCard />
    <TechnicianClipCard />
  </>
);
