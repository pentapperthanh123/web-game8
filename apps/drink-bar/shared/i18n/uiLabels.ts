import type { DrinkRecipe, DrinkCategoryMeta } from '../recipes/types';
import type { DrinkBarThemeConfig } from '../themes';
import type { ToppingSpec } from '../toppings';
import type { AutoBotPace, DanceStyle, Language, TikTokConnectionState } from '../types';
import { EN_MESSAGES } from './en';
import type { DrinkBarMessages } from './types';
import { VI_MESSAGES } from './vi';

export const SUPPORTED_LANGUAGES: readonly Language[] = ['VI', 'EN'] as const;

export interface LocaleMetadata {
  bcp47: string;
  bcp47Lower: string;
  ttsLang: string;
  numberLocale: string;
}

const LOCALE_META: Record<Language, LocaleMetadata> = {
  VI: {
    bcp47: 'vi-VN',
    bcp47Lower: 'vi-vn',
    ttsLang: 'vi',
    numberLocale: 'vi-VN',
  },
  EN: {
    bcp47: 'en-US',
    bcp47Lower: 'en-us',
    ttsLang: 'en',
    numberLocale: 'en-US',
  },
};

export function getLocaleMeta(language: Language): LocaleMetadata {
  return LOCALE_META[language] ?? LOCALE_META.VI;
}

/** Pick localized variant from a `{ VI, EN }` map without scattered `if/else` in components. */
export function pickByLanguage<T>(language: Language, variants: Record<Language, T>): T {
  return variants[language] ?? variants.VI;
}

const DICTIONARY: Record<Language, DrinkBarMessages> = {
  EN: EN_MESSAGES,
  VI: VI_MESSAGES,
};

export function getMessages(language: Language): DrinkBarMessages {
  return DICTIONARY[language] ?? DICTIONARY.VI;
}

export function getPaceLabel(pace: AutoBotPace, language: Language): string {
  const msg = getMessages(language);
  const paceMap: Record<AutoBotPace, string> = {
    SLOW: msg.paceSlow,
    NORMAL: msg.paceNormal,
    FAST: msg.paceFast,
  };
  return paceMap[pace];
}

export function getConnectionStatusLabel(
  status: TikTokConnectionState,
  language: Language
): string {
  const msg = getMessages(language);
  const statusMap: Record<TikTokConnectionState, string> = {
    CONNECTED: msg.statusConnected,
    CONNECTING: msg.statusConnecting,
    RECONNECTING: msg.statusReconnecting,
    ERROR: msg.statusError,
    DISCONNECTED: msg.statusDisconnected,
  };
  return statusMap[status];
}

export function formatShortThanks(
  nickname: string,
  language: Language,
  maxChars: number
): string {
  const prefix = getMessages(language).thanksPrefix;
  const trimmedName = nickname.trim() || 'VIP';
  const raw = `${prefix} ${trimmedName}! ✨`;
  if (raw.length <= maxChars) {
    return raw;
  }
  const availableForName = Math.max(3, maxChars - prefix.length - 5);
  const shortName = trimmedName.slice(0, availableForName).trim();
  return `${prefix} ${shortName}! ✨`;
}

export function getDanceDisplayName(style: DanceStyle, language: Language): string {
  const msg = getMessages(language);
  const nameMap: Record<DanceStyle, string> = {
    heart_sway: msg.danceNameHeart,
    groove_wave: msg.danceNameWave,
    party_hype: msg.danceNameHype,
    super_spin: msg.danceNameSuper,
    hay_hay: msg.danceNameHayHay,
    lang_la: msg.danceNameLangLa,
    meo_meo: msg.danceNameMeoMeo,
    rua_tay: msg.danceNameRuaTay,
    chat_thit: msg.danceNameChatThit,
    tinh_tang: msg.danceNameTinhTang,
    cuoi_ngua: msg.danceNameCuoiNgua,
    apt: msg.danceNameApt,
  };
  return nameMap[style];
}

/** Dance name as the voice reads it: same as the display name unless the name needs spelling out. */
export function getDanceSpokenName(style: DanceStyle, language: Language): string {
  if (style === 'apt') return getMessages(language).danceNameAptSpoken;
  return getDanceDisplayName(style, language);
}

export function getCategoryTabLabel(category: DrinkCategoryMeta, language: Language): string {
  return pickByLanguage(language, { VI: category.tabLabelVi, EN: category.tabLabelEn });
}

export function getCategorySlideTitle(category: DrinkCategoryMeta, language: Language): string {
  return pickByLanguage(language, { VI: category.slideTitleVi, EN: category.slideTitleEn });
}

export function getThemeLabel(theme: DrinkBarThemeConfig, language: Language): string {
  return pickByLanguage(language, { VI: theme.label, EN: theme.labelEn });
}

export function getRecipeCommandLabel(recipe: DrinkRecipe, language: Language): string {
  return pickByLanguage(language, { VI: recipe.menuCommand, EN: recipe.shortNameEn });
}

export function getToppingDisplayName(topping: ToppingSpec, language: Language): string {
  return pickByLanguage(language, { VI: topping.nameVi, EN: topping.nameEn });
}

export function getGenericOrderFallback(drinkLabel: string, language: Language): string {
  return getMessages(language).genericOrderFallbackTemplate.replace('{drink}', drinkLabel);
}

export function getGenericReadyFallback(drinkLabel: string, language: Language): string {
  return getMessages(language).genericReadyFallbackTemplate.replace('{drink}', drinkLabel);
}
