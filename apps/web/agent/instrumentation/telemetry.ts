import { defineInstrumentation, disableInstrumentation, type InstrumentationContext } from "eve/instrumentation";
import { startedState, telemetryRecord, type Start, type Settled } from "../lib/agent-telemetry";

function started(event: Start, ctx: InstrumentationContext) {
  try {
    ctx.state.set(startedState(event, Date.now()));
  } catch { /* A missing timing sample must not interrupt a turn. */ }
}

function settled(event: Settled, ctx: InstrumentationContext) {
  let start: ReturnType<typeof startedState> | undefined;
  try {
    start = ctx?.state?.get() as typeof start;
  } catch { /* The outcome is still available when state cannot be read. */ }
  try {
    console.info(JSON.stringify(telemetryRecord(event, start, Date.now())));
  } catch { /* Logging is best effort. */ }
}

export function agentTelemetry(value: string | undefined) {
  if (["0", "false"].includes(value?.trim().toLowerCase() ?? "")) return disableInstrumentation();
  return defineInstrumentation({
    tracePolicy: () => ({ emit: true, recordInputs: false, recordOutputs: false }),
    events: {
      "turn.started": started, "turn.settled": settled,
      "call.requested": started, "call.settled": settled,
      "model.call.started": started, "model.call.settled": settled,
    },
  });
}

export default agentTelemetry(process.env.WAKA_AGENT_TELEMETRY);
