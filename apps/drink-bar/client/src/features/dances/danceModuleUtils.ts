import { getDanceDisplayName } from '@shared/i18n';
import type { DanceStyle } from '@shared/types';

/** Vietnamese name of a dance (the module's `displayName`; the UI keeps using the i18n names per language). */
export function danceDisplayNameVi(style: DanceStyle): string {
  return getDanceDisplayName(style, 'VI');
}

export function includesCount(list: readonly number[], count: number): boolean {
  return list.includes(count);
}
