import React from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Music, Settings2, Users, type LucideIcon } from 'lucide-react';
import { useAdminStore, type ControlTab } from '../store/adminStore';
import { AdminHeader } from './controls/AdminHeader';
import { AudioTab } from './panels/AudioTab';
import { CameraTab } from './panels/CameraTab';
import { CommentTestBar } from './panels/CommentTestBar';
import { OrdersTab } from './panels/OrdersTab';
import { SystemTab } from './panels/SystemTab';

interface TabSpec {
  id: ControlTab;
  icon: LucideIcon;
  labelKey: string;
  fallback: string;
}

const TABS: TabSpec[] = [
  { id: 'orders', icon: Users, labelKey: 'admin.tabs.orders', fallback: 'Đơn & Khách' },
  { id: 'camera', icon: Camera, labelKey: 'admin.tabs.camera', fallback: 'Góc Quay 3D' },
  { id: 'audio', icon: Music, labelKey: 'admin.tabs.audio', fallback: 'Âm Thanh ASMR' },
  { id: 'system', icon: Settings2, labelKey: 'admin.tabs.system', fallback: 'Hệ Thống & Lịch Sử' },
];

const TAB_ACTIVE_CLASS = 'bg-[#FFE0EC] text-[#3D1F2C] ring-2 ring-[#5A3646]/25';
const TAB_IDLE_CLASS = 'bg-[#FFFDFB] hover:bg-[#FBEFF3] text-[#7A5A66]';

const TAB_CONTENT: Record<ControlTab, React.FC> = {
  orders: OrdersTab,
  camera: CameraTab,
  audio: AudioTab,
  system: SystemTab,
};

/** Cột trái: "Nail & Spa — Bảng Điều Khiển". */
export const ControlPanel: React.FC = () => {
  const { t } = useTranslation();
  const activeTab = useAdminStore((state) => state.activeTab);
  const setActiveTab = useAdminStore((state) => state.setActiveTab);
  const TabContent = TAB_CONTENT[activeTab];

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col min-h-0 overflow-hidden">
      <AdminHeader />
      <div role="tablist" aria-label={t('admin.tabs.label', 'Tab Bảng Điều Khiển')} className="shrink-0 mx-2 mt-2 flex items-center gap-1.5">
        {TABS.map(({ id, icon: Icon, labelKey, fallback }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={`spa-btn px-3 py-1.5 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer ${activeTab === id ? TAB_ACTIVE_CLASS : TAB_IDLE_CLASS}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{t(labelKey, fallback)}</span>
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto spa-scroll px-2 py-2.5 space-y-2.5">
        <TabContent />
      </div>
      <CommentTestBar />
    </div>
  );
};
