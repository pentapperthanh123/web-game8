import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, History } from 'lucide-react';
import { getService } from '../../core/serviceProgress';
import type { GraphicsLevel } from '../../core/types';
import { debugStats } from '../../scene/debugStats';
import { useAdminStore } from '../../store/adminStore';
import { useSpaStore } from '../../store/spaStore';
import { updateSettings } from '../adminActions';
import { PanelCard, Segmented } from '../controls/ToggleChip';
import { CharacterModelCard } from './CharacterModelCard';
import { ChatbotTab } from './ChatbotTab';
import { TechnicianClipCard } from './TechnicianClipCard';
import { ThemeAmbianceCard } from './ThemeAmbianceCard';

const FPS_REFRESH_MS = 1000;
const GRAPHICS_LEVELS: GraphicsLevel[] = ['eco', 'high'];
const LOCALE_BY_LANGUAGE = { vi: 'vi-VN', en: 'en-US' } as const;

/** FPS of the admin preview (the stage canvas samples it once a second; none while the preview is hidden). */
function usePreviewFps(): number | null {
  const isPreviewVisible = useAdminStore((state) => state.isPreviewVisible);
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!isPreviewVisible) {
      setFps(null);
      return undefined;
    }
    const timer = setInterval(() => setFps(debugStats.fps || null), FPS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [isPreviewVisible]);
  return fps;
}

const PerformanceCard: React.FC = () => {
  const { t } = useTranslation();
  const fps = usePreviewFps();
  const graphicsLevel = useSpaStore((state) => state.snapshot.settings.graphicsLevel);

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
        <p className="text-[11px] font-extrabold text-[#8A6673]">{t('admin.system.logEmpty', 'Chưa có khách nào xong trong phiên này.')}</p>
      ) : (
        <ul className="space-y-1">
          {completed.map((card) => {
            const service = getService(card.serviceId);
            return (
              <li key={card.ticketId} className="flex items-center gap-2 text-[11px] font-extrabold text-[#3D1F2C]">
                <span className="w-12 shrink-0 text-[#8A6673]">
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

/** "Hệ Thống & Lịch Sử": FPS, graphics level, served log, then the look / character / chatbot settings. */
export const SystemTab: React.FC = () => (
  <>
    <PerformanceCard />
    <ServedLogCard />
    <ThemeAmbianceCard />
    <CharacterModelCard />
    <TechnicianClipCard />
    <ChatbotTab />
  </>
);
