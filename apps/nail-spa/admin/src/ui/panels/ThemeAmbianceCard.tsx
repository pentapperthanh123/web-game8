import React from 'react';
import { useTranslation } from 'react-i18next';
import { CloudRain, Palette, Volume2, VolumeX } from 'lucide-react';
import { AMBIANCE_ORDER, THEME_ORDER, THEMES } from '@shared/constants/themes';
import type { AmbianceId, ThemeId } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';
import { toggleSetting, updateSettings } from '../adminActions';
import { PanelCard, Segmented, ToggleChip } from '../controls/ToggleChip';

const AMBIANCE_EMOJI: Record<AmbianceId, string> = {
  auto: '🕒',
  day: '☀️',
  sunset: '🌇',
  night: '🌙',
  rain: '🌧️',
};

const VOLUME_STEP = 0.05;

/** Concept (theme) + ambiance switcher. Changing either never interrupts the session in progress. */
export const ThemeAmbianceCard: React.FC = () => {
  const { t } = useTranslation();
  const settings = useSpaStore((state) => state.snapshot.settings);

  return (
    <PanelCard icon={Palette} title={t('admin.theme.title', 'Concept & Bầu Không Khí')} subtitle={t('admin.theme.subtitle', 'Đổi tức thì, không gián đoạn đơn đang làm')}>
      <div className="grid grid-cols-3 gap-2">
        {THEME_ORDER.map((themeId: ThemeId) => {
          const theme = THEMES[themeId];
          const isSelected = settings.themeId === themeId;
          return (
            <button
              key={themeId}
              type="button"
              aria-pressed={isSelected}
              onClick={() => updateSettings({ themeId })}
              className={`bar-btn p-2 text-left cursor-pointer ${isSelected ? 'ring-2 ring-offset-1 ring-[#F7C95B]' : ''}`}
              style={{ background: `linear-gradient(135deg, ${theme.uiSurface}, ${theme.wall})` }}
            >
              <div className="text-xl leading-none">{theme.emoji}</div>
              <div className="font-display font-bold text-[12px] text-[#3B2820] mt-1">{t(`themes.${themeId}`, themeId)}</div>
              <div className="flex gap-1 mt-1">
                {[theme.uiPrimary, theme.uiAccent, theme.decorPrimary].map((color, index) => (
                  <span key={`swatch_${index}`} className="w-3 h-3 rounded-full border border-[#3B2820]/40" style={{ background: color }} />
                ))}
              </div>
            </button>
          );
        })}
      </div>
      <div className="space-y-1">
        <div className="text-[11px] font-black text-[#7A5F52] inline-flex items-center gap-1">
          <CloudRain className="w-3 h-3" /> {t('admin.theme.ambiance', 'Ánh sáng & hiệu ứng không gian')}
        </div>
        <Segmented<AmbianceId>
          options={AMBIANCE_ORDER}
          value={settings.ambianceId}
          getLabel={(option) => `${AMBIANCE_EMOJI[option]} ${t(`ambiance.${option}`, option)}`}
          onChange={(ambianceId) => updateSettings({ ambianceId })}
        />
      </div>
      <div className="flex items-center gap-2">
        <ToggleChip
          icon={settings.isSfxEnabled ? Volume2 : VolumeX}
          label={t('admin.theme.sfx', 'SFX ASMR')}
          isActive={settings.isSfxEnabled}
          activeTone="lilac"
          onClick={() => toggleSetting('isSfxEnabled')}
        />
        <input
          type="range"
          min={0}
          max={1}
          step={VOLUME_STEP}
          value={settings.sfxVolume}
          onChange={(event) => updateSettings({ sfxVolume: Number(event.target.value) })}
          className="flex-1 accent-[#F7C95B]"
          aria-label={t('admin.theme.sfxVolume', 'Âm lượng SFX')}
        />
      </div>
    </PanelCard>
  );
};
