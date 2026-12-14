import type { SkinChoice, SkinId } from '@shared/characterCatalog';
import type { DrinkBarThemeId } from '@shared/themes';
import type { SkinDefinition } from '../../core/character/types';
import { defaultBaristaSkin } from './defaultBaristaSkin';
import { ninjaSkin } from './ninjaSkin';
import { noelSkin } from './noelSkin';
import { tetSkin } from './tetSkin';

export const SKIN_REGISTRY: Readonly<Record<SkinId, SkinDefinition>> = {
  defaultBarista: defaultBaristaSkin,
  noel: noelSkin,
  tet: tetSkin,
  ninja: ninjaSkin,
};

export const ALL_SKINS: readonly SkinDefinition[] = [defaultBaristaSkin, noelSkin, tetSkin, ninjaSkin];

export function getSkinDefinition(id: SkinId): SkinDefinition {
  return SKIN_REGISTRY[id] ?? defaultBaristaSkin;
}

/**
 * The skin to wear: a skin the streamer locked in the Admin, or (`auto`) the skin linked to the stage theme
 * (Noel concept -> Noel skin, Tết concept -> Tết skin, anything else -> the default uniform).
 */
export function resolveActiveSkin(manualSkinId: SkinChoice, currentThemeId: DrinkBarThemeId): SkinDefinition {
  if (manualSkinId !== 'auto') return getSkinDefinition(manualSkinId);
  for (let i = 0; i < ALL_SKINS.length; i += 1) {
    if (ALL_SKINS[i].linkedThemeId === currentThemeId) return ALL_SKINS[i];
  }
  return defaultBaristaSkin;
}
