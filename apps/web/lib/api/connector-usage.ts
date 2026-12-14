import { connectorCallsOf, db, readParts } from "@waka/db";

import type { OrgActor } from "./org-context";
import { visibleAnchorWhere } from "./turn-visibility";

const DAY_MS = 86_400_000;
const SHANGHAI_OFFSET_MS = 8 * 3_600_000;

/** Count each service once per visible turn for the connector catalog's Popular sort. */
export async function countServiceTurns(actor: OrgActor, now = new Date()): Promise<Map<string, number>> {
  const localDay = Math.floor((now.getTime() + SHANGHAI_OFFSET_MS) / DAY_MS);
  const since = new Date((localDay - 29) * DAY_MS - SHANGHAI_OFFSET_MS);
  const segments = await db.query.message.findMany({
    where: {
      organizationId: actor.organizationId,
      role: "assistant",
      createdAt: { gte: since },
      turn: { ...visibleAnchorWhere(actor), createdAt: { gte: since } },
    },
    orderBy: { seq: "desc" },
    limit: 2000,
    columns: { turnId: true, parts: true },
  });
  const seen = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (const segment of segments) {
    for (const { service } of connectorCallsOf(readParts(segment.parts))) {
      if (!service) continue;
      const turns = seen.get(service) ?? new Set<string>();
      if (turns.has(segment.turnId)) continue;
      turns.add(segment.turnId);
      seen.set(service, turns);
      counts.set(service, turns.size);
    }
  }
  return counts;
}
