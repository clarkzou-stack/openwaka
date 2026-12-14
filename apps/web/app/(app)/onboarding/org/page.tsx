"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { errorCopyKey } from "@/lib/error-copy";

import { AuthField, AuthShell, AuthTitle, authButtonClass } from "@/components/auth-shell";
import { OrgAvatar } from "@/components/org-avatar";
import { Button } from "@/components/ui/button";
import { fetchMeContext } from "@/lib/api/real-client";
import { authClient } from "@/lib/auth/client";
import { createOrganizationRetryingSlugCollision } from "@/lib/auth/org-slug";
import { CONSOLE_HOME } from "@/lib/auth/post-auth-destination";
import { markFirstVisit } from "@/lib/first-visit";
import { useLocale, type TranslationKey } from "@/lib/i18n";
import { browserTimeZone } from "@/lib/time-zone";

export default function CreateOrganizationPage() {
  const { t } = useLocale();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;
  const userId = user?.id;
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  // null while loading. A deployment that already hosts its one team asks for an invitation instead of a team name.
  const [canCreateTeam, setCanCreateTeam] = useState<boolean | null>(null);

  useEffect(() => {
    if (isPending || userId) return;
    // Omit next so sign-in creates a team for users who have none.
    router.replace("/login");
  }, [isPending, router, userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchMeContext().then((me) => {
      if (cancelled) return;
      // If the context cannot be read, show the form: the server still refuses a team it does not accept.
      if (me.status !== 200 || me.body.canCreateTeam !== false) setCanCreateTeam(true);
      else if ((me.body.organizations ?? []).length > 0) router.replace(CONSOLE_HOME);
      else setCanCreateTeam(false);
    });
    return () => {
      cancelled = true;
    };
  }, [router, userId]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorKey("onboardingNameRequired");
      return;
    }
    setErrorKey(null);
    setPending(true);
    // The team's time zone starts as the creator's browser zone; admins can change it in team settings.
    const timeZone = browserTimeZone();
    const result = await createOrganizationRetryingSlugCollision(
      (slug) => authClient.organization.create({ name: trimmed, slug, ...(timeZone ? { timeZone } : {}) }),
      trimmed,
    );
    const organizationId = result.data?.id;
    if (result.error || !organizationId) {
      setPending(false);
      toast.error(t("accountErrorCreateOrg"), { description: t(errorCopyKey(result.error)) });
      return;
    }
    const active = await authClient.organization.setActive({ organizationId });
    if (active.error) {
      setPending(false);
      toast.error(t("accountErrorSetActive"), { description: t(errorCopyKey(active.error)) });
      return;
    }
    // The overview starts with a Connect chat apps card and welcomes first-time visitors to a new team.
    markFirstVisit({ kind: "created" });
    router.push(CONSOLE_HOME);
    router.refresh();
  }

  if (isPending || !user || canCreateTeam === null) {
    return (
      <AuthShell account={Boolean(user)}>
        <p className="text-sm text-muted-foreground">{t("accountLoading")}</p>
      </AuthShell>
    );
  }

  if (!canCreateTeam) {
    return (
      <AuthShell account>
        <div className="flex flex-col gap-7">
          <AuthTitle>{t("onboardingClosedTitle")}</AuthTitle>
          <p className="text-sm text-muted-foreground">{t("onboardingClosedBody")}</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell account>
      <div className="flex flex-col gap-7">
        <AuthTitle>{t("onboardingTitle")}</AuthTitle>
        <form className="flex flex-col gap-4" noValidate onSubmit={(event) => void onSubmit(event)}>
          <AuthField label={t("onboardingOrgName")}>
            <span className="flex h-11 items-center gap-2.5 rounded-md border border-input bg-card px-3 transition-colors hover:border-input-hover focus-within:border-ring focus-within:ring-1 focus-within:ring-ring">
              {name.trim() ? (
                <OrgAvatar name={name} className="size-6 rounded-sm text-xs" />
              ) : (
                <span aria-hidden className="size-6 shrink-0 bg-muted" />
              )}
              <input
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                value={name}
                onChange={(event) => setName(event.target.value)}
                name="organization-name"
                autoComplete="organization"
                maxLength={80}
                aria-invalid={errorKey === "onboardingNameRequired" || undefined}
                required
              />
            </span>
          </AuthField>
          {errorKey ? (
            <p role="alert" className="text-sm text-destructive">
              {t(errorKey)}
            </p>
          ) : null}
          <Button type="submit" className={authButtonClass} disabled={pending} aria-busy={pending}>
            {pending ? t("onboardingSubmitting") : t("onboardingSubmit")}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}
