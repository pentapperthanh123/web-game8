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
import { useAdminStore } from '../store/adminStore';

export type { ClashLanguage, PluralBaseKey, TranslationKey };
export { normalizeLanguage };

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  return translate(useAdminStore.getState().language, key, params);
}

/** Reactive i18n hook for Admin React components. */
export function useI18n() {
  const language = useAdminStore((s) => s.language);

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
