import { invitationTeamOfMember, readInvitationPreview } from "@/lib/api/invitation-preview";
import { json } from "@/lib/api/org-context";
import { resolveRequestUserId } from "@/lib/auth/session-user";

export const dynamic = "force-dynamic";

/**
 * Invitation preview available before sign-in. See lib/api/invitation-preview.ts.
 * Return 404 if no invitation is pending. If the caller already belongs to the team (e.g. they reopened an
 * accepted invitation), the 404 includes the team ID in memberOf so the page can open its overview.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const preview = await readInvitationPreview(id);
  if (preview) return json(preview);
  const userId = await resolveRequestUserId(request);
  const memberOf = userId ? await invitationTeamOfMember(id, userId) : null;
  return json({ error: "not_found", ...(memberOf ? { memberOf } : {}) }, 404);
}
