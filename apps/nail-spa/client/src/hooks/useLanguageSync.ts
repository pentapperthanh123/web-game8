import { useEffect } from 'react';
import i18n from '../i18n';
import { useSpaStore } from '../store/spaStore';

/** Keeps i18next (and <html lang>) on the language chosen in the admin (synced to the Mirror too). */
export function useLanguageSync(): void {
  const language = useSpaStore((state) => state.snapshot.settings.language);

  useEffect(() => {
    if (i18n.language !== language) void i18n.changeLanguage(language);
    document.documentElement.lang = language;
  }, [language]);
}
