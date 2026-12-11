'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { en, type Translations } from './locales/en';

export type Language = 'en' | 'ta' | 'hi';

interface LangContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  t: Translations;
  showPicker: boolean;
  setShowPicker: (show: boolean) => void;
  showQuickPrompt: boolean;
  dismissQuickPrompt: () => void;
}

const LANG_STORAGE_KEY = 'tph-lang';

function isSupportedLang(value: string | null): value is Language {
  return value === 'en' || value === 'ta' || value === 'hi';
}

const loadedDictionaries: Partial<Record<Language, Translations>> = { en };

async function loadDictionary(target: Language): Promise<Translations> {
  const existing = loadedDictionaries[target];
  if (existing) return existing;
  if (target === 'ta') {
    const mod = await import('./locales/ta');
    loadedDictionaries.ta = mod.ta;
    return mod.ta;
  }
  if (target === 'hi') {
    const mod = await import('./locales/hi');
    loadedDictionaries.hi = mod.hi;
    return mod.hi;
  }
  return en;
}

const LangContext = createContext<LangContextType>({
  lang: 'en',
  setLang: () => {},
  t: en,
  showPicker: false,
  setShowPicker: () => {},
  showQuickPrompt: false,
  dismissQuickPrompt: () => {},
});

export const useLang = () => useContext(LangContext);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>('en');
  const [dictionary, setDictionary] = useState<Translations>(en);
  const [showPicker, setShowPicker] = useState(false);
  const [showQuickPrompt, setShowQuickPrompt] = useState(false);
  const latestLangRef = useRef<Language>('en');

  const applyLanguage = useCallback((nextLang: Language) => {
    latestLangRef.current = nextLang;
    setLangState(nextLang);
    if (nextLang === 'en') {
      setDictionary(en);
      return;
    }
    const cached = loadedDictionaries[nextLang];
    if (cached) {
      setDictionary(cached);
      return;
    }
    void loadDictionary(nextLang).then((dict) => {
      if (latestLangRef.current === nextLang) {
        setDictionary(dict);
      }
    });
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        const urlLang = new URLSearchParams(window.location.search).get('lang');
        if (isSupportedLang(urlLang)) {
          applyLanguage(urlLang);
          localStorage.setItem(LANG_STORAGE_KEY, urlLang);
          return;
        }
        const saved = localStorage.getItem(LANG_STORAGE_KEY);
        if (isSupportedLang(saved)) {
          applyLanguage(saved);
        } else {
          // Non-blocking compact language pill on first visit preserves instant LCP & hero CTA interaction
          setShowQuickPrompt(true);
        }
      } catch { /* ignore storage errors */ }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [applyLanguage]);

  useEffect(() => {
    document.documentElement.lang = lang === 'ta' ? 'ta' : lang === 'hi' ? 'hi' : 'en';
  }, [lang]);

  const setLang = (l: Language) => {
    applyLanguage(l);
    setShowPicker(false);
    setShowQuickPrompt(false);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, l);
    } catch { /* ignore storage errors */ }
  };

  const dismissQuickPrompt = () => {
    setShowQuickPrompt(false);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch { /* ignore storage errors */ }
  };

  return (
    <LangContext.Provider
      value={{
        lang,
        setLang,
        t: dictionary,
        showPicker,
        setShowPicker,
        showQuickPrompt,
        dismissQuickPrompt,
      }}
    >
      {children}
    </LangContext.Provider>
  );
}
