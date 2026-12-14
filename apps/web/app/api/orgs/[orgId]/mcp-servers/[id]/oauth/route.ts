import { startMcpOAuth } from "@/lib/api/mcp-oauth";
import { json, requireOrgMember } from "@/lib/api/org-context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ orgId: string; id: string }> };

/**
 * Start authorizing an OAuth server. Admins only. Returns the authorization server URL for the popup and sets the short-lived,
 * encrypted cookie that the callback (/api/mcp-oauth/callback) needs.
 */
export async function POST(request: Request, { params }: Params) {
  const { orgId, id } = await params;
  const ctx = await requireOrgMember(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const started = await startMcpOAuth(ctx.actor, id);
  if (!started.ok) return json({ error: started.error }, started.status);
  const response = json({ authorizationUrl: started.authorizationUrl });
  response.headers.append("set-cookie", started.cookie);
  return response;
}
