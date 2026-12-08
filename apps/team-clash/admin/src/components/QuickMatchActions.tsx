import { Pause, Play } from 'lucide-react';
import React from 'react';
import { useI18n } from '../i18n';
import { adminEmitter } from '../services/adminEmitter';
import { useAdminStore } from '../store/adminStore';

const SECONDARY_BUTTON_CLASS =
  'px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border shadow-sm transition-all active:scale-95 cursor-pointer';

/**
 * The host's most-used match buttons (Start/Pause, Reset Round/Match, Rebalance, Drama),
 * pinned in the header so they are always one click away.
 */
export const QuickMatchActions: React.FC = () => {
  const { t } = useI18n();
  const { liveState, roundDurationSeconds } = useAdminStore();
  // The countdown is part of a running round: the button pauses it too.
  const isPlaying = liveState.roundStatus === 'PLAYING' || liveState.roundStatus === 'COUNTDOWN';

  const handleTogglePlay = () => {
    adminEmitter.emitAction(isPlaying ? 'PAUSE_ROUND' : 'START_ROUND');
  };

  const handleResetMatch = () => {
    // One click away in the header now, so wiping the series score asks first.
    if (!window.confirm(t('admin.match.resetMatchConfirm'))) return;
    adminEmitter.emitAction('RESET_MATCH');
    useAdminStore.getState().updateLiveState({
      roundNumber: 1,
      seriesScore: { left: 0, right: 0 },
      // A new match reopens the intro lobby; Start then runs the countdown.
      roundStatus: 'LOBBY',
      roundCountdownRemaining: 0,
      roundTimeRemaining: roundDurationSeconds,
      clashPosition: 50.0,
      targetPosition: 50.0,
      leftScore: 0,
      rightScore: 0,
    });
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleTogglePlay}
        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap shadow-lg transition-all active:scale-95 cursor-pointer border ${
          isPlaying
            ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-400'
            : 'bg-gradient-to-r from-pink-600 to-cyan-600 hover:from-pink-500 hover:to-cyan-500 text-white border-white/40 animate-pulse shadow-pink-500/20'
        }`}
      >
        {isPlaying ? (
          <Pause className="w-3.5 h-3.5 fill-white" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-white" />
        )}
        <span>{isPlaying ? t('admin.header.pause') : t('admin.header.startMatch')}</span>
      </button>
      <button
        type="button"
        onClick={() => adminEmitter.emitAction('RESET_ROUND')}
        title={t('admin.match.resetRoundTitle')}
        className={`${SECONDARY_BUTTON_CLASS} bg-slate-800 hover:bg-slate-700 text-white border-slate-700`}
      >
        {t('admin.match.resetRound')}
      </button>
      <button
        type="button"
        onClick={handleResetMatch}
        title={t('admin.match.resetMatchTitle')}
        className={`${SECONDARY_BUTTON_CLASS} bg-purple-950/70 hover:bg-purple-900 text-purple-300 border-purple-500/40`}
      >
        {t('admin.match.resetMatch')}
      </button>
      <button
        type="button"
        onClick={() => adminEmitter.emitAction('REBALANCE_50_50')}
        title={t('admin.match.rebalanceTitle')}
        className={`${SECONDARY_BUTTON_CLASS} bg-cyan-950/70 hover:bg-cyan-900 text-cyan-300 border-cyan-500/40`}
      >
        {t('admin.match.rebalance')}
      </button>
      <button
        type="button"
        onClick={() => adminEmitter.emitAction('DRAMA_BOOST')}
        title={t('admin.match.dramaTitle')}
        className={`${SECONDARY_BUTTON_CLASS} bg-rose-600/30 hover:bg-rose-600/40 text-rose-300 border-rose-500/50`}
      >
        {t('admin.match.drama')}
      </button>
    </div>
  );
};
