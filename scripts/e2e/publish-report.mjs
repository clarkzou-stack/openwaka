#!/usr/bin/env node
// Publish report.standalone.html to a Vercel preview project. See docs/testing.md#reports.
// Set VERCEL_REPORT_ORG_ID and VERCEL_REPORT_PROJECT_ID for that project.
// Use VERCEL_REPORT_SCOPE to pass an explicit scope to the Vercel CLI.
// Usage: node scripts/e2e/publish-report.mjs .e2e/<run> [--pr <number>]
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Remove local shell proxies during publication because they cause Vercel CLI requests to fail with "fetch failed". */
const PROXY_VARS = ["http_proxy", "https_proxy", "all_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"];

export function parseArgs(argv) {
  const out = { dir: null, pr: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--pr") {
      const value = argv[++i];
      if (!/^\d+$/.test(value ?? "")) throw new Error("--pr needs a PR number");
      out.pr = Number(value);
    } else if (!arg.startsWith("--") && !out.dir) {
      out.dir = arg;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!out.dir) throw new Error("usage: node scripts/e2e/publish-report.mjs .e2e/<run> [--pr <number>]");
  return out;
}

/** vercel deploy prints the deployment URL to stdout. Take the last HTTPS URL. */
export function deploymentUrl(stdout) {
  const urls = String(stdout).match(/https:\/\/[^\s"']+\.vercel\.app\b/g);
  return urls ? urls[urls.length - 1] : null;
}

/** PR comment: demo URL, revision, test counts, and access requirements. */
export function commentBody({ url, summary }) {
  const lines = [`**Change demo**: ${url}`, ""];
  if (summary) {
    const git = summary.git ?? summary;
    const where = [git.branch, git.commit ? git.commit.slice(0, 7) : null].filter(Boolean).join(" · ");
    const total = summary.total ?? summary.results?.length;
    const failed = summary.results?.filter((r) => r.ok === false || r.status === "failed").length ?? 0;
    const specs = Array.isArray(summary.specs) && summary.specs.length ? `; specs: ${summary.specs.join(", ")}` : "";
    if (where) lines.push(`Run: ${where}${git.dirty ? " (uncommitted changes)" : ""}${specs}; ${total ?? "?"} tests, ${failed} failed.`);
  }
  lines.push("Screenshots and recordings are included. If Vercel asks you to sign in, use an account with access to the preview project.");
  return lines.join("\n");
}

function readSummary(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  } catch {
    return null;
  }
}

function run(cmd, args, options) {
  const res = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, ...options });
  if (res.error) throw new Error(`${cmd} failed to start: ${res.error.message}`);
  return res;
}

export function publish({ dir, pr }, environment = process.env) {
  const orgId = environment.VERCEL_REPORT_ORG_ID?.trim();
  const projectId = environment.VERCEL_REPORT_PROJECT_ID?.trim();
  const scope = environment.VERCEL_REPORT_SCOPE?.trim();
  if (!orgId || !projectId) throw new Error("Set VERCEL_REPORT_ORG_ID and VERCEL_REPORT_PROJECT_ID for the preview project.");
  const runDir = resolve(dir);
  const report = join(runDir, "report.standalone.html");
  if (!existsSync(report)) throw new Error(`${report} not found; run pnpm e2e <specs> --report first`);

  const site = mkdtempSync(join(tmpdir(), "waka-demo-"));
  try {
    copyFileSync(report, join(site, "index.html"));
    const env = { ...environment, VERCEL_ORG_ID: orgId, VERCEL_PROJECT_ID: projectId };
    for (const key of PROXY_VARS) delete env[key];
    const args = ["deploy", site, "--yes"];
    if (scope) args.push("--scope", scope);
    const deploy = run("vercel", args, { env });
    const url = deploymentUrl(deploy.stdout);
    if (deploy.status !== 0 || !url) {
      throw new Error(`vercel deploy failed (exit ${deploy.status}):\n${(deploy.stderr || deploy.stdout).trim().split("\n").slice(-8).join("\n")}`);
    }

    let commented = false;
    if (pr) {
      const body = commentBody({ url, summary: readSummary(runDir) });
      const comment = run("gh", ["pr", "comment", String(pr), "--body", body]);
      if (comment.status !== 0) throw new Error(`gh pr comment failed: ${(comment.stderr || comment.stdout).trim()}`);
      commented = true;
    }
    return { url, run: basename(runDir), pr: pr ?? null, commented };
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    console.log(JSON.stringify(publish(parseArgs(process.argv.slice(2))), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
