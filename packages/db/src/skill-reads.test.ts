import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ObjectFileSystem } from "./fs/object-fs";
import { type ObjectPutOptions, type ObjectPutResult, type ObjectStore } from "./object-store";
import { MemoryObjectStore } from "@waka/db/testing";
import { readSkillReads, recordSkillRead, skillReadsKey } from "./skill-reads";

/** The read counter of a team skill: one object per skill outside the team's space. */

const enc = (text: string) => new TextEncoder().encode(text);

describe("skill reads", () => {
  it("keeps the counter under {orgId}/meta/, outside the team's and the members' spaces", () => {
    const key = skillReadsKey("org1", "weekly-report");
    assert.equal(key, "org1/meta/skill-reads/weekly-report.json");
    assert.ok(!key.startsWith("org1/team/") && !key.startsWith("org1/member/"));
  });

  it("is out of reach of a team or member file system, whatever path it is given", async () => {
    const objects = new MemoryObjectStore();
    await recordSkillRead(objects, "org1", "weekly-report", new Date());
    for (const scope of [{ kind: "org", organizationId: "org1" }, { kind: "user", organizationId: "org1", userId: "u1" }] as const) {
      const fs = new ObjectFileSystem({ scope, objects });
      for (const path of ["/../meta/skill-reads/weekly-report.json", "/meta/skill-reads/weekly-report.json", "/../../org1/meta/skill-reads/weekly-report.json"]) {
        assert.equal(await fs.exists(path), false, `${scope.kind} ${path}`);
        await assert.rejects(() => fs.readFile(path), /ENOENT|ENOTDIR/);
      }
      assert.deepEqual(await fs.listFilesUnder(""), []);
    }
  });

  it("reads a missing object, a damaged one and a bad name as no reads", async () => {
    const objects = new MemoryObjectStore();
    assert.deepEqual(await readSkillReads(objects, "org1", "weekly-report"), { count: 0, lastReadAt: null });
    await objects.put(skillReadsKey("org1", "weekly-report"), enc("not json"));
    assert.deepEqual(await readSkillReads(objects, "org1", "weekly-report"), { count: 0, lastReadAt: null });
    assert.deepEqual(await readSkillReads(objects, "org1", "../team/x"), { count: 0, lastReadAt: null });
  });

  it("creates the object on the first read and counts each later one", async () => {
    const objects = new MemoryObjectStore();
    const first = new Date("2026-11-17T01:00:00.000Z");
    const second = new Date("2026-11-17T02:30:00.000Z");
    assert.deepEqual(await recordSkillRead(objects, "org1", "weekly-report", first), { count: 1, lastReadAt: first.toISOString() });
    assert.deepEqual(await readSkillReads(objects, "org1", "weekly-report"), { count: 1, lastReadAt: first.toISOString() });
    await recordSkillRead(objects, "org1", "weekly-report", second);
    assert.deepEqual(await readSkillReads(objects, "org1", "weekly-report"), { count: 2, lastReadAt: second.toISOString() });
    const stored = await objects.get(skillReadsKey("org1", "weekly-report"));
    assert.deepEqual(JSON.parse(Buffer.from(stored!.bytes).toString("utf8")), { count: 2, lastReadAt: second.toISOString() });
    assert.equal(stored!.meta.contentType, "application/json");
  });

  it("counts skills and organizations apart", async () => {
    const objects = new MemoryObjectStore();
    const now = new Date();
    await recordSkillRead(objects, "org1", "a-skill", now);
    await recordSkillRead(objects, "org1", "a-skill", now);
    await recordSkillRead(objects, "org1", "b-skill", now);
    await recordSkillRead(objects, "org2", "a-skill", now);
    assert.equal((await readSkillReads(objects, "org1", "a-skill")).count, 2);
    assert.equal((await readSkillReads(objects, "org1", "b-skill")).count, 1);
    assert.equal((await readSkillReads(objects, "org2", "a-skill")).count, 1);
  });

  it("loses none of the reads that arrive at once", async () => {
    const objects = new MemoryObjectStore();
    await Promise.all(Array.from({ length: 5 }, () => recordSkillRead(objects, "org1", "busy", new Date())));
    assert.equal((await readSkillReads(objects, "org1", "busy")).count, 5);
    await Promise.all(Array.from({ length: 5 }, () => recordSkillRead(objects, "org1", "busy", new Date())));
    assert.equal((await readSkillReads(objects, "org1", "busy")).count, 10);
  });

  it("retries a refused write and gives up with an error when every attempt is refused", async () => {
    const objects = new MemoryObjectStore();
    let refuse = 2;
    const flaky = {
      get: (key: string) => objects.get(key),
      put: async (key: string, bytes: Uint8Array, options?: ObjectPutOptions): Promise<ObjectPutResult> =>
        refuse-- > 0 ? { status: "precondition_failed" } : objects.put(key, bytes, options),
    } as unknown as ObjectStore;
    assert.equal((await recordSkillRead(flaky, "org1", "flaky", new Date())).count, 1);

    const stuck = { get: (key: string) => objects.get(key), put: async () => ({ status: "precondition_failed" }) } as unknown as ObjectStore;
    await assert.rejects(recordSkillRead(stuck, "org1", "stuck", new Date()), /skill_reads_contended/);
    assert.equal((await readSkillReads(objects, "org1", "stuck")).count, 0);
  });

  it("refuses a name that is no skill name", async () => {
    await assert.rejects(recordSkillRead(new MemoryObjectStore(), "org1", "../team/x", new Date()), /invalid_skill_name/);
  });
});
