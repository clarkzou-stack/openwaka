import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { disableInstrumentation, type InstrumentationContext } from "eve/instrumentation";

import { agentTelemetry } from "../instrumentation/telemetry";

function enabled(value?: string) {
  const provider = agentTelemetry(value);
  assert.ok("events" in provider && provider.events && provider.tracePolicy);
  return { events: provider.events, policy: provider.tracePolicy };
}

function context(): InstrumentationContext {
  let value: ReturnType<InstrumentationContext["state"]["get"]>;
  return { state: { get: () => value, set: (next) => { value = next; } } };
}

function capture(t: TestContext) {
  const lines: string[] = [];
  t.mock.method(console, "info", (line: string) => {
    lines.push(line);
  });
  return () => lines.map((line) => {
    assert.equal(typeof line, "string");
    assert.doesNotMatch(line, /private-canary|[\r\n]/);
    return JSON.parse(line);
  });
}

const ids = { sessionId: "session-1", turnId: "turn-1" };
const scope = { ...ids, rootSessionId: "root", runId: "run", attempt: 1 };
const secret = "private-canary\nsecond line";
const extra = {
  input: secret, output: secret, args: secret, prompt: secret, message: secret, label: secret,
  content: [{ type: "text" as const, text: secret }], error: new Error(secret),
  providerMetadata: { gateway: { generationId: secret } },
};
const request = {
  ...extra, type: "call.requested" as const, idempotencyKey: "call", scope, callId: "c",
  frameworkTool: false, toolName: "read_file", capability: { name: "read_file", kind: "tool" as const, label: secret },
};
const call = { ...extra, type: "call.settled" as const, outcome: "failed" as const, idempotencyKey: "call", scope };
const model = {
  ...extra, type: "model.call.settled" as const, outcome: "completed" as const, idempotencyKey: "model",
  scope, finishReason: "tool-calls", usage: {
    inputTokens: 10, outputTokens: 0, costUsd: 0.001, inputTokenDetails: { cacheReadTokens: 8, cacheWriteTokens: 0 }, prompt: secret,
  },
};
const turn = { ...extra, type: "turn.settled" as const, outcome: "cancelled" as const, idempotencyKey: "turn", ...ids };

test("telemetry defaults on and only explicit false or zero disables the Eve provider", () => {
  for (const value of [undefined, "", "true", "1", "off"]) enabled(value);
  for (const value of ["0", " 0 ", "false", " FaLsE "]) {
    assert.deepEqual(agentTelemetry(value), disableInstrumentation());
  }
});

test("the Eve trace policy excludes inputs and outputs for every environment and audience", () => {
  const { policy } = enabled();
  for (const environment of ["development", "preview", "production"] as const) {
    for (const audience of ["public", "private", "unknown"] as const) {
      assert.deepEqual(policy({ agentName: "waka", channel: { kind: "http" }, principalType: "user", environment, audience }),
        { emit: true, recordInputs: false, recordOutputs: false });
    }
  }
});

test("interleaved turn, call and model starts produce only metadata on settlement", (t) => {
  const { events } = enabled();
  const records = capture(t);
  const turnCtx = context(), callCtx = context(), modelCtx = context();
  let now = 100;
  t.mock.method(Date, "now", () => now);
  events["turn.started"]!({ ...ids, type: "turn.started", sequence: 1, rootSessionId: "root", idempotencyKey: "turn" }, turnCtx);
  now = 103;
  events["model.call.started"]!({ ...extra, input: { messages: [secret] }, model: { modelId: "id", provider: secret },
    type: "model.call.started", idempotencyKey: "model", scope }, modelCtx);
  now = 106;
  events["call.requested"]!(request, callCtx);
  assert.deepEqual(records(), []);
  assert.deepEqual(callCtx.state.get(), { tool: "read_file", kind: "tool", startedAt: 106 });
  now = 120;
  events["model.call.settled"]!(model, modelCtx);
  events["call.settled"]!({ ...call, errorCode: "INVALID_TOOL_INPUT" }, callCtx);
  events["turn.settled"]!(turn, turnCtx);
  assert.deepEqual(records(), [
    { event: "waka.agent.model", ...ids, outcome: "completed", durationMs: 17, finishReason: "tool-calls",
      inputTokens: 10, outputTokens: 0, cacheReadTokens: 8, cacheWriteTokens: 0, costUsd: 0.001 },
    { event: "waka.agent.tool", ...ids, outcome: "failed", durationMs: 14, tool: "read_file", kind: "tool", errorType: "INVALID_TOOL_INPUT" },
    { event: "waka.agent.turn", ...ids, outcome: "cancelled", durationMs: 20 },
  ]);
});

test("input-derived capability names, error codes, finish reasons and malformed usage cannot carry content", (t) => {
  const { events } = enabled();
  const records = capture(t);
  t.mock.method(Date, "now", () => 0);
  for (const kind of ["skill", "agent", "tool"] as const) {
    const ctx = context();
    events["call.requested"]!({ ...request, toolName: "private-canary", capability: { kind, name: "private-canary" } }, ctx);
    assert.deepEqual(ctx.state.get(), { startedAt: 0, tool: kind, kind });
    events["call.settled"]!({ ...call, errorCode: "private-canary" }, ctx);
  }
  events["model.call.settled"]!({ ...model, finishReason: "private-canary", usage: {
    inputTokens: secret as unknown as number, outputTokens: Infinity, costUsd: NaN,
    inputTokenDetails: { cacheReadTokens: secret as unknown as number, cacheWriteTokens: Infinity },
  } }, context());
  assert.deepEqual(records(), [
    ...["skill", "agent", "tool"].map((kind) => ({ event: "waka.agent.tool", ...ids, outcome: "failed", durationMs: 0, tool: kind, kind })),
    { event: "waka.agent.model", ...ids, outcome: "completed" },
  ]);
});

test("settlements still log without state, a start sample, usage or a turn ID", (t) => {
  const { events } = enabled();
  const records = capture(t);
  const noState = {} as InstrumentationContext;
  events["call.settled"]!({ ...call, scope: { ...scope, turnId: undefined } }, noState);
  events["turn.settled"]!(turn, context());
  events["model.call.settled"]!({ ...model, outcome: "failed", scope: { ...scope, turnId: undefined } }, noState);
  assert.deepEqual(records(), [
    { event: "waka.agent.tool", sessionId: ids.sessionId, outcome: "failed" },
    { event: "waka.agent.turn", ...ids, outcome: "cancelled" },
    { event: "waka.agent.model", sessionId: ids.sessionId, outcome: "failed" },
  ]);
});

test("a failing state store or console never interrupts the caller", (t) => {
  const { events } = enabled();
  const fail = () => { throw new Error(secret); };
  const broken = { state: { get: fail, set: fail } };
  const records = capture(t);
  events["call.requested"]!(request, broken);
  events["call.settled"]!(call, broken);
  assert.deepEqual(records(), [{ event: "waka.agent.tool", ...ids, outcome: "failed" }]);
  t.mock.method(console, "info", fail);
  assert.doesNotThrow(() => events["call.settled"]!(call, context()));
});
