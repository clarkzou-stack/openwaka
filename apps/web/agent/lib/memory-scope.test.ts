import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { db, ensureChat, sealChannelSecret, tables } from "@waka/db";
import { dropTestOrgs, dropTestUsers, makeTestMember, makeTestOrg } from "@waka/db/testing";

import { memoryGrant } from "./memory-scope";
import { memberAuth } from "./whatsapp-auth";

const team = "TMEMORY";
const orgId = randomUUID();
const userId = randomUUID();
const memberId = `m-${orgId}-${userId}`;
const email = `${userId}@example.test`;
const identity = { orgId, userId, memberId };

before(async () => {
  process.env.CHANNEL_SECRET_KEY = "memory-scope-test-encryption-key";
  process.env.WAKA_LOCAL_BLOB_DIR = "/tmp/memory-scope-test";
  await makeTestOrg(orgId);
  await db.insert(tables.user).values({ id: userId, name: "Member", email, emailVerified: true });
  await makeTestMember(orgId, userId);
  await db.insert(tables.slackConnection).values({ organizationId: orgId, slackTeamId: team,
    slackTeamName: "Test workspace", appId: "AMEMORY", botUserId: "UBOT", botTokenSealed: sealChannelSecret("xoxb-test") });
});

after(async () => {
  await dropTestOrgs([orgId]);
  await dropTestUsers([userId]);
  await db.$client.end();
});

for (const channel of ["CPUBLIC", "CPRIVATE", "GMPIM"]) {
  test(`Slack organization memory checks all listeners in ${channel} for interactive and scheduled runs`, async t => {
    const thread = channel + ":123.456";
    const chat = await ensureChat({ organizationId: orgId, platform: "slack", chatType: "group", channelId: thread, threadRootId: memberId });
    const turnId = randomUUID();
    const segmentId = randomUUID();
    const common = { organizationId: orgId, chatId: chat.id, turnId, parts: [] };
    await db.insert(tables.message).values([
      { ...common, id: turnId, role: "user", createdByUserId: userId },
      { ...common, id: segmentId, role: "assistant", status: "unknown" },
    ]);

    let listener: Record<string, unknown>;
    let failedOperation: string | undefined;
    t.mock.method(globalThis, "fetch", async (url: string | URL | Request) => {
      const operation = String(url).split("/").at(-1);
      if (operation === failedOperation) {
        if (operation === "users.list") throw new TypeError("network unavailable");
        return Response.json({ ok: false, error: "missing_scope" });
      }
      const sender = { id: "USENDER", team_id: team, is_restricted: false, profile: { email } };
      switch (operation) {
        case "users.info":
        case "users.lookupByEmail": return Response.json({ ok: true, user: sender });
        case "conversations.info": return Response.json({ ok: true, channel: { id: channel, is_shared: false,
          is_channel: channel !== "GMPIM", is_private: channel === "CPRIVATE", is_mpim: channel === "GMPIM" } });
        case "conversations.members": return Response.json({ ok: true, members: ["UBOT", "USENDER", "ULISTENER"] });
        case "users.list": return Response.json({ ok: true, members: [sender, { id: "ULISTENER", team_id: team, ...listener }] });
        default: throw new Error("Unexpected Slack operation: " + operation);
      }
    });

    for (const scheduled of [false, true]) {
      const principal = scheduled
        ? memberAuth("waka-slack", identity, { slackTeamId: team, threadId: thread, scheduledOccurrenceId: "occ",
          scheduledSegmentId: segmentId, slackUserId: "ULISTENER" }) // Scheduled turns have no verified inbound sender.
        : memberAuth("waka-slack", identity, { slackTeamId: team, slackThreadId: thread, slackUserId: "USENDER" });
      const auth = { current: principal };
      const signal = new AbortController().signal;
      listener = { is_restricted: false };
      failedOperation = undefined;
      assert.deepEqual(await memoryGrant("organization", auth, signal), { scope: [orgId], writable: !scheduled && channel === "CPUBLIC" });
      for (const guest of [{ is_restricted: true }, { is_restricted: false, is_ultra_restricted: true }, { is_restricted: false, is_external: true }]) {
        listener = guest;
        assert.equal(await memoryGrant("organization", auth, signal, true), undefined);
        const nextTurn = new AbortController().signal;
        assert.equal(await memoryGrant("organization", auth, nextTurn), undefined);
        assert.deepEqual(await memoryGrant("channel", auth, nextTurn), { scope: [orgId, "slack", team, channel], writable: !scheduled });
        assert.equal(await memoryGrant("personal", auth, nextTurn), undefined);
      }
      listener = { is_restricted: false };
      for (const operation of ["conversations.members", "users.list"]) {
        failedOperation = operation;
        assert.equal(await memoryGrant("organization", auth, new AbortController().signal), undefined, operation);
      }
      for (const fresh of [false, true]) {
        await assert.rejects(memoryGrant("organization", auth, AbortSignal.abort(), fresh), { name: "AbortError" });
      }
    }
  });
}
