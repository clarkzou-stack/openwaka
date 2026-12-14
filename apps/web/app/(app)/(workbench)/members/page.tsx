import { emailSenderFromEnv, hasResendKey } from "@/lib/email";
import { MembersView } from "@/components/members-view";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const emailInvites = Boolean(await emailSenderFromEnv());
  return <MembersView emailInvites={emailInvites} emailSetupPending={!emailInvites && hasResendKey()} />;
}
