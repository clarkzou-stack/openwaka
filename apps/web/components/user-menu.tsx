"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Settings } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import { errorCopyKey } from "@/lib/error-copy";

import { AccountMenu, AccountMenuItem, AccountMenuLink, AccountMenuSeparator } from "@/components/account-menu";
import { PersonAvatar } from "@/components/person-avatar";
import { useSidebar } from "@/components/ui/sidebar";
import { useWarmLink, useWorkbenchOrg } from "@/components/workbench-state";
import { authClient } from "@/lib/auth/client";
import { useSwitchLocale } from "@/hooks/use-switch-locale";
import { useLocale } from "@/lib/i18n";
import { billingCopy } from "@/lib/billing-copy";
import { formatCredits } from "@/lib/credits";
import { orgResources, useOrgResource } from "@/lib/org-data";
import { Skeleton } from "@/components/ui/skeleton";
import { LOCALES, LOCALE_LABELS } from "@/lib/locale";
import { visibleEmail } from "@/lib/utils";

/** The sidebar footer has the account menu on the left (team credits, profile, language and sign-out) and settings on the right. Fetch credits on open only when billing is enabled. */
export function UserMenu({ settingsActive, creditUsd }: { settingsActive: boolean; creditUsd?: string }) {
  const { locale, t } = useLocale();
  const switchLocale = useSwitchLocale();
  const { setOpenMobile } = useSidebar();
  const workbench = useWorkbenchOrg();
  const session = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const user = session.data?.user;
  const label = user?.name?.trim() || visibleEmail(user?.email) || t("navAccount");
  // Admins enter settings on the Members page. Other members manage their own profile.
  const settingsHref = workbench.role === "admin" ? "/members" : "/account";
  const warmSettings = useWarmLink(settingsHref);
  // The balance alone, without Stripe. A failed read shows no number rather than a lasting placeholder.
  const billing = useOrgResource(creditUsd && open && workbench.orgId ? orgResources.billingBalance(workbench.orgId) : null);
  const balance = typeof billing.data?.balanceMicros === "string" ? billing.data.balanceMicros : undefined;

  async function onSignOut() {
    if (busy) return;
    setBusy(true);
    const result = await authClient.signOut();
    setBusy(false);
    if (result.error) {
      toast.error(t("accountErrorSignOut"), { description: t(errorCopyKey(result.error)) });
      return;
    }
    setOpen(false);
    setOpenMobile(false);
    window.location.assign("/login");
  }

  return (
    <div className="flex items-center gap-0.5">
      <AccountMenu
        open={open}
        onOpenChange={setOpen}
        label={t("userMenuLabel")}
        side="top"
        align="start"
        sideOffset={6}
        popupClassName="w-56"
        trigger={
          <button
            type="button"
            aria-label={t("userMenuLabel")}
            className={cn(
              "flex h-11 min-w-0 flex-1 items-center gap-2.5 px-2 text-left outline-hidden hover:bg-accent focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring",
              open && "bg-accent",
            )}
          >
            <PersonAvatar id={user?.id ?? label} label={label} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{label}</span>
          </button>
        }
      >
        {creditUsd ? (
          <>
            <AccountMenuLink render={<Link href="/billing" />} onClick={() => setOpenMobile(false)}>
              <span className="flex-1 text-muted-foreground">{billingCopy(locale).credits}</span>
              {balance !== undefined
                ? <span className="font-semibold text-foreground tabular-nums">{formatCredits(balance, locale, creditUsd)}</span>
                : billing.error ? null : <Skeleton className="h-4 w-12" />}
            </AccountMenuLink>
            <AccountMenuSeparator />
          </>
        ) : null}
        <AccountMenuLink render={<Link href="/account" />} onClick={() => setOpenMobile(false)}>
          {t("navAccount")}
        </AccountMenuLink>
        <AccountMenuSeparator />
        {LOCALES.map((value) => (
          <AccountMenuItem key={value} disabled={session.isPending} onClick={() => void switchLocale(value)}>
            <span className="flex-1">{LOCALE_LABELS[value]}</span>
            {locale === value ? <Check className="size-4" aria-hidden="true" /> : null}
          </AccountMenuItem>
        ))}
        <AccountMenuSeparator />
        <AccountMenuItem closeOnClick={false} disabled={busy} onClick={() => void onSignOut()}>
          {busy ? t("accountSigningOut") : t("accountSignOut")}
        </AccountMenuItem>
      </AccountMenu>
      <Link
        href={settingsHref}
        onClick={() => setOpenMobile(false)}
        {...warmSettings}
        aria-label={t("navSettings")}
        title={t("navSettings")}
        aria-current={settingsActive ? "page" : undefined}
        className={cn(
          "flex size-9 shrink-0 items-center justify-center text-muted-foreground outline-hidden hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring",
          settingsActive && "bg-accent text-foreground",
        )}
      >
        <Settings className="size-[18px]" strokeWidth={1.7} aria-hidden />
      </Link>
    </div>
  );
}
