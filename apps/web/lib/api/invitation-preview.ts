import { db } from "@waka/db";
import { isOrgAdminRole } from "./org-role";

/** Invitation details shown before sign-in. */
export type InvitationPreview = {
  id: string;
  organizationName: string;
  /** Inviter's user ID, used only to match the avatar color in the member list. */
  inviterId: string;
  inviterName: string;
  role: "admin" | "member";
  /** Prefill the invited email. Acceptance requires signing in with a code sent to that address. */
  email: string;
};

/**
 * Preview an invitation by ID before sign-in. The random Better Auth ID, emailed to the invitee or shared by an
 * admin, is the credential.
 * Return only pending, unexpired invitations whose inviter is still an active admin of the team. Missing, revoked,
 * and used invitations all yield null. Better Auth still checks the signed-in email on acceptance or decline.
 */
export async function readInvitationPreview(id: string, now = new Date()): Promise<InvitationPreview | null> {
  if (!id || id.length > 200) return null;
  const invitation = await db.query.invitation
    .findFirst({
      where: { id },
      columns: { id: true, organizationId: true, inviterId: true, email: true, role: true, status: true, expiresAt: true },
      with: {
        organization: { columns: { name: true } },
        user: { columns: { id: true, name: true, email: true } },
      },
    })
    .then((row) => row ?? null);
  if (!invitation || invitation.status !== "pending" || invitation.expiresAt <= now) return null;
  const inviterMember = await db.query.member
    .findFirst({
      where: { organizationId: invitation.organizationId, userId: invitation.inviterId },
      columns: { role: true },
    })
    .then((row) => row ?? null);
  if (!isOrgAdminRole(inviterMember?.role)) return null;
  return {
    id: invitation.id,
    organizationName: invitation.organization.name,
    inviterId: invitation.user.id,
    // Fall back to the part before @ so link holders never see the inviter's full email when no name is set.
    inviterName: invitation.user.name.trim() || (invitation.user.email.split("@")[0] ?? ""),
    role: invitation.role === "admin" ? "admin" : "member",
    email: invitation.email,
  };
}

/**
 * For a processed or expired invitation, return the team ID only to a signed-in member of that team so the page
 * can open its overview.
 * Return null for all other link holders.
 */
export async function invitationTeamOfMember(id: string, userId: string): Promise<string | null> {
  if (!id || id.length > 200) return null;
  const invitation = await db.query.invitation.findFirst({ where: { id }, columns: { organizationId: true } }).then((row) => row ?? null);
  if (!invitation) return null;
  const member = await db.query.member.findFirst({ where: { organizationId: invitation.organizationId, userId }, columns: { id: true } }).then((row) => row ?? null);
  return member ? invitation.organizationId : null;
}
