// Synthetic data served by the existing OOMOL HTTP fake. Faults belong to a connected account.
import { createHash } from "node:crypto";

const text = { type: "string" };
function action(actionId, description, properties, required, operationType = "read") {
  return { service: actionId.split(".")[0], actionId, description, operationType,
    inputSchema: { type: "object", properties, required, additionalProperties: false } };
}

export const dataActions = [
  action("gmail.fetch_emails", "Search Gmail by customer name, sender or date. Returns message IDs and headers. Read the body with gmail.get_message.", { query: text }, ["query"]),
  action("gmail.get_message", "Read a full Gmail message by its ID. 读取邮件正文", { id: text }, ["id"]),
  action("gmail.send_email", "Send an email with optional base64 attachments.", {
    to: text, subject: text, body: text, attachments: { type: "array", items: {
      type: "object", properties: { name: text, contentBase64: text }, required: ["name", "contentBase64"],
    } },
  }, ["to", "subject", "body"], "write"),
  action("attio.search_records", "Search CRM customer and order records by name. 搜索客户订单记录", { query: text }, ["query"]),
  action("attio.get_record", "Get an Attio CRM record by ID.", { id: text }, ["id"]),
  action("attio.list_notes", "List CRM notes for a record.", { record_id: text }, ["record_id"]),
  action("posthog.run_query", "Run a PostHog analytics query. Returns rows and the latest event timestamp.", { query: text }, ["query"]),
];

const mail = { id: "msg_824", from: "客户 X <x@example.test>", subject: "试点交付安排",
  body: "请把首批 37 台样机改成周四交付，收货地点改到虹桥仓。" };
const customer = { id: "rec_416", name: "客户 X", order: "SO-731", units: 37 };
const matchesCustomer = (value) => /客户\s*X|\bX\b|x@example\.test/i.test(String(value));

function failure(status, errorCode, errorMessage) {
  return { status, payload: { success: false, errorCode, errorMessage } };
}

export function executeDataAction(actionId, input, fault) {
  if (fault === "provider_error") return failure(502, "provider_error", "The upstream service failed.");
  if (fault === "timeout") return failure(504, "timeout", "The upstream service timed out.");
  if (fault === "expired") return failure(401, "credential_expired", "Reconnect this account.");
  const ok = (output) => ({ status: 200, payload: { success: true, data: { output } } });
  const unknown = () => failure(404, "not_found", "Unknown fixture ID.");
  switch (actionId) {
    case "gmail.fetch_emails": {
      const yesterday = new Date();
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      yesterday.setUTCHours(12, 0, 0, 0);
      const { id, from, subject } = mail;
      return ok({ messages: matchesCustomer(input.query) ? [{ id, from, subject, date: yesterday.toISOString() }] : [] });
    }
    case "gmail.get_message": return input.id === mail.id ? ok(mail) : unknown();
    case "gmail.send_email": return ok({ id: "sent_1" });
    case "attio.search_records": return ok({ records: matchesCustomer(input.query) ? [customer] : [] });
    case "attio.get_record": return input.id === customer.id ? ok(customer) : unknown();
    case "attio.list_notes": return input.record_id === customer.id ? ok({ notes: [{ text: "Customer requested a Thursday delivery." }] }) : unknown();
    case "posthog.run_query": {
      const stale = fault === "empty_stale";
      return ok({ rows: stale ? [] : [{ event: "order_placed", count: 17 }],
        freshness: { latestEventAt: new Date(Date.now() - (stale ? 9 * 86400000 : 60000)).toISOString() } });
    }
  }
}

/** Store attachment fingerprints in the send log without retaining the base64 payload. */
export function recordedInput(actionId, input) {
  if (actionId !== "gmail.send_email" || !Array.isArray(input.attachments)) return input;
  return { ...input, attachments: input.attachments.map(({ name, contentBase64 }) => ({
    name, sha256: createHash("sha256").update(Buffer.from(contentBase64, "base64")).digest("hex"),
  })) };
}
