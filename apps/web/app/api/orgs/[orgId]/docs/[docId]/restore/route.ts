import { workspaceBlobStore } from "@/lib/api/blob-runtime";
import { requireOrgMember } from "@/lib/api/org-context";
import { docJson, docFailure, docRestoreResponse } from "@/lib/api/docs-api";
export const dynamic = "force-dynamic";
export async function POST(request: Request, { params }: { params: Promise<{ orgId: string; docId: string }> }) {
 try { const { orgId, docId } = await params; const ctx = await requireOrgMember(request, orgId);
 if (!ctx.ok) return docJson({ error: ctx.error }, ctx.status);
 const blobs = workspaceBlobStore();
 return await docRestoreResponse(ctx.actor, docId, await request.json().catch(() => null), blobs); } catch(e) { return docFailure(e); }
}
