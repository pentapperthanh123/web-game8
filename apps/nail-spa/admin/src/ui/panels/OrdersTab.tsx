import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, UserPlus, Users } from 'lucide-react';
import { DEFAULT_SERVICE_ID, SPA_SERVICES } from '@shared/constants/services';
import { normalizeComment } from '@shared/core/commentParser';
import { createRandomNickname } from '@shared/core/virtualGuests';
import { useSpaStore } from '../../store/spaStore';
import { PanelCard } from '../controls/ToggleChip';
import { AutoBotSpaPanel } from './AutoBotSpaPanel';
import { clearQueue, enqueueBulkTestOrders, enqueueTestOrder } from '../adminActions';

const QUICK_VIEWER_ID_PREFIX = 'quick_';
const BULK_GUEST_COUNT = 4;
const INPUT_CLASS =
  'px-2 py-1 rounded-lg border-2 border-[#3B2820] bg-white text-[11px] font-extrabold outline-none focus:ring-2 focus:ring-[#F7C95B]';

/** "Đơn & Khách": quick guests, a named booking for any service (pedicure included) and the queue reset. */
const QuickGuestCard: React.FC = () => {
  const { t } = useTranslation();
  const queueLength = useSpaStore((state) => state.snapshot.queue.length);
  const [nickname, setNickname] = useState('');
  const [serviceId, setServiceId] = useState(DEFAULT_SERVICE_ID);

  const addNamedGuest = () => {
    const name = nickname.trim() || createRandomNickname();
    const viewer = { id: `${QUICK_VIEWER_ID_PREFIX}${normalizeComment(name).replace(/\s+/g, '_')}_${Date.now()}`, nickname: name };
    enqueueTestOrder(serviceId, viewer);
    setNickname('');
  };

  return (
    <PanelCard
      icon={Users}
      title={t('admin.orders.title', 'Đơn & Khách')}
      subtitle={t('admin.orders.subtitle', '{{count}} khách đang chờ', { count: queueLength })}
      actions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => enqueueBulkTestOrders(1)}
            className="bar-btn px-2 py-1 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer bg-[#FFF1C2] hover:bg-[#FCE397] text-[#6B4A00]"
          >
            <UserPlus className="w-3 h-3" />
            {t('admin.orders.addOne', '+1 Khách')}
          </button>
          <button
            type="button"
            onClick={() => enqueueBulkTestOrders(BULK_GUEST_COUNT)}
            className="bar-btn px-2 py-1 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer bg-[#FAD7DC] hover:bg-[#F5C0C8] text-[#3B2820]"
          >
            <Users className="w-3 h-3" />
            {t('admin.bot.addFour', '+4 Khách Vào Chờ')}
          </button>
          <button
            type="button"
            onClick={() => clearQueue()}
            className="bar-btn px-2 py-1 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer bg-[#FFFDF9] hover:bg-[#EFE0CC] text-[#8E2550]"
          >
            <Trash2 className="w-3 h-3" />
            {t('admin.orders.clearQueue', 'Xóa hàng chờ')}
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-1.5">
        <input
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && addNamedGuest()}
          placeholder={t('admin.orders.namePlaceholder', 'Tên khách (trống = tên ngẫu nhiên)')}
          className={`w-[180px] ${INPUT_CLASS}`}
        />
        <select value={serviceId} onChange={(event) => setServiceId(event.target.value)} className={`flex-1 min-w-0 ${INPUT_CLASS}`}>
          {SPA_SERVICES.map((service) => (
            <option key={service.id} value={service.id}>
              {service.emoji} {t(`categories.${service.category}`, service.category)} — {t(`services.${service.id}`, service.id)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={addNamedGuest}
          className="bar-btn bg-[#F7C95B] hover:bg-[#F09AA9] px-2.5 py-1 text-[11px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <UserPlus className="w-3 h-3" /> {t('admin.orders.addNamed', 'Thêm khách')}
        </button>
      </div>
    </PanelCard>
  );
};

export const OrdersTab: React.FC = () => (
  <>
    <QuickGuestCard />
    <AutoBotSpaPanel />
  </>
);
