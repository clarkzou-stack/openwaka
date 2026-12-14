import { db, tables } from "@waka/db";
import { eq, inArray } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { invitationTeamOfMember, readInvitationPreview } from "./invitation-preview";

const orgId = randomUUID();
const inviterId = randomUUID();
const nameless = randomUUID();
const invitationIds: string[] = [];

async function invite(data: { status?: string; expiresAt?: Date; role?: string | null; inviter?: string } = {}): Promise<string> {
  const id = randomUUID();
  invitationIds.push(id);
  await db.insert(tables.invitation).values({
      id,
      organizationId: orgId,
      email: `invitee.${id}@example.com`,
      role: data.role === undefined ? "member" : data.role,
      status: data.status ?? "pending",
      expiresAt: data.expiresAt ?? new Date(Date.now() + 86_400_000),
      inviterId: data.inviter ?? inviterId,
    });
  return id;
}

before(async () => {
  await db.insert(tables.user).values({ id: inviterId, name: "Alice Chen", email: `alice.${inviterId}@example.com` });
  await db.insert(tables.user).values({ id: nameless, name: " ", email: `bob.${nameless}@example.com` });
  await db.insert(tables.organization).values({ id: orgId, name: "Acme", slug: `acme-${orgId.slice(0, 8)}` });
  await db.insert(tables.member).values({ id: randomUUID(), organizationId: orgId, userId: inviterId, role: "admin" });
  await db.insert(tables.member).values({ id: randomUUID(), organizationId: orgId, userId: nameless, role: "admin" });
});

after(async () => {
  await db.delete(tables.invitation).where(inArray(tables.invitation.id, invitationIds));
  await db.delete(tables.organization).where(eq(tables.organization.id, orgId));
  await db.delete(tables.user).where(inArray(tables.user.id, [inviterId, nameless]));
  await db.$client.end();
});

describe("invitation preview", () => {
  it("shows the team, inviter name and role of a pending invitation without the inviter's email", async () => {
    const id = await invite({ role: "admin" });
    const preview = await readInvitationPreview(id);
    assert.deepEqual(preview, {
      id,
      organizationName: "Acme",
      inviterId,
      inviterName: "Alice Chen",
      role: "admin",
      email: `invitee.${id}@example.com`,
    });
    assert.ok(!JSON.stringify(preview).includes(`alice.${inviterId}`));
  });

  it("falls back to the inviter's email local part when they have no name, and to member for odd roles", async () => {
    const id = await invite({ inviter: nameless, role: null });
    const preview = await readInvitationPreview(id);
    assert.equal(preview?.inviterName, `bob.${nameless}`);
    assert.equal(preview?.role, "member");
  });

  it("returns nothing for unknown, handled, or expired invitations", async () => {
    assert.equal(await readInvitationPreview(randomUUID()), null);
    assert.equal(await readInvitationPreview(""), null);
    for (const status of ["accepted", "rejected", "canceled"]) {
      assert.equal(await readInvitationPreview(await invite({ status })), null, status);
    }
    assert.equal(await readInvitationPreview(await invite({ expiresAt: new Date(Date.now() - 1000) })), null);
  });

  it("returns nothing when the inviter is demoted to member or removed from the team", async () => {
    const formerAdmin = randomUUID();
    const memberRowId = randomUUID();
    await db.insert(tables.user).values({ id: formerAdmin, name: "Former Admin", email: `former.${formerAdmin}@example.com` });
    await db.insert(tables.member).values({ id: memberRowId, organizationId: orgId, userId: formerAdmin, role: "admin" });
    try {
      const id = await invite({ inviter: formerAdmin, role: "admin" });
      assert.ok(await readInvitationPreview(id));
      await db.update(tables.member).set({ role: "member" }).where(eq(tables.member.id, memberRowId));
      assert.equal(await readInvitationPreview(id), null);
      await db.delete(tables.member).where(eq(tables.member.id, memberRowId));
      assert.equal(await readInvitationPreview(id), null);
    } finally {
      await db.delete(tables.member).where(eq(tables.member.id, memberRowId));
      await db.delete(tables.user).where(eq(tables.user.id, formerAdmin));
    }
  });

  it("tells a member of the invitation's team which team it is, and nobody else", async () => {
    const id = await invite({ status: "accepted" });
    const outsider = randomUUID();
    const memberRow = randomUUID();
    await db.insert(tables.user).values({ id: outsider, name: "Outsider", email: `outsider.${outsider}@example.com` });
    const joined = randomUUID();
    await db.insert(tables.user).values({ id: joined, name: "Joined", email: `joined.${joined}@example.com` });
    await db.insert(tables.member).values({ id: memberRow, organizationId: orgId, userId: joined, role: "member" });
    try {
      assert.equal(await invitationTeamOfMember(id, joined), orgId);
      assert.equal(await invitationTeamOfMember(id, outsider), null);
      assert.equal(await invitationTeamOfMember(randomUUID(), joined), null);
      assert.equal(await invitationTeamOfMember("", joined), null);
    } finally {
      await db.delete(tables.member).where(eq(tables.member.id, memberRow));
      await db.delete(tables.user).where(inArray(tables.user.id, [outsider, joined]));
    }
  });
});
