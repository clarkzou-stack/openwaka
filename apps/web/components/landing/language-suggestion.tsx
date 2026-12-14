"use client";

import * as React from "react";
import { Globe, X } from "lucide-react";
import { getPathname, usePathname } from "@/i18n/navigation";
import { acceptLanguageLocale, htmlLanguage, isLocale, LOCALE_COOKIE_KEY, LOCALE_STORAGE_KEY, type Locale } from "@/lib/locale";
import { rememberLocale } from "@/lib/locale-preference";

/** The bar's text in each language, written in that language. */
export type LanguageOffer = { text: string; action: string; dismiss: string };

/** Languages the visitor turned the bar down for, so it does not come back. */
const DISMISSED_KEY = "waka_language_bar_dismissed";

/** The language this visitor wants: one they picked before (workbench or public pages), else their browser's first supported one. */
function preferredLocale(): Locale | null {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // Fall back to the cookie when storage is disabled.
  }
  const cookie = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE_KEY}=([^;]+)`))?.[1];
  if (isLocale(cookie)) return cookie;
  return acceptLanguageLocale(navigator.languages.join(","));
}

function dismissed(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/**
 * Public pages never redirect by browser language (i18n/routing.ts). When this visitor prefers another language we have,
 * a bar at the top offers this page in it, in that language. It overlays the header and slides in, so the page does not
 * shift; closing it remembers the choice.
 */
export function LanguageSuggestion({ locale, offers }: { locale: Locale; offers: Record<Locale, LanguageOffer> }) {
  const pathname = usePathname();
  const [suggested, setSuggested] = React.useState<Locale | null>(null);

  React.useEffect(() => {
    const preferred = preferredLocale();
    const offer = preferred && preferred !== locale && !dismissed().includes(preferred) ? preferred : null;
    // Reads browser-only state after hydration, so the prerendered HTML stays the same for every visitor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSuggested(offer);
  }, [locale]);

  if (!suggested) return null;
  const offer = offers[suggested];
  const close = () => {
    try {
      window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissed(), suggested]));
    } catch {
      // Dismiss for this visit if storage is disabled.
    }
    setSuggested(null);
  };

  return (
    <aside
      lang={htmlLanguage(suggested)}
      aria-label={offer.text}
      className="fixed inset-x-0 top-0 z-40 border-b border-[#E5E5E5] bg-white animate-in slide-in-from-top duration-300 motion-reduce:animate-none"
    >
      <div className="mx-auto flex min-h-16 max-w-[1200px] items-center gap-3 px-5 py-2 text-sm sm:px-12">
        <Globe aria-hidden className="size-4 shrink-0 text-[#5E5E5E]" />
        <p className="min-w-0 flex-1 text-pretty text-[#5E5E5E]">{offer.text}</p>
        <a
          href={getPathname({ href: pathname, locale: suggested })}
          hrefLang={htmlLanguage(suggested)}
          onClick={() => rememberLocale(suggested)}
          className="inline-flex h-9 shrink-0 items-center rounded-md bg-[#111111] px-4 font-medium text-white transition-colors hover:bg-[#333333]"
        >
          {offer.action}
        </a>
        <button type="button" aria-label={offer.dismiss} onClick={close} className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center text-[#5E5E5E] transition-colors hover:bg-[#F4F4F4] hover:text-[#111111]">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </aside>
  );
}
