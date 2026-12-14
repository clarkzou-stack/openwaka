import { sha256Hex } from "../blob-store";
import { ObjectTooLargeError, type ObjectStore } from "../object-store";

/**
 * File bytes this process has read or written, by object key. A read first asks the store whether the object
 * still has the etag held here, and takes the bytes from the store only when it does not. The tools read one
 * file many times in a turn (a window at a time, or once per search), so most reads carry no body.
 */
const OBJECT_CACHE_MAX_BYTES = 64 * 1024 * 1024;

export type CachedObject = { etag: string; sha256: string; contentType: string; bytes: Uint8Array };

let entries = new Map<string, CachedObject>();
let total = 0;

/** A fresh cache, for tests that measure a cold read. */
export function clearObjectCache(): void {
  entries = new Map();
  total = 0;
}

export function cachedObject(key: string, etag?: string): CachedObject | undefined {
  const hit = entries.get(key);
  if (!hit || (etag !== undefined && etag !== hit.etag)) return undefined;
  entries.delete(key);
  entries.set(key, hit);
  return { etag: hit.etag, sha256: hit.sha256, contentType: hit.contentType, bytes: copyBytes(hit.bytes) };
}

/** A trusted LIST supplies the version and its size. A concurrent replacement must not enlarge the GET. */
export async function readListedObject(
  store: Pick<ObjectStore, "get">,
  key: string,
  etag: string,
  signal?: AbortSignal,
  maxBytes?: number,
) {
  if (!etag) throw new Error("Workspace listing did not include a file version.");
  signal?.throwIfAborted();
  const hit = cachedObject(key, etag);
  if (hit) {
    if (maxBytes !== undefined && hit.bytes.byteLength > maxBytes) throw new ObjectTooLargeError(maxBytes);
    return hit.bytes;
  }
  const got = await store.get(key, signal, etag, maxBytes);
  if (!got || got.meta.etag !== etag) return null;
  rememberObject(key, { bytes: got.bytes, etag, sha256: sha256Hex(got.bytes), contentType: got.meta.contentType });
  return got.bytes;
}

export function rememberObject(key: string, value: CachedObject): void {
  const existing = entries.get(key);
  if (existing) {
    total -= existing.bytes.byteLength;
    entries.delete(key);
  }
  if (value.bytes.byteLength > OBJECT_CACHE_MAX_BYTES) return;
  while (total + value.bytes.byteLength > OBJECT_CACHE_MAX_BYTES && entries.size > 0) {
    const oldest = entries.keys().next().value as string;
    total -= entries.get(oldest)?.bytes.byteLength ?? 0;
    entries.delete(oldest);
  }
  entries.set(key, { etag: value.etag, sha256: value.sha256, contentType: value.contentType, bytes: copyBytes(value.bytes) });
  total += value.bytes.byteLength;
}

function copyBytes(bytes: Uint8Array): Uint8Array {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}
