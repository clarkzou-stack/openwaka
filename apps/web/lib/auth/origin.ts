type Env = Record<string, string | undefined>;

function httpsOrigin(host: string | undefined): string | undefined {
  const trimmed = host?.trim();
  return trimmed ? `https://${trimmed}` : undefined;
}

/** Use the branch domain for Preview and the project domain for Production. */
export function appBaseURL(env: Env = process.env): string | undefined {
  const configured = env.BETTER_AUTH_URL?.trim();
  if (configured) return configured;
  if (env.VERCEL_ENV !== "preview") {
    const production = httpsOrigin(env.VERCEL_PROJECT_PRODUCTION_URL);
    if (production) return production;
  }
  return httpsOrigin(env.VERCEL_BRANCH_URL) ?? httpsOrigin(env.VERCEL_URL);
}

export function authBaseURL(env: Env = process.env): string {
  return appBaseURL(env) ?? `http://localhost:${env.PORT || "3000"}`;
}

/** On Preview, both the branch alias and deployment URL serve the same deployment. Better Auth must trust both origins. */
export function previewTrustedOrigins(env: Env = process.env): string[] {
  if (env.VERCEL_ENV !== "preview") return [];
  return [httpsOrigin(env.VERCEL_BRANCH_URL), httpsOrigin(env.VERCEL_URL)].filter(
    (origin): origin is string => origin !== undefined,
  );
}
