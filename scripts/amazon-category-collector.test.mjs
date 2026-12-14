import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const collector = fileURLToPath(new URL("../skills/amazon-category-report/scripts/collect_stage.py", import.meta.url));

for (const stage of ["primary_search", "keepa_identity"]) {
  test(`parallel supplemental results without keywords are not repurchased during ${stage}`, async (t) => {
    const run = await mkdtemp(join(tmpdir(), "waka-collector-"));
    t.after(() => rm(run, { recursive: true, force: true }));
    const cli = (cmd, ...args) => JSON.parse(execFileSync("python3", ["-B", collector, cmd, "--run-dir", run, ...args], { encoding: "utf8" }));
    const ingest = async (name, calls) => {
      const source = join(run, "response.json");
      await writeFile(source, JSON.stringify({ ok: true, calls }));
      return cli("ingest", "--stage", name, "--source", source);
    };

    cli("init", "--keyword", "travel vacuum bags");
    if (stage === "keepa_identity") {
      await ingest("primary_search", [{ ok: true, data: { products: [{ asin: "B000000001" }] } }]);
    }
    const first = cli("plan-next");
    assert.equal(first.next_stage, stage);
    assert.equal(first.parallel_supplemental_calls.length, 3);
    const empty = { ok: true, data: { products: [], total: 0 } };
    const batch = await ingest("supplemental_search", [empty, { ok: false }, empty]);
    const retry = cli("plan-next");
    assert.deepEqual(retry.parallel_supplemental_calls, [first.parallel_supplemental_calls[1]]);
    assert.deepEqual(batch.entry.queried_supplemental_ids, ["hanging", "integrated"]);

    const last = await ingest("supplemental_search", [empty]);
    assert.deepEqual(last.entry.queried_supplemental_ids, ["display"]);
    assert.equal(cli("plan-next").parallel_supplemental_calls, undefined);
  });
}
