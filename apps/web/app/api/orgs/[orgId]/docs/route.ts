import { requireOrgMember } from "@/lib/api/org-context";
import { docJson, docFailure, docsListResponse } from "@/lib/api/docs-api";
export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
 try { const { orgId } = await params; const ctx = await requireOrgMember(request, orgId);
 if (!ctx.ok) return docJson({ error: ctx.error }, ctx.status);
 return await docsListResponse(ctx.actor, new URL(request.url)); } catch(e) { return docFailure(e); }
}
