import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Info, Loader2, MonitorPlay, MonitorUp } from 'lucide-react';
import { STAGE_SIZE } from '@shared/constants/stage';
import { adminBridge, getClientStageUrl } from '../services/adminBridge';
import { useAdminStore } from '../store/adminStore';
import { openMirrorWindow } from './adminActions';

/** Let the column settle before the heavy WebGL iframe starts loading. */
const IFRAME_MOUNT_DELAY_MS = 250;

/** Largest 720x1280 scale that fits the box. */
function useFitScale(): [React.RefObject<HTMLDivElement | null>, number] {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setScale(Math.min(width / STAGE_SIZE.WIDTH, height / STAGE_SIZE.HEIGHT));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return [boxRef, scale];
}

/**
 * Right column "Live Preview (9:16)": the game client (port 8040) in an iframe at its real
 * 720x1280 size, scaled to fit. Hidden preview = no iframe, so only the Mirror / OBS window renders.
 */
export const LivePreviewPanel: React.FC = () => {
  const { t } = useTranslation();
  const togglePreview = useAdminStore((state) => state.togglePreview);
  const isPreviewHudVisible = useAdminStore((state) => state.isPreviewHudVisible);
  const togglePreviewHud = useAdminStore((state) => state.togglePreviewHud);
  const [isMounted, setIsMounted] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [boxRef, scale] = useFitScale();

  useEffect(() => {
    const timer = setTimeout(() => setIsMounted(true), IFRAME_MOUNT_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const frameRef = useCallback((frame: HTMLIFrameElement | null) => adminBridge.setPreviewFrame(frame), []);
  useEffect(() => () => adminBridge.setPreviewFrame(null), []);
  useEffect(() => adminBridge.setPreviewHud(isPreviewHudVisible), [isPreviewHudVisible]);

  const handleLoad = () => {
    setIsLoaded(true);
    adminBridge.send({ type: 'requestState' });
  };

  return (
    <aside className="flex flex-col h-full w-full min-h-0 bg-[#FFF5F7] lg:border-l-[2.5px] border-t-[2.5px] lg:border-t-0 border-[#3B2820] select-none overflow-hidden">
      <div className="shrink-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 bg-[#FFFDF9] border-b border-[#3B2820]/20">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-[#E8B584] border-2 border-[#3B2820] flex items-center justify-center shrink-0">
            <MonitorPlay className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.6} />
          </div>
          <h2 className="font-display font-bold text-xs text-[#3B2820] whitespace-nowrap">{t('preview.title', 'Live Preview (9:16)')}</h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={togglePreviewHud}
            aria-pressed={isPreviewHudVisible}
            title={t('preview.hudTitle', 'Chỉ áp dụng cho khung Preview này — cửa sổ Mirror / OBS giữ nguyên')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border-[1.5px] border-[#3B2820] text-[10px] font-black cursor-pointer transition-colors ${
              isPreviewHudVisible ? 'bg-[#FFE7B3] hover:bg-[#FFDB94] text-[#3B2820]' : 'bg-[#F9EFE2] hover:bg-[#EFE0CC] text-[#6B5044]'
            }`}
          >
            {isPreviewHudVisible ? <Info className="w-3 h-3 shrink-0" /> : <Eye className="w-3 h-3 shrink-0" />}
            {isPreviewHudVisible ? t('preview.hideHud', 'Ẩn thông tin') : t('preview.showHud', 'Hiện thông tin')}
          </button>
          <button
            type="button"
            onClick={openMirrorWindow}
            title={t('preview.mirrorTitle', 'Mở cửa sổ sạch 720x1280 để OBS / TikTok LIVE Studio bắt')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#3B2820] text-[10px] font-black bg-[#CBEAD2] hover:bg-[#B6E0BF] text-[#245B3A] cursor-pointer transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#249A55] animate-pulse" />
            <MonitorUp className="w-3 h-3" />
            {t('preview.mirror', 'Mirror Live')}
          </button>
          <button
            type="button"
            onClick={togglePreview}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border-[1.5px] border-[#3B2820] text-[10px] font-black bg-[#F9EFE2] hover:bg-[#EFE0CC] text-[#3B2820] cursor-pointer transition-colors"
          >
            <EyeOff className="w-3 h-3 shrink-0" />
            {t('admin.toggle.hidePreview', 'Ẩn Preview')}
          </button>
        </div>
      </div>
      <div ref={boxRef} className="flex-1 min-h-0 w-full relative overflow-hidden p-2 flex items-center justify-center">
        {isMounted && scale > 0 && (
          <div className="relative rounded-xl overflow-hidden border-2 border-[#3B2820]/30 bg-black shrink-0" style={{ width: STAGE_SIZE.WIDTH * scale, height: STAGE_SIZE.HEIGHT * scale }}>
            <iframe
              ref={frameRef}
              src={getClientStageUrl(true)}
              allow="autoplay"
              onLoad={handleLoad}
              title={t('preview.title', 'Live Preview (9:16)')}
              className="absolute left-0 top-0 block border-0 origin-top-left"
              style={{ width: STAGE_SIZE.WIDTH, height: STAGE_SIZE.HEIGHT, transform: `scale(${scale})` }}
            />
          </div>
        )}
        {(!isMounted || !isLoaded) && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="flex flex-col items-center gap-2.5 p-6 rounded-2xl bg-[#FFF9FA] border-2 border-[#3B2820]/30 shadow-sm animate-pulse">
              <Loader2 className="w-6 h-6 text-[#D89B63] animate-spin" />
              <span className="font-display font-bold text-xs text-[#7A5F52]">{t('preview.loading', 'Đang mở Live Preview…')}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
