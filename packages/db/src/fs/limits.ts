export type FileLimits = {
  maxBytes: number;
  /** Maximum total file bytes per scope (chat, personal or shared team space). */
  quotaScope: number;
  quotaOrg: number;
  maxPaths: number;
};

const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;
const DEFAULT_QUOTA_SCOPE = 5 * 1024 * 1024 * 1024;
const DEFAULT_QUOTA_ORG = 10 * 1024 * 1024 * 1024;
const DEFAULT_MAX_PATHS = 10_000;

export function readFileLimits(env: NodeJS.ProcessEnv = process.env): FileLimits {
  return {
    maxBytes: readLimit(env.FILE_MAX_BYTES, DEFAULT_MAX_BYTES),
    quotaScope: readLimit(env.FILE_QUOTA_SCOPE, DEFAULT_QUOTA_SCOPE),
    quotaOrg: readLimit(env.FILE_QUOTA_ORG, DEFAULT_QUOTA_ORG),
    maxPaths: readLimit(env.FILE_MAX_PATHS, DEFAULT_MAX_PATHS),
  };
}

function readLimit(raw: string | undefined, fallback: number): number {
  if (!raw || !raw.trim()) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}
