import { isLocale, type Locale } from "@/lib/locale";

/**
 * Reconcile the UI with user.locale when the session first becomes available.
 * Adopt the account language if set and different from the page. Otherwise report the page language when the
 * account has none.
 */
export function accountLocalePlan(saved: unknown, page: Locale): { adopt: Locale | null; report: Locale | null } {
  if (isLocale(saved)) return { adopt: saved === page ? null : saved, report: null };
  return { adopt: null, report: page };
}
