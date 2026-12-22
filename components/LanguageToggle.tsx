"use client";

import { useI18n } from "@/lib/i18n-context";

export default function LanguageToggle() {
  const { locale, t, setLocale } = useI18n();

  return (
    <button
      onClick={() => setLocale(locale === "ko" ? "en" : "ko")}
      className="shrink-0 w-11 h-11 grid place-items-center rounded-[8px] text-[14px] font-bold text-label2 hover:bg-fill/10 transition-colors"
      aria-label={t.switchLanguage}
      lang={locale === "ko" ? "en" : "ko"}
    >
      {t.languageButton}
    </button>
  );
}
