import { deleteOAuthApplication, saveOAuthApplication } from "@/lib/api/catalog-connection";
import { json, requireOrgAdmin } from "@/lib/api/org-context";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orgId: string; service: string }> };

async function save(request: Request, { params }: Params, mode: "create" | "replace") {
  const { orgId, service } = await params;
  const ctx = await requireOrgAdmin(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const text = await request.text();
  if (text.length > 32_768) return json({ error: "invalid_input" }, 400);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "invalid_json" }, 400); }
  const result = await saveOAuthApplication(ctx.actor, service, body, mode);
  return result.ok ? json({ ok: true }) : json({ error: result.error }, result.status);
}

export async function POST(request: Request, context: Params) {
  return save(request, context, "create");
}

export async function PUT(request: Request, context: Params) {
  return save(request, context, "replace");
}

export async function DELETE(request: Request, { params }: Params) {
  const { orgId, service } = await params;
  const ctx = await requireOrgAdmin(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const result = await deleteOAuthApplication(ctx.actor, service);
  return result.ok ? json({ ok: true }) : json({ error: result.error }, result.status);
}
