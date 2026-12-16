import React, { useEffect } from 'react';
import { asmrAudio } from '../core/asmrAudioEngine';
import { startHostRuntime } from '../core/spaRuntime';
import { useLanguageSync } from '../hooks/useLanguageSync';
import { ControlPanel } from './ControlPanel';
import { LivePreviewPane } from './LivePreviewPane';

/** Admin route: split screen — control panel (left) + Live Preview 9:16 (right). Hosts the engine. */
export const AdminApp: React.FC = () => {
  useLanguageSync();

  useEffect(() => {
    const stopRuntime = startHostRuntime();
    // Browsers only start Web Audio after a user gesture: unlock on the first admin click
    const unlockAudio = () => asmrAudio.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      stopRuntime();
    };
  }, []);

  return (
    <div className="h-screen w-full overflow-hidden flex flex-row">
      <ControlPanel />
      <LivePreviewPane />
    </div>
  );
};
