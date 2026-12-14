/**
 * The deployment's legal pages (`WAKA_TERMS_URL`, `WAKA_PRIVACY_URL`). Reads the environment on the server only; the result goes to
 * the client components of the login, invitation and join pages, whose email form names only the pages that are set.
 */
export type LegalLinks = { terms: string | null; privacy: string | null };

export function legalLinks(env: Record<string, string | undefined> = process.env): LegalLinks {
  return { terms: env.WAKA_TERMS_URL?.trim() || null, privacy: env.WAKA_PRIVACY_URL?.trim() || null };
}
