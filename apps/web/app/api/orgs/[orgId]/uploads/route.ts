import { ChatUploadError, receiveChatUploadPart } from "@/lib/api/chat-upload";
import { CHAT_UPLOAD_PART_BYTES } from "@/lib/chat-upload-limits";
import { json, requireOrgMember } from "@/lib/api/org-context";
import { readImportBytes, SkillImportTooLarge } from "@/lib/api/skill-import-body";

export const dynamic = "force-dynamic";

/**
 * One part of a file the member attaches in web chat, as the raw request body:
 * `?upload=<uuid>&part=<index>&parts=<count>&name=<filename>&type=<declared type>`. Parts are 3.5 MB except the
 * last, so each request stays under the hosting body limit. The last part answers with the stored file.
 */
export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const ctx = await requireOrgMember(request, orgId);
  if (!ctx.ok) return json({ error: ctx.error }, ctx.status);
  const query = new URL(request.url).searchParams;
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > CHAT_UPLOAD_PART_BYTES) return json({ error: "too_large" }, 413);
  let bytes: Uint8Array;
  try {
    bytes = request.body ? await readImportBytes(request.body, CHAT_UPLOAD_PART_BYTES) : new Uint8Array();
  } catch (error) {
    if (error instanceof SkillImportTooLarge) return json({ error: "too_large" }, 413);
    throw error;
  }
  try {
    const file = await receiveChatUploadPart({
      orgId, userId: ctx.actor.userId, bytes,
      uploadId: query.get("upload") ?? "", part: Number(query.get("part")), parts: Number(query.get("parts")),
      name: query.get("name") ?? "", type: query.get("type") ?? undefined,
    });
    return json(file ?? { received: Number(query.get("part")) });
  } catch (error) {
    if (error instanceof ChatUploadError) {
      if (error.code === "upload_busy") {
        return new Response(JSON.stringify({ error: error.code, reason: error.message, retryable: true }), {
          status: 503,
          headers: { "content-type": "application/json", "retry-after": "1" },
        });
      }
      const status = error.code === "too_large"
        ? 413
        : error.code === "quota_exceeded"
          ? 507
          : error.code === "too_many_uploads"
            ? 429
            : 400;
      return json({ error: error.code, reason: error.message }, status);
    }
    throw error;
  }
}
