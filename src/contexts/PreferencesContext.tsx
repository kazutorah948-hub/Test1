import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  detectDeviceLanguage,
  getLocaleTag,
  LanguagePreference,
  setActiveLang,
  SupportedLang,
  translate,
  TranslationKey,
} from '../lib/i18n';
import {
  getTelegramColorScheme,
  subscribeTelegramTheme,
  syncTelegramChromeTheme,
} from '../lib/telegram';

export type ThemePreference = 'auto' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_THEME_KEY = 'cs2_hub_theme';
const STORAGE_LANG_KEY = 'cs2_hub_lang';

function readStoredTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const val = window.localStorage.getItem(STORAGE_THEME_KEY);
    if (val === 'light' || val === 'dark' || val === 'auto') return val;
  } catch {
    // ignore storage restrictions
  }
  return 'auto';
}

function readStoredLang(): LanguagePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const val = window.localStorage.getItem(STORAGE_LANG_KEY);
    if (val === 'auto' || val === 'ru' || val === 'en' || val === 'uk' || val === 'de') {
      return val;
    }
  } catch {
    // ignore storage restrictions
  }
  return 'auto';
}

function detectSystemTheme(): ResolvedTheme {
  const tgScheme = getTelegramColorScheme();
  if (tgScheme) return tgScheme;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

interface PreferencesContextValue {
  themePref: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemTheme: ResolvedTheme;
  setThemePref: (pref: ThemePreference) => void;
  langPref: LanguagePreference;
  lang: SupportedLang;
  deviceLang: SupportedLang;
  locale: string;
  setLangPref: (pref: LanguagePreference) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themePref, setThemePrefState] = useState<ThemePreference>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(detectSystemTheme);

  const [langPref, setLangPrefState] = useState<LanguagePreference>(readStoredLang);
  const [deviceLang, setDeviceLang] = useState<SupportedLang>(detectDeviceLanguage);

  const resolvedTheme: ResolvedTheme = themePref === 'auto' ? systemTheme : themePref;
  const lang: SupportedLang = langPref === 'auto' ? deviceLang : langPref;
  const locale = getLocaleTag(lang);

  // Synchronize active language immediately for non-React format helpers
  setActiveLang(lang);

  // Listen to OS color-scheme changes & Telegram themeChanged events
  useEffect(() => {
    const unsubTg = subscribeTelegramTheme((scheme) => {
      setSystemTheme(scheme);
    });

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return unsubTg;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMedia = () => {
      setSystemTheme(detectSystemTheme());
    };
    mq.addEventListener?.('change', handleMedia);
    return () => {
      unsubTg();
      mq.removeEventListener?.('change', handleMedia);
    };
  }, []);

  // Listen to device language changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleLangChange = () => {
      setDeviceLang(detectDeviceLanguage());
    };
    window.addEventListener('languagechange', handleLangChange);
    return () => window.removeEventListener('languagechange', handleLangChange);
  }, []);

  // Apply resolved theme to documentElement, theme-color meta, and Telegram chrome
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.style.colorScheme = resolvedTheme;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#0A0B0E' : '#F4F6F9');
    }

    syncTelegramChromeTheme(resolvedTheme);
  }, [resolvedTheme]);

  // Apply resolved lang attribute on <html>
  useEffect(() => {
    setActiveLang(lang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setThemePref = useCallback((pref: ThemePreference) => {
    setThemePrefState(pref);
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, pref);
    } catch {
      // ignore
    }
  }, []);

  const setLangPref = useCallback((pref: LanguagePreference) => {
    setLangPrefState(pref);
    try {
      window.localStorage.setItem(STORAGE_LANG_KEY, pref);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(lang, key, params),
    [lang]
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      themePref,
      resolvedTheme,
      systemTheme,
      setThemePref,
      langPref,
      lang,
      deviceLang,
      locale,
      setLangPref,
      t,
    }),
    [
      themePref,
      resolvedTheme,
      systemTheme,
      setThemePref,
      langPref,
      lang,
      deviceLang,
      locale,
      setLangPref,
      t,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}
