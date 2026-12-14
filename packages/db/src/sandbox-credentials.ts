import { fileScopePrefix } from "./fs/object-fs";
import type { FileScope } from "./fs/scope";

/**
 * The space a sandbox is run for, as `FileScope` names it, with the other side of the member's link when it has one.
 * The caller verifies the link and admin role before granting access. Team skills default to read-only.
 */
export type SandboxSpace = FileScope & { linkedUserId?: string | null; teamSkillsWritable?: boolean };

/** Ids are generated (Better Auth). A character outside them (a wildcard, a slash) would widen a policy's patterns. */
const ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * The key prefixes a space's sandbox mounts, without a trailing slash. Each is a whole space and is seen at the root of
 * the same name:
 *
 * - `team`: the team's space, `{org}/team`, at `/team`. Every sandbox mounts it. Only admins can write `skills/`.
 * - `member`: a member's own space, `{org}/member/{userId}`, at `/member`, for that member's sandbox. The team's sandbox
 *   has none.
 * - `linkedMember`: the other side of the member's link, `{org}/member/{linkedUserId}`, at `/linked-member`, read-only.
 *   Only for a member's sandbox whose member has a link.
 *
 * No sandbox gets anything of any other member's space.
 */
export function sandboxSpaceMounts(space: SandboxSpace): { team: string; member: string | null; linkedMember: string | null } {
  if (!ID.test(space.organizationId)) throw new Error("organization_id_invalid");
  if (space.kind === "user" && !ID.test(space.userId)) throw new Error("user_id_invalid");
  const linkedUserId = space.kind === "user" ? space.linkedUserId ?? null : null;
  if (space.kind === "org" && space.linkedUserId) throw new Error("linked_user_invalid");
  if (linkedUserId !== null && (!ID.test(linkedUserId) || linkedUserId === (space as { userId: string }).userId)) throw new Error("linked_user_invalid");
  const team = fileScopePrefix({ kind: "org", organizationId: space.organizationId }).replace(/\/$/, "");
  return {
    team,
    member: space.kind === "user" ? fileScopePrefix(space).replace(/\/$/, "") : null,
    linkedMember: linkedUserId ? fileScopePrefix({ kind: "user", organizationId: space.organizationId, userId: linkedUserId }).replace(/\/$/, "") : null,
  };
}

/**
 * An STS session policy for one space's sandbox. The team and member spaces are read-write, with team skills
 * read-only unless `teamSkillsWritable` is true. The linked member's space is read-only.
 *
 * It narrows the bucket role's own policy for the credentials it is passed with; it grants nothing the role lacks.
 * s3fs asks about a mounted prefix with and without its trailing slash: listing is allowed both ways, and the
 * prefix's own key may be read (it may not exist) so that the answer is "not found" rather than "forbidden".
 */
export function sandboxSpacePolicy(input: { bucket: string; space: SandboxSpace }): string {
  const { bucket, space } = input;
  const mounts = sandboxSpaceMounts(space);
  const writable = [mounts.team, ...(mounts.member ? [mounts.member] : [])];
  const readOnly = mounts.linkedMember ? [mounts.linkedMember] : [];
  const listed = [...writable, ...readOnly];
  return JSON.stringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Action: ["s3:ListBucket"],
        Resource: `arn:aws:s3:::${bucket}`,
        Condition: { StringLike: { "s3:prefix": listed.flatMap((prefix) => [prefix, `${prefix}/*`]) } },
      },
      {
        Effect: "Allow",
        Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
        Resource: writable.map((prefix) => `arn:aws:s3:::${bucket}/${prefix}/*`),
      },
      ...(space.teamSkillsWritable ? [] : [{
        Effect: "Deny",
        Action: ["s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload"],
        Resource: [`arn:aws:s3:::${bucket}/${mounts.team}/skills`, `arn:aws:s3:::${bucket}/${mounts.team}/skills/*`],
      }]),
      // Read-only: the linked member's files can be read, and no object of it written, deleted or uploaded in parts.
      ...(readOnly.length > 0 ? [{ Effect: "Allow", Action: ["s3:GetObject"], Resource: readOnly.map((prefix) => `arn:aws:s3:::${bucket}/${prefix}/*`) }] : []),
      { Effect: "Allow", Action: ["s3:GetObject"], Resource: listed.map((prefix) => `arn:aws:s3:::${bucket}/${prefix}`) },
    ],
  });
}
