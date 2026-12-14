import { chatFileResponse } from "@/lib/api/chat-file";
import { readChatUpload } from "@/lib/api/chat-upload";
import { json, requireOrgMember } from "@/lib/api/org-context";

/** A file the member attached in web chat, from their own workspace inbox. Only they can open it. */
export async function GET(request: Request, { params }: { params: Promise<{ orgId: string; hash: string; filename: string }> }) {
  const { orgId, hash, filename } = await params;
  const ctx = await requireOrgMember(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const file = await readChatUpload(orgId, ctx.actor.userId, hash, filename);
  return file ? chatFileResponse(request, file.bytes, filename) : json({ error: "not_found" }, 404);
}
