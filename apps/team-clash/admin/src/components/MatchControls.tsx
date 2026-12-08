import React from 'react';
import {
  ROUND_COUNTDOWN_OPTIONS,
  ROUND_DURATION_OPTIONS,
} from '../../../shared/constants/clashConfig';
import { useI18n } from '../i18n';
import { adminEmitter } from '../services/adminEmitter';
import { useAdminStore } from '../store/adminStore';

export const MatchControls: React.FC = () => {
  const { t } = useI18n();
  const {
    roundDurationSeconds,
    pushMultipliers,
    gameplayConfig,
    setRoundDurationSeconds,
    setPushMultipliers,
    setGameplayConfig,
  } = useAdminStore();

  const handleDurationChange = (seconds: number) => {
    setRoundDurationSeconds(seconds);
    adminEmitter.emitAction('SET_ROUND_DURATION', { durationSeconds: seconds });
  };

  const handleCountdownChange = (seconds: number) => {
    setGameplayConfig({ countdownSeconds: seconds });
    adminEmitter.emitAction('SET_GAMEPLAY_CONFIG', { gameplayConfig: { countdownSeconds: seconds } });
  };

  const handleLobbyAutoStartToggle = () => {
    const lobbyAutoStart = !gameplayConfig.lobbyAutoStart;
    setGameplayConfig({ lobbyAutoStart });
    adminEmitter.emitAction('SET_GAMEPLAY_CONFIG', { gameplayConfig: { lobbyAutoStart } });
  };

  const handleMultiplierChange = (key: keyof typeof pushMultipliers, value: number) => {
    const updated = { [key]: value };
    setPushMultipliers(updated);
    adminEmitter.emitAction('SET_PUSH_MULTIPLIERS', { multipliers: updated });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
      <div>
        <h2 className="text-sm font-extrabold text-white mb-3 flex items-center gap-2">
          {t('admin.match.title')}
        </h2>

        {/* Round Duration Selector */}
        <div className="mb-3">
          <label className="text-[11px] font-bold text-slate-400 block mb-1.5 uppercase tracking-wider">
            {t('admin.match.durationLabel')}
          </label>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {ROUND_DURATION_OPTIONS.map((sec) => (
              <button
                key={sec}
                onClick={() => handleDurationChange(sec)}
                className={`py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  roundDurationSeconds === sec
                    ? 'bg-cyan-600 text-white border-cyan-400 shadow-sm'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                }`}
              >
                {sec === 300 ? t('admin.match.fiveMinutes') : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        {/* Pre-round Countdown Selector */}
        <div className="mb-3">
          <label className="text-[11px] font-bold text-slate-400 block mb-1.5 uppercase tracking-wider">
            {t('admin.match.countdownLabel')}
          </label>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {ROUND_COUNTDOWN_OPTIONS.map((sec) => (
              <button
                key={sec}
                onClick={() => handleCountdownChange(sec)}
                className={`py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  gameplayConfig.countdownSeconds === sec
                    ? 'bg-amber-600 text-white border-amber-400 shadow-sm'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                }`}
              >
                {sec === 0 ? t('admin.match.countdownOff') : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        {/* Lobby Auto-Start Toggle */}
        <div className="mb-3 flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white">{t('admin.match.lobbyAutoStart')}</div>
            <p className="text-[10px] text-slate-400 leading-snug">
              {t('admin.match.lobbyAutoStartDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLobbyAutoStartToggle}
            className={`w-10 h-5 shrink-0 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
              gameplayConfig.lobbyAutoStart ? 'bg-violet-500 justify-end' : 'bg-slate-700 justify-start'
            }`}
          >
            <div className="bg-white w-4 h-4 rounded-full shadow" />
          </button>
        </div>

        {/* Push Multipliers - 2x2 Compact Grid */}
        <div className="pt-2.5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">{t('admin.match.chatPush')}</span>
              <span className="font-bold text-yellow-400">+{pushMultipliers.chatPush}%</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="8.0"
              step="0.5"
              value={pushMultipliers.chatPush}
              onChange={(e) => handleMultiplierChange('chatPush', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">{t('admin.match.likePush')}</span>
              <span className="font-bold text-yellow-400">+{pushMultipliers.likePush}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="0.1"
              step="0.01"
              value={pushMultipliers.likePush}
              onChange={(e) => handleMultiplierChange('likePush', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">{t('admin.match.likeCap')}</span>
              <span className="font-bold text-yellow-400">+{pushMultipliers.likePushMaxPerUserPerRound}%</span>
            </div>
            <input
              type="range"
              min="1"
              max="20"
              step="1"
              value={pushMultipliers.likePushMaxPerUserPerRound}
              onChange={(e) =>
                handleMultiplierChange('likePushMaxPerUserPerRound', parseFloat(e.target.value))
              }
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">{t('admin.match.giftPush')}</span>
              <span className="font-bold text-yellow-400">
                +{pushMultipliers.giftPushPerCoin}% {t('admin.match.perCoin')}
              </span>
            </div>
            <input
              type="range"
              min="0.2"
              max="3"
              step="0.1"
              value={pushMultipliers.giftPushPerCoin}
              onChange={(e) => handleMultiplierChange('giftPushPerCoin', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
