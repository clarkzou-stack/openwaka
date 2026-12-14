import { Suspense } from "react";

import { hasResendKey } from "@/lib/email";
import { legalLinks } from "@/lib/auth/legal-links";
import { socialProviders } from "@/lib/auth/social-providers";

import { InviteView } from "./invite-view";

export const dynamic = "force-dynamic";

export default async function InvitePage() {
  return (
    <Suspense fallback={null}>
      <InviteView providers={socialProviders()} legal={legalLinks()} passwordSignIn={!hasResendKey()} />
    </Suspense>
  );
}
