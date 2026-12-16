import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type ChipTone = 'mint' | 'pink' | 'sky' | 'butter' | 'lilac' | 'plain';

const TONE_CLASS: Record<ChipTone, string> = {
  mint: 'bg-[#CBEAD2] hover:bg-[#B6E0BF] text-[#245B3A]',
  pink: 'bg-[#FAD7DC] hover:bg-[#F5C0C8] text-[#8E2536]',
  sky: 'bg-[#D9F0F6] hover:bg-[#C3E7F0] text-[#235463]',
  butter: 'bg-[#FFF1C2] hover:bg-[#FCE397] text-[#8A5200]',
  lilac: 'bg-[#E9DEFA] hover:bg-[#DCCBF6] text-[#4B2F7A]',
  plain: 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]',
};

interface ToggleChipProps {
  icon: LucideIcon;
  label: string;
  title?: string;
  isActive?: boolean;
  activeTone?: ChipTone;
  idleTone?: ChipTone;
  isDisabled?: boolean;
  onClick: () => void;
}

/** Small "bar-btn" style pill used for header toggles and quick actions. */
export const ToggleChip: React.FC<ToggleChipProps> = ({
  icon: Icon,
  label,
  title,
  isActive = false,
  activeTone = 'mint',
  idleTone = 'plain',
  isDisabled = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    title={title ?? label}
    aria-pressed={isActive}
    disabled={isDisabled}
    className={`bar-btn px-2 py-0.5 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${TONE_CLASS[isActive ? activeTone : idleTone]}`}
  >
    <Icon className="w-3 h-3 shrink-0" />
    <span>{label}</span>
  </button>
);

interface SegmentedProps<T extends string> {
  options: T[];
  value: T;
  getLabel: (option: T) => string;
  onChange: (option: T) => void;
}

/** Pill segmented control (language, pace, filters, theme lists). */
export function Segmented<T extends string>({ options, value, getLabel, onChange }: SegmentedProps<T>): React.ReactElement {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5E7D6] border-2 border-[#3B2820]/20">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`px-2 py-0.5 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
            option === value ? 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25' : 'text-[#6B5044] hover:text-[#3B2820]'
          }`}
        >
          {getLabel(option)}
        </button>
      ))}
    </div>
  );
}

interface PanelCardProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const PanelCard: React.FC<PanelCardProps> = ({ icon: Icon, title, subtitle, actions, children }) => (
  <section className="bar-panel px-3.5 py-3 space-y-2.5">
    <header className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-8 h-8 rounded-[12px] bg-[#F9EFE2] border-2 border-[#3B2820] flex items-center justify-center shrink-0">
          <Icon className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.6} />
        </div>
        <div className="min-w-0">
          <h3 className="font-display font-bold text-sm text-[#3B2820] leading-tight">{title}</h3>
          {subtitle && <p className="text-[10.5px] font-extrabold text-[#7A5F52] leading-tight">{subtitle}</p>}
        </div>
      </div>
      {actions}
    </header>
    {children}
  </section>
);
