"use client";

import { htmlLanguage, LOCALES, LOCALE_LABELS, LOCALE_MENU_LABELS, type Locale } from "@/lib/locale";
import { rememberLocale } from "@/lib/locale-preference";

/**
 * The footer's links to this page in every language: plain links that crawlers follow and that work without JavaScript,
 * as https://developers.google.com/search/docs/specialty/international/localized-versions suggests. A click also saves the
 * choice for sign-in and the workbench.
 */
export function LanguageLinks({
  locale,
  hrefs,
  className,
}: {
  locale: Locale;
  /** This page in each language it exists in; a language without an address is left out. */
  hrefs: Partial<Record<Locale, string>>;
  className?: string;
}) {
  return (
    <nav aria-label={LOCALE_MENU_LABELS[locale]} className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className ?? ""}`}>
      {LOCALES.filter((value) => hrefs[value]).map((value) => (
        <a
          key={value}
          href={hrefs[value]}
          hrefLang={htmlLanguage(value)}
          lang={htmlLanguage(value)}
          aria-current={value === locale ? "page" : undefined}
          onClick={() => rememberLocale(value)}
          className="transition-colors hover:text-[#111111] aria-[current=page]:font-medium aria-[current=page]:text-[#111111]"
        >
          {LOCALE_LABELS[value]}
        </a>
      ))}
    </nav>
  );
}
