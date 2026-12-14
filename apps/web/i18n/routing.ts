import { defineRouting } from "next-intl/routing";
import { LOCALES, type Locale } from "@/lib/locale";

/** Path prefixes that differ from the locale id: Brazilian Portuguese is `/pt-br`, the lowercase form most sites use. */
const prefixes = { "pt-BR": "/pt-br" } as const satisfies Partial<Record<Locale, `/${string}`>>;

/**
 * Locale routing for the public pages (the homepage, `/product`, `/solutions/<page>` and `/playbooks`,
 * and `/docs`): English at `/`, the other languages under
 * a prefix (`/zh`, `/pt-br`), each page at its own address as Google asks
 * (https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites).
 * The workbench, sign-in and Docs keep their unprefixed addresses and their own language rules (lib/i18n.tsx); proxy.ts
 * hands only the public pages to next-intl.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: "en",
  localePrefix: { mode: "as-needed", prefixes },
  // The address alone picks the language: no redirect by browser language or cookie. Google asks the same (it crawls without
  // Accept-Language); a visitor whose browser prefers another language gets a suggestion bar instead (language-suggestion.tsx).
  localeDetection: false,
  // `waka_locale` belongs to the workbench and is written only when someone picks a language (lib/locale.ts). Visiting a page
  // in another language must not change it.
  localeCookie: false,
  // The pages list their language versions in <head> (i18n/metadata.ts) and in the sitemap.
  alternateLinks: false,
});

/** A locale's path prefix: empty for English, `/zh`, `/pt-br`. For proxy.ts; pages use getPathname from i18n/navigation.ts. */
export function localePrefix(locale: Locale): string {
  if (locale === routing.defaultLocale) return "";
  return (prefixes as Partial<Record<Locale, string>>)[locale] ?? `/${locale}`;
}
