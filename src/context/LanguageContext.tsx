import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Storage } from '../api/storage';
import { AccountApi } from '../api/endpoints/account';
import { setI18nLanguage } from '../i18n';

export type Lang = 'en' | 'hi' | 'te';

export const LANGUAGES: { code: Lang; label: string; native: string; tag: string }[] = [
  { code: 'en', label: 'English', native: 'English', tag: 'En' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', tag: 'अ' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', tag: 'తె' },
];

const STORAGE_KEY = '@bodhira/lang';

interface LanguageContextValue {
  language: Lang;
  setLanguage: (l: Lang) => void;
  /** Adopt the language saved on the account (`user.locale`) without saving it back. */
  applyAccountLocale: (locale: string | null | undefined) => void;
  /** The active language's native name (हिन्दी, తెలుగు), never translated. */
  label: string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  applyAccountLocale: () => {},
  label: 'English',
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLang] = useState<Lang>('en');

  useEffect(() => {
    (async () => {
      const stored = await Storage.getItem(STORAGE_KEY);
      if (stored === 'en' || stored === 'hi' || stored === 'te') setLang(stored);
    })();
  }, []);

  const setLanguage = (l: Lang) => {
    setLang(l);
    void Storage.setItem(STORAGE_KEY, l);
    // Signed in: also save it on the account (POST /me/locale), like the web
    // app's language switch. Best effort; the device keeps the choice either way.
    void Storage.getToken().then(token => {
      if (token) AccountApi.setLocale(l).catch(() => undefined);
    });
  };

  const applyAccountLocale = useCallback((locale: string | null | undefined) => {
    if (locale === 'en' || locale === 'hi' || locale === 'te') {
      setLang(locale);
      void Storage.setItem(STORAGE_KEY, locale);
    }
  }, []);

  // Keep translate() (non-React callers) on the same language, before children render.
  setI18nLanguage(language);

  const label = LANGUAGES.find(l => l.code === language)?.native ?? 'English';

  return (
    <LanguageContext.Provider value={{ language, setLanguage, applyAccountLocale, label }}>{children}</LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
