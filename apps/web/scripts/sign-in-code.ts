/**
 * Get a local sign-in code without email: `pnpm --filter @waka/web sign-in-code you@example.com`.
 * Enter the new six-digit code in the code field on /login, or POST it to /api/auth/sign-in/email-otp.
 * Connect only to the local database (lib/auth/sign-in-code.ts). Under next dev, clicking Continue also logs the
 * code on the server.
 */
import { db } from "@waka/db";

import { mintSignInCode } from "../lib/auth/sign-in-code";

const email = process.argv[2]?.trim();
if (!email || !email.includes("@")) {
  console.error("usage: pnpm --filter @waka/web sign-in-code <email>");
  process.exit(2);
}

mintSignInCode(email.toLowerCase())
  .then((code) => console.log(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
