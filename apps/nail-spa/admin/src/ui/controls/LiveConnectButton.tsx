import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Radio, Unplug } from 'lucide-react';
import { STORAGE_KEYS } from '@shared/constants/stage';
import { adminBridge } from '../../services/adminBridge';
import { loadText, saveText } from '@shared/core/settingsStorage';
import type { LiveConnectionStatus } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';

const BUSY_STATUSES: LiveConnectionStatus[] = ['CONNECTING', 'RECONNECTING'];
const USERNAME_PREFIX = /^@/;

/** "Kết nối LIVE": asks the Core Server (port 4000) to join a TikTok LIVE room by @username. */
export const LiveConnectButton: React.FC = () => {
  const { t } = useTranslation();
  const liveStatus = useSpaStore((state) => state.liveStatus);
  const [username, setUsername] = useState(() => loadText(STORAGE_KEYS.LAST_TIKTOK_ID, ''));
  const isConnected = liveStatus.status === 'CONNECTED';
  const isBusy = BUSY_STATUSES.includes(liveStatus.status);
  const cleanUsername = username.trim().replace(USERNAME_PREFIX, '');

  const handleClick = () => {
    if (isConnected) {
      void adminBridge.disconnectLive();
      return;
    }
    if (!cleanUsername) return;
    saveText(STORAGE_KEYS.LAST_TIKTOK_ID, cleanUsername);
    void adminBridge.connectLive(cleanUsername);
  };

  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      {!isConnected && (
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && handleClick()}
          placeholder={t('admin.live.usernamePlaceholder', '@tiktok_id')}
          className="w-[110px] px-2 py-0.5 rounded-lg border-2 border-[#3B2820] bg-white text-[10.5px] font-extrabold outline-none focus:ring-2 focus:ring-[#F7C95B]"
        />
      )}
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy || (!isConnected && !cleanUsername)}
        title={liveStatus.error ?? t(`liveStatus.${liveStatus.status}`, liveStatus.status)}
        className={`bar-btn px-2 py-0.5 text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
          isConnected ? 'bg-[#FAD7DC] hover:bg-[#F5C0C8] text-[#8E2536]' : 'bg-[#A6D3A0] hover:bg-[#93C78C] text-[#1D4B28]'
        }`}
      >
        {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
        {!isBusy && isConnected && <Unplug className="w-3 h-3" />}
        {!isBusy && !isConnected && <Radio className="w-3 h-3" />}
        <span>{isConnected ? t('admin.live.disconnect', 'Ngắt LIVE') : t('admin.live.connect', 'Kết nối LIVE')}</span>
      </button>
      {liveStatus.status === 'ERROR' && (
        <span className="text-[10px] font-black text-[#B3263A] max-w-[120px] truncate" title={liveStatus.error}>
          {t('liveStatus.ERROR', 'Lỗi kết nối')}
        </span>
      )}
    </div>
  );
};
