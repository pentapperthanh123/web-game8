import { useCallback } from 'react';
import {
  normalizeLanguage,
  resolvePresetDisplayName,
  resolveTeamDisplayName,
  translate,
  translatePlural,
  type ClashLanguage,
  type PluralBaseKey,
  type TranslationKey,
} from '../../../shared/i18n';
import type { TeamPresetConfig, TeamSideConfig } from '../../../shared/types/clash';
import { useClashStore } from '../store/clashStore';

export type { ClashLanguage, PluralBaseKey, TranslationKey };
export { normalizeLanguage };

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  return translate(useClashStore.getState().language, key, params);
}

export function tp(
  baseKey: PluralBaseKey,
  count: number,
  params?: Record<string, string | number>
): string {
  return translatePlural(useClashStore.getState().language, baseKey, count, params);
}

export function resolveTeamName(team: TeamSideConfig, lang?: ClashLanguage): string {
  const activeLang = lang ?? useClashStore.getState().language;
  return resolveTeamDisplayName(activeLang, team);
}

export function resolvePresetName(preset: TeamPresetConfig, lang?: ClashLanguage): string {
  const activeLang = lang ?? useClashStore.getState().language;
  return resolvePresetDisplayName(activeLang, preset);
}

/** Reactive i18n hook for Client React components (re-renders automatically on language switch). */
export function useI18n() {
  const language = useClashStore((s) => s.language);

  const tBound = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(language, key, params),
    [language]
  );

  const tpBound = useCallback(
    (baseKey: PluralBaseKey, count: number, params?: Record<string, string | number>) =>
      translatePlural(language, baseKey, count, params),
    [language]
  );

  const resolveTeam = useCallback(
    (team: TeamSideConfig) => resolveTeamDisplayName(language, team),
    [language]
  );

  const resolvePreset = useCallback(
    (preset: TeamPresetConfig) => resolvePresetDisplayName(language, preset),
    [language]
  );

  return {
    language,
    t: tBound,
    tp: tpBound,
    resolveTeamName: resolveTeam,
    resolvePresetName: resolvePreset,
  };
}
