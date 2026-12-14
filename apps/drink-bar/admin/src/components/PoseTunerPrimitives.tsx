import React from 'react';
import {
  POSE_TUNER_ARM_LAYER_LABELS,
  POSE_TUNER_ARM_LAYERS,
  POSE_TUNER_HAND_LABELS,
  POSE_TUNER_HAND_SPRITES,
  POSE_TUNER_LIMITS,
  type PoseTunerArmLayer,
  type PoseTunerArmOverride,
  type PoseTunerHandSprite,
} from '@shared/poseTuner';

const ACTIVE_CHIP_CLASS = 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25';
const IDLE_CHIP_CLASS = 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]';

interface TuningSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  displayValue?: string;
  onChange: (value: number) => void;
}

export const TuningSlider: React.FC<TuningSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  displayValue,
  onChange,
}) => {
  const readout = displayValue ?? `${Math.round(value)}${unit}`;
  return (
    <label className="block space-y-0.5">
      <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#5A4236]">
        <span className="truncate">{label}</span>
        <span className="font-mono text-[10px] font-black text-[#3B2820] shrink-0">{readout}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-lg appearance-none bg-[#EBDCCD] accent-[#D87A4A] cursor-pointer"
      />
    </label>
  );
};

interface ArmPoseCardProps {
  title: string;
  arm: Readonly<PoseTunerArmOverride>;
  onChange: (patch: Partial<PoseTunerArmOverride>) => void;
}

export const ArmPoseCard: React.FC<ArmPoseCardProps> = ({ title, arm, onChange }) => {
  const selectLayer = (armLayer: PoseTunerArmLayer) => onChange({ armLayer });
  const selectSprite = (handSprite: PoseTunerHandSprite) => onChange({ handSprite });

  return (
    <section
      aria-label={title}
      className="rounded-2xl bg-[#FFFDF9] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] px-3 py-2.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display font-bold text-xs text-[#3B2820]">{title}</h3>
        <button
          type="button"
          aria-pressed={arm.useIk}
          onClick={() => onChange({ useIk: !arm.useIk })}
          className={`bar-btn px-2 py-0.5 text-[10px] font-black cursor-pointer ${
            arm.useIk ? ACTIVE_CHIP_CLASS : IDLE_CHIP_CLASS
          }`}
        >
          IK (handTarget X/Y)
        </button>
      </div>

      <TuningSlider
        label="Vai (shoulderDeg)"
        value={arm.shoulderDeg}
        min={POSE_TUNER_LIMITS.ANGLE_DEG.min}
        max={POSE_TUNER_LIMITS.ANGLE_DEG.max}
        step={POSE_TUNER_LIMITS.ANGLE_DEG.step}
        unit="°"
        onChange={(shoulderDeg) => onChange({ shoulderDeg })}
      />
      <TuningSlider
        label="Khuỷu tay (elbowDeg)"
        value={arm.elbowDeg}
        min={POSE_TUNER_LIMITS.ANGLE_DEG.min}
        max={POSE_TUNER_LIMITS.ANGLE_DEG.max}
        step={POSE_TUNER_LIMITS.ANGLE_DEG.step}
        unit="°"
        onChange={(elbowDeg) => onChange({ elbowDeg })}
      />
      <TuningSlider
        label="Cổ tay (wristDeg)"
        value={arm.wristDeg}
        min={POSE_TUNER_LIMITS.ANGLE_DEG.min}
        max={POSE_TUNER_LIMITS.ANGLE_DEG.max}
        step={POSE_TUNER_LIMITS.ANGLE_DEG.step}
        unit="°"
        onChange={(wristDeg) => onChange({ wristDeg })}
      />

      {arm.useIk && (
        <div className="rounded-xl bg-[#FDF4E7] border border-[#E5CFAF] px-2.5 py-2 space-y-1.5">
          <TuningSlider
            label="IK Target X"
            value={arm.handTargetX}
            min={POSE_TUNER_LIMITS.IK_X.min}
            max={POSE_TUNER_LIMITS.IK_X.max}
            step={POSE_TUNER_LIMITS.IK_X.step}
            unit="px"
            onChange={(handTargetX) => onChange({ handTargetX })}
          />
          <TuningSlider
            label="IK Target Y"
            value={arm.handTargetY}
            min={POSE_TUNER_LIMITS.IK_Y.min}
            max={POSE_TUNER_LIMITS.IK_Y.max}
            step={POSE_TUNER_LIMITS.IK_Y.step}
            unit="px"
            onChange={(handTargetY) => onChange({ handTargetY })}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
        <div className="space-y-1">
          <span className="block text-[10px] font-black text-[#7A5F52]">Lớp tay (armLayer)</span>
          <div className="flex gap-1">
            {POSE_TUNER_ARM_LAYERS.map((layer) => {
              const isActive = layer === arm.armLayer;
              return (
                <button
                  key={layer}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => selectLayer(layer)}
                  className={`bar-btn flex-1 px-1.5 py-1 text-[10px] font-black cursor-pointer ${
                    isActive ? ACTIVE_CHIP_CLASS : IDLE_CHIP_CLASS
                  }`}
                >
                  {POSE_TUNER_ARM_LAYER_LABELS[layer]}
                </button>
              );
            })}
          </div>
        </div>

        <label className="space-y-1 block">
          <span className="block text-[10px] font-black text-[#7A5F52]">Dáng bàn tay (handSprite)</span>
          <select
            value={arm.handSprite}
            onChange={(e) => selectSprite(e.target.value as PoseTunerHandSprite)}
            className="w-full rounded-lg border-2 border-[#3B2820] bg-[#FFFDF9] px-2 py-1 text-[10.5px] font-bold text-[#3B2820] cursor-pointer"
          >
            {POSE_TUNER_HAND_SPRITES.map((sprite) => (
              <option key={sprite} value={sprite}>
                {POSE_TUNER_HAND_LABELS[sprite]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
};
