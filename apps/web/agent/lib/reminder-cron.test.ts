import assert from "node:assert/strict";
import { test } from "node:test";

import { db, ensureChat, tables } from "@waka/db";
import { dropTestOrgs, makeTestOrg } from "@waka/db/testing";

import { countOverdueReminders, minIntervalMinutesForEnv, reminderCron } from "./reminder-cron";

function token(claims: Record<string, string>): string {
  return "e30." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".test";
}

test("uses a one-minute cron and 10-minute minimum locally and on known paid Vercel plans", () => {
  assert.equal(reminderCron({}), "* * * * *");
  assert.equal(minIntervalMinutesForEnv({}), 10);
  for (const plan of ["pro", "enterprise"]) {
    const env = { VERCEL: "1", VERCEL_OIDC_TOKEN: token({ plan }) };
    assert.equal(reminderCron(env), "* * * * *");
    assert.equal(minIntervalMinutesForEnv(env), 10);
  }
});

test("uses a Hobby-compatible cron and 30-minute minimum for Hobby and unavailable plan claims on Vercel", () => {
  for (const value of [token({ plan: "hobby" }), token({ plan: "unknown" }), token({}), "invalid.!.test", undefined]) {
    const env = { VERCEL: "1", VERCEL_OIDC_TOKEN: value };
    assert.equal(reminderCron(env), "*/15 * * * *");
    assert.equal(minIntervalMinutesForEnv(env), 30);
  }
});

test("reads Vercel runtime request-context x-vercel-oidc-token when process.env.VERCEL_OIDC_TOKEN is absent", () => {
  const key = Symbol.for("@vercel/request-context");
  const prev = (globalThis as Record<PropertyKey, unknown>)[key];
  const saved = { VERCEL: process.env.VERCEL, VERCEL_OIDC_TOKEN: process.env.VERCEL_OIDC_TOKEN };
  try {
    process.env.VERCEL = "1";
    process.env.VERCEL_OIDC_TOKEN = "";

    (globalThis as Record<PropertyKey, unknown>)[key] = {
      get: () => ({ headers: { "x-vercel-oidc-token": token({ plan: "pro" }) } }),
    };
    assert.equal(reminderCron(), "* * * * *");
    assert.equal(minIntervalMinutesForEnv(), 10);

    (globalThis as Record<PropertyKey, unknown>)[key] = {
      get: () => ({ headers: { "x-vercel-oidc-token": token({ plan: "hobby" }) } }),
    };
    assert.equal(reminderCron(), "*/15 * * * *");
    assert.equal(minIntervalMinutesForEnv(), 30);
  } finally {
    if (prev === undefined) delete (globalThis as Record<PropertyKey, unknown>)[key];
    else (globalThis as Record<PropertyKey, unknown>)[key] = prev;
    if (saved.VERCEL === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = saved.VERCEL;
    if (saved.VERCEL_OIDC_TOKEN === undefined) delete process.env.VERCEL_OIDC_TOKEN;
    else process.env.VERCEL_OIDC_TOKEN = saved.VERCEL_OIDC_TOKEN;
  }
});

test("overdue counts only active dispatchable slots strictly older than five minutes", async t => {
  const orgId = await makeTestOrg();
  t.after(async () => { await dropTestOrgs([orgId]); await db.$client.end(); });
  const now = new Date("1970-01-02T12:00:00Z");
  const before = await countOverdueReminders(now);
  const chat = await ensureChat({ organizationId: orgId, platform: "web", channelId: "reminder-metrics", threadRootId: orgId, chatType: "p2p" });
  const base = { organizationId: orgId, chatId: chat.id, kind: "once", localStart: now, title: "test", instruction: "test", timeZone: "UTC", visibility: "org" };
  const cutoff = new Date(now.getTime() - 300_000);
  const past = new Date(cutoff.getTime() - 1);
  await db.insert(tables.reminder).values([
    { ...base, nextRunAt: past }, { ...base, nextRunAt: cutoff }, { ...base, nextRunAt: now },
    { ...base, status: "paused", nextRunAt: past }, { ...base, executionMode: "memory", nextRunAt: past },
    { ...base, nextRunAt: null },
  ]);
  assert.equal(await countOverdueReminders(now), before + 1);
});
