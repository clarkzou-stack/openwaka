import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { LocalDirObjectStore, type ObjectStore } from "./object-store";

/**
 * Private object storage with caller-chosen keys and no public URLs.
 * put overwrites a matching key. get and head return null for a missing object. Deleting a missing key succeeds
 * silently.
 */
export interface BlobStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  head(key: string): Promise<BlobHead | null>;
  delete(key: string): Promise<void>;
  /** The same storage, addressed by path: what the workspace filesystem is built on. */
  objects(): ObjectStore;
}

export type BlobHead = {
  byteSize: number;
};

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Local development and e2e storage. Point web and agent processes at the same WAKA_LOCAL_BLOB_DIR to share bytes.
 * Store each object in a file named after the SHA-256 of its key, keeping slashes and .. inside keys from escaping
 * the directory. Never use this in production.
 */
export class LocalDirBlobStore implements BlobStore {
  constructor(private readonly dir: string) {}

  /** Files by path live in a directory of their own, beside the content-addressed ones. */
  objects(): ObjectStore {
    return new LocalDirObjectStore(path.join(this.dir, "objects"));
  }

  #file(key: string): string {
    return path.join(this.dir, sha256Hex(Buffer.from(key, "utf8")));
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const file = this.#file(key);
    // Write to a temporary file and rename it so other processes only see complete contents.
    const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temp, bytes);
    await rename(temp, file);
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.#file(key)));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async head(key: string): Promise<BlobHead | null> {
    try {
      return { byteSize: (await stat(this.#file(key))).size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.#file(key), { force: true });
  }
}
