import React, { useEffect, useState } from 'react';
import { Check, Shirt } from 'lucide-react';
import {
  CHARACTER_IDS,
  loadCharacterSettings,
  SKIN_CHOICES,
  storeCharacterSettings,
  type CharacterId,
  type CharacterSettings,
  type SkinChoice,
} from '@shared/characterCatalog';
import { getMessages } from '@shared/i18n';
import type { Language } from '@shared/types';
import { triggerCharacterSettings } from '../services/adminBridge';

interface CharacterSkinControlsProps {
  language: Language;
}

const ACTIVE_CHIP = 'bg-[#FFE7B3] text-[#3B2820] ring-2 ring-[#3B2820]/25';
const IDLE_CHIP = 'bg-[#FFFDF9] hover:bg-[#F9EFE2] text-[#6B5044]';

/**
 * "Nhân vật & Trang phục": character model, outfit skin ("Theo Concept" follows the stage theme) and the
 * debug skeleton overlay. Admin-only: none of these tools ever render on the live 9:16 view.
 */
export const CharacterSkinControls: React.FC<CharacterSkinControlsProps> = ({ language }) => {
  const msg = getMessages(language);
  const [settings, setSettings] = useState<CharacterSettings>(loadCharacterSettings);

  // The overlay (OBS) has its own storage: send this Admin's choice once on open
  useEffect(() => {
    triggerCharacterSettings(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = (next: CharacterSettings) => {
    setSettings(next);
    storeCharacterSettings(next);
    triggerCharacterSettings(next);
  };

  const selectCharacter = (characterId: CharacterId) => apply({ ...settings, characterId });
  const selectSkin = (skinChoice: SkinChoice) => apply({ ...settings, skinChoice });
  const toggleDebug = () => apply({ ...settings, debugSkeleton: !settings.debugSkeleton });

  return (
    <section
      aria-label={msg.characterPanelTitle}
      className="rounded-2xl bg-[#FFFDF9] border-[2.5px] border-[#3B2820] shadow-[0_3px_0_#3B2820] px-3 py-2.5 space-y-2"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-6 h-6 rounded-lg bg-[#F9C6D6] border-2 border-[#3B2820] flex items-center justify-center shrink-0">
          <Shirt className="w-3.5 h-3.5 text-[#3B2820]" strokeWidth={2.5} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display font-bold text-xs text-[#3B2820] leading-tight">🧑‍🍳 {msg.characterPanelTitle}</h2>
          <p className="text-[10px] font-bold text-[#7A5F52] leading-tight">{msg.characterPanelHint}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={msg.characterModelLabel}>
        <span className="text-[10.5px] font-black text-[#7A5F52] mr-1">{msg.characterModelLabel}</span>
        {CHARACTER_IDS.map((characterId) => {
          const isActive = characterId === settings.characterId;
          return (
            <button
              key={characterId}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectCharacter(characterId)}
              className={`bar-btn px-2.5 py-1 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                isActive ? ACTIVE_CHIP : IDLE_CHIP
              }`}
            >
              <span>{msg.characterDisplayNames[characterId]}</span>
              {isActive && <Check className="w-3 h-3 text-[#249A55] shrink-0" strokeWidth={3.2} />}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={msg.characterSkinLabel}>
        <span className="text-[10.5px] font-black text-[#7A5F52] mr-1">{msg.characterSkinLabel}</span>
        {SKIN_CHOICES.map((skinChoice) => {
          const isActive = skinChoice === settings.skinChoice;
          return (
            <button
              key={skinChoice}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectSkin(skinChoice)}
              className={`bar-btn px-2.5 py-1 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                isActive ? ACTIVE_CHIP : IDLE_CHIP
              }`}
            >
              <span>{msg.skinDisplayNames[skinChoice]}</span>
              {isActive && <Check className="w-3 h-3 text-[#249A55] shrink-0" strokeWidth={3.2} />}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={toggleDebug}
        aria-pressed={settings.debugSkeleton}
        className={`bar-btn w-full px-2.5 py-1 text-[11px] font-black text-[#3B2820] inline-flex items-center justify-between gap-2 cursor-pointer ${
          settings.debugSkeleton ? 'bg-[#E3E0F7] hover:bg-[#D6D1F2]' : 'bg-[#FFFDF9] hover:bg-[#F4EFE6]'
        }`}
      >
        <span className="text-left">{msg.characterDebugSkeleton}</span>
        <span
          className={`shrink-0 rounded-full border-[1.6px] border-[#3B2820] px-2 py-0.5 text-[10px] ${
            settings.debugSkeleton ? 'bg-[#7B6CD9] text-white' : 'bg-[#E8E1D8] text-[#7A5F52]'
          }`}
        >
          {settings.debugSkeleton ? msg.characterDebugOn : msg.characterDebugOff}
        </span>
      </button>
    </section>
  );
};
