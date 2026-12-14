import { testMcpServer } from "@/lib/api/mcp-servers";
import { json, requireOrgMember } from "@/lib/api/org-context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ orgId: string }> };

/**
 * Test the connection by handshaking and listing tools. `{ id }` tests a saved server (members may use it); `url` / `auth` tests new values before saving (admins only).
 * Connection failures also return 200, with a reason code and redacted detail in the result.
 */
export async function POST(request: Request, { params }: Params) {
  const { orgId } = await params;
  const ctx = await requireOrgMember(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const result = await testMcpServer(ctx.actor, body);
  if (!result.ok) return json({ error: result.error }, result.status);
  return json(result.result);
}
