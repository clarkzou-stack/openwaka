import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { setEventSink, type EventSink } from "../../lib/event-log";
import { turnSettled, turnStarted } from "./turn-events";

let records: Parameters<EventSink["emit"]>[0][];
const saved = { ...process.env };
const caller = { authenticator: "waka-whatsapp", attributes: { orgId: "org_1", userId: "user_1", memberId: "member_1" } };
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  records = [];
  setEventSink({ emit: (record) => records.push(record), flush: async () => {} });
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT = "http://collector.test";
});

afterEach(() => {
  setEventSink(undefined);
  process.env = { ...saved };
});

test("a failed turn logs turn.failed with its error code and caller dimensions", async () => {
  turnStarted("turn_1", 1_000);
  turnSettled({ turnId: "turn_1", outcome: "failed", error: { code: "model_error", message: "provider said: secret prompt" } }, caller);
  await settle();
  assert.deepEqual(records, [{
    eventName: "turn.failed", body: "turn.failed", severityNumber: 17, severityText: "ERROR",
    attributes: { event: "turn.failed", org_id: "org_1", platform: "whatsapp", trigger: "message", reason: "model_error" },
  }]);
});

test("a completed turn logs its duration; a cancelled turn logs nothing", async () => {
  turnStarted("turn_2", 1_000);
  turnSettled({ turnId: "turn_2", outcome: "completed", reply: ["ok"] }, caller, 3_500);
  turnSettled({ turnId: "turn_3", outcome: "completed", reply: ["ok"] }, { authenticator: "waka-web", attributes: { orgId: "org_2", scheduledOccurrenceId: "occ" } });
  turnSettled({ turnId: "turn_4", outcome: "cancelled" }, caller);
  await settle();
  assert.deepEqual(records.map((record) => record.attributes), [
    { event: "turn.completed", org_id: "org_1", platform: "whatsapp", trigger: "message", duration_ms: 2_500 },
    { event: "turn.completed", org_id: "org_2", platform: "web", trigger: "scheduled" },
  ]);
});

test("a completed turn without reply text is tagged empty_reply, or no_reply when the model chose silence", async () => {
  turnSettled({ turnId: "turn_6", outcome: "completed", reply: ["Done."] }, caller);
  turnSettled({ turnId: "turn_7", outcome: "completed", reply: [" ", "\n"] }, caller);
  turnSettled({ turnId: "turn_8", outcome: "completed", reply: [] }, caller);
  turnSettled({ turnId: "turn_9", outcome: "completed", noReply: true }, caller);
  await settle();
  const dims = { event: "turn.completed", org_id: "org_1", platform: "whatsapp", trigger: "message" };
  assert.deepEqual(records.map((record) => record.attributes), [
    dims, { ...dims, reason: "empty_reply" }, { ...dims, reason: "empty_reply" }, { ...dims, reason: "no_reply" },
  ]);
});

test("turn events are a no-op when event logs are off", async () => {
  delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  turnSettled({ turnId: "turn_5", outcome: "failed", error: { code: "model_error", message: "x" } }, caller);
  await settle();
  assert.deepEqual(records, []);
});
