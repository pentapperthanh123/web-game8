import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '@shared/core/types';
import en from '@shared/i18n/messages/en.json';
import vi from '@shared/i18n/messages/vi.json';

export const DEFAULT_LANGUAGE: Language = 'vi';
export const SUPPORTED_LANGUAGES: Language[] = ['vi', 'en'];

void i18n.use(initReactI18next).init({
  resources: {
    vi: { translation: vi },
    en: { translation: en },
  },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Translate outside React (engine speech, chatbot replies) in an explicit language. */
export function translate(
  language: Language,
  key: string,
  fallback: string,
  values?: Record<string, string | number>
): string {
  return i18n.t(key, { lng: language, defaultValue: fallback, ...values });
}

export default i18n;
