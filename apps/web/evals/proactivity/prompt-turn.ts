import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateText, stepCountIs, type ToolSet } from "ai";
import type { EveEvalContext } from "eve/evals";
import { equals } from "eve/evals/expect";

// Like preemptive-action.real.test.ts, exercise the shipped prompt with only in-memory tools.
// Eve's regular eval sessions have no authenticated workspace member or connected accounts.
// Eve bundles evals into node_modules/.cache, so the file-relative path only holds when run from source.
const INSTRUCTIONS = [
  fileURLToPath(new URL("../../agent/instructions.md", import.meta.url)),
  resolve(process.cwd(), "agent/instructions.md"),
  resolve(process.cwd(), "apps/web/agent/instructions.md"),
];

export async function promptTurn(t: EveEvalContext, prompt: string, tools: ToolSet, context = "") {
  const path = INSTRUCTIONS.find(candidate => existsSync(candidate));
  if (!path) throw new Error(`agent/instructions.md not found; tried ${INSTRUCTIONS.join(", ")}`);
  const instructions = await readFile(path, "utf8");
  const result = await generateText({
    model: process.env.WAKA_MODEL?.trim() || "anthropic/claude-sonnet-5.5",
    system: [instructions, context].filter(Boolean).join("\n\n"),
    prompt, tools, stopWhen: stepCountIs(10), abortSignal: t.abortSignal,
  });
  const calls = result.steps.flatMap(step => step.toolCalls);
  t.log(JSON.stringify({ calls: calls.map(({ toolName, input }) => ({ toolName, input })), reply: result.text }));
  t.check(result.finishReason, equals("stop")).label("completed the first reply");
  return { reply: result.text, calls, messages: result.steps.map(step => step.text).filter(text => text.trim()) };
}
