import cuid from "cuid";
import * as tables from "./schema";
import { db as database, requireRow, type Database } from "./client";
import { eq, sql, type SQL } from "drizzle-orm";
type CreditGrant = typeof tables.creditGrant.$inferSelect;

import { MICROS_PER_USD, STARTER_USD } from "./credits";

const activeAt = (time: SQL) => sql`"remainingMicros" > 0 AND ("expiresAt" IS NULL OR "expiresAt" > ${time})`;
const ACTIVE = activeAt(sql`now()`);
// When a write rechecks a row after waiting for a lock, it must see a revocation made after its transaction began.
const ACTIVE_AT_WRITE = activeAt(sql`clock_timestamp()`);
const SPEND_ORDER = sql`
  "expiresAt" ASC NULLS LAST,
  CASE WHEN "expiresAt" IS NULL THEN CASE source WHEN 'manual' THEN 10 WHEN 'starter' THEN 20 ELSE 0 END END,
  "createdAt", id
`;

export async function ensureStarterCredits(organizationId: string): Promise<void> {
  const amount = STARTER_USD * MICROS_PER_USD;
  await database.execute(sql`
    INSERT INTO credit_grant (id, "organizationId", source, "amountMicros", "remainingMicros")
    SELECT ${cuid()}, id, 'starter', ${amount}, ${amount} FROM organization
    WHERE id = ${organizationId} AND "starterCreditsEligible"
    ON CONFLICT DO NOTHING
  `);
}

export async function grantManualCredits(organizationId: string, amountMicros: bigint, expiresAt: Date | null = null, id?: string) {
  return database
    .insert(tables.creditGrant)
    .values({ id, organizationId, source: "manual", amountMicros, remainingMicros: amountMicros, expiresAt })
    .returning()
    .then(([row]) => requireRow(row));
}

export async function revokePlatformCredits(id: string) {
  const [grant] = await database.execute<CreditGrant & { revokedMicros: bigint }>(sql`
    WITH active AS (
      SELECT id, "remainingMicros" FROM credit_grant
      WHERE id = ${id} AND source IN ('manual', 'top_up', 'auto_top_up') AND ${ACTIVE_AT_WRITE} FOR UPDATE
    )
    UPDATE credit_grant g SET "expiresAt" = clock_timestamp(),
      "remainingMicros" = CASE WHEN g.source IN ('top_up', 'auto_top_up') THEN 0 ELSE active."remainingMicros" END
    FROM active WHERE g.id = active.id
    RETURNING g.*, active."remainingMicros" AS "revokedMicros"
  `, "objects");
  return grant;
}

export type TopUpSource = "top_up" | "auto_top_up";

export async function grantStripeCredits(
  organizationId: string,
  stripeInvoiceId: string,
  amountMicros: bigint,
  grant: { source: "subscription"; expiresAt: Date; createdAt?: Date; unpaidGrace?: boolean } | { source: TopUpSource; createdAt?: Date },
  db: Database = database,
) {
  const { rowCount } = await db.insert(tables.creditGrant).values({ organizationId, stripeInvoiceId, amountMicros, remainingMicros: amountMicros, ...grant }).onConflictDoNothing();
  return rowCount === 1;
}

export async function readCreditBalance(organizationId: string, db: Database = database): Promise<bigint> {
  const [row] = await db.execute<{ balance: string }>(sql`
    SELECT COALESCE(SUM("remainingMicros"), 0)::text AS balance
    FROM credit_grant WHERE "organizationId" = ${organizationId} AND ${ACTIVE}
  `, "objects");
  return BigInt(row!.balance);
}

type ActiveGrant = {
  id: string;
  source: "starter" | "manual" | "subscription" | TopUpSource;
  amountMicros: bigint;
  remainingMicros: bigint;
  expiresAt: Date | null;
  createdAt: Date;
};

export function listActiveCreditGrants(organizationId: string, db: Database = database): Promise<ActiveGrant[]> {
  return db.execute<ActiveGrant>(sql`
    SELECT id, source, "amountMicros", "remainingMicros", "expiresAt", "createdAt"
    FROM credit_grant WHERE "organizationId" = ${organizationId} AND ${ACTIVE}
    ORDER BY ${SPEND_ORDER}
  `, "objects");
}

export async function readCreditPeriod(organizationId: string, db: Database = database) {
  const [subscription, starter] = await Promise.all([
    db.execute<{ id: string; amountMicros: bigint }>(sql`
      WITH current_period AS (
        SELECT "periodStart", "periodEnd" FROM subscription
        WHERE "referenceId" = ${organizationId} AND "stripeSubscriptionId" IS NOT NULL
          AND status NOT IN ('canceled', 'incomplete', 'incomplete_expired')
        ORDER BY "createdAt" DESC LIMIT 1
      ), active_plan_grants AS (
        SELECT id, "amountMicros", "createdAt", "expiresAt" FROM credit_grant
        WHERE "organizationId" = ${organizationId} AND source = 'subscription' AND "expiresAt" > now()
      )
      SELECT credit.id, credit."amountMicros" FROM active_plan_grants credit
      LEFT JOIN current_period period ON true
      WHERE CASE WHEN period."periodStart" IS NOT NULL AND period."periodEnd" IS NOT NULL
        THEN credit."createdAt" >= (period."periodStart" AT TIME ZONE 'UTC')
          AND credit."createdAt" < (period."periodEnd" AT TIME ZONE 'UTC')
        ELSE credit."expiresAt" = (SELECT "expiresAt" FROM active_plan_grants ORDER BY "createdAt" DESC, id DESC LIMIT 1)
      END
    `, "objects"),
    db.query.creditGrant.findFirst({ where: { organizationId, source: "starter" }, columns: { amountMicros: true } }).then((row) => row ?? null),
  ]);
  return {
    subscriptionGrantIds: new Set(subscription.map(({ id }) => id)),
    amountMicros: subscription.length
      ? subscription.reduce((sum, grant) => sum + grant.amountMicros, BigInt(0))
      : starter?.amountMicros ?? BigInt(0),
  };
}

export type CreditDeduction = { before: bigint; after: bigint; requested: bigint; costDeltaMicros: number };

/** Deduct a segment's new spend while its write is still in the same transaction. */
export async function deductCredits(tx: Database, organizationId: string, delta: bigint, costDeltaMicros: number): Promise<CreditDeduction> {
  const grants = await tx.execute<{ id: string; remainingMicros: bigint }>(sql`
    SELECT id, "remainingMicros" FROM credit_grant
    WHERE "organizationId" = ${organizationId} AND ${ACTIVE_AT_WRITE}
    ORDER BY ${SPEND_ORDER}
    FOR UPDATE
  `, "objects");
  const before = grants.reduce((sum, grant) => sum + grant.remainingMicros, BigInt(0));
  let left = delta;
  for (const grant of grants) {
    if (left === BigInt(0)) break;
    const taken = left < grant.remainingMicros ? left : grant.remainingMicros;
    await tx
      .update(tables.creditGrant)
      .set({ remainingMicros: sql`${tables.creditGrant.remainingMicros} - ${taken}` })
      .where(eq(tables.creditGrant.id, grant.id))
      .returning()
      .then(([row]) => requireRow(row));
    left -= taken;
  }
  return { before, after: before - (delta - left), requested: delta, costDeltaMicros };
}
