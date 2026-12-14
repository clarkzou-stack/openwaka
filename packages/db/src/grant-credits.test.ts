import { db, hasDatabaseError, requireRow } from "./client";
import * as tables from "./schema";

import { eq, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { after, it } from "node:test";

import { deductCredits, ensureStarterCredits, grantManualCredits, grantStripeCredits, readCreditBalance, readCreditPeriod } from "./credit-grants";
import { dropTestOrgs, makeTestOrg } from "@waka/db/testing";

const organizations: string[] = [];
after(async () => {
  await dropTestOrgs(organizations);
  await db.$client.end();
});

it("issues starter credits once through concurrent billing checks and skips ineligible teams", async () => {
  const org = await makeTestOrg();
  const ineligible = await makeTestOrg();
  organizations.push(org, ineligible);
  await db.update(tables.organization).set({ starterCreditsEligible: false }).where(eq(tables.organization.id, ineligible));
  await ensureStarterCredits(ineligible);
  assert.equal(await db.$count(tables.creditGrant, eq(tables.creditGrant.organizationId, ineligible)), 0);
  assert.equal((await readCreditPeriod(ineligible)).amountMicros, 0n);
  await Promise.all([ensureStarterCredits(org), ensureStarterCredits(org)]);
  assert.equal(await readCreditBalance(org), 25_000_000n);
  assert.equal((await readCreditPeriod(org)).amountMicros, 25_000_000n);
});

it("grants exact decimal USD from the CLI and rejects invalid amounts", async () => {
  const org = await makeTestOrg();
  organizations.push(org);
  const grant = (amount: string, ...args: string[]) =>
    spawnSync(process.execPath, ["--import", "tsx", "scripts/grant-credits.ts", "--", "--org", org, "--usd", amount, ...args], { encoding: "utf8" });
  for (const amount of ["0", "-5", "Infinity", "five", "0.0000001"]) {
    assert.equal(grant(amount).status, 1, amount);
  }
  assert.equal(await readCreditBalance(org), 0n);
  const result = grant("1.000001", "--expires", "2099-01-01");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "Balance: 1.000001 USD");
  const { source, expiresAt, amountMicros } = await db.query.creditGrant.findFirst({ where: { organizationId: org } }).then(requireRow);
  assert.equal(source, "manual");
  assert.equal(expiresAt?.toISOString(), "2099-01-01T00:00:00.000Z");
  assert.equal(amountMicros, 1_000_001n);
});

it("keeps automatic top-up settings complete and purchased grants tied to a non-expiring invoice", async () => {
  const organizationId = await makeTestOrg();
  organizations.push(organizationId);
  const fields = { autoTopUpAmountMicros: 10_000_000n, autoTopUpThresholdMicros: 0n, autoTopUpMonthlyLimitMicros: 9_999_999n };
  for (const data of [
    { autoTopUpAmountMicros: 10_000_000n },
    { ...fields, autoTopUpThresholdMicros: -1n },
    { ...fields, autoTopUpMonthlyLimitMicros: 0n },
    { ...fields, autoTopUpMonthlyLimitMicros: -1n },
    { ...fields, autoTopUpAmountMicros: 0n },
  ]) {
    await assert.rejects(db.update(tables.organization).set(data).where(eq(tables.organization.id, organizationId)).returning().then(([row]) => requireRow(row)), (error: unknown) => hasDatabaseError(error, "23514", "organization_auto_top_up_check"));
  }
  await db.update(tables.organization).set(fields).where(eq(tables.organization.id, organizationId)).returning().then(([row]) => requireRow(row));

  for (const source of ["top_up", "auto_top_up"]) {
    const data = { organizationId, source, amountMicros: 10_000_000n, remainingMicros: 10_000_000n };
    const stripeInvoiceId = `in_${source}_${organizationId}`;
    await assert.rejects(db.insert(tables.creditGrant).values(data).returning().then(([row]) => requireRow(row)), (error: unknown) => hasDatabaseError(error, "23514", "credit_grant_top_up_check"));
    await assert.rejects(db.insert(tables.creditGrant).values({ ...data, stripeInvoiceId, expiresAt: new Date() }).returning().then(([row]) => requireRow(row)), (error: unknown) => hasDatabaseError(error, "23514", "credit_grant_top_up_check"));
    await db.insert(tables.creditGrant).values({ ...data, stripeInvoiceId });
  }
});

it("classifies plan credits by UTC period boundaries in a non-UTC session", async () => {
  const organizationId = await makeTestOrg();
  organizations.push(organizationId);
  const periodStart = new Date("2099-01-01T00:00:00Z");
  const periodEnd = new Date("2099-02-01T00:00:00Z");
  const subscriptionId = "sub_" + organizationId;
  await db.insert(tables.subscription).values({
    id: subscriptionId, referenceId: organizationId, stripeSubscriptionId: subscriptionId,
    status: "active", plan: "basic", periodStart, periodEnd,
  });
  const expiresAt = new Date("2099-03-01T00:00:00Z");
  await grantStripeCredits(organizationId, "in_start_" + organizationId, 100n, { source: "subscription", createdAt: periodStart, expiresAt });
  await grantStripeCredits(organizationId, "in_end_" + organizationId, 200n, { source: "subscription", createdAt: periodEnd, expiresAt });
  const result = await db.transaction(async (db) => {
    await db.execute(sql`SET LOCAL TIME ZONE 'America/New_York'`);
    return readCreditPeriod(organizationId, db);
  });
  assert.equal(result.amountMicros, 100n);
  assert.equal(result.subscriptionGrantIds.size, 1);
});

it("serializes credit deductions and rolls back a failed caller transaction", async () => {
  const organizationId = await makeTestOrg();
  organizations.push(organizationId);
  await grantManualCredits(organizationId, 100n);
  await grantManualCredits(organizationId, 500n, new Date("2000-01-01T00:00:00Z"));

  await assert.rejects(db.transaction(async (tx) => {
    await deductCredits(tx, organizationId, 20n, 10);
    throw new Error("write failed");
  }), /write failed/);
  assert.equal(await readCreditBalance(organizationId), 100n);

  const deduct = () => db.transaction((tx) => deductCredits(tx, organizationId, 60n, 30));
  const results = await Promise.all([deduct(), deduct()]);
  assert.deepEqual(results.sort((a, b) => Number(b.before - a.before)), [
    { before: 100n, after: 40n, requested: 60n, costDeltaMicros: 30 },
    { before: 40n, after: 0n, requested: 60n, costDeltaMicros: 30 },
  ]);
  assert.equal(await readCreditBalance(organizationId), 0n);
});
