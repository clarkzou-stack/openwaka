import { isUtf8 } from "node:buffer";
import { posix } from "node:path";
import { readListedObject, sandboxSpaceMounts, sniffContentType, type ObjectInfo, type ObjectStore, type SandboxSpace } from "@waka/db";
import { RE2JS } from "re2js";
import { z } from "zod";

const MAX_LISTED = 10_000;
const MAX_FILE_BYTES = 256 * 1024;
const CONCURRENCY = 32;
const TEXT_EXTENSIONS = new Set("txt md markdown csv tsv log json jsonl ndjson yaml yml toml ini xml html htm css js jsx ts tsx mjs cjs py sh bash sql go rs java c h cpp hpp rb r rst tex srt vtt".split(" "));

export const searchInput = z.object({
  scope: z.enum(["team", "member", "linked-member"]).optional().describe("Defaults to the current member's workspace, or team for a team turn."),
  directory: z.string().max(1024).optional().describe("Subdirectory relative to the selected workspace, e.g. drafts."),
  glob: z.string().min(1).max(128).optional().describe("Filename pattern. * matches any characters and ? matches one. Case insensitive."),
  extensions: z.array(z.string().regex(/^\.?[a-z\d]+$/i).max(20)).min(1).max(20).optional(),
  query: z.string().min(1).max(256).optional().describe("Text to find within one line. Omit to list matching filenames of any type."),
  regex: z.boolean().optional().describe("Interpret query as an RE2 pattern. Defaults to literal text."),
  caseSensitive: z.boolean().optional().describe("Match query case sensitively. Defaults to false."),
  maxFiles: z.number().int().min(1).max(1000).optional().describe("Maximum candidate files, default 500."),
  maxBytes: z.number().int().min(1).max(16 * 1024 * 1024).optional().describe("Total content scan budget in bytes, default 8 MiB."),
  maxMatches: z.number().int().min(1).max(100).optional().describe("Maximum results, default 30."),
}).strict();

type SearchInput = z.infer<typeof searchInput>;
type Match = { path: string; line: number; excerpt: string } | { path: string; size: number; modifiedAt: string };

function workspacePrefix(space: SandboxSpace, input: SearchInput) {
  const mounts = sandboxSpaceMounts(space);
  const scope = input.scope ?? (space.kind === "user" ? "member" : "team");
  const mount = scope === "linked-member" ? mounts.linkedMember : mounts[scope];
  if (!mount) throw new Error("That workspace is unavailable in this session.");
  const directory = input.directory ?? "";
  if (directory.startsWith("/") || directory.includes("\0") || directory.split("/").includes("..")) {
    throw new Error("Use a subdirectory relative to the selected workspace.");
  }
  const parts = directory.split("/").filter(part => part && part !== ".");
  return { prefix: [mount, "workspace", ...parts, ""].join("/"), path: ["/" + scope, "workspace", ...parts, ""].join("/") };
}

function* matchingLines(bytes: Uint8Array, pattern: RE2JS, path: string) {
  if (sniffContentType(bytes) !== "text/plain" || bytes.includes(0) || !isUtf8(bytes)) return;
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lines = buffer.toString("utf8").split(/\r\n|\n|\r/);
  if (lines.at(-1) === "") lines.pop();
  for (const [index, line] of lines.entries()) {
    const match = pattern.matcher(line);
    if (!match.find()) continue;
    const start = Math.max(0, match.start() - 40);
    yield { path, line: index + 1, excerpt: line.slice(start, start + 200) };
  }
}

export async function searchWorkspaceFiles(
  store: Pick<ObjectStore, "list" | "get">, space: SandboxSpace, input: SearchInput, signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const { prefix, path } = workspacePrefix(space, input);
  const maxFiles = input.maxFiles ?? 500;
  const maxBytes = input.maxBytes ?? 8 * 1024 * 1024;
  const maxMatches = input.maxMatches ?? 30;
  const extensions = input.extensions?.map(ext => ext.replace(/^\./, "").toLowerCase());
  const filenamePattern = input.glob && RE2JS.compile(input.glob.split(/([*?])/).map(part =>
    part === "*" ? ".*" : part === "?" ? "." : RE2JS.quote(part)).join(""), RE2JS.CASE_INSENSITIVE | RE2JS.DOTALL);
  const pattern = input.query && RE2JS.compile(input.regex ? input.query : RE2JS.quote(input.query),
    input.caseSensitive ? 0 : RE2JS.CASE_INSENSITIVE);
  const matches: Match[] = [];
  const candidates: ObjectInfo[] = [];
  let listed = 0;
  let reservedBytes = 0;
  let truncated = false;
  let scannedFiles = 0;
  let scannedBytes = 0;

  for await (const file of store.list(prefix, { limit: MAX_LISTED + 1, signal })) {
    signal?.throwIfAborted();
    if (++listed > MAX_LISTED) {
      truncated = true;
      break;
    }
    const relative = file.key.slice(prefix.length);
    // A marker or a noncanonical S3 key has no file path in the mount.
    if (relative.split("/").some(part => !part || part === "." || part === "..")) continue;
    const name = posix.basename(relative);
    const ext = posix.extname(name).slice(1).toLowerCase();
    if (extensions && !extensions.includes(ext)) continue;
    if (filenamePattern && !filenamePattern.matches(name)) continue;
    if (!pattern) {
      if (matches.length >= Math.min(maxFiles, maxMatches)) {
        truncated = true;
        break;
      }
      matches.push({ path: path + relative, size: file.size, modifiedAt: file.mtime.toISOString() });
      scannedFiles++;
      continue;
    }
    if (!TEXT_EXTENSIONS.has(ext) || file.size > MAX_FILE_BYTES || file.size === 0) continue;
    if (candidates.length >= maxFiles || reservedBytes + file.size > maxBytes) {
      truncated = true;
      break;
    }
    reservedBytes += file.size;
    candidates.push(file);
  }

  if (pattern) {
    // Reserve budgets from the listing before dispatch. Consume each batch in listing order.
    scan: for (let i = 0; i < candidates.length; i += CONCURRENCY) {
      if (matches.length === maxMatches) {
        truncated = true;
        break;
      }
      const batch = candidates.slice(i, i + CONCURRENCY);
      const bodies = await Promise.all(batch.map(file => readListedObject(store, file.key, file.etag, signal, MAX_FILE_BYTES)));
      scannedFiles += batch.length;
      for (const body of bodies) scannedBytes += body?.byteLength ?? 0;
      for (const [j, body] of bodies.entries()) {
        if (!body) continue;
        const filePath = path + batch[j]!.key.slice(prefix.length);
        for (const match of matchingLines(body, pattern, filePath)) {
          if (matches.length === maxMatches) {
            truncated = true;
            break scan;
          }
          matches.push(match);
        }
      }
    }
  }
  return { matches, scannedFiles, scannedBytes, truncated, ...(truncated && { hint: "Narrow the directory, filename pattern or extensions." }) };
}
