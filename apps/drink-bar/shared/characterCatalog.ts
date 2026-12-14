import { DRINK_BAR_STORAGE_KEYS } from './config';

/**
 * Barista character models and outfit skins the streamer can pick in the Admin. The drawing data lives in
 * `client/src/features/characters` and `client/src/features/skins`; display names live in `shared/i18n.ts`
 * (`characterDisplayNames`, `skinDisplayNames`).
 */
export const CHARACTER_IDS = ['classicBarista', 'chibiGirlBarista'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export const SKIN_IDS = ['defaultBarista', 'noel', 'tet', 'ninja'] as const;
export type SkinId = (typeof SKIN_IDS)[number];

/** `auto` = the outfit follows the stage theme (Noel / Tết concept); any other value locks that skin. */
export type SkinChoice = 'auto' | SkinId;
export const SKIN_CHOICES: readonly SkinChoice[] = ['auto', ...SKIN_IDS];

export interface CharacterSettings {
  characterId: CharacterId;
  skinChoice: SkinChoice;
  /** Draws the bones, joints and IK targets over the barista (test only, never stored). */
  debugSkeleton: boolean;
}

export const DEFAULT_CHARACTER_SETTINGS: Readonly<CharacterSettings> = {
  characterId: 'classicBarista',
  skinChoice: 'auto',
  debugSkeleton: false,
};

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && (CHARACTER_IDS as readonly string[]).includes(value);
}

export function isSkinChoice(value: unknown): value is SkinChoice {
  return typeof value === 'string' && (SKIN_CHOICES as readonly string[]).includes(value);
}

/** Keeps only known ids; anything missing or unknown falls back to the defaults. */
export function normalizeCharacterSettings(raw: Partial<CharacterSettings> | null | undefined): CharacterSettings {
  return {
    characterId: isCharacterId(raw?.characterId) ? raw.characterId : DEFAULT_CHARACTER_SETTINGS.characterId,
    skinChoice: isSkinChoice(raw?.skinChoice) ? raw.skinChoice : DEFAULT_CHARACTER_SETTINGS.skinChoice,
    debugSkeleton: raw?.debugSkeleton === true,
  };
}

/** Character + skin survive a reload; the debug skeleton always starts off. */
export function loadCharacterSettings(): CharacterSettings {
  try {
    const raw = window.localStorage.getItem(DRINK_BAR_STORAGE_KEYS.CHARACTER_SETTINGS);
    const parsed = raw ? (JSON.parse(raw) as Partial<CharacterSettings>) : null;
    return { ...normalizeCharacterSettings(parsed), debugSkeleton: false };
  } catch {
    return { ...DEFAULT_CHARACTER_SETTINGS };
  }
}

export function storeCharacterSettings(settings: CharacterSettings): void {
  try {
    const stored = { characterId: settings.characterId, skinChoice: settings.skinChoice };
    window.localStorage.setItem(DRINK_BAR_STORAGE_KEYS.CHARACTER_SETTINGS, JSON.stringify(stored));
  } catch {
    // Private window / blocked storage: the choice just lasts for this session
  }
}
