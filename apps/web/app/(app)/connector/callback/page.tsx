"use client";

import { useEffect } from "react";

import { callbackDisposition, OAUTH_RETURN_KEY, oauthCallbackMessage } from "@/lib/connector-oauth-popup";

/** The page an authorization popup (or a full-page authorization) returns to. It has nothing to show: it tells the opener or goes back to the service page. */
export default function ConnectorOauthCallbackPage() {
  useEffect(() => {
    const opener = window.opener as Window | null;
    const hasOpener = Boolean(opener && !opener.closed);
    if (callbackDisposition(hasOpener) === "post-and-close" && opener) {
      opener.postMessage(oauthCallbackMessage(), window.location.origin);
      window.close();
      return;
    }
    window.location.replace(returnPath());
  }, []);

  return null;
}

/** Return to the service page that started full-page authorization so it can confirm the attempt. Fall back to the catalog if the record is unavailable. */
function returnPath(): string {
  try {
    const raw = window.sessionStorage.getItem(OAUTH_RETURN_KEY);
    const service = raw ? (JSON.parse(raw) as { service?: unknown }).service : null;
    if (typeof service === "string" && /^[a-z0-9][a-z0-9_]{0,63}$/.test(service)) return `/connector/${service}`;
  } catch {
    // Fall back to the catalog if the record is unreadable.
  }
  return "/connector";
}
