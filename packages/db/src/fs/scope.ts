/** Which space a file belongs to: one member's, or the whole organization's (the team's). There is no space per chat. */
export type FileScope =
  | { kind: "org"; organizationId: string }
  | { kind: "user"; organizationId: string; userId: string };

/**
 * The scope's segment in a storage key: `team` for the team's space, `member/{userId}` for a member's. A path the
 * model sees is that segment's root (`/team`, `/member`) and then the path inside the space, so
 * `/team/skills/report/SKILL.md` is `{org}/team/skills/report/SKILL.md`.
 */
export function fileScopeKey(scope: FileScope): string {
  if (scope.kind === "user") return `member/${scope.userId}`;
  return "team";
}

/**
 * The space a chat works in.
 *
 * A private chat with a member of the organization works in that member's personal space: what they send and what
 * is made for them stays theirs, and every private chat they have shares it. Every other chat works in the team's
 * space, which all of them share: a group, and a private chat whose sender is not a known member.
 */
export function chatFileScope(input: { organizationId: string; chatType: "p2p" | "group"; memberUserId: string | null }): FileScope {
  return input.chatType === "p2p" && input.memberUserId
    ? { kind: "user", organizationId: input.organizationId, userId: input.memberUserId }
    : { kind: "org", organizationId: input.organizationId };
}

export type WorkspaceNode = {
  /** A token that changes with the file's content; pass it back to `putBytes` to write only an unchanged file. Null for a directory. */
  id: string | null;
  abs: string;
  rel: string;
  kind: "file" | "dir";
  size: number;
  sha256: string | null;
  contentType: string;
  mtime: Date | null;
};

export type WorkspaceChild = {
  name: string;
  type: "file" | "directory";
  size: number;
  updatedAt: Date | null;
};

export type WorkspaceFileRef = {
  path: string;
  size: number;
  /** Empty when the listing cannot tell. */
  contentType: string;
  sha256: string | null;
  mtime: Date;
  /** A token that changes whenever the file's content does, when the listing has one. */
  etag?: string;
};

export type WriteOutcome =
  | { status: "written"; sha256: string; size: number; contentType: string; /** The new file's etag: the token for the next conditional write. */ etag: string }
  | { status: "stale" };
