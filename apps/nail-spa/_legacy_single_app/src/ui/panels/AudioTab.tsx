import React from 'react';
import { useTranslation } from 'react-i18next';
import { Music, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useSpaStore } from '../../store/spaStore';
import { toggleSetting, updateSettings } from '../adminActions';
import { PanelCard, ToggleChip } from '../controls/ToggleChip';

const VOLUME_STEP = 0.05;
const PERCENT = 100;

/** "Âm Thanh ASMR": master sound, lo-fi background loop, per-service ASMR cues and the volume. */
export const AudioTab: React.FC = () => {
  const { t } = useTranslation();
  const settings = useSpaStore((state) => state.snapshot.settings);

  return (
    <PanelCard icon={Music} title={t('admin.audio.title', 'Âm Thanh ASMR')} subtitle={t('admin.audio.subtitle', 'Nhạc tổng hợp, không dùng file nhạc có bản quyền')}>
      <div className="flex flex-wrap gap-1.5">
        <ToggleChip
          icon={settings.isSfxEnabled ? Volume2 : VolumeX}
          label={t('admin.audio.master', 'Bật âm thanh')}
          isActive={settings.isSfxEnabled}
          onClick={() => toggleSetting('isSfxEnabled')}
        />
        <ToggleChip
          icon={Music}
          label={t('admin.audio.lofi', 'Nhạc lo-fi nền')}
          isActive={settings.isLofiMusicEnabled}
          activeTone="lilac"
          onClick={() => updateSettings({ isLofiMusicEnabled: !settings.isLofiMusicEnabled })}
        />
        <ToggleChip
          icon={Sparkles}
          label={t('admin.audio.serviceAsmr', 'Hiệu ứng ASMR theo dịch vụ')}
          isActive={settings.isServiceAsmrEnabled}
          activeTone="sky"
          onClick={() => updateSettings({ isServiceAsmrEnabled: !settings.isServiceAsmrEnabled })}
        />
      </div>
      <label className="flex items-center gap-2 text-[11px] font-black text-[#8A6673]">
        <span className="w-[110px] shrink-0">{t('admin.audio.volume', 'Âm lượng')}</span>
        <input
          type="range"
          min={0}
          max={1}
          step={VOLUME_STEP}
          value={settings.sfxVolume}
          onChange={(event) => updateSettings({ sfxVolume: Number(event.target.value) })}
          className="flex-1 accent-[#F49AC1]"
        />
        <span className="w-10 text-right text-[#3D1F2C]">{Math.round(settings.sfxVolume * PERCENT)}%</span>
      </label>
      <p className="text-[10.5px] font-extrabold text-[#8A6673]">{t('admin.audio.unlockHint', 'Trình duyệt chỉ phát tiếng sau cú click đầu tiên vào trang.')}</p>
    </PanelCard>
  );
};
