import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { LocalDirBlobStore } from "./blob-store.ts";
import { MemoryBlobStore } from "@waka/db/testing";

describe("MemoryBlobStore", () => {
  it("puts, reads, heads, and deletes by key", async () => {
    const store = new MemoryBlobStore();
    const original = Buffer.from("hello");
    const key = "org/test/blobs/test";
    await store.put(key, original);
    original[0] = 0;
    const bytes = await store.get(key);
    assert.equal(Buffer.from(bytes ?? []).toString("utf8"), "hello");
    assert.equal((await store.head(key))?.byteSize, 5);
    await store.delete(key);
    assert.equal(await store.get(key), null);
    assert.equal(await store.head("missing"), null);
    await store.delete("missing");
  });
});

describe("LocalDirBlobStore", () => {
  it("shares bytes between two stores on the same directory and keeps keys inside it", async () => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "waka-local-blob-")), "blobs");
    const writer = new LocalDirBlobStore(dir);
    const reader = new LocalDirBlobStore(dir);
    assert.equal(await reader.get("org/test/blobs/abc"), null);
    assert.equal(await reader.head("org/test/blobs/abc"), null);
    await writer.put("org/test/blobs/abc", new Uint8Array([0, 1, 255]));
    await writer.put("../../escape", Buffer.from("x"));
    assert.deepEqual([...(await reader.get("org/test/blobs/abc"))!], [0, 1, 255]);
    assert.deepEqual(await reader.head("org/test/blobs/abc"), { byteSize: 3 });
    assert.equal(readdirSync(dir).length, 2);
    assert.equal(readdirSync(path.dirname(dir)).length, 1, "nothing written outside the directory");
    await reader.delete("org/test/blobs/abc");
    await reader.delete("org/test/blobs/abc");
    assert.equal(await writer.get("org/test/blobs/abc"), null);
  });
});
