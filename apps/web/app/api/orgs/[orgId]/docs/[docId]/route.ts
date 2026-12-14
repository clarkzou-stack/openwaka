import { workspaceBlobStore } from "@/lib/api/blob-runtime";
import { requireOrgMember } from "@/lib/api/org-context";
import { docJson, docFailure, docHistoryResponse, docManageResponse, docDeleteResponse } from "@/lib/api/docs-api";
export const dynamic = "force-dynamic";
type Params = { params: Promise<{ orgId: string; docId: string }> };
export async function GET(request: Request, { params }: Params) {
 try { const { orgId, docId } = await params; const ctx = await requireOrgMember(request, orgId);
 if (!ctx.ok) return docJson({ error: ctx.error }, ctx.status);
 return await docHistoryResponse(ctx.actor, docId); } catch(e) { return docFailure(e); }
}
export async function PATCH(request: Request, { params }: Params) {
 try { const { orgId, docId } = await params; const ctx = await requireOrgMember(request, orgId);
 if (!ctx.ok) return docJson({ error: ctx.error }, ctx.status);
 return await docManageResponse(ctx.actor, docId, await request.json().catch(() => null)); } catch(e) { return docFailure(e); }
}
export async function DELETE(request: Request, { params }: Params) {
 try { const { orgId, docId } = await params; const ctx = await requireOrgMember(request, orgId);
 if (!ctx.ok) return docJson({ error: ctx.error }, ctx.status);
 const blobs = workspaceBlobStore(); return await docDeleteResponse(ctx.actor, docId, blobs); } catch(e) { return docFailure(e); }
}
