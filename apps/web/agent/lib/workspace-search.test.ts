import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { ObjectFileSystem, type SandboxSpace } from "@waka/db";
import { clearObjectCache, MemoryObjectStore } from "@waka/db/testing";

import { searchInput, searchWorkspaceFiles } from "./workspace-search";

const member: SandboxSpace = { kind: "user", organizationId: "org1", userId: "alice", linkedUserId: "bob" };
const team: SandboxSpace = { kind: "org", organizationId: "org1" };
const root = "org1/member/alice/workspace/";

test("only the selected session workspace and its exact subdirectory are listed", async (t) => {
  const store = new MemoryObjectStore();
  for (const key of [root + "drafts/own.md", root + "drafts-other/no.md", "org1/member/bob/workspace/linked.md",
    "org1/team/workspace/shared.md", "org1/member/carol/workspace/other.md", "org2/team/workspace/other.md"]) {
    await store.put(key, Buffer.from("test"));
  }
  const list = t.mock.method(store, "list");
  const get = t.mock.method(store, "get");
  const own = await searchWorkspaceFiles(store, member, { directory: "drafts/" });
  assert.equal(own.matches.length, 1);
  assert.deepEqual(own.matches[0], { path: "/member/workspace/drafts/own.md", size: 4, modifiedAt: (await store.head(root + "drafts/own.md"))!.mtime.toISOString() });
  assert.deepEqual((await searchWorkspaceFiles(store, team, {})).matches.map(m => m.path), ["/team/workspace/shared.md"]);
  assert.deepEqual((await searchWorkspaceFiles(store, member, { scope: "linked-member" })).matches.map(m => m.path), ["/linked-member/workspace/linked.md"]);
  assert.deepEqual(list.mock.calls.map(call => call.arguments[0]), [root + "drafts/", "org1/team/workspace/", "org1/member/bob/workspace/"]);
  await assert.rejects(searchWorkspaceFiles(store, team, { scope: "member" }), /unavailable/);
  await assert.rejects(searchWorkspaceFiles(store, { ...member, linkedUserId: null }, { scope: "linked-member" }), /unavailable/);
  for (const directory of ["/team", "../bob", "drafts/../../team"]) {
    await assert.rejects(searchWorkspaceFiles(store, member, { directory }), /relative/);
  }
  assert.equal(list.mock.callCount(), 3);
  assert.equal(get.mock.callCount(), 0);
});

test("filters filenames before GET and returns a bounded excerpt around each matching line", async (t) => {
  clearObjectCache();
  const store = new MemoryObjectStore();
  const name = "notes/Report-1.MD";
  const line = "文".repeat(300) + "henry+7@example.test" + "後".repeat(300);
  await store.put(root + name, Buffer.from("first\r\n" + line + "\r\nlast"));
  await store.put(root + "notes/report-2.md", Buffer.from([0, 65]));
  await store.put(root + "notes/report-3.md", Buffer.from([0xff, 0xfc, 65]));
  for (const file of ["notes/report-22.md", "notes/report-4.json", "notes/a.zip"]) {
    await store.put(root + file, Buffer.from(line));
  }
  const get = t.mock.method(store, "get");
  const input = { directory: "notes", glob: "report-?.*", extensions: [".Md"], query: "HENRY\\+\\d+@", regex: true };
  const result = await searchWorkspaceFiles(store, member, input);
  assert.deepEqual(result.matches, [{ path: "/member/workspace/" + name, line: 2, excerpt: line.slice(260, 460) }]);
  assert.equal(result.truncated, false);
  assert.deepEqual(get.mock.calls.map(c => c.arguments[0]), [name, "notes/report-2.md", "notes/report-3.md"].map(n => root + n));
  assert.equal((await searchWorkspaceFiles(store, member, { ...input, caseSensitive: true })).matches.length, 0);
  assert.equal((await searchWorkspaceFiles(store, member, { ...input, query: "henry+7@", regex: false })).matches.length, 1);
  assert.equal((await searchWorkspaceFiles(store, member, { ...input, query: "A", regex: false })).matches.length, 2);
  assert.equal(get.mock.callCount(), 3);
  await assert.rejects(searchWorkspaceFiles(store, member, { query: "(", regex: true }));
});

test("caps files, matches and bytes before issuing more reads, including warm reads", async (t) => {
  clearObjectCache();
  const store = new MemoryObjectStore();
  for (let i = 0; i < 100; i++) await store.put(root + i + ".txt", Buffer.from("hit\nhit"));
  const get = t.mock.method(store, "get");
  for (const limits of [{ maxBytes: 7 }, { maxFiles: 1 }]) {
    const result = await searchWorkspaceFiles(store, member, { query: "hit", ...limits });
    assert.equal(result.matches.length, 2);
    assert.equal(result.scannedFiles, 1);
    assert.equal(result.scannedBytes, 7);
    assert.equal(result.truncated, true);
    assert.match(result.hint!, /Narrow/);
    assert.equal(get.mock.callCount(), 1);
  }
  const one = await searchWorkspaceFiles(store, member, { query: "hit", maxMatches: 1 });
  assert.equal(one.matches.length, 1);
  assert.equal(one.truncated, true);
  assert.equal(get.mock.callCount(), 32);
  const names = await searchWorkspaceFiles(store, member, { maxMatches: 2 });
  assert.equal(names.matches.length, 2);
  assert.equal(names.truncated, true);
  assert.equal(get.mock.callCount(), 32);
  for (const limits of [{ maxFiles: 1001 }, { maxBytes: -1 }, { maxMatches: 101 }]) {
    assert.equal(searchInput.safeParse(limits).success, false);
  }
});

test("reuses the filesystem cache and relists on every search after overwrite or deletion", async (t) => {
  clearObjectCache();
  const store = new MemoryObjectStore();
  const fs = new ObjectFileSystem({ scope: member, objects: store });
  await fs.mkdir("/workspace");
  await fs.writeFile("/workspace/email.md", "old address");
  const get = t.mock.method(store, "get");
  const search = (query: string) => searchWorkspaceFiles(store, member, { query });
  assert.equal((await search("old")).matches.length, 1);
  assert.equal(get.mock.callCount(), 0);
  await store.put(root + "email.md", Buffer.from("new address"));
  assert.equal((await search("old")).matches.length, 0);
  assert.equal((await search("new")).matches.length, 1);
  assert.equal(get.mock.callCount(), 1);
  await store.delete(root + "email.md");
  assert.equal((await search("new")).matches.length, 0);
  assert.equal(get.mock.callCount(), 1);
});

test("a deletion or a larger rewrite between LIST and GET skips that version", async (t) => {
  clearObjectCache();
  const store = new MemoryObjectStore();
  await store.put(root + "a.md", Buffer.from("old"));
  await store.put(root + "b.md", Buffer.from("old"));
  const read = store.get.bind(store);
  t.mock.method(store, "get", async (key: string, signal?: AbortSignal, etag?: string) => {
    if (key.endsWith("a.md")) await store.delete(key);
    else await store.put(key, Buffer.alloc(400_000, 65));
    return read(key, signal, etag);
  });
  const result = await searchWorkspaceFiles(store, member, { query: "old", maxBytes: 6 });
  assert.equal(result.scannedBytes, 0);
  assert.deepEqual(result.matches, []);
});

test("500 text files at 100 ms per GET find the last contact in under ten seconds", async t => {
  clearObjectCache();
  const store = new MemoryObjectStore();
  const address = "henry@example.test";
  for (let i = 0; i < 500; i++) {
    await store.put(root + String(i).padStart(3, "0") + ".md", Buffer.from(i === 499 ? "Contact\n" + address : "No contact"));
  }
  await store.put(root + "attachment.pdf", Buffer.from(address));
  await store.put(root + "big.txt", Buffer.alloc(256 * 1024 + 1));
  const read = store.get.bind(store);
  let active = 0;
  let peak = 0;
  const get = t.mock.method(store, "get", async (key: string, signal?: AbortSignal, etag?: string) => {
    peak = Math.max(peak, ++active);
    await delay(100);
    active--;
    return read(key, signal, etag);
  });
  if (process.env.WAKA_SEARCH_BENCHMARK === "1") {
    const start = performance.now();
    const found = [];
    for await (const file of store.list(root)) {
      if (!file.key.endsWith(".md")) continue;
      const body = (await store.get(file.key, undefined, file.etag))!.bytes;
      if (Buffer.from(body).toString("utf8").includes(address)) found.push(file.key);
    }
    assert.deepEqual(found, [root + "499.md"]);
    t.diagnostic(`serial: ${Math.round(performance.now() - start)} ms, ${get.mock.callCount()} GETs`);
    get.mock.resetCalls();
  }
  const start = performance.now();
  const result = await searchWorkspaceFiles(store, member, { query: address });
  const elapsed = performance.now() - start;
  assert.deepEqual(result.matches, [{ path: "/member/workspace/499.md", line: 2, excerpt: address }]);
  assert.equal(result.truncated, false);
  assert.equal(result.scannedFiles, 500);
  assert.equal(get.mock.callCount(), 500);
  assert.equal(peak, 32);
  assert.ok(elapsed < 10_000, `search took ${elapsed} ms`);
  t.diagnostic(`cold: ${Math.round(elapsed)} ms, 500 GETs, peak ${peak}`);
  const warmStart = performance.now();
  assert.deepEqual(await searchWorkspaceFiles(store, member, { query: address }), result);
  assert.equal(get.mock.callCount(), 500);
  t.diagnostic(`warm: ${Math.round(performance.now() - warmStart)} ms, 0 GETs`);
});
