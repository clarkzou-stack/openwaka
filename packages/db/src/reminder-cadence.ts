import { MIN_INTERVAL_MINUTES } from "./reminder-schedule";

export { MIN_INTERVAL_MINUTES };
/** Minimum interval kept on Vercel Hobby's 15-minute scheduler cadence (which also carries a 15-minute jitter window). */
const HOBBY_MIN_INTERVAL_MINUTES = 30;

const VERCEL_REQUEST_CONTEXT_SYMBOL = Symbol.for("@vercel/request-context");

function readVercelRequestOidcToken(): string | undefined {
  const store = (globalThis as Record<PropertyKey, unknown>)[VERCEL_REQUEST_CONTEXT_SYMBOL] as
    | { get?: () => { headers?: Record<string, string | undefined> } }
    | undefined;
  const token = store?.get?.()?.headers?.["x-vercel-oidc-token"];
  return typeof token === "string" && token.length > 0 ? token : undefined;
}

/**
 * Eve evaluates this cadence when building the static schedule, and the API / agent tools read it at runtime.
 * The OIDC claim is used only to detect paid Vercel plans (Pro/Enterprise) whose cron polls every minute.
 */
export function reminderCron(env: Record<string, string | undefined> = process.env): string {
  const token = env.VERCEL_OIDC_TOKEN || (env === process.env ? readVercelRequestOidcToken() : undefined);
  if (!token && !env.VERCEL) return "* * * * *";

  const [, payload] = token?.split(".") ?? [];
  if (payload) {
    try {
      const plan = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))?.plan;
      if (plan === "pro" || plan === "enterprise") return "* * * * *";
    } catch {
      // A malformed or missing claim uses the Hobby-compatible cadence.
    }
  }
  return "*/15 * * * *";
}

/**
 * Minimum allowed interval-task spacing for this deployment:
 * 10 minutes on minute-cadence deployments (Vercel Pro/Enterprise, local, self-hosted),
 * 30 minutes on Vercel Hobby's 15-minute cron cadence.
 */
export function minIntervalMinutesForEnv(env: Record<string, string | undefined> = process.env): number {
  return reminderCron(env) === "* * * * *" ? MIN_INTERVAL_MINUTES : HOBBY_MIN_INTERVAL_MINUTES;
}
