import React, { useEffect, useRef, useState } from 'react';
import type { TeamId } from '../../../shared/types/clash';
import { useI18n } from '../i18n';
import { adminEmitter } from '../services/adminEmitter';
import { autoBotService } from '../services/autoBotService';
import { useAdminStore } from '../store/adminStore';

const SUPER_BEAM_TEST_COINS = 10;
const ULTIMATE_TEST_COINS = 30;
const SMALL_GIFT_TEST_COINS = 1;
const SPAM_COMBO_TOTAL_HITS = 20;
const SPAM_COMBO_INTERVAL_MS = 75;

export const LiveSimulator: React.FC = () => {
  const { isAutoBotActive, liveState, setAutoBotActive } = useAdminStore();
  const { t } = useI18n();
  const [isSpammingCombo, setIsSpammingCombo] = useState(false);
  const nextTestSideRef = useRef<TeamId>('LEFT');
  const comboTimerRef = useRef<number | null>(null);

  const isDangerZoneActive = Boolean(liveState.isStrobeWarning);

  const stopSpamCombo = () => {
    if (comboTimerRef.current !== null) {
      window.clearInterval(comboTimerRef.current);
      comboTimerRef.current = null;
    }
    setIsSpammingCombo(false);
  };

  useEffect(() => {
    return () => {
      if (comboTimerRef.current !== null) {
        window.clearInterval(comboTimerRef.current);
      }
    };
  }, []);

  const pickAlternatingSide = (): TeamId => {
    const current = nextTestSideRef.current;
    nextTestSideRef.current = current === 'LEFT' ? 'RIGHT' : 'LEFT';
    return current;
  };

  const handleToggleAutoBot = () => {
    const nextState = !isAutoBotActive;
    setAutoBotActive(nextState);
    if (nextState) {
      autoBotService.start();
    } else {
      autoBotService.stop();
    }
  };

  const handleSimulateChat = (team: TeamId) => {
    const isLeft = team === 'LEFT';
    const text = isLeft ? 'g' : 'b';
    const username = isLeft ? 'GamerGirl_Top1' : 'SuperBoy_99';

    adminEmitter.emitLiveEvent({
      type: 'CHAT',
      timestamp: Date.now(),
      user: {
        id: `sim_${username}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        username,
        nickname: username,
        avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`,
      },
      text,
      team,
    });
  };

  const handleSimulateGift = (team: TeamId, coins: number, giftName: string) => {
    const isLeft = team === 'LEFT';
    const username = isLeft ? 'TyPhu_GirlTeam' : 'DaiGia_BoyTeam';

    adminEmitter.emitLiveEvent({
      type: 'GIFT',
      timestamp: Date.now(),
      user: {
        id: `sim_${username}`,
        username,
        nickname: username,
        avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`,
      },
      giftName,
      coinValue: coins,
      repeatCount: 1,
      team,
    });
  };

  const handleSpamCombo = () => {
    if (isSpammingCombo) {
      stopSpamCombo();
      return;
    }

    const comboSide = pickAlternatingSide();
    let firedHits = 0;
    setIsSpammingCombo(true);

    const fireSingleHit = () => {
      firedHits += 1;
      const isChatHit = firedHits % 3 !== 0;
      const viewerIdx = (firedHits % 6) + 1;
      const username = comboSide === 'LEFT' ? `ComboGirl_${viewerIdx}` : `ComboBoy_${viewerIdx}`;

      if (isChatHit) {
        adminEmitter.emitLiveEvent({
          type: 'CHAT',
          timestamp: Date.now(),
          user: {
            id: `combo_${comboSide}_${firedHits}_${Date.now()}`,
            username,
            nickname: username,
            avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`,
          },
          text: comboSide === 'LEFT' ? 'g' : 'b',
          team: comboSide,
        });
      } else {
        adminEmitter.emitLiveEvent({
          type: 'LIKE',
          timestamp: Date.now(),
          user: {
            id: `combo_${comboSide}_${viewerIdx}`,
            username,
            nickname: username,
            avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`,
          },
          count: 8,
          team: comboSide,
        });
      }

      if (firedHits >= SPAM_COMBO_TOTAL_HITS) {
        stopSpamCombo();
      }
    };

    fireSingleHit();
    comboTimerRef.current = window.setInterval(fireSingleHit, SPAM_COMBO_INTERVAL_MS);
  };

  const handleTestSuperBeam = () => {
    const side = pickAlternatingSide();
    handleSimulateGift(side, SUPER_BEAM_TEST_COINS, 'Finger Heart');
  };

  const handleTestUltimate = () => {
    const side = pickAlternatingSide();
    handleSimulateGift(side, ULTIMATE_TEST_COINS, 'Galaxy');
  };

  const handleToggleDangerZone = () => {
    adminEmitter.emitAction('TOGGLE_DANGER_ZONE');
  };

  const handleTestVictory = (winner: TeamId) => {
    adminEmitter.emitAction('TEST_VICTORY', { testWinner: winner });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
            {t('admin.sim.title')}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">{t('admin.sim.subtitle')}</p>
        </div>

        {/* Auto-Bot Switch */}
        <button
          type="button"
          onClick={handleToggleAutoBot}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer border ${
            isAutoBotActive
              ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
              : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          <span>{isAutoBotActive ? t('admin.sim.stopBot') : t('admin.sim.startBot')}</span>
        </button>
      </div>

      {/* Basic Interaction Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => handleSimulateChat('LEFT')}
          className="p-2.5 rounded-xl bg-pink-950/60 hover:bg-pink-900/80 border border-pink-500/40 text-pink-200 text-xs font-bold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.sim.chatLeft')}</span>
          <span className="text-[10px] text-pink-400/80">{t('admin.sim.chatSub')}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSimulateChat('RIGHT')}
          className="p-2.5 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/80 border border-cyan-500/40 text-cyan-200 text-xs font-bold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.sim.chatRight')}</span>
          <span className="text-[10px] text-cyan-400/80">{t('admin.sim.chatSub')}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSimulateGift('LEFT', SMALL_GIFT_TEST_COINS, 'Rose')}
          className="p-2.5 rounded-xl bg-pink-900/40 hover:bg-pink-800/60 border border-pink-400/50 text-white text-xs font-bold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.sim.smallGift')}</span>
          <span className="text-[10px] text-pink-300">{t('admin.sim.smallGiftSub')}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSimulateGift('RIGHT', ULTIMATE_TEST_COINS, 'Galaxy')}
          className="p-2.5 rounded-xl bg-cyan-900/40 hover:bg-cyan-800/60 border border-cyan-400/50 text-white text-xs font-bold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
        >
          <span>{t('admin.sim.bigGift')}</span>
          <span className="text-[10px] text-yellow-300">{t('admin.sim.bigGiftSub')}</span>
        </button>
      </div>

      {/* Dedicated Anime VFX & SFX Overhaul Quick-Test Cluster */}
      <div className="pt-2.5 border-t border-slate-800">
        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
          {t('admin.sim.vfxCluster')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleSpamCombo}
            className={`p-2.5 rounded-xl border text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer ${
              isSpammingCombo
                ? 'bg-emerald-600/80 border-emerald-300 text-white animate-pulse'
                : 'bg-emerald-950/70 hover:bg-emerald-900/80 border-emerald-500/50 text-emerald-100'
            }`}
          >
            <span>
              {isSpammingCombo
                ? t('admin.sim.spamComboOn')
                : t('admin.sim.spamCombo', { count: SPAM_COMBO_TOTAL_HITS })}
            </span>
            <span className="text-[10px] font-medium text-emerald-300/90">
              {t('admin.sim.spamComboSub')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleTestSuperBeam}
            className="p-2.5 rounded-xl bg-sky-950/70 hover:bg-sky-900/80 border border-sky-400/50 text-sky-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <span>{t('admin.sim.testSuperBeam')}</span>
            <span className="text-[10px] font-medium text-sky-300/90">
              {t('admin.sim.testSuperBeamSub')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleTestUltimate}
            className="p-2.5 rounded-xl bg-amber-950/70 hover:bg-amber-900/80 border border-amber-400/60 text-amber-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <span>{t('admin.sim.testUltimate')}</span>
            <span className="text-[10px] font-medium text-amber-300/90">
              {t('admin.sim.testUltimateSub')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleDangerZone}
            className={`p-2.5 rounded-xl border text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer ${
              isDangerZoneActive
                ? 'bg-rose-600/85 border-yellow-300 text-white animate-pulse'
                : 'bg-rose-950/80 hover:bg-rose-900/90 border-rose-500/60 text-rose-100'
            }`}
          >
            <span>
              {t('admin.sim.toggleDanger')}
              {isDangerZoneActive ? t('admin.sim.dangerActiveTag') : ''}
            </span>
            <span className="text-[10px] font-medium text-rose-200/90">
              {t('admin.sim.toggleDangerSub')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTestVictory('LEFT')}
            className="p-2.5 rounded-xl bg-pink-950/75 hover:bg-pink-900/85 border border-pink-400/60 text-pink-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <span>{t('admin.sim.testVictoryLeft')}</span>
            <span className="text-[10px] font-medium text-pink-300/90">
              {t('admin.sim.testVictorySub')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTestVictory('RIGHT')}
            className="p-2.5 rounded-xl bg-cyan-950/75 hover:bg-cyan-900/85 border border-cyan-400/60 text-cyan-100 text-xs font-extrabold transition-all active:scale-95 text-center flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <span>{t('admin.sim.testVictoryRight')}</span>
            <span className="text-[10px] font-medium text-cyan-300/90">
              {t('admin.sim.testVictorySub')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
