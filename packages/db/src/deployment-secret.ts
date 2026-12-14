import { hkdfSync } from "node:crypto";

/** Shorter passwords (such as the example `waka`) are guessable, so they derive nothing and an explicit secret is required. */
const MIN_DERIVING_PASSWORD_LENGTH = 12;

/** Distinct server-only keys derived from the runtime database credentials. */
export function databaseSecret(label: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const databaseURL = env.DATABASE_URL?.trim();
  if (!databaseURL) return undefined;
  try {
    const { username, password, pathname } = new URL(databaseURL);
    const secret = decodeURIComponent(password);
    if (secret.length < MIN_DERIVING_PASSWORD_LENGTH) return undefined;
    return Buffer.from(hkdfSync(
      "sha256",
      secret,
      JSON.stringify([decodeURIComponent(username), pathname]),
      `openwaka/${label}/v1`,
      32,
    )).toString("base64url");
  } catch {
    return undefined;
  }
}
