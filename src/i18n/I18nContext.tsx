import React, { createContext, useContext, useState, useEffect } from 'react';
import { Language, translations, TranslationDict } from './translations';

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: TranslationDict;
  fmt: (template: string, vars: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'cardex_lang';

const I18nContext = createContext<I18nContextValue>({
  lang: 'no',
  setLang: () => {},
  toggleLang: () => {},
  t: translations.no,
  fmt: (s) => s,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'no';
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang === 'no' ? 'nb' : 'en';
  }, [lang]);

  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'no' ? 'en' : 'no'));

  const fmt = (template: string, vars: Record<string, string | number>) => {
    return Object.entries(vars).reduce(
      (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
      template
    );
  };

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t: translations[lang] as unknown as TranslationDict,
        fmt,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
