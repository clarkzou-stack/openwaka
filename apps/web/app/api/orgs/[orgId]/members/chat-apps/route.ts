import { json, requireOrgMember } from "@/lib/api/org-context";
import { listMemberChatApps } from "@/lib/api/team-api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orgId: string }> };

/** Whether each member linked their own WhatsApp account. Any member can see it; yes or no only. */
export async function GET(request: Request, { params }: Params) {
  const { orgId } = await params;
  const ctx = await requireOrgMember(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  return json(await listMemberChatApps(ctx.actor));
}
