"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth/client";
import { identifyAnalyticsUser } from "@/lib/analytics/client";

export function AnalyticsIdentity() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const email = session?.user.email;
  useEffect(() => {
    if (!isPending) identifyAnalyticsUser(userId && email ? { id: userId, email } : null);
  }, [isPending, userId, email]);
  return null;
}
