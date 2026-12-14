import { db } from "@waka/db";

import { resolveMeContext } from "../../lib/api/me-context";
import { isLocale, type Locale } from "../../lib/locale";
import type { SessionIdentity } from "./identity";

export type WebMember = SessionIdentity & { memberId: string; userId: string; name: string; role: string; locale: Locale };

/**
 * The console member a browser request acts for: the signed-in user (Better Auth session cookie) in the team the
 * console has selected (the same active-team rule as /api/me/context). Null when signed out or in no team.
 */
export async function webMemberOf(request: Request): Promise<WebMember | null> {
  const me = await resolveMeContext(request);
  if (me.status !== 200 || !("userId" in me.body) || !me.body.orgId) return null;
  return memberOf({ organizationId: me.body.orgId, userId: me.body.userId });
}

/** The member again by id, for a message whose author the web adapter already resolved from the request. */
export async function webMemberById(memberId: string): Promise<WebMember | null> {
  return memberOf({ id: memberId });
}

async function memberOf(where: { id: string } | { organizationId: string; userId: string }): Promise<WebMember | null> {
  const member = await db.query.member
    .findFirst({
      where,
      columns: { id: true, organizationId: true, userId: true, role: true },
      with: { user: { columns: { name: true, locale: true } } },
    })
    .then((row) => row ?? null);
  return member && {
    orgId: member.organizationId,
    userId: member.userId,
    memberId: member.id,
    name: member.user.name,
    role: member.role,
    locale: isLocale(member.user.locale) ? member.user.locale : "en",
  };
}
