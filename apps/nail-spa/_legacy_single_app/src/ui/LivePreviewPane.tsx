import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, MonitorPlay, MonitorUp } from 'lucide-react';
import { CAMERA_LIMITS, DEFAULT_CAMERA_SETTINGS } from '../constants/scene';
import { STAGE_SIZE } from '../constants/stage';
import { useAdminStore } from '../store/adminStore';
import { useSpaStore } from '../store/spaStore';
import { openMirrorWindow, updateCamera } from './adminActions';
import { LiveStage } from './stage/LiveStage';
import { ScaledStage } from './stage/ScaledStage';

/**
 * Cột phải: "Live Preview (9:16)". "Ẩn Preview" unmounts the stage (and its WebGL canvas)
 * so the GPU only renders the Mirror Live window that OBS / TikTok LIVE Studio captures.
 */
export const LivePreviewPane: React.FC = () => {
  const { t } = useTranslation();
  const isPreviewVisible = useAdminStore((state) => state.isPreviewVisible);
  const togglePreview = useAdminStore((state) => state.togglePreview);

  const handleWheelZoom = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    const { isDebug3d, camera } = useSpaStore.getState().snapshot.settings;
    if (isDebug3d || camera.isManualOrbit) return;
    const current = camera.zoomScale ?? DEFAULT_CAMERA_SETTINGS.zoomScale;
    const delta = event.deltaY > 0 ? -CAMERA_LIMITS.ZOOM_STEP : CAMERA_LIMITS.ZOOM_STEP;
    const nextZoom = Number(Math.max(CAMERA_LIMITS.ZOOM_MIN, Math.min(CAMERA_LIMITS.ZOOM_MAX, current + delta)).toFixed(2));
    updateCamera({ zoomScale: nextZoom });
  }, []);

  return (
    <aside
      className={`shrink-0 h-full flex flex-col min-h-0 overflow-hidden bg-[#FFF5F8] border-l-[2.5px] border-[#5A3646] ${
        isPreviewVisible ? 'w-[420px] xl:w-[480px] 2xl:w-[540px]' : 'w-[260px]'
      }`}
    >
      <div className="shrink-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 bg-[#FFFDFB] border-b border-[#5A3646]/20">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-[#F7C6D6] border-2 border-[#5A3646] flex items-center justify-center shrink-0">
            <MonitorPlay className="w-3.5 h-3.5 text-[#5A3646]" strokeWidth={2.6} />
          </div>
          <h2 className="font-display font-bold text-xs text-[#3D1F2C] whitespace-nowrap">{t('preview.title', 'Live Preview (9:16)')}</h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openMirrorWindow}
            title={t('preview.mirrorTitle', 'Mở cửa sổ sạch 720x1280 để OBS / TikTok LIVE Studio bắt')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border-[1.5px] border-[#5A3646] text-[10px] font-black bg-[#CBEAD2] hover:bg-[#B6E0BF] text-[#245B3A] cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#249A55] animate-pulse" />
            <MonitorUp className="w-3 h-3" />
            {t('preview.mirror', 'Mirror Live')}
          </button>
          <button
            type="button"
            onClick={togglePreview}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border-[1.5px] border-[#5A3646] text-[10px] font-black bg-[#FBEFF3] hover:bg-[#F5DCE6] text-[#3D1F2C] cursor-pointer"
          >
            {isPreviewVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            {isPreviewVisible ? t('admin.toggle.hidePreview', 'Ẩn Preview') : t('admin.toggle.showPreview', 'Hiện Preview')}
          </button>
        </div>
      </div>
      <div className="flex-1 min-h-0 p-2" onWheel={handleWheelZoom}>
        {isPreviewVisible ? (
          <ScaledStage className="rounded-xl">
            <LiveStage />
          </ScaledStage>
        ) : (
          <div className="h-full rounded-xl border-2 border-dashed border-[#E3B6C7] flex flex-col items-center justify-center gap-2 p-4 text-center">
            <EyeOff className="w-6 h-6 text-[#D46A93]" />
            <p className="font-display font-bold text-sm text-[#3D1F2C]">{t('preview.pausedTitle', 'Preview đang tạm ẩn')}</p>
            <p className="text-[11px] font-extrabold text-[#8A6673]">
              {t('preview.pausedHint', 'Cửa sổ Mirror Live vẫn chạy {{width}}x{{height}} — tiết kiệm GPU cho OBS.', { width: STAGE_SIZE.WIDTH, height: STAGE_SIZE.HEIGHT })}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
