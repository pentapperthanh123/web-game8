import React from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  Bot,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Globe,
  Hand,
  ListChecks,
  MonitorPlay,
  PanelBottom,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  SkipForward,
  Sparkles,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { SYNC_TIMING } from '@shared/constants/stage';
import { getService } from '@shared/core/serviceProgress';
import type { Language } from '@shared/core/types';
import { useNow } from '../../hooks/useNow';
import { SUPPORTED_LANGUAGES } from '../../i18n';
import { useAdminStore } from '../../store/adminStore';
import { useSpaStore } from '../../store/spaStore';
import { completeNow, nextCustomer, resetEmpty, toggleSetting, updateSettings } from '../adminActions';
import { LiveConnectButton } from './LiveConnectButton';
import { ToggleChip } from './ToggleChip';

const STATUS_CHIP_CLASS = 'px-2.5 py-0.5 rounded-lg border-2 border-[#3B2820] text-[11px] font-black inline-flex items-center gap-1';
/** Stand-alone game window rank in the host election (0 = admin preview iframe). */
const LIVE_WINDOW_RANK = 1;

/** Top of the left column (drink-bar layout): brand + LIVE + toggles, then counters + quick actions. */
export const AdminHeader: React.FC = () => {
  const { t } = useTranslation();
  return (
    <header className="shrink-0 px-3.5 py-2 bg-[#FFF7EC] border-b-[2.5px] border-[#3B2820] space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-[12px] bg-[#D89B63] border-[2.5px] border-[#3B2820] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#3B2820]" strokeWidth={2.6} />
          </div>
          <div className="min-w-0 w-[120px] xl:w-[190px]">
            <h1 className="font-display font-bold text-base leading-tight text-[#3B2820] truncate">{t('admin.title', 'Nail & Spa — Bảng Điều Khiển')}</h1>
            <p className="text-[10px] font-extrabold text-[#7A5F52] truncate">{t('admin.subtitle', 'Gội đầu · Làm nail · Đắp mặt nạ — đặt lịch bằng bình luận miễn phí')}</p>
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
    <div title={t('admin.languageTitle', 'Ngôn ngữ hiển thị & giọng chatbot')} className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-[#F9EFE2] border-2 border-[#3B2820] shrink-0">
      <Globe className="w-3 h-3 text-[#7A5F52] ml-0.5 mr-0.5 shrink-0" />
      {SUPPORTED_LANGUAGES.map((lang: Language) => (
        <button
          key={lang}
          type="button"
          aria-pressed={language === lang}
          onClick={() => updateSettings({ language: lang })}
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition-colors ${
            language === lang ? 'bg-[#D89B63] text-[#3B2820]' : 'text-[#7A5F52] hover:text-[#3B2820]'
          }`}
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
    <div className="flex flex-1 min-w-0 flex-wrap items-center justify-end gap-1">
      <LanguageSwitch />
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
        idleTone="sky"
        onClick={togglePreview}
      />
    </div>
  );
};

/** Which game window runs the engine: the stand-alone Live window, the admin preview, or none. */
const HostChip: React.FC = () => {
  const { t } = useTranslation();
  const host = useSpaStore((state) => state.host);
  const lastStateAt = useSpaStore((state) => state.lastStateAt);
  const now = useNow(1000, true);
  const isOnline = host !== null && now - lastStateAt <= SYNC_TIMING.HOST_SILENCE_MS;
  const label = !isOnline
    ? t('admin.host.offline', 'Game chưa chạy (cổng 8040)')
    : host.rank === LIVE_WINDOW_RANK
      ? t('admin.host.liveWindow', 'Game: cửa sổ Live')
      : t('admin.host.preview', 'Game: Preview');
  return (
    <span title={t('admin.host.title', 'Cửa sổ đang chạy game (hàng chờ, LIVE, Auto-Bot)')} className={`${STATUS_CHIP_CLASS} ${isOnline ? 'bg-[#D9F0F6] text-[#235463]' : 'bg-[#FAD7DC] text-[#8E2536]'}`}>
      <MonitorPlay className="w-3 h-3 shrink-0" />
      {label}
    </span>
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
      <HostChip />
      <span className={`${STATUS_CHIP_CLASS} bg-[#FFFDF9] max-w-[340px]`}>
        <Sparkles className="w-3 h-3 text-[#C5834B] shrink-0" />
        <span className="truncate">{counterLabel}</span>
      </span>
      <span className={`${STATUS_CHIP_CLASS} bg-[#CBEAD2]`}>
        <Users className="w-3 h-3 text-[#245B3A]" />
        {t('admin.status.queue', 'Hàng chờ')}: {queueLength}
      </span>
      <span className={`${STATUS_CHIP_CLASS} bg-[#FFF1C2]`}>
        <Crown className="w-3 h-3 text-[#B57400]" />
        {t('admin.status.served', 'Đã phục vụ')}: {servedCount}
      </span>
      <span className={`${STATUS_CHIP_CLASS} ${isHappyHourActive ? 'bg-[#FFE18D] text-[#7A4800] animate-pulse' : 'bg-[#F5E7D6] text-[#6B5044]'}`}>
        <Sparkles className="w-3 h-3 text-[#C5834B]" />
        {isHappyHourActive ? t('admin.status.happyHourActive', 'Giờ Vàng Đang Bật!') : `${t('admin.status.happyHour', 'Giờ Vàng')}: ${happyHourProgress}%`}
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
      <ToggleChip icon={CheckCircle2} label={t('admin.action.completeNow', 'Complete Now')} idleTone="mint" onClick={completeNow} />
      <ToggleChip icon={SkipForward} label={t('admin.action.nextCustomer', 'Next Customer')} idleTone="butter" onClick={nextCustomer} />
      <ToggleChip icon={RotateCcw} label={t('admin.action.resetEmpty', 'Reset Trống Khách')} idleTone="pink" onClick={resetEmpty} />
    </div>
  );
};
