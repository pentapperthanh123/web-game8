import React, { useEffect } from 'react';
import { asmrAudio } from '../core/asmrAudioEngine';
import { startMirrorRuntime } from '../core/spaRuntime';
import { useLanguageSync } from '../hooks/useLanguageSync';
import { LiveStage } from './stage/LiveStage';

/**
 * Full-viewport live preview (`/` and `?mirror=1`) — no mobile pixel lock, no black bars,
 * automatically fills any window aspect ratio (desktop fullscreen or 9:16 OBS capture).
 */
export const MirrorApp: React.FC = () => {
  useLanguageSync();

  useEffect(() => {
    document.body.classList.add('mirror-mode');
    const stopRuntime = startMirrorRuntime();
    const unlockAudio = () => asmrAudio.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      document.body.classList.remove('mirror-mode');
      stopRuntime();
    };
  }, []);

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden">
      <LiveStage />
    </div>
  );
};
