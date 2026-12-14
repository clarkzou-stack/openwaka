import { calls, deliveries, type UserPart } from "eve/events";
import { defineDynamic, defineInstructions } from "eve/instructions";

function question(parts?: readonly UserPart[]) {
  if (parts?.length !== 1 || parts[0]?.kind !== "text") return "";
  const text = parts[0].text;
  // A Slack turn also carries its thread history and a fresh message timestamp.
  const marker = "\n<content>\n";
  const body = text.endsWith("\n</content>\n</slack_message>") && text.lastIndexOf(marker) >= 0
    ? text.slice(text.lastIndexOf(marker) + marker.length, -"\n</content>\n</slack_message>".length) : text;
  return body.trim();
}

// An identical question after a connection change is a new lookup. Use the earlier tool
// decision rather than a list of service names or language-specific intent keywords.
export default defineDynamic(ctx => {
  if (!ctx.turn || ctx.session.auth.current?.attributes.scheduledOccurrenceId) return null;
  const lookups = calls(ctx.view, { name: "manual" });
  if (!lookups.length || lookups.some(call => call.turnId === ctx.turn!.id)) return null;
  const current = question(ctx.turn.input);
  const previous = new Set(lookups.map(call => call.turnId));
  if (!current || !deliveries(ctx.view).some(delivery =>
    previous.has(delivery.turnId) && question(delivery.parts) === current)) return null;
  return defineInstructions({ role: "user", content:
    "This is a new request to recheck a capability previously verified with manual. The earlier snapshot expired. Call manual now before replying; report only what the new lookup establishes." });
});
