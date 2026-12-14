import { db, LocalDirObjectStore, type ObjectStore } from "@waka/db";
import { sql } from "drizzle-orm";
import { MemoryDocumentConflictError, type MemoryDocumentBackend } from "eve/memory/file";

import type { MemorySlot } from "./memory-scope";
import { workspaceBlobStore } from "../../lib/api/blob-runtime";

function version(etag: string) {
  if (!etag) throw new Error("Memory storage returned an empty ETag.");
  return etag;
}

function objectPath(key: string) {
  const environment = process.env.VERCEL_TARGET_ENV || process.env.VERCEL_ENV || "local";
  const branch = process.env.VERCEL_GIT_COMMIT_REF || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL;
  if (environment === "preview" && !branch) throw new Error("A preview identity is required for memory storage.");
  const partition = environment === "preview" ? [environment, branch] : [environment];
  const encode = (value: string) => Buffer.from(value).toString("base64url");
  return `_eve-memory/v1/${encode(JSON.stringify(partition))}/${encode(key)}.md`;
}

/** Eve's opaque scope key already includes its deployment, Preview branch, slot and audience. */
export function memoryBackend(
  objects: () => ObjectStore = () => workspaceBlobStore().objects(),
  authorizeMutation?: () => Promise<void>,
  slot?: MemorySlot,
): MemoryDocumentBackend {
  const backend: MemoryDocumentBackend = {
    async read({ key, signal }) {
      signal.throwIfAborted();
      const file = await objects().get(objectPath(key), signal);
      return file && { content: new TextDecoder("utf-8", { fatal: true }).decode(file.bytes), version: version(file.meta.etag) };
    },
    async write({ key, expectedVersion, content, signal }) {
      const store = objects();
      const replace = async () => {
        await authorizeMutation?.();
        signal.throwIfAborted();
        return store.put(objectPath(key), Buffer.from(content), {
          ...(expectedVersion === null ? { ifAbsent: true } : { ifMatch: expectedVersion }),
          contentType: "text/markdown; charset=utf-8", signal,
        });
      };
      // LocalDirObjectStore checks the old ETag before renaming. Serialize that pair
      // across dev processes. S3 checks the precondition atomically in its PUT.
      const result = store instanceof LocalDirObjectStore ? await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${objectPath(key)}, 0))`);
        return replace();
      }) : await replace();
      if (result.status === "precondition_failed") throw new MemoryDocumentConflictError(key);
      return { content, version: version(result.etag) };
    },
  };
  if (!slot) return backend;
  async function observe<T>(operation: string, run: () => Promise<T>) {
    const start = performance.now();
    let outcome = "ok";
    try {
      return await run();
    } catch (error) {
      outcome = MemoryDocumentConflictError.is(error) ? "conflict" : "error";
      throw error;
    } finally {
      console.info(JSON.stringify({ event: "waka.agent.memory", slot, operation, outcome, durationMs: Math.round(performance.now() - start) }));
    }
  }
  return {
    read: input => observe("read", () => backend.read(input)),
    write: input => observe("write", () => backend.write(input)),
  };
}
