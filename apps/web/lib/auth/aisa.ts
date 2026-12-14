// Continue with AIsa uses accounts hosted by Clerk (clerk.aisa.one), a standard OIDC provider.
// Clerk supports discovery, userinfo, JWKS and PKCE. The generic OAuth callback is
// {BETTER_AUTH_URL}/api/auth/callback/aisa.

type AisaEnv = {
  AISA_OAUTH_CLIENT_ID?: string;
  AISA_OAUTH_CLIENT_SECRET?: string;
  AISA_OAUTH_ISSUER?: string;
  [key: string]: string | undefined;
};

const AISA_OAUTH_PROVIDER_ID = "aisa";
const AISA_DEFAULT_ISSUER = "https://clerk.aisa.one";

function trimmed(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/** As with Google, register the provider and show its sign-in button only when both client ID and secret are set. */
export function aisaLoginEnabled(env: AisaEnv): boolean {
  return trimmed(env.AISA_OAUTH_CLIENT_ID).length > 0 && trimmed(env.AISA_OAUTH_CLIENT_SECRET).length > 0;
}

/** If Clerk userinfo omits name, combine the given and family names, then fall back to the username and email prefix. */
export function aisaDisplayName(profile: Record<string, unknown>): string {
  const pick = (key: string) => (typeof profile[key] === "string" ? (profile[key] as string).trim() : "");
  const full = pick("name");
  if (full) return full;
  const joined = [pick("given_name"), pick("family_name")].filter(Boolean).join(" ");
  if (joined) return joined;
  const username = pick("preferred_username");
  if (username) return username;
  const email = pick("email");
  return email.includes("@") ? email.slice(0, email.indexOf("@")) : "AIsa";
}

export function aisaOAuthConfig(env: AisaEnv) {
  const issuer = (trimmed(env.AISA_OAUTH_ISSUER) || AISA_DEFAULT_ISSUER).replace(/\/+$/, "");
  return {
    providerId: AISA_OAUTH_PROVIDER_ID,
    name: "AIsa",
    clientId: trimmed(env.AISA_OAUTH_CLIENT_ID),
    clientSecret: trimmed(env.AISA_OAUTH_CLIENT_SECRET),
    discoveryUrl: `${issuer}/.well-known/openid-configuration`,
    scopes: ["openid", "profile", "email"],
    pkce: true,
    // Clerk discovery omits end_session_endpoint, so signing out of Waka leaves the AIsa session active.
    disableProviderLogout: true,
    // Pass email and email_verified through to Better Auth, which applies its default linking rules to verified addresses.
    // As with Google, do not merge with a password account whose email is unverified.
    mapProfileToUser: (profile: Record<string, unknown>) => ({ name: aisaDisplayName(profile) }),
  };
}
