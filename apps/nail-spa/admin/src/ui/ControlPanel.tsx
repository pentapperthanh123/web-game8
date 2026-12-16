import React from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Camera, Music, Settings2, Sparkles, type LucideIcon } from 'lucide-react';
import { useAdminStore, type ControlTab } from '../store/adminStore';
import { useSpaStore } from '../store/spaStore';
import { AdminHeader } from './controls/AdminHeader';
import { AudioTab } from './panels/AudioTab';
import { CameraTab } from './panels/CameraTab';
import { ChatbotTab } from './panels/ChatbotTab';
import { CommentTestBar } from './panels/CommentTestBar';
import { OrdersTab } from './panels/OrdersTab';
import { SystemTab } from './panels/SystemTab';
import { ThemeAmbianceCard } from './panels/ThemeAmbianceCard';

interface TabSpec {
  id: ControlTab;
  icon: LucideIcon;
  labelKey: string;
  fallback: string;
}

const TABS: TabSpec[] = [
  { id: 'main', icon: Sparkles, labelKey: 'admin.tabs.main', fallback: 'Điều Khiển Chính' },
  { id: 'chatbot', icon: Bot, labelKey: 'admin.tabs.chatbot', fallback: 'AI Chatbot' },
  { id: 'camera', icon: Camera, labelKey: 'admin.tabs.camera', fallback: 'Góc Quay 3D' },
  { id: 'audio', icon: Music, labelKey: 'admin.tabs.audio', fallback: 'Âm Thanh ASMR' },
  { id: 'system', icon: Settings2, labelKey: 'admin.tabs.system', fallback: 'Hệ Thống & Lịch Sử' },
];

const TAB_ACTIVE_CLASS = 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25';
const TAB_IDLE_CLASS = 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]';

/** "Điều Khiển Chính": look of the salon, 1-click orders / Auto-Bot, quick guests and the chat test. */
const MainTab: React.FC = () => (
  <>
    <ThemeAmbianceCard />
    <OrdersTab />
    <CommentTestBar />
  </>
);

const TAB_CONTENT: Record<ControlTab, React.FC> = {
  main: MainTab,
  chatbot: ChatbotTab,
  camera: CameraTab,
  audio: AudioTab,
  system: SystemTab,
};

/** Left column: brand header + tabs + scrollable cards (same layout as the drink-bar admin). */
export const ControlPanel: React.FC = () => {
  const { t } = useTranslation();
  const activeTab = useAdminStore((state) => state.activeTab);
  const setActiveTab = useAdminStore((state) => state.setActiveTab);
  const isChatbotEnabled = useSpaStore((state) => state.snapshot.settings.isChatbotEnabled);
  const TabContent = TAB_CONTENT[activeTab];

  return (
    <div className="flex-1 min-w-0 h-auto lg:h-full flex flex-col gap-2 min-h-0 overflow-hidden">
      <AdminHeader />
      <div role="tablist" aria-label={t('admin.tabs.label', 'Tab Bảng Điều Khiển')} className="shrink-0 mx-2 flex flex-wrap items-center gap-1.5">
        {TABS.map(({ id, icon: Icon, labelKey, fallback }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={`bar-btn px-3 py-1.5 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer ${activeTab === id ? TAB_ACTIVE_CLASS : TAB_IDLE_CLASS}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{t(labelKey, fallback)}</span>
            {id === 'chatbot' && <span className={`w-2 h-2 rounded-full ${isChatbotEnabled ? 'bg-[#3FA34D]' : 'bg-[#B8A398]'}`} />}
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto bar-scroll px-2 space-y-2.5 pb-2">
        <TabContent />
      </div>
    </div>
  );
};
