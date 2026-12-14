import { LOCALE_COOKIE_KEY, LOCALE_STORAGE_KEY, type Locale } from "@/lib/locale";

/**
 * Saves a language someone picked (a picker, a language link or the suggestion bar) where the workbench reads it: the
 * `waka_locale` cookie (sign-in and emails, lib/locale.ts) and localStorage (lib/i18n.tsx). Browser only.
 */
export function rememberLocale(next: Locale) {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // Use only the cookie when storage is disabled.
  }
  document.cookie = `${LOCALE_COOKIE_KEY}=${next}; path=/; max-age=31536000; samesite=lax`;
}
