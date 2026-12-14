"use client";

import * as React from "react";
import { identifyAnalyticsUser } from "@/lib/analytics/client";
import { readBrowserSessionUser } from "@/lib/auth/browser-session";

export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    void readBrowserSessionUser().then((user) => {
      if (alive) {
        identifyAnalyticsUser(user);
        setSignedIn(Boolean(user));
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  return signedIn;
}
