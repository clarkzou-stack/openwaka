import { Suspense } from "react";

import { hasResendKey } from "@/lib/email";
import { legalLinks } from "@/lib/auth/legal-links";
import { socialProviders } from "@/lib/auth/social-providers";

import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm
        providers={socialProviders()}
        legal={legalLinks()}
        passwordSignIn={!hasResendKey()}
      />
    </Suspense>
  );
}
