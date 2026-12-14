import { defineDynamic, defineTool } from "eve/tools";
import { z } from "zod";

import { logEvent } from "../../lib/event-log";
import { turnDimensions } from "../lib/turn-events";

const PROBLEMS = ["missing_tool", "account_expired", "source_unavailable", "instruction_unclear", "other"] as const;

/** Scheduled runs are unattended: this gives a run one place to say its task or environment is broken. */
const reportProblem = defineTool({
  description: "Report that this scheduled task or its environment is broken, so the team can fix it: a missing tool, " +
    "an expired account, a source that cannot be reached, or an instruction that cannot be carried out. Nobody answers during " +
    "the run, so after reporting, finish the run with what you have and say in the message which checks could not be done.",
  inputSchema: z.object({
    problem: z.enum(PROBLEMS),
    what: z.string().trim().min(1).max(200).describe("What is broken, in a few words. Never include secrets or file contents."),
  }),
  async execute({ problem }, ctx) {
    // The event carries only the category; the description stays in the session history.
    logEvent("agent.report", { ...turnDimensions(ctx.session.auth.current), reason: problem }, "WARN");
    return { recorded: true, note: "Recorded. Nobody will answer during this run." };
  },
});

export default defineDynamic((ctx) => ctx.session.auth.current?.attributes.scheduledOccurrenceId ? reportProblem : null);
