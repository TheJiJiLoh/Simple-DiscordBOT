"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { dictionaries, type Language, type TranslationKey } from "./translations";

export type { Language, TranslationKey };

export const LANGUAGES: { id: Language; label: string; locale: string; short: string }[] = [
  { id: "en", label: "English", locale: "en-US", short: "EN" },
  { id: "zh-TW", label: "繁體中文", locale: "zh-TW", short: "繁" },
  { id: "zh-CN", label: "简体中文", locale: "zh-CN", short: "简" },
];

const STORAGE_KEY = "botdash:language";

function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "zh-TW" || value === "zh-CN";
}

// The selected language lives in localStorage; treat it as an external store so
// hydration renders "en" first and switches to the stored language right after.
const languageListeners = new Set<() => void>();

function subscribeLanguage(callback: () => void) {
  languageListeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    languageListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getStoredLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isLanguage(stored) ? stored : "en";
  } catch {
    return "en";
  }
}

function getServerLanguage(): Language {
  return "en";
}

interface I18nContextValue {
  lang: Language;
  locale: string;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatDate: (value: number | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatRelative: (value: number | Date) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribeLanguage, getStoredLanguage, getServerLanguage);

  useEffect(() => {
    const meta = LANGUAGES.find((item) => item.id === lang);
    document.documentElement.lang = meta?.locale ?? "en-US";
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    languageListeners.forEach((listener) => listener());
  }, []);

  const value = useMemo<I18nContextValue>(() => {
    const dictionary = dictionaries[lang];
    const meta = LANGUAGES.find((item) => item.id === lang);
    const locale = meta?.locale ?? "en-US";

    const t: I18nContextValue["t"] = (key, vars) => {
      let text = dictionary[key] ?? dictionaries.en[key] ?? key;
      if (vars) {
        for (const [name, raw] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(raw));
        }
      }
      return text;
    };

    const formatNumber: I18nContextValue["formatNumber"] = (number, options) => {
      try {
        return new Intl.NumberFormat(locale, options).format(Number.isFinite(number) ? number : 0);
      } catch {
        return String(number);
      }
    };

    const formatDate: I18nContextValue["formatDate"] = (input, options) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return "—";
      try {
        return new Intl.DateTimeFormat(
          locale,
          options ?? { dateStyle: "medium", timeStyle: "short" },
        ).format(date);
      } catch {
        return date.toLocaleString();
      }
    };

    const formatRelative: I18nContextValue["formatRelative"] = (input) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return "—";
      const diffMs = date.getTime() - Date.now();
      const abs = Math.abs(diffMs);
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
      const divisions: { amount: number; unit: Intl.RelativeTimeFormatUnit }[] = [
        { amount: 60_000, unit: "second" },
        { amount: 3_600_000, unit: "minute" },
        { amount: 86_400_000, unit: "hour" },
        { amount: 2_592_000_000, unit: "day" },
        { amount: 31_536_000_000, unit: "month" },
        { amount: Infinity, unit: "year" },
      ];
      if (abs < 45_000) return rtf.format(0, "second");
      for (let i = 1; i < divisions.length; i++) {
        if (abs < divisions[i].amount) {
          const unitMs = divisions[i - 1].amount === 60_000 ? 1000 : divisions[i - 1].amount;
          return rtf.format(Math.round(diffMs / unitMs), divisions[i - 1].unit);
        }
      }
      return rtf.format(Math.round(diffMs / 31_536_000_000), "year");
    };

    return { lang, locale, setLang, t, formatNumber, formatDate, formatRelative };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside LanguageProvider");
  return context;
}
