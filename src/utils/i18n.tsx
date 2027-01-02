import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppLanguage = 'vi' | 'en';

const STORAGE_LANG_KEY = 'goaltrack_language_v1';

interface AppLanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  tr: (vi: string, en: string) => string;
}

const AppLanguageContext = createContext<AppLanguageContextValue>({
  lang: 'vi',
  setLang: () => {},
  tr: (vi) => vi,
});

function readStoredLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem(STORAGE_LANG_KEY);
    if (raw === 'en' || raw === 'vi') return raw;
  } catch {
    // ignore storage access issues
  }
  return 'vi';
}

export function AppLanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => readStoredLanguage());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // ignore storage access issues
    }
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'GoalTrack - Learning Management and Study Planning System'
        : 'GoalTrack - Hệ thống quản lý và lên kế hoạch học tập';
  }, [lang]);

  const setLang = (next: AppLanguage) => {
    setLangState(next);
  };

  const tr = (vi: string, en: string) => (lang === 'en' ? en : vi);

  return (
    <AppLanguageContext.Provider value={{ lang, setLang, tr }}>
      {children}
    </AppLanguageContext.Provider>
  );
}

export function useAppLanguage(): AppLanguageContextValue {
  return useContext(AppLanguageContext);
}
