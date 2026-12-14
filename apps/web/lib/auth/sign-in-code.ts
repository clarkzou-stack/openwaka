import { getAuth } from "./auth";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** Accept only a local database so scripts and tests cannot generate sign-in codes for real addresses in production. */
function isLocalDatabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Create a sign-in code in the database and return its plaintext without emailing it. createVerificationOTP is
 * server-only.
 * Local scripts (scripts/sign-in-code.ts) and tests can POST the code to /api/auth/sign-in/email-otp to sign in or
 * register.
 */
export async function mintSignInCode(email: string): Promise<string> {
  if (process.env.NODE_ENV === "production" || !isLocalDatabaseUrl(process.env.DATABASE_URL)) {
    throw new Error("mintSignInCode only runs against a local database outside production");
  }
  return (await getAuth()).api.createVerificationOTP({ body: { email, type: "sign-in" } });
}
