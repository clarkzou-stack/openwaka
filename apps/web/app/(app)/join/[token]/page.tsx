import { Suspense } from "react";

import { hasResendKey } from "@/lib/email";
import { legalLinks } from "@/lib/auth/legal-links";
import { socialProviders } from "@/lib/auth/social-providers";

import { JoinView } from "./join-view";

export const dynamic = "force-dynamic";

export default async function JoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinView
        providers={socialProviders()}
        legal={legalLinks()}
        passwordSignIn={!hasResendKey()}
      />
    </Suspense>
  );
}
