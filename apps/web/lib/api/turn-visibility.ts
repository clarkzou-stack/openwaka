import { eq } from "drizzle-orm";
import { AGENT_CHAT_PREFIX, tables } from "@waka/db";

import type { OrgActor } from "./org-context";

/**
 * For web visibility, inspect the turn's anchor (its first row, id = turnId). Members see turns they initiated
 * (anchor.createdByUserId) and group chat turns.
 * Other private turns and non-group turns without an initiator are hidden even from admins. The connector catalog
 * uses this filter to count visible turns.
 */
export function visibleAnchorWhere(actor: OrgActor) {
  return {
    organizationId: actor.organizationId,
    RAW: (message: typeof tables.message) => eq(message.turnId, message.id),
    // Maintenance and its potentially restricted group transcripts are internal.
    NOT: { occurrence: { reminder: { executionMode: "memory" } } },
    // A background sub-agent's own conversation is Waka's working notes. Its answer is shown where it was asked for:
    // the turn it starts in the conversation that started it.
    chat: { NOT: { threadRootId: { like: AGENT_CHAT_PREFIX + "%" } } },
    OR: [{ createdByUserId: actor.userId }, { chat: { chatType: "group" } }],
  };
}
