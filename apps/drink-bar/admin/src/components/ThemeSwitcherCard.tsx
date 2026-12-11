import React, { useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { getMessages } from '@shared/i18n';
import {
  DRINK_BAR_THEME_LIST,
  type DrinkBarThemeConfig,
  type DrinkBarThemeId,
} from '@shared/themes';
import {
  WEATHER_MODES,
  WINDOW_NATURE_TRIGGERS,
  type Language,
  type WeatherMode,
  type WindowNatureTriggerKind,
} from '@shared/types';
import { WINDOW_TIME_MODES, type WindowTimeMode } from '@shared/windowTimePhase';
import {
  triggerWindowNatureEffect,
  triggerWindowTimeMode,
  triggerWindowWeatherMode,
} from '../services/adminBridge';

interface ThemeSwitcherCardProps {
  activeThemeId: DrinkBarThemeId;
  language: Language;
  onSelectTheme: (themeId: DrinkBarThemeId) => void;
}

function getThemeButtonLabel(theme: DrinkBarThemeConfig, language: Language): string {
  return language === 'EN' ? theme.labelEn : theme.label;
}

export const ThemeSwitcherCard: React.FC<ThemeSwitcherCardProps> = ({
  activeThemeId,
  language,
  onSelectTheme,
}) => {
  const msg = getMessages(language);
  // Test only: the overlay forgets a forced sky on reload, so this starts on `auto` too
  const [windowTimeMode, setWindowTimeMode] = useState<WindowTimeMode>('auto');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('auto');

  const selectWindowTimeMode = (mode: WindowTimeMode) => {
    setWindowTimeMode(mode);
    triggerWindowTimeMode(mode);
  };

  const selectWeatherMode = (mode: WeatherMode) => {
    setWeatherMode(mode);
    triggerWindowWeatherMode(mode);
  };

  const handleTriggerNature = (kind: WindowNatureTriggerKind) => {
    triggerWindowNatureEffect(kind);
  };

  return (
    <section
      aria-label={msg.themeSwitcherTitle}
      className="rounded-2xl bg-[#FFFDF9] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] px-3 py-2.5 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[#FCE397] border-2 border-[#3B2820] flex items-center justify-center shrink-0">
            <Palette className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.5} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-xs text-[#3B2820] leading-tight">
              🎨 {msg.themeSwitcherTitle}
            </h2>
            <p className="text-[10px] font-bold text-[#7A5F52] leading-tight">
              {msg.themeSwitcherHint}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={msg.themeSwitcherTitle}>
          {DRINK_BAR_THEME_LIST.map((theme) => {
            const isActive = theme.id === activeThemeId;
            const buttonLabel = getThemeButtonLabel(theme, language);
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectTheme(theme.id)}
                className={`bar-btn px-3 py-1.5 text-[11.5px] font-black inline-flex items-center gap-2 cursor-pointer transition-all ${
                  isActive
                    ? 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25'
                    : 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]'
                }`}
              >
                <span className="inline-flex items-center -space-x-1 shrink-0" aria-hidden="true">
                  <span
                    className="w-3 h-3 rounded-full border-[1.5px] border-[#3B2820]"
                    style={{ backgroundColor: theme.palette.counterFront }}
                  />
                  <span
                    className="w-3 h-3 rounded-full border-[1.5px] border-[#3B2820]"
                    style={{ backgroundColor: theme.palette.archBorder }}
                  />
                </span>
                <span>{buttonLabel}</span>
                {isActive && (
                  <span className="w-4 h-4 rounded-full bg-[#249A55] border-[1.5px] border-[#3B2820] flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 text-white" strokeWidth={3.2} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={msg.windowTimeLabel}>
        <span className="text-[10.5px] font-black text-[#7A5F52] mr-1">{msg.windowTimeLabel}</span>
        {WINDOW_TIME_MODES.map((mode) => {
          const isActive = mode === windowTimeMode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectWindowTimeMode(mode)}
              className={`bar-btn px-2 py-1 text-[10.5px] font-black cursor-pointer transition-all ${
                isActive
                  ? 'bg-[#DDEFFC] text-[#3B2820] ring-2 ring-[#3B2820]/25'
                  : 'bg-[#FFFDF9] hover:bg-[#F1F6FA] text-[#6B5044]'
              }`}
            >
              {msg.windowTimeModes[mode]}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={msg.weatherControlLabel}>
        <span className="text-[10.5px] font-black text-[#7A5F52] mr-1">{msg.weatherControlLabel}</span>
        {WEATHER_MODES.map((mode) => {
          const isActive = mode === weatherMode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectWeatherMode(mode)}
              className={`bar-btn px-2 py-1 text-[10.5px] font-black cursor-pointer transition-all ${
                isActive
                  ? 'bg-[#E3F5E8] text-[#3B2820] ring-2 ring-[#3B2820]/25'
                  : 'bg-[#FFFDF9] hover:bg-[#F0F7F2] text-[#6B5044]'
              }`}
            >
              {msg.weatherModes[mode]}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={msg.windowNatureLabel}>
        <span className="text-[10.5px] font-black text-[#7A5F52] mr-1">{msg.windowNatureLabel}</span>
        {WINDOW_NATURE_TRIGGERS.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => handleTriggerNature(kind)}
            className="bar-btn px-2 py-1 text-[10.5px] font-black cursor-pointer bg-[#FFFDF9] hover:bg-[#FFF0E6] text-[#5C4438] transition-all"
          >
            {msg.windowNatureTriggers[kind]}
          </button>
        ))}
      </div>
    </section>
  );
};

