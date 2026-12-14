// When Better Auth refuses to link automatically, the callback query is account_not_linked (the original
// "account not linked" with underscores for spaces). Google and AIsa failure callbacks return to the original page and
// pick their copy by via=; the raw error code is never shown.

const NOT_LINKED_CODES = new Set(["account_not_linked", "account not linked"]);

export type SocialLoginProvider = "google" | "aisa";

export type SocialCallbackErrorKey = "loginErrorAccountNotLinked" | "loginErrorGoogle" | "loginErrorAisa";

export function mapGoogleCallbackError(
  code: string | null | undefined,
  provider: SocialLoginProvider = "google",
): SocialCallbackErrorKey | null {
  if (!code) return null;
  if (NOT_LINKED_CODES.has(code)) return "loginErrorAccountNotLinked";
  return provider === "aisa" ? "loginErrorAisa" : "loginErrorGoogle";
}

export function callbackProvider(via: string | null | undefined): SocialLoginProvider {
  return via === "aisa" ? via : "google";
}
