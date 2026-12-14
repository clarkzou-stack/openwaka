"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { authButtonClass } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { continueAfterSignIn } from "@/lib/auth/after-sign-in";
import { authClient } from "@/lib/auth/client";
import { useLocale, type TranslationKey } from "@/lib/i18n";

/**
 * When an invitation is missing or a join link has expired, offer signed-in users the same next step as /login,
 * creating a team before opening the overview if needed.
 * Hide this action when signed out.
 */
export function ContinueAfterSignInButton() {
  const { t } = useLocale();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  if (!session?.user) return null;

  async function onContinue() {
    if (busy) return;
    setBusy(true);
    setErrorKey(null);
    const result = await continueAfterSignIn({ next: null });
    if (!result.ok) {
      setBusy(false);
      setErrorKey(result.errorKey);
      return;
    }
    router.replace(result.path);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {errorKey ? (
        <p role="alert" className="text-sm text-destructive">
          {t(errorKey)}
        </p>
      ) : null}
      <Button className={authButtonClass} disabled={busy} aria-busy={busy} onClick={() => void onContinue()}>
        {t("loginContinue")}
      </Button>
    </div>
  );
}
