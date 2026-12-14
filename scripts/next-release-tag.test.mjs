import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./next-release-tag.mjs", import.meta.url));

test("allocates UTC tags numerically and reuses annotated or lightweight tags on the requested commit", t => {
  const cwd = mkdtempSync(join(tmpdir(), "waka-release-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.org", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
  // Fix the clock across child processes, including midnight in a non-UTC zone.
  const clock = "data:text/javascript," + encodeURIComponent(
    'const D = Date; globalThis.Date = class extends D { constructor() { super("2026-12-10T23:30:00-08:00"); } };',
  );
  const run = (...args) => execFileSync(process.execPath, ["--import", clock, cli, ...args], { cwd, encoding: "utf8" }).trim();
  git("init", "-q");
  git("commit", "--allow-empty", "-qm", "first");
  const first = git("rev-parse", "HEAD");
  git("commit", "--allow-empty", "-qm", "second");
  const prefix = "v2026.12.11-";
  for (const unrelated of ["v1.2.3", "v2026.12.10-50", prefix + "2-rc", prefix + "0"]) git("tag", unrelated, first);
  assert.equal(run(), "tag=" + prefix + "1\nalready_tagged=false");
  for (const n of [1, 2, 9, 10]) {
    git("tag", prefix + n, first);
    assert.equal(run(), "tag=" + prefix + (n + 1) + "\nalready_tagged=false");
  }
  git("tag", "-a", "v2026.12.09-3", "-m", "earlier release");
  assert.equal(run(), "tag=v2026.12.09-3\nalready_tagged=true");
  assert.match(run("--sha", first), /^tag=v2026\.12\..+\nalready_tagged=true$/);
});

test("help succeeds, malformed arguments exit 2 and a missing commit exits 1", () => {
  assert.match(execFileSync(process.execPath, [cli, "--help"], { encoding: "utf8" }), /UTC/);
  for (const args of [["HEAD"], ["--sha"], ["--sha", "--all"], ["--sha", "abc"], ["--help", "extra"], ["--date", "today"]]) {
    const result = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage:/);
  }
  const missing = spawnSync(process.execPath, [cli, "--sha", "0".repeat(40)], { encoding: "utf8" });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Could not resolve/);
});
