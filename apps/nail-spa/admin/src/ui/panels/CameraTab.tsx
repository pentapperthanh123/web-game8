import React from 'react';
import { useTranslation } from 'react-i18next';
import { Bug, Camera, MonitorUp, Move3d, RotateCcw } from 'lucide-react';
import { CAMERA_LIMITS, DEFAULT_CAMERA_SETTINGS } from '@shared/constants/scene';
import type { CameraMode, CameraSettings } from '@shared/core/types';
import { useSpaStore } from '../../store/spaStore';
import { openMirrorWindow, toggleSetting, updateCamera } from '../adminActions';
import { PanelCard, ToggleChip } from '../controls/ToggleChip';

/** Quick angles of the "Góc Quay 3D" tab: the room, the four stations and the waiting lounge. */
const QUICK_ANGLES: { mode: CameraMode; labelKey: string; fallback: string }[] = [
  { mode: 'overview', labelKey: 'admin.camera.angles.overview', fallback: 'Toàn Cảnh Tiệm' },
  { mode: 'nail', labelKey: 'admin.camera.angles.nail', fallback: 'Quầy Nail' },
  { mode: 'pedicure', labelKey: 'admin.camera.angles.pedicure', fallback: 'Góc Pedicure' },
  { mode: 'hairWash', labelKey: 'admin.camera.angles.hairWash', fallback: 'Gội Dưỡng Sinh' },
  { mode: 'facial', labelKey: 'admin.camera.angles.facial', fallback: 'Phòng Spa' },
  { mode: 'waitingLounge', labelKey: 'admin.camera.angles.waitingLounge', fallback: 'Ghế Chờ' },
];
const SLIDER_STEP = { FOV: 1, ZOOM: 0.05, DISTANCE: 0.05, HEIGHT: 0.05, SPEED: 0.1 } as const;

interface SliderSpec {
  key: keyof Pick<CameraSettings, 'zoomScale' | 'fov' | 'distanceScale' | 'heightOffset' | 'transitionSpeed'>;
  labelKey: string;
  fallback: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderSpec[] = [
  { key: 'fov', labelKey: 'admin.camera.fov', fallback: 'Góc nhìn (FOV)', min: CAMERA_LIMITS.FOV_MIN, max: CAMERA_LIMITS.FOV_MAX, step: SLIDER_STEP.FOV },
  { key: 'zoomScale', labelKey: 'admin.camera.zoom', fallback: 'Thu phóng (Zoom)', min: CAMERA_LIMITS.ZOOM_MIN, max: CAMERA_LIMITS.ZOOM_MAX, step: SLIDER_STEP.ZOOM },
  { key: 'distanceScale', labelKey: 'admin.camera.distance', fallback: 'Khoảng cách', min: CAMERA_LIMITS.DISTANCE_MIN, max: CAMERA_LIMITS.DISTANCE_MAX, step: SLIDER_STEP.DISTANCE },
  { key: 'heightOffset', labelKey: 'admin.camera.height', fallback: 'Độ cao', min: CAMERA_LIMITS.HEIGHT_MIN, max: CAMERA_LIMITS.HEIGHT_MAX, step: SLIDER_STEP.HEIGHT },
  { key: 'transitionSpeed', labelKey: 'admin.camera.speed', fallback: 'Tốc độ lia', min: CAMERA_LIMITS.SPEED_MIN, max: CAMERA_LIMITS.SPEED_MAX, step: SLIDER_STEP.SPEED },
];

const ZOOM_PRESET_LABELS: Record<string, { key: string; fallback: string }> = {
  wide: { key: 'admin.camera.zoomWide', fallback: 'Rộng 0.8x' },
  medium: { key: 'admin.camera.zoomMedium', fallback: 'Vừa 1.0x' },
  near: { key: 'admin.camera.zoomNear', fallback: 'Gần 1.25x' },
};

/** "Góc Quay 3D": quick angles, Auto-Director, FOV 55° - 80°, Mirror Live window, framing sliders, sway, debug orbit. */
export const CameraTab: React.FC = () => {
  const { t } = useTranslation();
  const camera = useSpaStore((state) => state.snapshot.settings.camera);
  const isDebug3d = useSpaStore((state) => state.snapshot.settings.isDebug3d);

  return (
    <PanelCard
      icon={Camera}
      title={t('admin.camera.title', 'Góc Quay 3D')}
      subtitle={t('admin.camera.subtitle', 'Tự động lia mượt giữa 4 trạm khi có khách')}
      actions={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateCamera({ ...DEFAULT_CAMERA_SETTINGS, mode: 'overview', fov: 64, isManualOrbit: false })}
            className="bar-btn bg-[#FFFDF9] px-2 py-0.5 text-[10.5px] font-black text-[#6B5044] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> {t('admin.camera.phoneOverview', 'Góc Toàn Cảnh Điện Thoại')}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-3 gap-1.5">
        {QUICK_ANGLES.map((angle) => (
          <button
            key={angle.mode}
            type="button"
            aria-pressed={camera.mode === angle.mode}
            onClick={() => updateCamera({ mode: angle.mode, isManualOrbit: false })}
            className={`bar-btn px-2 py-1.5 text-[11px] font-black cursor-pointer ${camera.mode === angle.mode ? 'bg-[#FAD7DC] text-[#3B2820]' : 'bg-[#FFFDF9] text-[#6B5044]'}`}
          >
            {t(angle.labelKey, angle.fallback)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ToggleChip
          icon={Camera}
          label={t('admin.camera.autoDirectorFly', 'Auto-Director (Tự Động Zoom/Fly)')}
          isActive={camera.mode === 'auto' && !camera.isManualOrbit}
          activeTone="lilac"
          onClick={() => updateCamera({ mode: camera.mode === 'auto' ? 'overview' : 'auto', isManualOrbit: false })}
        />
        <ToggleChip icon={MonitorUp} label={t('admin.camera.mirrorClean', 'Mirror Live (Sạch HUD)')} activeTone="mint" idleTone="mint" onClick={openMirrorWindow} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {CAMERA_LIMITS.ZOOM_PRESETS.map((preset) => {
          const isSelected = Math.abs((camera.zoomScale ?? DEFAULT_CAMERA_SETTINGS.zoomScale) - preset.value) < 0.03;
          const label = ZOOM_PRESET_LABELS[preset.id];
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateCamera({ zoomScale: preset.value })}
              className={`bar-btn px-2 py-0.5 text-[10.5px] font-black cursor-pointer ${
                isSelected ? 'bg-[#FAD7DC] text-[#3B2820]' : 'bg-[#FFFDF9] text-[#6B5044]'
              }`}
            >
              {t(label.key, label.fallback)}
            </button>
          );
        })}
      </div>
      <div className="space-y-1.5">
        {SLIDERS.map((slider) => {
          const value = slider.key === 'zoomScale' ? camera.zoomScale ?? DEFAULT_CAMERA_SETTINGS.zoomScale : camera[slider.key];
          return (
            <label key={slider.key} className="flex items-center gap-2 text-[11px] font-black text-[#7A5F52]">
              <span className="w-[110px] shrink-0">{t(slider.labelKey, slider.fallback)}</span>
              <input
                type="range"
                min={slider.min}
                max={slider.max}
                step={slider.step}
                value={value}
                onChange={(event) => updateCamera({ [slider.key]: Number(event.target.value) })}
                className="flex-1 accent-[#F7C95B]"
              />
              <span className="w-10 text-right text-[#3B2820]">{value.toFixed(slider.step < 1 ? 2 : 0)}</span>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ToggleChip icon={Move3d} label={t('admin.camera.sway', 'Rung nhẹ điện ảnh')} isActive={camera.isSwayEnabled} onClick={() => updateCamera({ isSwayEnabled: !camera.isSwayEnabled })} />
        <ToggleChip icon={Bug} label={t('admin.character.debug', 'Debug 3D / Camera')} isActive={isDebug3d} activeTone="lilac" onClick={() => toggleSetting('isDebug3d')} />
      </div>
      {isDebug3d && <p className="text-[10.5px] font-extrabold text-[#4B2F7A]">{t('admin.camera.debugHint', 'Debug bật: kéo chuột trong Preview để xoay tự do, cuộn để zoom.')}</p>}
    </PanelCard>
  );
};
