export const WAKA_VERSION_HEADER = "Waka-Version";
export const API_VERSIONS = ["2026-12-10"] as const;
export type ApiVersion = (typeof API_VERSIONS)[number];
export const LATEST_API_VERSION: ApiVersion = API_VERSIONS[API_VERSIONS.length - 1];

export function resolveApiVersion(request: Request): { ok: true; version: ApiVersion } | { ok: false; requested: string } {
  const requested = request.headers.get(WAKA_VERSION_HEADER);
  if (!requested) return { ok: true, version: LATEST_API_VERSION };
  const version = API_VERSIONS.find((date) => date === requested);
  return version ? { ok: true, version } : { ok: false, requested };
}

/** Undo the changes introduced on the release date used as the registry key. */
export type ApiVersionTransform<T = unknown> = (payload: T) => T;

export function applyVersionTransforms<T>(
  payload: T,
  targetVersion: string,
  transforms: Readonly<Record<string, ApiVersionTransform<T>>>,
): T {
  for (const date of Object.keys(transforms).sort().reverse()) {
    if (date <= targetVersion) break;
    payload = transforms[date](payload);
  }
  return payload;
}
