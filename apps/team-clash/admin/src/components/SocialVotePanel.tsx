import React from 'react';
import { useI18n } from '../i18n';
import { adminEmitter } from '../services/adminEmitter';
import { useAdminStore } from '../store/adminStore';

export const SocialVotePanel: React.FC = () => {
  const { socialConfig, liveState, setSocialConfig } = useAdminStore();
  const { t } = useI18n();
  // Show what the stage is actually using (it may have reloaded with the default since).
  const isVoteEnabled = liveState.socialConfig?.liveVoteEnabled ?? socialConfig.liveVoteEnabled;

  const updateSocial = (partial: Partial<typeof socialConfig>) => {
    setSocialConfig(partial);
    adminEmitter.emitAction('SET_SOCIAL_CONFIG', { socialConfig: partial });
  };

  const handleFollowPercentChange = (raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    updateSocial({ followPushPercent: Math.max(1, Math.min(30, Math.round(num * 10) / 10)) });
  };

  const handleSharePercentChange = (raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    updateSocial({ sharePushPercent: Math.max(1, Math.min(40, Math.round(num * 10) / 10)) });
  };

  const handleShareCooldownChange = (raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    updateSocial({ shareCooldownSeconds: Math.max(5, Math.min(1800, Math.round(num))) });
  };

  const uniqueFollowers = liveState.uniqueFollowerCount ?? 0;
  const totalLiveVotes = liveState.liveVote?.totalVotes ?? 0;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
            {t('admin.social.title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('admin.social.subtitle')}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            {t('admin.social.uniqueFollowers', { count: uniqueFollowers })}
          </span>
          {totalLiveVotes > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-yellow-400 text-black">
              {t('admin.social.totalVotes', { count: totalLiveVotes })}
            </span>
          )}
        </div>
      </div>

      {/* 3 Control Cards: Follow Buff, Share Buff, Live Vote */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {/* 1. Follow Buff */}
        <div
          className={`p-3 rounded-xl border space-y-2 ${
            socialConfig.followEnabled
              ? 'bg-emerald-950/30 border-emerald-500/45'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">{t('admin.social.followTitle')}</span>
            <button
              type="button"
              onClick={() => updateSocial({ followEnabled: !socialConfig.followEnabled })}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                socialConfig.followEnabled
                  ? 'bg-emerald-500 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow" />
            </button>
          </div>

          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] text-slate-400 font-semibold">
              {t('admin.social.pushPercent')}
            </span>
            <input
              type="number"
              min={1}
              max={30}
              step={0.5}
              value={socialConfig.followPushPercent}
              onChange={(e) => handleFollowPercentChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-emerald-300 focus:outline-none focus:border-emerald-400"
            />
          </label>

          <button
            type="button"
            onClick={() => adminEmitter.emitAction('RESET_FOLLOW_CACHE')}
            className="w-full py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 transition cursor-pointer"
          >
            {t('admin.social.resetFollowCache', { count: uniqueFollowers })}
          </button>
        </div>

        {/* 2. Share Buff */}
        <div
          className={`p-3 rounded-xl border space-y-2 ${
            socialConfig.shareEnabled
              ? 'bg-amber-950/30 border-amber-500/45'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">{t('admin.social.shareTitle')}</span>
            <button
              type="button"
              onClick={() => updateSocial({ shareEnabled: !socialConfig.shareEnabled })}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                socialConfig.shareEnabled
                  ? 'bg-amber-500 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400 font-semibold">
              {t('admin.social.pushPercent')}
            </span>
              <input
                type="number"
                min={1}
                max={40}
                step={0.5}
                value={socialConfig.sharePushPercent}
                onChange={(e) => handleSharePercentChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-amber-300 focus:outline-none focus:border-amber-400"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400 font-semibold">
                {t('admin.social.cooldownSec')}
              </span>
              <input
                type="number"
                min={5}
                max={1800}
                step={10}
                value={socialConfig.shareCooldownSeconds}
                onChange={(e) => handleShareCooldownChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-yellow-300 focus:outline-none focus:border-yellow-400"
              />
            </label>
          </div>
        </div>

        {/* 3. Live Vote Toggle */}
        <div
          className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
            isVoteEnabled
              ? 'bg-indigo-950/35 border-indigo-500/45'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">{t('admin.social.voteTitle')}</span>
            <button
              type="button"
              onClick={() => updateSocial({ liveVoteEnabled: !isVoteEnabled })}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                isVoteEnabled
                  ? 'bg-indigo-500 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow" />
            </button>
          </div>
          <p className="text-[10px] text-slate-400 leading-snug">{t('admin.social.voteDesc')}</p>
        </div>
      </div>

      {/* Quick Test Buttons */}
      <div className="pt-2.5 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() =>
            adminEmitter.emitAction('TEST_FOLLOW', { testDuplicateFollow: false })
          }
          className="p-2 rounded-xl bg-emerald-950/75 hover:bg-emerald-900/90 border border-emerald-400/60 text-emerald-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.social.testFollow')}</span>
          <span className="text-[10px] font-medium text-emerald-300/90">
            +{socialConfig.followPushPercent}%
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            adminEmitter.emitAction('TEST_FOLLOW', { testDuplicateFollow: true })
          }
          className="p-2 rounded-xl bg-slate-800/85 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.social.testFollow')} (x2)</span>
          <span className="text-[10px] font-medium text-slate-400">Anti-Spam</span>
        </button>

        <button
          type="button"
          onClick={() => adminEmitter.emitAction('TEST_SHARE')}
          className="p-2 rounded-xl bg-amber-950/75 hover:bg-amber-900/90 border border-amber-400/60 text-amber-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.social.testShare')}</span>
          <span className="text-[10px] font-medium text-amber-300/90">
            +{socialConfig.sharePushPercent}%
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            adminEmitter.emitAction('SIMULATE_VOTES', { voteSimulationCount: 15 })
          }
          className="p-2 rounded-xl bg-indigo-950/75 hover:bg-indigo-900/90 border border-indigo-400/60 text-indigo-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.social.testVote1')}</span>
          <span className="text-[10px] font-medium text-indigo-300/90">15 Votes</span>
        </button>
      </div>
    </div>
  );
};
