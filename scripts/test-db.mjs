#!/usr/bin/env node
// node scripts/test-db.mjs <command> [args...]
// Creates a disposable waka_test_<run> database on the local Postgres, migrates it, and runs the command with
// DATABASE_URL pointing at it (working directory unchanged). The database is dropped afterwards, whether the command
// succeeds, fails or is interrupted. The root .env is still loaded, but its DATABASE_URL only supplies the user,
// password and port; the development database is for pnpm dev:all only. See docs/testing.md#unit-and-integration-tests.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { constants } from "node:os";

import { createMigratedDatabase, dropDatabase, ensurePostgres, localDatabaseUrl } from "./local-db.mjs";
import { loadRootEnv } from "./root-env.mjs";

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("usage: node scripts/test-db.mjs <command> [args...]");
  process.exit(2);
}

loadRootEnv();
const database = `waka_test_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
let databaseUrl;
try {
  databaseUrl = localDatabaseUrl(process.env.DATABASE_URL, database);
} catch (error) {
  console.error(`[test-db] ${error.message}`);
  process.exit(2);
}

let child = null;
let stopping = null;
/** Whether the child has exited. Stop forwarding signals after its exit event. */
let childExited = false;
// A terminal Ctrl-C reaches the whole foreground process group. Delay forwarding SIGINT so the child normally receives it only once.
// If only this wrapper received SIGINT (e.g. kill -INT or an upstream process forwarding it), the child still needs the signal.
// Forward it after a short grace period if the child is alive. Forward other signals immediately and kill the child on a second signal.
const SIGINT_FORWARD_DELAY_MS = 1_000;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (!child) {
      stopping ??= signal;
      return;
    }
    if (stopping) child.kill("SIGKILL");
    else if (signal !== "SIGINT") child.kill(signal);
    else {
      const running = child;
      setTimeout(() => {
        if (!childExited) running.kill("SIGINT");
      }, SIGINT_FORWARD_DELAY_MS).unref();
    }
    stopping ??= signal;
  });
}

async function drop() {
  try {
    await dropDatabase(databaseUrl);
  } catch (error) {
    console.error(`[test-db] could not drop ${database}: ${error.message}`);
  }
}

try {
  await ensurePostgres(databaseUrl);
  await createMigratedDatabase(databaseUrl);
} catch (error) {
  console.error(`[test-db] ${error.message}`);
  await drop();
  process.exit(1);
}
if (stopping) {
  await drop();
  process.exit(130);
}

const code = await new Promise((resolveExit) => {
  child = spawn(args[0], args.slice(1), {
    env: { ...process.env, DATABASE_URL: databaseUrl, DATABASE_URL_UNPOOLED: databaseUrl },
    stdio: "inherit",
  });
  child.on("error", (error) => {
    console.error(`[test-db] ${args[0]}: ${error.message}`);
    resolveExit(1);
  });
  child.on("exit", (exitCode, signal) => {
    childExited = true;
    resolveExit(exitCode ?? (signal ? 128 + (constants.signals[signal] ?? 1) : 1));
  });
});
await drop();
process.exit(stopping && code === 0 ? 130 : code);
