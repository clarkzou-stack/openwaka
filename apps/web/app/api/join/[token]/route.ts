import { resolveRequestUserId } from "@/lib/auth/session-user";
import { json } from "@/lib/api/org-context";
import { joinWithInviteLink, readJoinInfo } from "@/lib/api/team-api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

/**
 * The invite token grants access to the team's name and avatar before sign-in. Signed-in callers also receive the
 * team ID and their member flag.
 * All invalid tokens return 404.
 */
export async function GET(request: Request, { params }: Params) {
  const { token } = await params;
  const userId = await resolveRequestUserId(request);
  const info = await readJoinInfo(token, userId);
  if (!info.ok) return json({ error: info.error }, info.status);
  // Anonymous callers only need the name and avatar. POST returns the team ID after joining.
  if (!userId) {
    return json({ organization: { name: info.organization.name, logo: info.organization.logo } });
  }
  return json({ organization: info.organization, member: info.member });
}

/** Join as a member. Return immediately for existing members. */
export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const userId = await resolveRequestUserId(request);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const result = await joinWithInviteLink(token, userId);
  if (!result.ok) return json({ error: result.error, ...(result.code ? { code: result.code } : {}) }, result.status);
  return json({ organizationId: result.organizationId, joined: result.joined });
}
