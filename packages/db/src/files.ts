import type { BlobStore } from "./blob-store";
import { ObjectFileSystem } from "./fs/object-fs";
import { normalizePath, toRel } from "./fs/path";
import type { FileScope } from "./fs/scope";

/** One file in a personal or team workspace. */
export type WorkspaceFile = {
  /** The path of the file relative to the team or member mount. */
  path: string;
  filename: string;
  contentType: string;
  byteSize: number;
  updatedAt: Date;
};

type Space = { scope: FileScope; blobs: BlobStore };

function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Scratch the chats leave in the space: `workspace/tmp/` (saved tool output among it) and dot directories. Not listed. */
const SCRATCH = /^workspace\/(tmp|\.[^/]+)\//;

/** Workspace files, most recently written first, without the chats' scratch files. */
export async function listWorkspaceFiles(space: Space & { limit?: number }): Promise<WorkspaceFile[]> {
  const rows = (await new ObjectFileSystem(space).listFilesUnder(space.scope.kind === "org" ? "workspace/" : "")).filter((row) => !SCRATCH.test(row.path));
  return rows
    .sort((a, b) => b.mtime.getTime() - a.mtime.getTime() || (a.path < b.path ? -1 : 1))
    .slice(0, space.limit ?? 100)
    .map((row) => ({ path: row.path, filename: nameOf(row.path), contentType: row.contentType, byteSize: row.size, updatedAt: row.mtime }));
}

/** What a download needs to know about a workspace file, or null when the path has no file. */
export async function describeWorkspaceFile(space: Space & { path: string }): Promise<WorkspaceFile | null> {
  const abs = safePath(space.path);
  if (!abs || (space.scope.kind === "org" && !abs.startsWith("/workspace/"))) return null;
  const node = await new ObjectFileSystem(space).describeFile(abs);
  if (!node || node.kind !== "file") return null;
  return { path: node.rel, filename: nameOf(node.rel), contentType: node.contentType, byteSize: node.size, updatedAt: node.mtime ?? new Date(0) };
}

/** The file and its bytes, or null when the path has no file. */
export async function readWorkspaceFile(space: Space & { path: string }): Promise<{ file: WorkspaceFile; bytes: Uint8Array } | null> {
  const file = await describeWorkspaceFile(space);
  if (!file) return null;
  try {
    return { file, bytes: await new ObjectFileSystem(space).readFileBuffer(`/${file.path}`) };
  } catch (error) {
    // Removed between the two calls.
    if (error instanceof Error && /^(ENOENT|ENOTDIR|EISDIR)/.test(error.message)) return null;
    throw error;
  }
}

/** A path from a URL: anything the filesystem would refuse is simply not a file. */
function safePath(path: string): string | null {
  if (!path || path.includes("\0")) return null;
  const abs = normalizePath(path);
  const rel = toRel(abs);
  if (!rel || rel.length > 1024 || rel.split("/").some((segment) => segment.length > 120)) return null;
  return abs;
}
