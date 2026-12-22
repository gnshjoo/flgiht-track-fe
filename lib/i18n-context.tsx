"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { messages, type Locale, type Messages } from "./messages";

const I18nContext = createContext<{
  locale: Locale;
  t: Messages;
  setLocale: (locale: Locale) => void;
}>({ locale: "ko", t: messages.ko, setLocale: () => {} });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Starts at the server-rendered default; the stored or browser choice applies after mount.
  const [locale, setLocaleState] = useState<Locale>("ko");

  useEffect(() => {
    const stored = localStorage.getItem("locale");
    if (stored === "ko" || stored === "en") setLocaleState(stored);
    else if (!navigator.language.toLowerCase().startsWith("ko")) setLocaleState("en");
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (next: Locale) => {
    localStorage.setItem("locale", next);
    setLocaleState(next);
  };

  return (
    <I18nContext.Provider value={{ locale, t: messages[locale], setLocale }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
