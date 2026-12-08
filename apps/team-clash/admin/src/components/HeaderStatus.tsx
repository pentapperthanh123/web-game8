import { Bot, Smartphone } from 'lucide-react';
import React from 'react';
import { adminEmitter } from '../services/adminEmitter';
import { DEFAULT_PRESET_ID, TEAM_PRESETS } from '../../../shared/constants/presets';
import { useI18n, type ClashLanguage } from '../i18n';
import { useAdminStore } from '../store/adminStore';
import { QuickMatchActions } from './QuickMatchActions';

interface HeaderStatusProps {
  isDrawerOpen?: boolean;
  onToggleDrawer?: () => void;
  isAutoBotActive?: boolean;
  onToggleAutoBot?: () => void;
}

export const HeaderStatus: React.FC<HeaderStatusProps> = ({
  isDrawerOpen = false,
  onToggleDrawer,
  isAutoBotActive = false,
  onToggleAutoBot,
}) => {
  const { clientConnected, liveState, customPreset, language, setLanguage } = useAdminStore();
  const { t, resolveTeamName } = useI18n();

  const handleLanguageChange = (nextLang: ClashLanguage) => {
    setLanguage(nextLang);
    adminEmitter.emitAction('SET_LANGUAGE', { language: nextLang });
  };

  // Team names/colors follow the preset the client is actually showing.
  const livePresetId = liveState.activePresetId ?? DEFAULT_PRESET_ID;
  const livePreset =
    livePresetId === 'custom' ? customPreset : TEAM_PRESETS[livePresetId] ?? TEAM_PRESETS[DEFAULT_PRESET_ID];
  const leftWins = liveState.seriesScore?.left ?? 0;
  const rightWins = liveState.seriesScore?.right ?? 0;
  const isCountdown = liveState.roundStatus === 'COUNTDOWN';
  const isLobby = liveState.roundStatus === 'LOBBY';
  const countdownSecond = Math.max(1, Math.ceil(liveState.roundCountdownRemaining ?? 0));

  const clashPos = Math.round(liveState.clashPosition ?? 50);
  const timeRemaining = Math.round(liveState.roundTimeRemaining ?? 0);
  const mins = Math.floor(timeRemaining / 60);
  const secs = timeRemaining % 60;
  const timeStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  return (
    <header className="bg-slate-900 border-b border-slate-800 px-4 py-2.5 sticky top-0 z-40 shadow-lg">
      {/* One row on wide screens; wraps by group (never mid-group) on narrow ones. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-pink-500 to-cyan-500 flex items-center justify-center font-black text-lg text-white shadow-md">
            ⚔️
          </div>
          <div>
            <h1 className="text-lg leading-tight font-black text-white tracking-wide flex items-center gap-2 whitespace-nowrap">
              {t('admin.header.title')}
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-pink-500/20 text-pink-400 border border-pink-500/30">
                {t('admin.header.badge')}
              </span>
            </h1>
            <p className="hidden 2xl:block text-[11px] text-slate-400 whitespace-nowrap">
              {t('admin.header.subtitle')}
            </p>
          </div>
        </div>

        {/* Live Match State */}
        <div className="flex items-center space-x-3 bg-slate-950/80 px-3.5 py-1.5 rounded-xl border border-slate-800 whitespace-nowrap shrink-0">
          {/* Connection Pill */}
          <div className="flex items-center space-x-1.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                clientConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-xs font-semibold text-slate-300">
              {clientConnected ? t('admin.header.clientConnected') : t('admin.header.clientWaiting')}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          {/* Round & Timer */}
          <div className="text-xs font-bold text-slate-300">
            {t('admin.header.roundLabel')}{' '}
            <span className="text-yellow-400">{liveState.roundNumber ?? 1}</span>
            <span className="ml-2 text-slate-400">{t('admin.header.winsLabel')}</span>{' '}
            <span style={{ color: livePreset.leftTeam.primaryColor }}>
              {resolveTeamName(livePreset.leftTeam)} {leftWins}
            </span>
            <span className="text-slate-500"> - </span>
            <span style={{ color: livePreset.rightTeam.primaryColor }}>
              {rightWins} {resolveTeamName(livePreset.rightTeam)}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          {isLobby && (
            <div className="text-xs font-black text-violet-300">{t('admin.header.lobby')}</div>
          )}
          {isCountdown && (
            <div className="text-xs font-black font-mono text-amber-400 animate-pulse">
              {t('admin.header.countdown', { seconds: countdownSecond })}
            </div>
          )}
          {!isLobby && !isCountdown && (
            <div className="text-xs font-bold font-mono text-cyan-400">
              ⏳ {timeStr}
            </div>
          )}

          <div className="h-4 w-px bg-slate-800" />

          {/* Mini Clash Bar */}
          <div className="flex items-center space-x-2">
            <span className="text-[11px] font-bold text-pink-400">{clashPos}%</span>
            <div className="w-20 h-2.5 bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className="bg-pink-500 h-full transition-all duration-200"
                style={{ width: `${clashPos}%` }}
              />
              <div
                className="bg-cyan-500 h-full transition-all duration-200"
                style={{ width: `${100 - clashPos}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-cyan-400">{100 - clashPos}%</span>
          </div>
        </div>

        {/* Most-used match buttons */}
        <QuickMatchActions />

        {/* Language, AutoBot & Preview pinned right */}
        <div className="flex items-center gap-2 ml-auto shrink-0">
          {/* Language Switcher [ 🇻🇳 VI | 🇬🇧 EN ] */}
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 shadow-inner">
            <button
              type="button"
              onClick={() => handleLanguageChange('vi')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                language === 'vi'
                  ? 'bg-pink-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🇻🇳 VI
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                language === 'en'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🇬🇧 EN
            </button>
          </div>

          {/* Auto-Bot Toggle Button in Top Navbar */}
          {onToggleAutoBot && (
            <button
              type="button"
              onClick={onToggleAutoBot}
              title={isAutoBotActive ? t('admin.header.stopBot') : t('admin.header.autoBot')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer border ${
                isAutoBotActive
                  ? 'bg-rose-600 text-white border-rose-400 animate-pulse shadow-rose-500/20'
                  : 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border-emerald-600/50 hover:border-emerald-500'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{isAutoBotActive ? t('admin.header.stopBot') : t('admin.header.autoBot')}</span>
            </button>
          )}

          {/* Toggle Live Client 9:16 Preview Button */}
          {onToggleDrawer && (
            <button
              type="button"
              onClick={onToggleDrawer}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer border ${
                isDrawerOpen
                  ? 'bg-pink-600 text-white border-pink-400 shadow-pink-500/20'
                  : 'bg-slate-800/90 hover:bg-slate-700 text-pink-300 border-pink-500/40 hover:border-pink-400'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>
                {isDrawerOpen ? t('admin.header.hidePreview') : t('admin.header.showPreview')}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
