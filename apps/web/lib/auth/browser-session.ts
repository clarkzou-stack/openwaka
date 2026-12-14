export type BrowserSessionUser = { id: string; email: string };

let pending: Promise<BrowserSessionUser | null> | undefined;

/** Share in-flight session checks between analytics and the public landing controls. */
export function readBrowserSessionUser(): Promise<BrowserSessionUser | null> {
  pending ??= fetch("/api/auth/get-session", { credentials: "same-origin", cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return null;
      const session: { user?: BrowserSessionUser } | null = await response.json();
      return session?.user?.id ? { id: session.user.id, email: session.user.email } : null;
    })
    .catch(() => null)
    .finally(() => { pending = undefined; });
  return pending;
}
