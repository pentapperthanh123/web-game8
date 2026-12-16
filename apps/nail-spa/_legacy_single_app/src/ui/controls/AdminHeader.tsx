import React from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  Bot,
  Camera,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Globe,
  Hand,
  ListChecks,
  MessageSquareText,
  PanelBottom,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  SkipForward,
  Sparkles,
  UserCheck,
  UserX,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { queueEngine } from '../../core/spaRuntime';
import { getService } from '../../core/serviceProgress';
import type { Language } from '../../core/types';
import { useNow } from '../../hooks/useNow';
import { SUPPORTED_LANGUAGES } from '../../i18n';
import { useAdminStore } from '../../store/adminStore';
import { useSpaStore } from '../../store/spaStore';
import { toggleSetting, updateCamera, updateSettings } from '../adminActions';
import { LiveConnectButton } from './LiveConnectButton';
import { ToggleChip } from './ToggleChip';

/** Top of the left column: brand, LIVE connection, language, toggles, counters and quick actions. */
export const AdminHeader: React.FC = () => {
  const { t } = useTranslation();
  return (
    <header className="shrink-0 px-3.5 py-2 bg-[#FFF6F9] border-b-[2.5px] border-[#5A3646] space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[12px] bg-[#F49AC1] border-[2.5px] border-[#5A3646] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#5A3646]" strokeWidth={2.6} />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-base leading-tight text-[#3D1F2C] truncate">{t('admin.title', 'Nail & Spa — Bảng Điều Khiển')}</h1>
            <p className="text-[10px] font-extrabold text-[#8A6673] truncate">{t('admin.subtitle', 'Gội đầu · Làm nail · Đắp mặt nạ — đặt lịch bằng bình luận miễn phí')}</p>
          </div>
          <LiveConnectButton />
        </div>
        <HeaderToggles />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <StatusChips />
        <QuickActions />
      </div>
    </header>
  );
};

const LanguageSwitch: React.FC = () => {
  const { t } = useTranslation();
  const language = useSpaStore((state) => state.snapshot.settings.language);
  return (
    <div title={t('admin.languageTitle', 'Ngôn ngữ hiển thị & giọng chatbot')} className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-[#FBEFF3] border-2 border-[#5A3646] shrink-0">
      <Globe className="w-3 h-3 text-[#8A6673] mx-0.5 shrink-0" />
      {SUPPORTED_LANGUAGES.map((lang: Language) => (
        <button
          key={lang}
          type="button"
          aria-pressed={language === lang}
          onClick={() => updateSettings({ language: lang })}
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-black cursor-pointer ${language === lang ? 'bg-[#F49AC1] text-[#3D1F2C]' : 'text-[#8A6673] hover:text-[#3D1F2C]'}`}
        >
          {t(`languages.${lang}`, lang)}
        </button>
      ))}
    </div>
  );
};

const HeaderToggles: React.FC = () => {
  const { t } = useTranslation();
  const settings = useSpaStore((state) => state.snapshot.settings);
  const isPreviewVisible = useAdminStore((state) => state.isPreviewVisible);
  const togglePreview = useAdminStore((state) => state.togglePreview);
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <LanguageSwitch />
      <ToggleChip
        icon={Camera}
        label={t('admin.toggle.autoDirector', 'Auto-Director Camera')}
        isActive={settings.camera.mode === 'auto' && !settings.camera.isManualOrbit}
        activeTone="lilac"
        onClick={() =>
          updateCamera({
            mode: settings.camera.mode === 'auto' && !settings.camera.isManualOrbit ? 'overview' : 'auto',
            isManualOrbit: false,
          })
        }
      />
      <ToggleChip
        icon={settings.isSfxEnabled ? Volume2 : VolumeX}
        label={t('admin.toggle.asmrSfx', 'Âm thanh ASMR')}
        isActive={settings.isSfxEnabled}
        activeTone="mint"
        onClick={() => toggleSetting('isSfxEnabled')}
      />
      <ToggleChip
        icon={MessageSquareText}
        label={t('admin.toggle.ttsVoice', 'Giọng đọc TTS')}
        isActive={settings.isTtsEnabled}
        activeTone="butter"
        onClick={() => toggleSetting('isTtsEnabled')}
      />
      <ToggleChip icon={Bot} label={t('admin.toggle.aiBot', 'AI Bot')} isActive={settings.isChatbotEnabled} activeTone="sky" onClick={() => toggleSetting('isChatbotEnabled')} />
      <ToggleChip icon={Hand} label={t('admin.toggle.greeting', 'Chào khách')} isActive={settings.isGreetingEnabled} activeTone="butter" onClick={() => toggleSetting('isGreetingEnabled')} />
      <ToggleChip
        icon={settings.isVirtualGuestsEnabled ? UserCheck : UserX}
        label={t('admin.toggle.virtualGuests', 'Khách ảo')}
        isActive={settings.isVirtualGuestsEnabled}
        onClick={() => toggleSetting('isVirtualGuestsEnabled')}
      />
      <ToggleChip
        icon={settings.isOrdersPaused ? PlayCircle : PauseCircle}
        label={settings.isOrdersPaused ? t('admin.toggle.resumeOrders', 'Mở nhận đơn lại') : t('admin.toggle.pauseOrders', 'Ngưng nhận đơn (Nghỉ Live)')}
        isActive={settings.isOrdersPaused}
        activeTone="pink"
        onClick={() => toggleSetting('isOrdersPaused')}
      />
      <ToggleChip
        icon={PanelBottom}
        label={t('admin.toggle.stageHud', 'Khung dưới')}
        isActive={settings.isStageHudVisible}
        activeTone="pink"
        onClick={() => toggleSetting('isStageHudVisible')}
      />
      <ToggleChip
        icon={ListChecks}
        label={t('admin.toggle.stageGuide', 'Bảng từ khóa')}
        isActive={settings.isStageGuideVisible}
        activeTone="lilac"
        onClick={() => toggleSetting('isStageGuideVisible')}
      />
      <ToggleChip
        icon={isPreviewVisible ? EyeOff : Eye}
        label={isPreviewVisible ? t('admin.toggle.hidePreview', 'Ẩn Preview') : t('admin.toggle.showPreview', 'Hiện Preview')}
        isActive={!isPreviewVisible}
        activeTone="butter"
        onClick={togglePreview}
      />
    </div>
  );
};

const StatusChips: React.FC = () => {
  const { t } = useTranslation();
  const active = useSpaStore((state) => state.snapshot.active);
  const queueLength = useSpaStore((state) => state.snapshot.queue.length);
  const servedCount = useSpaStore((state) => state.snapshot.servedCount);
  const happyHourProgress = useSpaStore((state) => state.snapshot.happyHourProgress);
  const happyHourEndsAt = useSpaStore((state) => state.snapshot.happyHourEndsAt);
  const now = useNow(1000, happyHourEndsAt > 0);
  const isHappyHourActive = happyHourEndsAt > now;
  const isPaused = useSpaStore((state) => state.snapshot.settings.isOrdersPaused);
  const counterLabel = resolveCounterLabel(t, isPaused, active ? `${active.customer.viewer.nickname} · ${t(`services.${active.customer.serviceId}`, active.customer.serviceId)} ${getService(active.customer.serviceId).emoji}` : null);

  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      <span className="px-2.5 py-0.5 rounded-lg bg-[#FFFDFB] border-2 border-[#5A3646] text-[11px] font-black inline-flex items-center gap-1 max-w-[340px]">
        <Sparkles className="w-3 h-3 text-[#D46A93] shrink-0" />
        <span className="truncate">{counterLabel}</span>
      </span>
      <span className="px-2.5 py-0.5 rounded-lg bg-[#CBEAD2] border-2 border-[#5A3646] text-[11px] font-black inline-flex items-center gap-1">
        <Users className="w-3 h-3 text-[#245B3A]" />
        {t('admin.status.queue', 'Hàng chờ')}: {queueLength}
      </span>
      <span className="px-2.5 py-0.5 rounded-lg bg-[#FFF1C2] border-2 border-[#5A3646] text-[11px] font-black inline-flex items-center gap-1">
        <Crown className="w-3 h-3 text-[#B57400]" />
        {t('admin.status.served', 'Đã phục vụ')}: {servedCount}
      </span>
      <span
        className={`px-2.5 py-0.5 rounded-lg border-2 border-[#5A3646] text-[11px] font-black inline-flex items-center gap-1 ${
          isHappyHourActive ? 'bg-[#FFE18D] text-[#7A4800] animate-pulse' : 'bg-[#FCE8F1] text-[#6B354B]'
        }`}
      >
        <Sparkles className="w-3 h-3 text-[#D46A93]" />
        {isHappyHourActive
          ? t('admin.status.happyHourActive', 'Giờ Vàng Đang Bật!')
          : `${t('admin.status.happyHour', 'Giờ Vàng')}: ${happyHourProgress}%`}
      </span>
    </div>
  );
};

function resolveCounterLabel(t: TFunction, isPaused: boolean, activeLabel: string | null): string {
  if (isPaused) return t('admin.status.paused', 'Quầy tạm nghỉ');
  if (activeLabel) return `${t('admin.status.serving', 'Đang phục vụ')}: ${activeLabel}`;
  return t('admin.status.ready', 'Quầy sẵn sàng');
}

const QuickActions: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-1">
      <ToggleChip icon={CheckCircle2} label={t('admin.action.completeNow', 'Complete Now')} idleTone="mint" onClick={() => queueEngine.completeNow()} />
      <ToggleChip icon={SkipForward} label={t('admin.action.nextCustomer', 'Next Customer')} idleTone="butter" onClick={() => queueEngine.nextCustomer()} />
      <ToggleChip icon={RotateCcw} label={t('admin.action.resetEmpty', 'Reset Trống Khách')} idleTone="pink" onClick={() => queueEngine.resetEmpty()} />
    </div>
  );
};
