import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";

import { MemoryBlobStore } from "@waka/db/testing";
import { describeWorkspaceFile, listWorkspaceFiles, readWorkspaceFile } from "./files.ts";
import { ObjectFileSystem } from "./fs/object-fs.ts";

describe("a member's own files", () => {
  it("lists and reads only the caller's personal space, by path", async () => {
    const blobs = new MemoryBlobStore();
    const organizationId = `org_${randomUUID()}`;
    const owner = { scope: { kind: "user", organizationId, userId: "user_owner" } as const, blobs };
    const peer = { scope: { kind: "user", organizationId, userId: "user_peer" } as const, blobs };
    const elsewhere = { scope: { ...owner.scope, organizationId: `org_${randomUUID()}` }, blobs };

    const mine = new ObjectFileSystem({ scope: { kind: "user", organizationId, userId: "user_owner" }, blobs });
    await mine.mkdir("/workspace/documents/reports", { recursive: true });
    await mine.writeFile("/workspace/documents/reports/q3 报告.csv", "a,b\n1,2\n");
    await mine.writeFile("/workspace/documents/notes.md", "# notes");
    // What their private chats left in the space is theirs too; the chats' scratch files are not listed.
    await mine.mkdir("/workspace/inbox/whatsapp/m1", { recursive: true });
    await mine.writeFile("/workspace/inbox/whatsapp/m1/0-报价.xlsx", "quote");
    await mine.mkdir("/workspace/tmp/output", { recursive: true });
    await mine.writeFile("/workspace/tmp/output/2026-11-15-1.txt", "saved tool output");
    await mine.mkdir("/workspace/.cache/x", { recursive: true });
    await mine.writeFile("/workspace/.cache/x/SKILL.md", "check");
    // The same path in the organization's space is not the member's file.
    await new ObjectFileSystem({ scope: { kind: "org", organizationId }, blobs }).writeFile("/shared.md", "team");

    const listed = await listWorkspaceFiles(owner);
    assert.deepEqual(listed.map((file) => file.path).sort(), ["workspace/documents/notes.md", "workspace/documents/reports/q3 报告.csv", "workspace/inbox/whatsapp/m1/0-报价.xlsx"]);
    const report = listed.find((file) => file.filename === "q3 报告.csv")!;
    assert.equal(report.byteSize, 8);
    assert.ok(report.updatedAt instanceof Date);
    assert.deepEqual(await listWorkspaceFiles(peer), []);
    assert.deepEqual(await listWorkspaceFiles(elsewhere), []);
    assert.equal((await listWorkspaceFiles({ ...owner, limit: 1 })).length, 1);

    const read = await readWorkspaceFile({ ...owner, path: "workspace/documents/reports/q3 报告.csv" });
    assert.equal(Buffer.from(read!.bytes).toString(), "a,b\n1,2\n");
    assert.deepEqual(
      { path: read!.file.path, filename: read!.file.filename, contentType: read!.file.contentType, byteSize: read!.file.byteSize },
      { path: "workspace/documents/reports/q3 报告.csv", filename: "q3 报告.csv", contentType: "text/plain", byteSize: 8 },
    );
    // A leading slash and a path that climbs are the same file or no file, never someone else's.
    assert.equal((await describeWorkspaceFile({ ...owner, path: "/workspace/documents/notes.md" }))!.filename, "notes.md");
    assert.equal((await describeWorkspaceFile({ ...owner, path: "workspace/documents/reports/../notes.md" }))!.path, "workspace/documents/notes.md");
    assert.equal(await describeWorkspaceFile({ ...owner, path: "../../team/shared.md" }), null);

    for (const path of ["workspace/documents/reports", "workspace/documents/missing.md", "shared.md", "session.md", "", "bad\0name", "x".repeat(200)]) {
      assert.equal(await describeWorkspaceFile({ ...owner, path }), null, path);
      assert.equal(await readWorkspaceFile({ ...owner, path }), null, path);
    }
    assert.equal(await readWorkspaceFile({ ...peer, path: "workspace/documents/notes.md" }), null);
    assert.equal(await readWorkspaceFile({ ...elsewhere, path: "workspace/documents/notes.md" }), null);
  });
});
