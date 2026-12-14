import assert from "node:assert/strict";
import { test } from "node:test";

import { batchPrompt, singlePrompt } from "./connector-approval-copy";

const email = { actionId: "gmail.users.messages.send", input: { to: "reader@example.test", body: "Meeting notes" } };
const raw = Buffer.from("To: reader@example.test\r\nSubject: Notes\r\n\r\nMeeting notes").toString("base64url");

for (const [field, input] of Object.entries({
  raw: { raw },
  headers: { ...email.input, headers: { Bcc: "copy@example.test" } },
  credentials: { ...email.input, request: [{ accessToken: "test-token" }] },
})) {
  test(`single and batch approvals refuse inputs containing ${field}`, () => {
    const item = { actionId: email.actionId, input };
    const reason = /explicit destination.*content.*raw encoded payloads.*headers.*credentials/i;
    assert.throws(() => singlePrompt({ ...item, account: "Sales" }), reason);
    assert.throws(() => batchPrompt({ service: "gmail", account: "Sales", scope: "team", items: [email, item] }), reason);
  });
}
