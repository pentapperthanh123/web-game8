import React from 'react';
import { AUDIO_FILE_URL_REGEX, LOCAL_BGM_FILE_PATH } from '../../../shared/constants/clashConfig';
import { adminEmitter } from '../services/adminEmitter';
import { useAdminStore } from '../store/adminStore';

export const AudioHostPanel: React.FC = () => {
  const { soundConfig, setSoundConfig } = useAdminStore();
  const [ytInputUrl, setYtInputUrl] = React.useState<string>(soundConfig.youtubeUrl || '');

  const handleUpdate = (field: keyof typeof soundConfig, value: unknown) => {
    const updated = { [field]: value };
    setSoundConfig(updated);
    adminEmitter.emitAction('SET_SOUND_CONFIG', { soundConfig: updated });
  };

  const handleSaveYoutubeUrl = () => {
    handleUpdate('youtubeUrl', ytInputUrl.trim());
  };

  const handleResetToDefaultBeat = () => {
    setYtInputUrl('');
    handleUpdate('youtubeUrl', '');
  };

  const handleTestSound = (
    soundType: 'SMALL' | 'MEDIUM' | 'LARGE' | 'ROUND_END',
    soundTeam?: 'LEFT' | 'RIGHT'
  ) => {
    adminEmitter.emitAction('TEST_SOUND', { soundType, soundTeam });
  };

  const handleTestAnnouncer = () => {
    adminEmitter.emitAction('TEST_ANNOUNCER');
  };

  const bgmSource = soundConfig.youtubeUrl?.trim() ?? '';
  const isUsingYoutube = bgmSource.length > 0;
  const isUsingLocalFile = AUDIO_FILE_URL_REGEX.test(bgmSource);

  let bgmBadgeText = 'SYNTH ELECTRO 128→140 BPM';
  let bgmBadgeClass = 'bg-indigo-500 text-white';
  if (isUsingLocalFile) {
    bgmBadgeText = 'FILE MP3 OFFLINE';
    bgmBadgeClass = 'bg-emerald-500 text-black';
  } else if (isUsingYoutube) {
    bgmBadgeText = 'YOUTUBE BGM';
    bgmBadgeClass = 'bg-rose-500 text-white';
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
      <h2 className="text-base font-extrabold text-white flex items-center gap-2">
        🎙️ MIXER ÂM THANH, HYPE ANNOUNCER &amp; HOST MIC
      </h2>

      {/* BGM Source Card */}
      <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <span className="text-sm font-bold text-white">🎵 Nhạc Nền Trận Đấu</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${bgmBadgeClass}`}>
              {bgmBadgeText}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Mặc định phát file <code className="text-cyan-400 font-mono">{LOCAL_BGM_FILE_PATH}</code> hoặc link YouTube;
          nếu để trống sẽ chạy <strong>Arcade Electro Synth (128→140 BPM)</strong>.
        </p>

        <div className="flex gap-2">
          <input
            type="text"
            value={ytInputUrl}
            onChange={(e) => setYtInputUrl(e.target.value)}
            placeholder="/audio/bgm.mp3 hoặc https://www.youtube.com/watch?v=..."
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-mono"
          />
          <button
            type="button"
            onClick={handleSaveYoutubeUrl}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition active:scale-95 cursor-pointer whitespace-nowrap"
          >
            Áp Dụng
          </button>
          {isUsingYoutube && (
            <button
              type="button"
              onClick={handleResetToDefaultBeat}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-medium transition cursor-pointer whitespace-nowrap"
            >
              Về Synth Beat
            </button>
          )}
        </div>
      </div>

      {/* Host Switches: Mic Mode + Hype Announcer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Mic Mode Card */}
        <div
          className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
            soundConfig.micModeEnabled
              ? 'bg-emerald-950/40 border-emerald-500/50'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-bold text-white truncate">Chế Độ Mở Mic</span>
              {soundConfig.micModeEnabled && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-500 text-black">
                  BẬT
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Hạ nhạc nền 15% để Host bình luận</p>
          </div>

          <button
            type="button"
            onClick={() => handleUpdate('micModeEnabled', !soundConfig.micModeEnabled)}
            className={`w-11 h-6 shrink-0 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
              soundConfig.micModeEnabled ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
            }`}
          >
            <div className="bg-white w-4 h-4 rounded-full shadow-md" />
          </button>
        </div>

        {/* Hype Announcer Toggle Card */}
        <div
          className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
            soundConfig.announcerEnabled
              ? 'bg-amber-950/40 border-amber-500/50'
              : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-bold text-white truncate">📢 Hype Announcer</span>
              {soundConfig.announcerEnabled && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-400 text-black">
                  BẬT
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Hô FIGHT, ULTIMATE, COMEBACK, K.O!
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleUpdate('announcerEnabled', !soundConfig.announcerEnabled)}
            className={`w-11 h-6 shrink-0 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
              soundConfig.announcerEnabled ? 'bg-amber-500 justify-end' : 'bg-slate-700 justify-start'
            }`}
          >
            <div className="bg-white w-4 h-4 rounded-full shadow-md" />
          </button>
        </div>
      </div>

      {/* Granular 5-Channel Mixer: Master + BGM + SFX + Clash Hum + Announcer */}
      <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-200 uppercase tracking-wider">
            🎚️ Mixer Âm Lượng Riêng Biệt
          </span>
          <button
            type="button"
            onClick={handleTestAnnouncer}
            className="px-2.5 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/50 text-[11px] font-bold text-amber-200 transition active:scale-95 cursor-pointer"
          >
            📢 Thử Giọng Hô
          </button>
        </div>

        {/* Master */}
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300 font-semibold">🔊 Master Tổng</span>
            <span className="text-white font-bold">{Math.round(soundConfig.masterVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={soundConfig.masterVolume}
            onChange={(e) => handleUpdate('masterVolume', parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
          />
        </div>

        {/* 2x2 Separate Channel Sliders: BGM, SFX, Clash Hum, Announcer */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 pt-1">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">🎵 BGM (Nhạc Nền)</span>
              <span className="text-cyan-300 font-bold">
                {Math.round(soundConfig.bgmVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={soundConfig.bgmVolume}
              onChange={(e) => handleUpdate('bgmVolume', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">💥 SFX (Đòn Đánh / Quà)</span>
              <span className="text-pink-300 font-bold">
                {Math.round(soundConfig.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={soundConfig.sfxVolume}
              onChange={(e) => handleUpdate('sfxVolume', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">⚡ Clash Hum (Rì Rầm Tia)</span>
              <span className="text-sky-300 font-bold">
                {Math.round(soundConfig.clashHumVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={soundConfig.clashHumVolume}
              onChange={(e) => handleUpdate('clashHumVolume', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">📢 Announcer (Giọng Hô)</span>
              <span className="text-amber-300 font-bold">
                {Math.round(soundConfig.announcerVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={soundConfig.announcerVolume}
              onChange={(e) => handleUpdate('announcerVolume', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
            />
          </div>
        </div>
      </div>

      {/* Quick Audio Test Buttons */}
      <div className="pt-2 border-t border-slate-800">
        <span className="text-xs font-bold text-slate-300 block mb-2">
          🎧 Thử Nhanh Âm Thanh PK (3-Layer + Soft Saturation):
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            onClick={() => handleTestSound('SMALL', 'LEFT')}
            className="px-2 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-pink-300 transition active:scale-95 text-center cursor-pointer"
          >
            ⚡ Impact Trái
          </button>
          <button
            type="button"
            onClick={() => handleTestSound('SMALL', 'RIGHT')}
            className="px-2 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-cyan-300 transition active:scale-95 text-center cursor-pointer"
          >
            ⚡ Impact Phải
          </button>
          <button
            type="button"
            onClick={() => handleTestSound('MEDIUM')}
            className="px-2 py-2 rounded-xl bg-cyan-950/70 hover:bg-cyan-900 border border-cyan-700/60 text-[11px] font-bold text-cyan-200 transition active:scale-95 text-center cursor-pointer"
          >
            🔥 Super Beam
          </button>
          <button
            type="button"
            onClick={() => handleTestSound('LARGE')}
            className="px-2 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-700/60 text-[11px] font-bold text-rose-200 transition active:scale-95 text-center cursor-pointer"
          >
            💥 Ultimate
          </button>
          <button
            type="button"
            onClick={() => handleTestSound('ROUND_END')}
            className="px-2 py-2 rounded-xl bg-amber-950/70 hover:bg-amber-900 border border-amber-700/60 text-[11px] font-bold text-amber-200 transition active:scale-95 text-center cursor-pointer col-span-2 sm:col-span-1"
          >
            🏆 Victory
          </button>
        </div>
      </div>

      {/* Mute Button */}
      <div className="pt-1 flex justify-end">
        <button
          type="button"
          onClick={() => handleUpdate('isMuted', !soundConfig.isMuted)}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
            soundConfig.isMuted
              ? 'bg-rose-600/20 text-rose-300 border-rose-500'
              : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
          }`}
        >
          {soundConfig.isMuted ? '🔇 Đã Tắt Âm' : '🔊 Đang Bật Âm Thanh'}
        </button>
      </div>
    </div>
  );
};
