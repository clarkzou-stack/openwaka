// Scheduled-task run statuses come from one place (runOf and summarizeTurn in packages/db/src/turn-outcome.ts).
// The e2e stack does not run the agent, so the group, the task and its runs are written to the database directly,
// in the same shape startScheduledTurn writes: a trigger message, a segment, and an occurrence that points at the trigger.
import { test } from "../harness.mjs";

const HOUR_MS = 3_600_000;

/** One started run: trigger message, one finished segment with `parts`, and an executed occurrence. */
async function seedStartedRun(t, { team, chatId, reminderId, creator, at, parts, status = "done", error = null }) {
  const turnId = t.uid("turn-");
  const trigger = [{ type: "data-scheduled-trigger", data: { reminderId, title: "Order digest", instruction: "Send the order digest", scheduledAt: at.toISOString(), timeZone: "Asia/Shanghai" } }];
  await t.query(
    `insert into message (id, "organizationId", "chatId", role, parts, "turnId", "createdByUserId", "createdAt") values ($1, $2, $3, 'user', $4, $1, $5, $6)`,
    [turnId, team.id, chatId, JSON.stringify(trigger), creator.userId, at],
  );
  await t.query(
    `insert into message (id, "organizationId", "chatId", role, parts, status, error, "turnId", "createdAt", "finishedAt") values ($1, $2, $3, 'assistant', $4, $5, $6, $7, $8, $8)`,
    [t.uid("seg-"), team.id, chatId, JSON.stringify(parts), status, error, turnId, at],
  );
  await t.query(
    `insert into reminder_occurrence (id, "reminderId", "scheduledAt", status, "executedAt", "messageId") values ($1, $2, $3, 'executed', $3, $4)`,
    [t.uid("o-"), reminderId, at, turnId],
  );
}

test("web: run statuses on the task page come from the shared run states", async (t) => {
  const admin = await t.user("Ada");
  const team = await t.team(admin, "Ada Team");
  const chatId = t.uid("chat-");
  await t.query(`insert into chat (id, "organizationId", platform, "channelId", "chatType") values ($1, $2, 'whatsapp', $3, 'group')`, [chatId, team.id, t.uid("whatsapp:e2e:")]);
  const reminderId = t.uid("r-");
  await t.query(
    `insert into reminder (id, "organizationId", "createdByUserId", "chatId", visibility, title, instruction, "timeZone", kind, "localStart", status, "updatedAt")
     values ($1, $2, $3, $4, 'org', 'Order digest', 'Send the order digest', 'Asia/Shanghai', 'once', '2026-11-04 09:00', 'completed', now())`,
    [reminderId, team.id, admin.userId, chatId],
  );

  const now = Date.now();
  // Oldest: a reply reached the group.
  await seedStartedRun(t, {
    team, chatId, reminderId, creator: admin, at: new Date(now - 3 * HOUR_MS),
    parts: [{ type: "tool-post_message", toolCallId: t.uid("c-"), state: "output-available", input: { message: "Today: 12 orders" }, output: { messageId: "m" } }],
  });
  // Then: every send was refused, so nothing was delivered even though the segment is done.
  await seedStartedRun(t, {
    team, chatId, reminderId, creator: admin, at: new Date(now - 2 * HOUR_MS),
    parts: [{ type: "tool-post_message", toolCallId: t.uid("c-"), state: "output-error", input: { message: "x" }, errorText: "whatsapp_send_failed http=502" }],
  });
  // Newest: a status value this code never writes (the legacy `claimed`). It is unknown, not pending.
  await t.query(`insert into reminder_occurrence (id, "reminderId", "scheduledAt", status) values ($1, $2, $3, 'claimed')`, [t.uid("o-"), reminderId, new Date(now - HOUR_MS)]);

  const detail = await t.api(admin, `/api/orgs/${team.id}/reminders/${reminderId}`);
  t.assert.deepEqual(detail.reminder.runs.map((run) => run.status), ["unknown", "failed", "delivered"]);
  t.assert.equal(detail.reminder.runs[1].reason, "whatsapp_send_failed http=502");

  for (const [locale, copy] of [
    ["en", { runs: /Runs/, delivered: "Sent", failed: "Failed", unknown: "Result unknown", pending: "Pending" }],
    ["zh", { runs: /运行/, delivered: "已发出", failed: "失败", unknown: "结果未知", pending: "等待中" }],
  ]) {
    await t.query(`update "user" set locale = $1 where id = $2`, [locale, admin.userId]);
    const page = await t.page(admin, { locale });
    await page.goto(`/reminders/${reminderId}`);
    await page.getByRole("tab", { name: copy.runs }).click();
    await page.getByText(copy.unknown, { exact: true }).first().waitFor({ timeout: 60_000 });
    await page.getByText(copy.failed, { exact: true }).first().waitFor();
    await page.getByText(copy.delivered, { exact: true }).first().waitFor();
    t.assert.equal(await page.getByText(copy.pending, { exact: true }).count(), 0);
    await t.screenshot(page, `run-statuses-${locale}`, {
      caption: "运行记录的状态由 @waka/db/turn-outcome 一处算出：发出去的是「已发出」，发送全被拒的是「失败」并带原因；库里认不出的旧状态 claimed 显示「结果未知」，以前会落到「等待中」。",
    });
    t.assert.deepEqual(page.errors, []);
  }
}, { timeout: 120_000 });
