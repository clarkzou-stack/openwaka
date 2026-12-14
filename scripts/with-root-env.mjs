#!/usr/bin/env node
// Load repo-root .env into this process, then run the remaining argv.
// Does not override variables already present in the environment.
import { spawn } from "node:child_process";
import { loadRootEnv, root } from "./root-env.mjs";

loadRootEnv();

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("usage: node scripts/with-root-env.mjs <command> [args...]");
  process.exit(2);
}

const child = spawn(args[0], args.slice(1), {
  cwd: root,
  env: process.env,
  stdio: "inherit",
  shell: false,
});
child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
