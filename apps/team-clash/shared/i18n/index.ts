import { en, type TranslationKey, type TranslationKeys } from './locales/en';
import { vi } from './locales/vi';

export type ClashLanguage = 'en' | 'vi';
export type { TranslationKey, TranslationKeys };

export type PluralBaseKey = 'hud.points' | 'hud.coins' | 'hud.winStreak' | 'victory.votes';

const DICTIONARIES: Record<ClashLanguage, TranslationKeys> = {
  en,
  vi,
};

const LANGUAGE_NORMALIZE_MAP: Record<string, ClashLanguage> = {
  en: 'en',
  EN: 'en',
  vi: 'vi',
  VI: 'vi',
};

const PLURAL_SUFFIX_BY_ABS_COUNT: Record<number, '_one'> = {
  1: '_one',
};

/** Normalizes any incoming language token (including legacy 'EN' / 'VI') into 'en' | 'vi'. */
export function normalizeLanguage(raw?: string | null): ClashLanguage {
  return (raw && LANGUAGE_NORMALIZE_MAP[raw]) || 'en';
}

/** Replaces `{placeholder}` tokens inside a dictionary string. */
export function translate(
  lang: ClashLanguage,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = DICTIONARIES[lang] ?? DICTIONARIES.en;
  const template = dict[key];
  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (_match, paramKey: string) => {
    const val = params[paramKey];
    return val !== undefined ? String(val) : `{${paramKey}}`;
  });
}

/** Resolves `_one` or `_other` pluralized key via dictionary lookup without UI conditionals. */
export function translatePlural(
  lang: ClashLanguage,
  baseKey: PluralBaseKey,
  count: number,
  params?: Record<string, string | number>
): string {
  const suffix = PLURAL_SUFFIX_BY_ABS_COUNT[Math.abs(count)] ?? '_other';
  const fullKey = `${baseKey}${suffix}` as TranslationKey;
  return translate(lang, fullKey, params);
}

/** Resolves a team's display name: customName takes priority over dictionary `nameKey`. */
export function resolveTeamDisplayName(
  lang: ClashLanguage,
  team: { name: string; nameKey?: TranslationKey; customName?: string }
): string {
  if (team.customName) return team.customName;
  if (team.nameKey) return translate(lang, team.nameKey);
  return team.name;
}

/** Resolves a preset's title (`GIRL vs BOY` / `NỮ vs NAM`, etc.) via dictionary `nameKey`. */
export function resolvePresetDisplayName(
  lang: ClashLanguage,
  preset: { name: string; nameKey?: TranslationKey }
): string {
  if (preset.nameKey) return translate(lang, preset.nameKey);
  return preset.name;
}
