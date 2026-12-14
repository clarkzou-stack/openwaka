import { headers } from "next/headers";

import { ChatView } from "@/components/chat-view";
import { resolveActiveOrganizationId } from "@/lib/auth/session-user";
import { connectedChatApps } from "@/lib/chat-apps";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const orgId = await resolveActiveOrganizationId(new Request("http://localhost", { headers: await headers() }));
  return <ChatView chatApps={await connectedChatApps(orgId)} />;
}
