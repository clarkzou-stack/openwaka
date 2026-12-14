import { getAuth } from "./auth";

/**
 * Resolve the authenticated user id for an API request.
 *
 * 1. Better Auth session cookie (`auth.api.getSession`) — the only path in production.
 * 2. Dev-only escape hatch: when NODE_ENV !== "production" AND WAKA_DEV_HEADER_AUTH=1,
 *    accept `x-waka-user-id` (or fall back to server-only WAKA_DEV_DEMO_USER_ID).
 *    Never enabled in production, regardless of the flag.
 */
export type SessionUserResolver = (request: Request) => Promise<string | null>;

async function betterAuthSessionUserId(request: Request): Promise<string | null> {
  try {
    const session = await (await getAuth()).api.getSession({ headers: request.headers });
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

let sessionResolver: SessionUserResolver = betterAuthSessionUserId;

/** Test hook: override the session lookup (pass undefined to restore). */
export function setSessionResolverForTests(resolver?: SessionUserResolver) {
  sessionResolver = resolver ?? betterAuthSessionUserId;
}

export type ActiveOrganizationResolver = (request: Request) => Promise<string | null>;

async function betterAuthActiveOrganizationId(request: Request): Promise<string | null> {
  try {
    const session = await (await getAuth()).api.getSession({ headers: request.headers });
    const id = session?.session?.activeOrganizationId;
    return typeof id === "string" && id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

let activeOrgResolver: ActiveOrganizationResolver = betterAuthActiveOrganizationId;

/** Test hook: override Better Auth session.activeOrganizationId (pass undefined to restore). */
export function setActiveOrgResolverForTests(resolver?: ActiveOrganizationResolver) {
  activeOrgResolver = resolver ?? betterAuthActiveOrganizationId;
}

export async function resolveActiveOrganizationId(request: Request): Promise<string | null> {
  return activeOrgResolver(request);
}

export function isDevHeaderAuthEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  const flag = process.env.WAKA_DEV_HEADER_AUTH;
  return flag === "1" || flag === "true";
}

let warned = false;

export async function resolveRequestUserId(request: Request): Promise<string | null> {
  const fromSession = await sessionResolver(request);
  if (fromSession) return fromSession;

  if (!isDevHeaderAuthEnabled()) return null;
  if (!warned) {
    warned = true;
    console.warn(
      "[waka] WAKA_DEV_HEADER_AUTH=1: trusting x-waka-user-id / WAKA_DEV_DEMO_USER_ID. INSECURE — dev only.",
    );
  }
  const header = request.headers.get("x-waka-user-id")?.trim();
  if (header) return header;
  const demo = process.env.WAKA_DEV_DEMO_USER_ID?.trim();
  return demo || null;
}
