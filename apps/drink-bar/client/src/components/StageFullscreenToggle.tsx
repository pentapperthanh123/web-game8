import React, { useEffect, useState } from 'react';
import { drinkBarAudio } from '../services/audioManager';

interface StageFullscreenToggleProps {
  isMirrorPreview: boolean;
  label: string;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

function checkStandaloneOrObs(): boolean {
  if (typeof window === 'undefined') return true;
  if ('obsstudio' in window) return true;
  const nav = window.navigator as NavigatorWithStandalone;
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    return (
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: standalone)').matches
    );
  }
  return false;
}

function checkFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof document.documentElement?.requestFullscreen === 'function';
}

export const StageFullscreenToggle: React.FC<StageFullscreenToggleProps> = ({
  isMirrorPreview,
  label,
}) => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  if (isMirrorPreview || isFullscreen || checkStandaloneOrObs() || !checkFullscreenSupported()) {
    return null;
  }

  const handleEnterFullscreen = () => {
    void drinkBarAudio.unlock(true);
    try {
      void document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      // Ignore browsers that block or do not support fullscreen navigationUI option
    }
  };

  return (
    <button
      type="button"
      onClick={handleEnterFullscreen}
      className="absolute bottom-[18px] right-[18px] z-40 px-3 py-1.5 rounded-full bg-[#FFFDF9]/95 hover:bg-[#FFF1C2] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] text-[12px] font-black text-[#3B2820] cursor-pointer"
    >
      ⛶ {label}
    </button>
  );
};

