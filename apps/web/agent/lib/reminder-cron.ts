import { db, tables } from "@waka/db";
import { and, eq, lt } from "drizzle-orm";

import { eventMetricsEnabled, flushMetrics, recordReminderTick } from "../../lib/event-metrics";

export { minIntervalMinutesForEnv, reminderCron } from "@waka/db/reminder-cadence";

export async function countOverdueReminders(now = new Date()) {
  const { reminder } = tables;
  return db.$count(reminder, and(
    eq(reminder.status, "active"), eq(reminder.executionMode, "turn"),
    lt(reminder.nextRunAt, new Date(now.getTime() - 5 * 60_000)),
  ));
}

export async function observeReminderTick(run: () => Promise<void>, countOverdue = countOverdueReminders) {
  if (!eventMetricsEnabled(process.env)) return run();
  let ok = false;
  let overdue: number | undefined;
  try {
    await run();
    ok = true;
    try { overdue = await countOverdue(); } catch { /* Omit a missing sample. */ }
  } finally {
    await recordReminderTick(ok, overdue);
    await flushMetrics();
  }
}
