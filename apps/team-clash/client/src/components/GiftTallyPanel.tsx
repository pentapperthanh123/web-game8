import React, { useEffect, useMemo } from 'react';
import { GIFT_PANEL_CONFIG } from '../../../shared/constants/clashConfig';
import type { PushTier, TeamId } from '../../../shared/types/clash';
import { useI18n, type TranslationKey } from '../i18n';
import { getEffectivePreset, useClashStore } from '../store/clashStore';
import { useGiftTallyStore, type GiftTallyEntry } from '../store/giftTallyStore';
import {
  GIFT_MENU,
  normalizeGiftName,
  resolveGiftPushPercent,
} from '../utils/giftCatalog';

/** Accent per push tier. */
const TIER_ACCENT: Record<PushTier, string> = {
  SMALL: '#FACC15',
  MEDIUM: '#22D3EE',
  LARGE: '#FB7185',
};

const BOOST_EFFECT_KEY_BY_TIER: Record<PushTier, TranslationKey> = {
  SMALL: 'hud.boostEffectNormal',
  MEDIUM: 'hud.boostEffectNormal',
  LARGE: 'hud.boostEffectUlt',
};

interface BoostChipModel {
  chipKey: string;
  team: TeamId;
  icon: string;
  imageUrl?: string;
  effect: string;
  tier: PushTier;
  entry: GiftTallyEntry | undefined;
}

/**
 * Compact power-up chip showing only [Icon] +effect (plus active count when triggered).
 * Low-profile translucent styling avoids price-list appearance.
 */
const BoostChip: React.FC<{ chip: BoostChipModel; teamColor: string }> = ({ chip, teamColor }) => {
  const { entry } = chip;
  const isActive = Boolean(entry && entry.count > 0);
  const accent = TIER_ACCENT[chip.tier];
  const hitSeq = entry?.hitSeq ?? 0;

  return (
    <div
      className={`relative flex items-center justify-between gap-1 h-[34px] px-2 rounded-xl border transition-[opacity,border-color,background-color] duration-300 ${
        isActive ? 'opacity-100' : 'opacity-85'
      }`}
      style={{
        borderColor: isActive ? accent : `${teamColor}45`,
        backgroundColor: isActive ? `${accent}26` : 'rgba(15, 23, 42, 0.65)',
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          key={`icon-${hitSeq}`}
          className={`w-[26px] h-[26px] shrink-0 flex items-center justify-center text-[20px] leading-none ${
            isActive ? 'animate-gift-hit' : ''
          }`}
        >
          {chip.imageUrl ? (
            <img
              src={chip.imageUrl}
              alt=""
              className="w-[26px] h-[26px] object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
            />
          ) : (
            chip.icon
          )}
        </span>

        <span
          className="text-[11px] leading-none font-black tracking-tight whitespace-nowrap"
          style={{ color: isActive ? accent : '#F1F5F9' }}
        >
          {chip.effect}
        </span>
      </div>

      {isActive && entry && (
        <span
          key={`count-${hitSeq}`}
          className="text-[11px] leading-none font-black text-yellow-300 animate-amount-bump shrink-0"
        >
          ×{entry.count}
        </span>
      )}

      {entry && (
        <span
          key={`float-${hitSeq}`}
          className="absolute -top-3 right-1.5 text-[13px] font-black italic leading-none pointer-events-none animate-damage-float"
          style={{
            color: accent,
            textShadow: '0 0 2px #000, 0 2px 0 #000, 0 -1px 0 #000, 1px 0 0 #000, -1px 0 0 #000',
          }}
        >
          +{entry.lastAdded}
        </span>
      )}
    </div>
  );
};

interface TeamBoostCardProps {
  teamLabel: string;
  teamColor: string;
  chips: BoostChipModel[];
}

const TeamBoostCard: React.FC<TeamBoostCardProps> = ({ teamLabel, teamColor, chips }) => (
  <div
    className="relative rounded-2xl border-2 bg-slate-950/75 backdrop-blur-md px-2 pb-1.5 pt-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
    style={{
      width: GIFT_PANEL_CONFIG.WIDTH,
      borderColor: `${teamColor}99`,
    }}
  >
    <div
      className="absolute -top-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2.5 py-[2px] rounded-full border border-white/40 shadow-md whitespace-nowrap"
      style={{ backgroundColor: teamColor }}
    >
      <span className="text-[10px] leading-none font-black tracking-widest uppercase text-white">
        ⚡ {teamLabel}
      </span>
    </div>

    <div className="grid grid-cols-2 gap-1">
      {chips.map((chip) => (
        <BoostChip key={chip.chipKey} chip={chip} teamColor={teamColor} />
      ))}
    </div>
  </div>
);

/**
 * Separate Left & Right equal-value Power-Ups panels (6 gifts per side),
 * controlled by Admin's `gameplayConfig.showBoostPanel`.
 */
export const GiftTallyPanel: React.FC = () => {
  const { t, resolveTeamName } = useI18n();
  const entries = useGiftTallyStore((s) => s.entries);
  const roundNumber = useClashStore((s) => s.roundNumber);
  const pushMultipliers = useClashStore((s) => s.pushMultipliers);
  const showBoostPanel = useClashStore((s) => s.gameplayConfig.showBoostPanel);
  const preset = useClashStore((s) => getEffectivePreset(s.activePresetId, s.customPreset));

  // Boost tallies reset per round along with TOP lists and MVPs.
  useEffect(() => {
    useGiftTallyStore.getState().reset();
  }, [roundNumber]);

  const { leftChips, rightChips } = useMemo(() => {
    const byName = new Map<string, GiftTallyEntry>();
    for (const entry of entries) byName.set(normalizeGiftName(entry.giftName), entry);

    const allChips: BoostChipModel[] = GIFT_MENU.map((item) => ({
      chipKey: item.key,
      team: item.team,
      icon: item.icon,
      imageUrl: item.imageUrl,
      effect: t(BOOST_EFFECT_KEY_BY_TIER[item.tier], {
        percent: resolveGiftPushPercent(item.coins, pushMultipliers),
      }),
      tier: item.tier,
      entry: byName.get(item.matchName),
    }));

    return {
      leftChips: allChips.filter((chip) => chip.team === 'LEFT'),
      rightChips: allChips.filter((chip) => chip.team === 'RIGHT'),
    };
  }, [entries, t, pushMultipliers]);

  if (!showBoostPanel) return null;

  return (
    <div
      className="absolute inset-x-0 z-20 pointer-events-none px-3.5 flex justify-between items-end"
      style={{
        top: GIFT_PANEL_CONFIG.BOTTOM_Y,
        transform: 'translateY(-100%)',
      }}
    >
      <TeamBoostCard
        teamLabel={resolveTeamName(preset.leftTeam)}
        teamColor={preset.leftTeam.primaryColor}
        chips={leftChips}
      />

      <TeamBoostCard
        teamLabel={resolveTeamName(preset.rightTeam)}
        teamColor={preset.rightTeam.primaryColor}
        chips={rightChips}
      />
    </div>
  );
};
