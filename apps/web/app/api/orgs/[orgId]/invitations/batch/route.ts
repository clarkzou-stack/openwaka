import { json, requireOrgAdmin } from "@/lib/api/org-context";
import { batchInviteMembers } from "@/lib/api/team-api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orgId: string }> };

/** Only admins can batch-create email invitations for their team. */
export async function POST(request: Request, { params }: Params) {
  const { orgId } = await params;
  const ctx = await requireOrgAdmin(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return json({ error: "invalid_input" }, 400);
  }
  const body = raw as Record<string, unknown>;
  const result = await batchInviteMembers(
    ctx.actor,
    { emails: body.emails, role: body.role },
    request.headers,
  );
  if (!result.ok) {
    return json(
      { error: result.error, ...(result.max !== undefined ? { max: result.max } : {}) },
      result.status,
    );
  }
  return json({ results: result.results });
}
