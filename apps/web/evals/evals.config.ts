import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineEvalConfig } from "eve/evals";
import { localMemberEvalsEnabled } from "../agent/lib/eval-environment";

export default defineEvalConfig({
  maxConcurrency: 4,
  timeoutMs: 60_000,
  async setup() {
    if (!localMemberEvalsEnabled(process.env)) return;
    // Eve bundles eval definitions into its cache. Load the harness in place so Drizzle finds its migrations.
    const url = pathToFileURL(resolve("../../scripts/e2e/member-evals.mjs"));
    const { startMemberEvals }: typeof import("../../../scripts/e2e/member-evals.mjs") = await import(url.href);
    return startMemberEvals();
  },
  teardown: async (fixtures) => fixtures?.close(),
  targetAuth: ({ kind }) => kind === "local" && localMemberEvalsEnabled(process.env)
    ? { bearer: () => process.env.WAKA_EVAL_TOKEN! } : undefined,
});
