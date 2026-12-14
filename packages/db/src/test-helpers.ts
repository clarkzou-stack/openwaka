import * as tables from "./schema";
import { inArray } from "drizzle-orm";
// Test-only helpers. Do not export from index.ts.
import { randomUUID } from "node:crypto";

import { ensureChat, type ChatPlatform, type ChatType } from "./chat";
import { db } from "./client";

/** Create a real organization for the business tables that reference it. */
export async function makeTestOrg(id = `org_${randomUUID()}`): Promise<string> {
  await db.insert(tables.organization).values({ id, name: "test", slug: `t-${id}` }).onConflictDoNothing();
  return id;
}

export async function makeTestSession(input: {
  organizationId?: string;
  platform?: ChatPlatform;
  channelId?: string;
  chatType?: ChatType;
} = {}) {
  const organizationId = await makeTestOrg(input.organizationId);
  return ensureChat({
    organizationId,
    platform: input.platform ?? "whatsapp",
    channelId: input.channelId ?? `whatsapp:test:${randomUUID()}`,
    chatType: input.chatType ?? "p2p",
  });
}

/** Deleting a team cascades to its chats, files and chat tasks. */
export async function dropTestOrgs(ids: Iterable<string>): Promise<void> {
  const list = [...new Set(ids)];
  if (list.length) await db.delete(tables.organization).where(inArray(tables.organization.id, list));
}

/** Create a real user for the business tables that reference it. */
export async function makeTestUser(id = `user_${randomUUID()}`): Promise<string> {
  await db.insert(tables.user).values({ id, name: "test", email: `${id}@test.waka.invalid` }).onConflictDoNothing();
  return id;
}

/** Add a user to the team. Rows such as a WhatsApp binding reference the member row. */
export async function makeTestMember(organizationId: string, userId: string): Promise<void> {
  await db.insert(tables.member).values({ id: `m-${organizationId}-${userId}`, organizationId, userId, role: "member" }).onConflictDoNothing();
}

export async function dropTestUsers(ids: Iterable<string>): Promise<void> {
  const list = [...new Set(ids)];
  if (list.length) await db.delete(tables.user).where(inArray(tables.user.id, list));
}

/** Lock a chat for tests. Claims, interruptions, checkpoints and finalization all require the lock. */
