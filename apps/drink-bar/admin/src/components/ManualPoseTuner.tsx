import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bone, Check, Copy, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { DANCE_CATALOG, DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import { getDanceDisplayName } from '@shared/i18n';
import {
  createDefaultPoseTunerState,
  createDisabledPoseTunerState,
  formatPoseKeyframeSnippet,
  POSE_TUNER_LIMITS,
  type PoseTunerArmOverride,
  type PoseTunerState,
} from '@shared/poseTuner';
import type { DanceStyle, Language } from '@shared/types';
import { triggerPoseTuner } from '../services/adminBridge';
import { ArmPoseCard, TuningSlider } from './PoseTunerPrimitives';

const COPY_FEEDBACK_DURATION_MS = 1800;
const ACTIVE_CHIP_CLASS = 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25';
const IDLE_CHIP_CLASS = 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]';

interface ManualPoseTunerProps {
  language: Language;
}

async function copySnippetToClipboard(snippet: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(snippet);
      return true;
    } catch {
      // Fallback below for restricted contexts
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = snippet;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const isCopied = document.execCommand('copy');
  document.body.removeChild(textarea);
  return isCopied;
}

/**
 * Admin-only "Chỉnh Dáng Tay" (Manual Pose Tuner).
 * Unmounting this tab automatically turns off pose override and debug joints on the Live Preview.
 */
export const ManualPoseTuner: React.FC<ManualPoseTunerProps> = ({ language }) => {
  const [state, setState] = useState<PoseTunerState>(() => ({
    ...createDefaultPoseTunerState(),
    enabled: true,
  }));
  const [isCopied, setIsCopied] = useState(false);
  const stateRef = useRef<PoseTunerState>(state);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  stateRef.current = state;

  useEffect(() => {
    triggerPoseTuner({ ...stateRef.current, enabled: true });
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      triggerPoseTuner(createDisabledPoseTunerState(stateRef.current));
    };
  }, []);

  const updateState = (updater: (prev: PoseTunerState) => PoseTunerState) => {
    setState((prev) => {
      const next = updater(prev);
      triggerPoseTuner({ ...next, enabled: true });
      return next;
    });
  };

  const updateArm = (side: 'leftArm' | 'rightArm', patch: Partial<PoseTunerArmOverride>) => {
    updateState((prev) => ({
      ...prev,
      overridePose: true,
      [side]: { ...prev[side], ...patch },
    }));
  };

  const handleCopySnippet = async () => {
    const ok = await copySnippetToClipboard(formatPoseKeyframeSnippet(stateRef.current));
    if (!ok) return;
    setIsCopied(true);
    if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setIsCopied(false);
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_DURATION_MS);
  };

  const handleReset = () => {
    updateState((prev) => ({
      ...createDefaultPoseTunerState(),
      enabled: true,
      danceStyle: prev.danceStyle,
      scrubRatio: prev.scrubRatio,
      debugJoints: prev.debugJoints,
    }));
  };

  const activeDance = DANCE_CATALOG_MAP[state.danceStyle];
  const currentBeat = Math.round(state.scrubRatio * activeDance.routineBeats * 10) / 10;
  const scrubDisplay = `${Math.round(state.scrubRatio * 100)}% · Beat ${currentBeat}/${activeDance.routineBeats}`;
  const snippet = useMemo(() => formatPoseKeyframeSnippet(state), [state]);

  return (
    <div className="space-y-2.5">
      <section
        aria-label="Chỉnh Dáng Tay"
        className="rounded-2xl bg-[#FFFDF9] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] px-3 py-2.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-[#DDF4FA] border-2 border-[#3B2820] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.5} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-xs text-[#3B2820] leading-tight">
                Chỉnh Dáng Tay (Pose Tuner)
              </h2>
              <p className="text-[10px] font-bold text-[#7A5F52] leading-tight">
                Tự tắt điểm khớp & ghi đè khi rời tab này.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="bar-btn bg-[#F6ECE1] hover:bg-[#EEDCCB] px-2 py-1 text-[10px] font-black text-[#5A4236] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Đặt lại</span>
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] font-black text-[#7A5F52]">Điệu nhảy đang soi</span>
          <select
            value={state.danceStyle}
            onChange={(e) =>
              updateState((prev) => ({
                ...prev,
                danceStyle: e.target.value as DanceStyle,
                scrubRatio: 0,
              }))
            }
            className="w-full rounded-lg border-2 border-[#3B2820] bg-[#FFFDF9] px-2 py-1 text-[11px] font-bold text-[#3B2820] cursor-pointer"
          >
            {DANCE_CATALOG.map((entry) => (
              <option key={entry.style} value={entry.style}>
                {getDanceDisplayName(entry.style, language)} ({entry.style}) · {entry.bpm} BPM
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => updateState((prev) => ({ ...prev, isPaused: !prev.isPaused }))}
            className={`bar-btn px-2.5 py-1 text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer ${
              state.isPaused ? ACTIVE_CHIP_CLASS : 'bg-[#D7F5E3] text-[#1A6B3C]'
            }`}
          >
            {state.isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{state.isPaused ? 'Chạy tiếp' : 'Tạm dừng'}</span>
          </button>

          <button
            type="button"
            aria-pressed={state.debugJoints}
            onClick={() => updateState((prev) => ({ ...prev, debugJoints: !prev.debugJoints }))}
            className={`bar-btn px-2.5 py-1 text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer ${
              state.debugJoints ? ACTIVE_CHIP_CLASS : IDLE_CHIP_CLASS
            }`}
          >
            <Bone className="w-3 h-3" />
            <span>Debug Joints</span>
          </button>

          <button
            type="button"
            aria-pressed={state.overridePose}
            onClick={() => updateState((prev) => ({ ...prev, overridePose: !prev.overridePose }))}
            className={`bar-btn px-2.5 py-1 text-[10.5px] font-black cursor-pointer ${
              state.overridePose ? 'bg-[#FAD7DC] text-[#8E2536] ring-2 ring-[#8E2536]/25' : IDLE_CHIP_CLASS
            }`}
          >
            {state.overridePose ? 'Đang ghi đè khớp' : 'Theo điệu gốc'}
          </button>
        </div>

        <TuningSlider
          label="Tua thời gian (0% → 100% / Beat)"
          value={state.scrubRatio}
          min={POSE_TUNER_LIMITS.SCRUB_RATIO.min}
          max={POSE_TUNER_LIMITS.SCRUB_RATIO.max}
          step={POSE_TUNER_LIMITS.SCRUB_RATIO.step}
          unit=""
          displayValue={scrubDisplay}
          onChange={(scrubRatio) => updateState((prev) => ({ ...prev, isPaused: true, scrubRatio }))}
        />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
        <ArmPoseCard title="Tay Trái (leftArm)" arm={state.leftArm} onChange={(p) => updateArm('leftArm', p)} />
        <ArmPoseCard title="Tay Phải (rightArm)" arm={state.rightArm} onChange={(p) => updateArm('rightArm', p)} />
      </div>

      <section
        aria-label="Đầu và Thân"
        className="rounded-2xl bg-[#FFFDF9] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] px-3 py-2.5 space-y-2"
      >
        <h3 className="font-display font-bold text-xs text-[#3B2820]">Đầu & Thân</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
          <TuningSlider
            label="Nghiêng đầu (headTiltDeg)"
            value={state.headTiltDeg}
            min={POSE_TUNER_LIMITS.HEAD_TILT_DEG.min}
            max={POSE_TUNER_LIMITS.HEAD_TILT_DEG.max}
            step={POSE_TUNER_LIMITS.HEAD_TILT_DEG.step}
            unit="°"
            onChange={(headTiltDeg) => updateState((prev) => ({ ...prev, overridePose: true, headTiltDeg }))}
          />
          <TuningSlider
            label="Gập gối (kneeDeg)"
            value={state.kneeDeg}
            min={POSE_TUNER_LIMITS.KNEE_DEG.min}
            max={POSE_TUNER_LIMITS.KNEE_DEG.max}
            step={POSE_TUNER_LIMITS.KNEE_DEG.step}
            unit="°"
            onChange={(kneeDeg) => updateState((prev) => ({ ...prev, overridePose: true, kneeDeg }))}
          />
          <TuningSlider
            label="Nhún dọc (pelvisOffsetY)"
            value={state.pelvisOffsetY}
            min={POSE_TUNER_LIMITS.PELVIS_OFFSET_Y.min}
            max={POSE_TUNER_LIMITS.PELVIS_OFFSET_Y.max}
            step={POSE_TUNER_LIMITS.PELVIS_OFFSET_Y.step}
            unit="px"
            onChange={(pelvisOffsetY) => updateState((prev) => ({ ...prev, overridePose: true, pelvisOffsetY }))}
          />
          <TuningSlider
            label="Lắc hông ngang (pelvisOffsetX)"
            value={state.pelvisOffsetX}
            min={POSE_TUNER_LIMITS.PELVIS_OFFSET_X.min}
            max={POSE_TUNER_LIMITS.PELVIS_OFFSET_X.max}
            step={POSE_TUNER_LIMITS.PELVIS_OFFSET_X.step}
            unit="px"
            onChange={(pelvisOffsetX) => updateState((prev) => ({ ...prev, overridePose: true, pelvisOffsetX }))}
          />
        </div>
      </section>

      <section
        aria-label="Xuất mã Keyframe"
        className="rounded-2xl bg-[#FFFDF9] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] px-3 py-2.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-display font-bold text-xs text-[#3B2820]">Keyframe TypeScript</span>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="bar-btn bg-[#FFE7B3] hover:bg-[#FFD98A] px-2.5 py-1 text-[10.5px] font-black text-[#3B2820] inline-flex items-center gap-1 cursor-pointer"
          >
            {isCopied ? <Check className="w-3 h-3 text-[#249A55]" strokeWidth={3} /> : <Copy className="w-3 h-3" />}
            <span>{isCopied ? 'Đã copy!' : 'Copy Code Keyframe'}</span>
          </button>
        </div>
        <pre className="rounded-xl bg-[#2D211C] text-[#FFEEDB] p-2.5 text-[10px] font-mono leading-relaxed overflow-x-auto max-h-44">
          {snippet}
        </pre>
      </section>
    </div>
  );
};
