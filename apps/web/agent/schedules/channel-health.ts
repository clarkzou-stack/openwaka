import { defineSchedule } from "eve/schedules";

import { checkChannelHealth } from "../lib/channel-health";
import { reminderCron } from "../lib/reminder-cron";

// Every minute where the platform allows it (same rule as the reminder schedule), so alerts fire within minutes.
export default defineSchedule({
  cron: reminderCron(process.env),
  timezone: "UTC",
  async run() {
    await checkChannelHealth();
  },
});
