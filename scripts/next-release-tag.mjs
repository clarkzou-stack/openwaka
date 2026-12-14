#!/usr/bin/env node
import { execFileSync } from "node:child_process";

const usage = "Usage: node scripts/next-release-tag.mjs [--sha <full-commit-sha>] | --help";
const args = process.argv.slice(2);

if (args.length === 1 && args[0] === "--help") {
  console.log(usage);
  console.log("Print tag and already_tagged as key=value lines. The default commit is HEAD and the date is UTC.");
} else if (args.length && !(args.length === 2 && args[0] === "--sha" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(args[1]))) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const git = (...argv) => execFileSync("git", argv, { encoding: "utf8" }).trim();
    const sha = git("rev-parse", "--verify", (args[1] ?? "HEAD") + "^{commit}");
    const existing = git("tag", "--points-at", sha).split("\n").find(tag => /^v\d{4}\.\d{2}\.\d{2}-[1-9]\d*$/.test(tag));
    const prefix = "v" + new Date().toISOString().slice(0, 10).replaceAll("-", ".") + "-";
    let tag = existing;
    if (!tag) {
      let maximum = 0n;
      for (const name of git("tag", "--list", prefix + "*").split("\n")) {
        const suffix = name.slice(prefix.length);
        if (/^[1-9]\d*$/.test(suffix) && BigInt(suffix) > maximum) maximum = BigInt(suffix);
      }
      tag = prefix + (maximum + 1n);
    }
    console.log("tag=" + tag);
    console.log("already_tagged=" + Boolean(existing));
  } catch (error) {
    console.error("Could not resolve the release commit or read its tags:", error.message);
    process.exitCode = 1;
  }
}
