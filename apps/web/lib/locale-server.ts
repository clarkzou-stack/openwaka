import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE_KEY, pickLocale, type Locale } from "@/lib/locale";

/**
 * Select the initial locale on the server to prevent a flash of English before Chinese appears.
 * Reading cookies and headers makes the route render per request. Call this in the workbench layout only. proxy.ts
 * selects the landing page locale.
 */
export async function resolveRequestLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LOCALE_COOKIE_KEY)?.value;
  return pickLocale(saved, (await headers()).get("accept-language"));
}
