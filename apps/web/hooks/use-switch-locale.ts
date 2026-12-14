"use client";

import { authClient } from "@/lib/auth/client";
import { useLocale, type Locale } from "@/lib/i18n";

/**
 * Store the selected language in the cookie and localStorage. If signed in, also save user.locale for future
 * invitation and reminder emails.
 * Return the account update result, or null if signed out.
 */
export function useSwitchLocale() {
  const { setLocale } = useLocale();
  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  return (next: Locale) => {
    setLocale(next, signedIn ? "user" : "browser");
    if (!signedIn) return null;
    return authClient.updateUser({ locale: next }).catch((error: unknown) => ({
      error: { message: error instanceof Error ? error.message : undefined },
    }));
  };
}
