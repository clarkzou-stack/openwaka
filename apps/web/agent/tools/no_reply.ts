import { noReply } from "eve/tools/no_reply";
import { defineDynamic } from "eve/tools";

// Scheduled runs, and Slack replies that reached Waka without a mention, may end without posting.
export default defineDynamic((ctx) => {
  const attrs = ctx.session.auth.current?.attributes;
  return attrs?.scheduledOccurrenceId || attrs?.slackFollow === "true" ? noReply : null;
});
