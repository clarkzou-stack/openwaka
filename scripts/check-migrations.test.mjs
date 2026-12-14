import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./check-migrations.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });

function scan(t, sql) {
  const dir = mkdtempSync(join(tmpdir(), "waka-migrations-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "metadata"));
  for (const [name, content] of [["20261203094909_baseline", "DROP TABLE baseline;"], ["next", sql]]) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, "migration.sql"), content);
  }
  return run("--dir", dir);
}

test("destructive statements report original path, line, SQL, rollback risk and remediation", t => {
  const statements = [
    "DROP TABLE IF EXISTS old;",
    "Alter Table public.users DROP COLUMN email;",
    'ALTER TABLE "user" RENAME COLUMN "a" TO "b";',
    'ALTER VIEW public.v RENAME COLUMN "a" TO "b";',
    "ALTER INDEX idx RENAME TO idx_old;",
    'ALTER TABLE ONLY users ALTER COLUMN "count" TYPE bigint;',
    "ALTER TABLE users ALTER count SET DATA TYPE bigint USING count::bigint;",
    "TRUNCATE TABLE users;",
    "ALTER TABLE users ADD x int, DROP old;",
    "ALTER TABLE users RENAME old TO new_name;",
  ];
  const result = scan(t, statements.join("\n"));
  assert.equal(result.status, 1);
  statements.forEach((statement, i) => {
    assert.ok(result.stderr.includes("next/migration.sql:" + (i + 1) + ": " + statement), result.stderr);
  });
  assert.match(result.stderr, /previous deployment/);
  assert.match(result.stderr, /expand\/contract.*later release with -- allow-destructive: <reason>/);
  assert.match(result.stdout, /Checked 1 migrations/);
});

test("lexes comments, strings, quoted names and dollar bodies before checking SQL", t => {
  const sql = [
    "/* outer /* inner */ DROP TABLE t; */",
    "-- TRUNCATE t;",
    "SELECT 'it''s a string; DROP COLUMN x;', E'quote\\'; TRUNCATE t;';",
    "CREATE FUNCTION f() RETURNS void LANGUAGE plpgsql AS $body$",
    "BEGIN RAISE NOTICE 'RENAME TO'; END; $body$;",
    'ALTER TABLE "DROP TABLE" ADD COLUMN "odd"";name" text DEFAULT $$TRUNCATE;$$;',
    "ALTER TABLE t DROP CONSTRAINT old, ADD CONSTRAINT ok CHECK (x IN ('DROP COLUMN', 'RENAME TO'));",
    "CREATE TRIGGER tr AFTER TRUNCATE ON t EXECUTE FUNCTION f();",
    "GRANT TRUNCATE ON t TO owner;",
    "ALTER TABLE t ALTER COLUMN x SET DEFAULT 'TYPE';",
  ];
  const result = scan(t, sql.join("\n"));
  assert.equal(result.status, 0, result.stderr);
  const mixed = scan(t, sql.concat("aLtEr /* gap */ TABLE t", '  DROP COLUMN "x";').join("\n"));
  assert.equal(mixed.status, 1);
  assert.ok(mixed.stderr.includes('aLtEr /* gap */ TABLE t\n  DROP COLUMN "x";'));
});

test("a header reason covers the file, a later reason covers only the next adjacent statement", t => {
  assert.equal(scan(t, "-- Release clean-up\n-- allow-destructive: old readers retired\n\nDROP TABLE a;\nTRUNCATE b;").status, 0);
  const result = scan(t, "SELECT 1;\n-- allow-destructive: retired\nDROP TABLE ok; DROP TABLE blocked;");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /:3: DROP TABLE blocked;/);
  assert.doesNotMatch(result.stderr, /DROP TABLE ok/);
  for (const prefix of ["-- allow-destructive:   \n", "-- allow-destructive: reason\n\n", "-- allow-destructive: reason\n-- gap\n",
    "SELECT 2; -- allow-destructive: reason\n", "/* -- allow-destructive: reason */\n", "SELECT $$\n-- allow-destructive: reason\n$$;\n"]) {
    assert.equal(scan(t, "SELECT 1;\n" + prefix + "DROP TABLE blocked").status, 1, prefix);
  }
});

test("help and invalid arguments have distinct exit codes", () => {
  assert.match(run("--help").stdout, /allow-destructive/);
  for (const args of [["--dir"], ["--dir", ""], ["--dir", "--help"], ["--other"], ["--help", "extra"]]) {
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage:/);
  }
});
