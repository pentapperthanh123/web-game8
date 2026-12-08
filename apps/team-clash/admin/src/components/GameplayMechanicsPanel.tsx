import React from 'react';
import { LIKE_BARRAGE_CONFIG } from '../../../shared/constants/clashConfig';
import { useI18n } from '../i18n';
import { adminEmitter } from '../services/adminEmitter';
import { useAdminStore } from '../store/adminStore';

export const GameplayMechanicsPanel: React.FC = () => {
  const { gameplayConfig, liveState, setGameplayConfig } = useAdminStore();
  const { t } = useI18n();

  const updateGameplay = (partial: Partial<typeof gameplayConfig>) => {
    setGameplayConfig(partial);
    adminEmitter.emitAction('SET_GAMEPLAY_CONFIG', { gameplayConfig: partial });
  };

  const handleThresholdChange = (rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(5, Math.min(180, Math.round(parsed)));
    updateGameplay({ feverThresholdSeconds: clamped });
  };

  const handleMultiplierChange = (rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(1.5, Math.min(5, Math.round(parsed * 10) / 10));
    updateGameplay({ feverMultiplier: clamped });
  };

  const liveStreak = liveState.winStreak;
  const isFeverLive = Boolean(liveState.isFeverActive);
  const isRoundPlaying = liveState.roundStatus === 'PLAYING';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
            {t('admin.gameplay.title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('admin.gameplay.subtitle')}</p>
        </div>

        <div className="flex items-center gap-1.5">
          {isFeverLive && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-500 text-black animate-pulse">
              {t('admin.gameplay.feverBadge', { mult: gameplayConfig.feverMultiplier })}
            </span>
          )}
          {liveStreak && liveStreak.count >= 2 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-black">
              🔥 {liveStreak.side?.toUpperCase()} {liveStreak.count} WINS
            </span>
          )}
        </div>
      </div>

      {/* Feature Toggles + Fever Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {/* 1. Fever Time Card */}
        <div
          className={`p-3 rounded-xl border space-y-2 ${
            gameplayConfig.feverEnabled
              ? 'bg-orange-950/35 border-orange-500/45'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">
              {t('admin.gameplay.feverTitle')}
            </span>
            <button
              type="button"
              onClick={() => updateGameplay({ feverEnabled: !gameplayConfig.feverEnabled })}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                gameplayConfig.feverEnabled
                  ? 'bg-orange-500 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400 font-semibold">
                {t('admin.gameplay.feverThreshold')}
              </span>
              <input
                type="number"
                min={5}
                max={180}
                value={gameplayConfig.feverThresholdSeconds}
                onChange={(e) => handleThresholdChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-orange-300 focus:outline-none focus:border-orange-400"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400 font-semibold">
                {t('admin.gameplay.feverMultiplier')}
              </span>
              <input
                type="number"
                min={1.5}
                max={5}
                step={0.5}
                value={gameplayConfig.feverMultiplier}
                onChange={(e) => handleMultiplierChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-yellow-300 focus:outline-none focus:border-yellow-400"
              />
            </label>
          </div>
        </div>

        {/* 2. Live Captain Toggle Card */}
        <div
          className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
            gameplayConfig.captainEnabled
              ? 'bg-amber-950/35 border-amber-500/45'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">
              {t('admin.gameplay.captainTitle')}
            </span>
            <button
              type="button"
              onClick={() => updateGameplay({ captainEnabled: !gameplayConfig.captainEnabled })}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                gameplayConfig.captainEnabled
                  ? 'bg-amber-500 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow" />
            </button>
          </div>
          <p className="text-[10px] text-slate-400 leading-snug">
            {t('admin.gameplay.captainDesc')}
          </p>
        </div>

        {/* 3. Win Streak Toggle Card */}
        <div
          className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
            gameplayConfig.winStreakEnabled
              ? 'bg-rose-950/35 border-rose-500/45'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">
              {t('admin.gameplay.streakTitle')}
            </span>
            <button
              type="button"
              onClick={() =>
                updateGameplay({ winStreakEnabled: !gameplayConfig.winStreakEnabled })
              }
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                gameplayConfig.winStreakEnabled
                  ? 'bg-rose-500 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow" />
            </button>
          </div>
          <p className="text-[10px] text-slate-400 leading-snug">
            {t('admin.gameplay.streakDesc')}
          </p>
        </div>
      </div>

      {/* Boost Panel Visibility Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-cyan-300">{t('admin.gameplay.boostPanelTitle')}</div>
          <div className="text-[10px] text-slate-400">{t('admin.gameplay.boostPanelDesc')}</div>
        </div>
        <button
          onClick={() => updateGameplay({ showBoostPanel: !gameplayConfig.showBoostPanel })}
          className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ${
            gameplayConfig.showBoostPanel
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          {gameplayConfig.showBoostPanel ? t('admin.gameplay.visible') : t('admin.gameplay.hidden')}
        </button>
      </div>

      {/* Last-Stand Energy Shield Toggle */}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-indigo-300">
            {t('admin.gameplay.shieldTitle')}
          </div>
          <div className="text-[10px] text-slate-400">{t('admin.gameplay.shieldDesc')}</div>
        </div>
        <button
          type="button"
          onClick={() =>
            updateGameplay({ lastStandShieldEnabled: !gameplayConfig.lastStandShieldEnabled })
          }
          className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
            gameplayConfig.lastStandShieldEnabled
              ? 'bg-indigo-500 justify-end'
              : 'bg-slate-700 justify-start'
          }`}
          title={
            gameplayConfig.lastStandShieldEnabled ? t('admin.setup.on') : t('admin.setup.off')
          }
        >
          <div className="bg-white w-4 h-4 rounded-full shadow" />
        </button>
      </div>

      {/* Like Barrage Toggle + likes-per-barrage target */}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-pink-300">{t('admin.gameplay.likeBarrageTitle')}</div>
          <div className="text-[10px] text-slate-400">{t('admin.gameplay.likeBarrageDesc')}</div>
          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] text-slate-400 font-semibold">
              {t('admin.gameplay.likeBarrageTarget')}
            </span>
            {LIKE_BARRAGE_CONFIG.TARGET_OPTIONS.map((target) => (
              <button
                key={target}
                type="button"
                onClick={() => updateGameplay({ likeBarrageTarget: target })}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                  gameplayConfig.likeBarrageTarget === target
                    ? 'bg-pink-600 text-white border-pink-400'
                    : 'bg-slate-900 text-slate-400 border-slate-700 hover:border-slate-600'
                }`}
              >
                {target}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => updateGameplay({ likeBarrageEnabled: !gameplayConfig.likeBarrageEnabled })}
          className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
            gameplayConfig.likeBarrageEnabled ? 'bg-pink-500 justify-end' : 'bg-slate-700 justify-start'
          }`}
          title={gameplayConfig.likeBarrageEnabled ? t('admin.setup.on') : t('admin.setup.off')}
        >
          <div className="bg-white w-4 h-4 rounded-full shadow" />
        </button>
      </div>

      {/* Flash Keyword Toggle + Spawn Now */}
      <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-yellow-300">{t('admin.gameplay.flashKeywordTitle')}</div>
          <div className="text-[10px] text-slate-400">{t('admin.gameplay.flashKeywordDesc')}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => adminEmitter.emitAction('SPAWN_FLASH_KEYWORD')}
            disabled={!isRoundPlaying}
            title={t('admin.gameplay.spawnKeywordSub')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer bg-yellow-950/70 hover:bg-yellow-900 text-yellow-200 border-yellow-500/50 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t('admin.gameplay.spawnKeyword')}
          </button>
          <button
            type="button"
            onClick={() => updateGameplay({ flashKeywordEnabled: !gameplayConfig.flashKeywordEnabled })}
            className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
              gameplayConfig.flashKeywordEnabled ? 'bg-yellow-500 justify-end' : 'bg-slate-700 justify-start'
            }`}
            title={gameplayConfig.flashKeywordEnabled ? t('admin.setup.on') : t('admin.setup.off')}
          >
            <div className="bg-white w-4 h-4 rounded-full shadow" />
          </button>
        </div>
      </div>

      {/* Quick Test Buttons Row */}
      <div className="pt-2.5 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => adminEmitter.emitAction('TRIGGER_FEVER_NOW')}
          className="p-2 rounded-xl bg-orange-950/75 hover:bg-orange-900/90 border border-orange-400/60 text-orange-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.gameplay.testFever')}</span>
          <span className="text-[10px] font-medium text-orange-300/90">
            {t('admin.gameplay.testFeverSub')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => adminEmitter.emitAction('TEST_SWAP_CAPTAIN')}
          className="p-2 rounded-xl bg-amber-950/75 hover:bg-amber-900/90 border border-amber-400/60 text-amber-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.gameplay.testSwapCaptain')}</span>
          <span className="text-[10px] font-medium text-amber-300/90">
            {t('admin.gameplay.testSwapCaptainSub')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => adminEmitter.emitAction('ADD_TEST_STREAK')}
          className="p-2 rounded-xl bg-rose-950/75 hover:bg-rose-900/90 border border-rose-400/60 text-rose-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.gameplay.addStreak')}</span>
          <span className="text-[10px] font-medium text-rose-300/90">
            {t('admin.gameplay.addStreakSub')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => adminEmitter.emitAction('RESET_WIN_STREAK')}
          className="p-2 rounded-xl bg-slate-800/85 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.gameplay.resetStreak')}</span>
          <span className="text-[10px] font-medium text-slate-400">
            {t('admin.gameplay.resetStreakSub')}
          </span>
        </button>
      </div>
    </div>
  );
};
