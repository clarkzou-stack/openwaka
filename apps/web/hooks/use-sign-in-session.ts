"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

/** Background refreshes can set isPending while signed out. Only the initial session check should replace the form. */
export function useSignInSession() {
  const session = authClient.useSession();
  const [settled, setSettled] = useState(false);
  if (!session.isPending && !settled) setSettled(true);
  return { ...session, isInitialPending: session.isPending && !settled };
}
