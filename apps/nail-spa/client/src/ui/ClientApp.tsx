import React, { useEffect } from 'react';
import { asmrAudio } from '../core/asmrAudioEngine';
import { startClientRuntime } from '../core/spaRuntime';
import { useLanguageSync } from '../hooks/useLanguageSync';
import { LiveStage } from './stage/LiveStage';

interface ClientAppProps {
  isEmbedded: boolean;
  isQa: boolean;
}

/**
 * Full-viewport live stage — no pixel lock, no black bars, fills any window aspect ratio
 * (desktop fullscreen, 720x1280 Mirror Live window, OBS browser source or the admin preview).
 */
export const ClientApp: React.FC<ClientAppProps> = ({ isEmbedded, isQa }) => {
  useLanguageSync();

  useEffect(() => {
    document.body.classList.add('mirror-mode');
    const stopRuntime = startClientRuntime({ isEmbedded, isQa });
    // Browsers only start Web Audio after a user gesture inside this window
    const unlockAudio = () => asmrAudio.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      document.body.classList.remove('mirror-mode');
      stopRuntime();
    };
  }, [isEmbedded, isQa]);

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden">
      <LiveStage />
    </div>
  );
};
