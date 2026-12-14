import { call } from "eve/events";
import { defineHook } from "eve/hooks";
import { consumeConnectorTarget } from "../../lib/connector-approval-target";
import { memberScope } from "../lib/tool-support";

// A withdrawn approval receives no response callback. Discard its pinned account and list with the native call.
export default defineHook({
  events: {
    async "call.settled"({ data }, ctx) {
      if (data.outcome === "completed" || call(ctx.view, data.callId)?.name !== "connector_execute_batch") return;
      const member = memberScope(ctx.session.auth);
      if (member?.userId) {
        await consumeConnectorTarget("connector-batch-target", member.orgId, member.userId, JSON.stringify([ctx.session.id, data.callId]));
      }
    },
  },
});
