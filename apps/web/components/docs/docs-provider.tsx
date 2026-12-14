"use client";

import { RootProvider } from "fumadocs-ui/provider/next";
import { usePathname } from "next/navigation";
import { localePrefix } from "@/i18n/routing";
import { DOCS_LOCALES, type DocsLocale } from "@/lib/landing-path";
import { LOCALE_LABELS } from "@/lib/locale";
import { rememberLocale } from "@/lib/locale-preference";

const LANGUAGES = DOCS_LOCALES.map((locale) => ({ locale, name: LOCALE_LABELS[locale] }));

/**
 * Fumadocs' provider for the Docs: theme, search (its dialog sends `locale`, so results come from this language), Fumadocs'
 * own labels in this language, and the header's language switcher, which opens the same page in the language picked
 * (`/docs/memory` → `/zh/docs/memory`, a full page load) and remembers the choice like the site's other language links.
 */
export function DocsProvider({
  locale,
  translations,
  searchApi,
  searchLinks,
  children,
}: {
  locale: DocsLocale;
  translations: Record<string, string>;
  searchApi: string;
  searchLinks: [string, string][];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const changeLocale = (next: string) => {
    const target = LANGUAGES.find((language) => language.locale === next)?.locale;
    if (!target || target === locale) return;
    const path = pathname.slice(localePrefix(locale).length) || "/";
    rememberLocale(target);
    // A full page load, like the site's other language links: the root layout's <html lang> and Fumadocs' theme script
    // belong to the language, and a client-side switch would re-render that script.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load is the point here
    window.location.assign(`${localePrefix(target)}${path}${window.location.hash}`);
  };
  return (
    <RootProvider
      theme={{ storageKey: "waka-docs-theme" }}
      search={{ options: { api: searchApi }, links: searchLinks }}
      i18n={{ locale, locales: LANGUAGES, translations, onLocaleChange: changeLocale }}
    >
      {children}
    </RootProvider>
  );
}
