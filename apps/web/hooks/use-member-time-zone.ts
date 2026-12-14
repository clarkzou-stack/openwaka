"use client";

import { isIanaTimeZone } from "@waka/db/reminder-schedule";

import { useWorkbenchOrg } from "@/components/workbench-state";
import { useBrowserTimeZone } from "@/hooks/use-browser-time-zone";
import { authClient } from "@/lib/auth/client";
import { defaultTimeZone } from "@/lib/time-zone";

/**
 * The signed-in member's time zone for new tasks: their own, else the active team's (as resolveTimeZone on the server).
 * With neither, the browser's zone is shown (else UTC); the workbench saves it to the account on the first visit.
 */
export function useMemberTimeZone(): string {
  const { data: session } = authClient.useSession();
  const { orgId, organizations } = useWorkbenchOrg();
  const browserZone = useBrowserTimeZone();
  const own = (session?.user as { timeZone?: string | null } | undefined)?.timeZone;
  const team = organizations.find((org) => org.id === orgId)?.timeZone;
  if (isIanaTimeZone(own)) return own;
  return isIanaTimeZone(team) ? team : defaultTimeZone(browserZone);
}
