import { db, requireRow, tables } from "@waka/db";
import { eq, inArray } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, it, type TestContext } from "node:test";
import Stripe from "stripe";

import { applyPaidPixUpgrade, startPixUpgrade } from "./pix-upgrades";
import { addCalendarMonth, endSubscription, handleSubscriptionInvoice } from "./stripe-invoices";

const periodStart = 1_800_000_000;
const periodEnd = periodStart + 30 * 86_400;
const organizations: string[] = [];
after(async () => {
  await db.delete(tables.organization).where(inArray(tables.organization.id, organizations));
  await db.$client.end();
});

async function fixtures(t: TestContext) {
  const org = randomUUID();
  const customer = "cus_" + org;
  const id = "sub_" + org;
  organizations.push(org);
  await db.insert(tables.organization).values({ id: org, slug: org, name: "Pix team", stripeCustomerId: customer });
  await db.insert(tables.subscription).values({ id, referenceId: org, stripeSubscriptionId: id, plan: "basic", status: "active" });
  const stripe = new Stripe("sk_test_fixture", { host: "127.0.0.1", port: 1, protocol: "http" });
  const basic = { id: "price_basic", type: "recurring", currency: "brl", unit_amount: 1000, metadata: { waka_value_usd: "5" } };
  const plus = { ...basic, id: "price_plus", unit_amount: 2000, metadata: { waka_value_usd: "10" } };
  const item = { id: "si_basic", price: basic, current_period_start: periodStart, current_period_end: periodEnd };
  const subscription = { id, customer, currency: "brl", status: "active", items: { data: [item] } } as unknown as Stripe.Subscription;
  const invoice = {
    id: "in_" + org, status: "open", currency: "brl", customer, hosted_invoice_url: "https://invoice.example.test/upgrade",
    metadata: {
      waka_kind: "pix_upgrade", organizationId: org, subscriptionId: id, previousPrice: basic.id, targetPrice: plus.id,
      periodStart: String(periodStart), periodEnd: String(periodEnd), amountMicros: "2500000",
    },
  } as unknown as Stripe.Invoice;
  const open: Stripe.Invoice[] = [];
  t.mock.method(stripe.invoices, "list", async function* (params: Stripe.InvoiceListParams) {
    yield* open.filter((invoice) => invoice.status === params.status
      && (!params.subscription || invoice.parent?.subscription_details?.subscription === params.subscription));
  });
  t.mock.method(stripe.invoices, "voidInvoice", async (invoiceId: string) => {
    const match = open.find(({ id }) => id === invoiceId)!;
    match.status = "void";
    return match;
  });
  t.mock.method(stripe.subscriptions, "list", async function* () { yield subscription; });
  t.mock.method(stripe.subscriptions, "retrieve", async () => subscription);
  const update = t.mock.method(stripe.subscriptions, "update", async (_id: string, params: Stripe.SubscriptionUpdateParams) => {
    assert.equal(params.items?.[0]?.price, plus.id);
    assert.equal(params.proration_behavior, "none");
    item.price = plus;
    Object.assign(subscription, { metadata: params.metadata });
    return subscription;
  });
  const line = (price: typeof basic, amount: number, proration = true) => ({
    amount, period: { start: periodStart, end: periodEnd },
    pricing: { price_details: { price } },
    parent: { subscription_item_details: { proration, subscription: id } },
  });
  const preview = { currency: "brl", lines: { has_more: false, data: [line(basic, -500), line(plus, 1000)] } };
  t.mock.method(stripe.invoices, "createPreview", async () => preview);
  const create = t.mock.method(stripe.invoices, "create", async (params: Stripe.InvoiceCreateParams) => ({
    ...invoice, id: "in_new_" + org, status: "draft", metadata: params.metadata,
  }));
  t.mock.method(stripe.invoiceItems, "create", async () => ({}));
  t.mock.method(stripe.invoices, "finalizeInvoice", async (invoiceId: string) => ({ ...invoice, id: invoiceId, status: "open" }));
  const renewal = {
    id: "in_renew_" + org, status: "open", currency: "brl", customer, created: periodStart, billing_reason: "subscription_cycle",
    parent: { subscription_details: { subscription: id } },
    lines: { has_more: false, data: [line(basic, 1000, false)] },
  } as unknown as Stripe.Invoice;
  t.mock.method(stripe.invoices, "retrieve", async () => renewal);
  return { stripe, org, subscription, item, invoice, open, preview, create, update, renewal, plus };
}

it("reuses an exact upgrade for the live subscription period", async (t) => {
  const { stripe, org, subscription, invoice, open, plus, create } = await fixtures(t);
  open.push(invoice);
  assert.deepEqual(await startPixUpgrade(stripe, org, subscription, plus.id), {
    status: "requires_action", url: invoice.hosted_invoice_url, redirect: true,
  });
  assert.equal(create.mock.callCount(), 0);
  assert.equal(invoice.status, "open");
});

for (const change of [{ targetPrice: "price_other" }, { periodStart: String(periodStart - 30 * 86_400) }]) {
  it("voids an upgrade that differs in " + Object.keys(change)[0] + " and creates a replacement", async (t) => {
    const { stripe, org, subscription, invoice, open, plus, create } = await fixtures(t);
    Object.assign(invoice.metadata!, change);
    open.push(invoice);
    assert.equal((await startPixUpgrade(stripe, org, subscription, plus.id)).status, "requires_action");
    assert.equal(invoice.status, "void");
    const metadata = create.mock.calls[0]?.arguments[0]?.metadata;
    assert.ok(metadata);
    assert.equal(metadata.amountMicros, "2500000");
  });
}

it("refuses to bill an upgrade if its credit value is missing", async (t) => {
  const { stripe, org, subscription, preview, plus, create } = await fixtures(t);
  preview.lines.data[1]!.pricing.price_details.price = { ...plus, metadata: { waka_value_usd: "" } };
  await assert.rejects(startPixUpgrade(stripe, org, subscription, plus.id), /has no credit value/);
  assert.equal(create.mock.callCount(), 0);
});

it("blocks a replacement upgrade when the current invoice cannot be voided", async (t) => {
  const { stripe, org, subscription, invoice, open, plus, create } = await fixtures(t);
  open.push({ ...invoice, id: invoice.id + "_matching" }, invoice);
  invoice.metadata = { ...invoice.metadata, targetPrice: "price_other" };
  const voidInvoice = t.mock.method(stripe.invoices, "voidInvoice", async () => { throw new Error("Payment in progress"); });
  assert.deepEqual(await startPixUpgrade(stripe, org, subscription, plus.id), { status: "upgrade_pending" });
  assert.equal(voidInvoice.mock.callCount(), 1);
  assert.equal(create.mock.callCount(), 0);
});

for (const reason of ["stale", "ended", "replaced"] as const) {
  it("leaves the plan and grants alone when a paid Pix upgrade is " + reason, async (t) => {
    const { stripe, org, subscription, item, invoice, update } = await fixtures(t);
    if (reason === "stale") item.current_period_start += 1;
    if (reason === "ended") subscription.status = "canceled";
    if (reason === "replaced") {
      await db
        .update(tables.subscription)
        .set({ status: "canceled" })
        .where(eq(tables.subscription.id, subscription.id))
        .returning()
        .then(([row]) => requireRow(row));
      await db.insert(tables.subscription).values({
        id: subscription.id + "_new", stripeSubscriptionId: subscription.id + "_new", referenceId: org, plan: "basic", status: "active",
      });
    }
    invoice.status = "paid";
    const error = t.mock.method(console, "error", () => {});
    await applyPaidPixUpgrade(stripe, invoice);
    assert.equal(error.mock.callCount(), 1);
    assert.match(error.mock.calls[0]!.arguments[0], /Manual refund required/);
    assert.equal(error.mock.calls[0]!.arguments[1], invoice.id);
    assert.equal(update.mock.callCount(), 0);
    assert.equal(await db.$count(tables.creditGrant, eq(tables.creditGrant.stripeInvoiceId, invoice.id)), 0);
  });
}

it("releases Better Auth's scheduled downgrade before a paid upgrade", async (t) => {
  const { stripe, subscription, invoice, update } = await fixtures(t);
  const scheduleId = "sub_sched_downgrade";
  subscription.schedule = scheduleId;
  await db
    .update(tables.subscription)
    .set({ stripeScheduleId: scheduleId })
    .where(eq(tables.subscription.id, subscription.id))
    .returning()
    .then(([row]) => requireRow(row));
  t.mock.method(stripe.subscriptionSchedules, "retrieve", async (id: string) => {
    assert.equal(id, scheduleId);
    return { id, status: "active", metadata: { source: "@better-auth/stripe" } };
  });
  const release = t.mock.method(stripe.subscriptionSchedules, "release", async (id: string) => {
    assert.equal(id, scheduleId);
    assert.equal(update.mock.callCount(), 0);
    return {};
  });
  invoice.status = "paid";
  await applyPaidPixUpgrade(stripe, invoice);
  assert.equal(release.mock.callCount(), 1);
  assert.equal(update.mock.callCount(), 1);
  assert.equal((await db.query.subscription.findFirst({ where: { id: subscription.id } }).then(requireRow)).stripeScheduleId, null);
  const grant = await db.query.creditGrant.findFirst({ where: { stripeInvoiceId: invoice.id } }).then(requireRow);
  assert.equal(grant.amountMicros, BigInt(2_500_000));
  assert.deepEqual(grant.expiresAt, addCalendarMonth(periodEnd));
});

for (const status of ["active", "past_due", "trialing"] as const) {
  it("finalizes a renewal while " + status + " and grants at the appropriate event", async (t) => {
    const { stripe, subscription, invoice, open, renewal } = await fixtures(t);
    subscription.status = status;
    invoice.metadata!.periodEnd = String(periodStart);
    open.push(invoice);
    await handleSubscriptionInvoice(stripe, renewal, "invoice.finalized", periodStart);
    assert.equal(invoice.status, "void");
    assert.equal(await db.$count(tables.creditGrant, eq(tables.creditGrant.stripeInvoiceId, renewal.id)), status === "active" ? 1 : 0);
    await handleSubscriptionInvoice(stripe, { ...renewal, status: "paid" }, "invoice.paid", periodStart);
    assert.equal(await db.$count(tables.creditGrant, eq(tables.creditGrant.stripeInvoiceId, renewal.id)), 1);
  });
}

it("commits renewal credits before trying to void a stale Pix upgrade", async (t) => {
  const { stripe, invoice, open, renewal } = await fixtures(t);
  invoice.metadata!.periodEnd = String(periodStart);
  const anotherStale = { ...invoice, id: invoice.id + "_stale" };
  open.push(invoice, anotherStale);
  let grantCountAtVoid = 0;
  const voidInvoice = t.mock.method(stripe.invoices, "voidInvoice", async (id: string) => {
    if (id === anotherStale.id) {
      anotherStale.status = "void";
      return anotherStale;
    }
    grantCountAtVoid = await db.$count(tables.creditGrant, eq(tables.creditGrant.stripeInvoiceId, renewal.id));
    throw new Error("Payment in progress");
  });
  await handleSubscriptionInvoice(stripe, renewal, "invoice.finalized", periodStart);
  assert.equal(voidInvoice.mock.callCount(), 2);
  assert.equal(grantCountAtVoid, 1);
  assert.equal(invoice.status, "open");
  assert.equal(anotherStale.status, "void");
});

it("keeps the original seven-day grace when payment failure arrives before finalization", async (t) => {
  const { stripe, renewal } = await fixtures(t);
  await handleSubscriptionInvoice(stripe, renewal, "invoice.payment_failed", periodStart);
  await handleSubscriptionInvoice(stripe, renewal, "invoice.finalized", periodStart + 1);
  await handleSubscriptionInvoice(stripe, renewal, "invoice.payment_failed", periodStart + 86_400);
  const where = { stripeInvoiceId: renewal.id };
  const first = await db.query.creditGrant.findFirst({ where }).then(requireRow);
  assert.equal(first.expiresAt?.getTime(), (periodStart + 7 * 86_400) * 1_000);
  renewal.status = "paid";
  await handleSubscriptionInvoice(stripe, renewal, "invoice.paid", periodStart + 2 * 86_400);
  await handleSubscriptionInvoice(stripe, { ...renewal, status: "open" }, "invoice.payment_failed", periodStart);
  assert.deepEqual((await db.query.creditGrant.findFirst({ where }).then(requireRow)).expiresAt, addCalendarMonth(periodEnd));
});

for (const earlierOpen of [false, true]) {
  it(`handles failed payment after finalized saw past_due, with ${earlierOpen ? "an" : "no"} earlier open renewal`, async (t) => {
    const { stripe, renewal, subscription, open } = await fixtures(t);
    subscription.status = "past_due";
    open.push(renewal);
    if (earlierOpen) open.push({ ...renewal, id: renewal.id + "_earlier", created: periodStart - 30 * 86_400 });
    await handleSubscriptionInvoice(stripe, renewal, "invoice.finalized", periodStart);
    const where = { stripeInvoiceId: renewal.id };
    assert.equal(await db.query.creditGrant.findFirst({ where }).then((row) => row ?? null), null);
    await handleSubscriptionInvoice(stripe, renewal, "invoice.payment_failed", periodStart + 1);
    const grant = await db.query.creditGrant.findFirst({ where }).then((row) => row ?? null);
    if (earlierOpen) assert.equal(grant, null);
    else assert.equal(grant?.expiresAt?.getTime(), (periodStart + 1 + 7 * 86_400) * 1_000);
  });
}

it("commits subscription-end cleanup before trying to void a stale Pix upgrade", async (t) => {
  const { stripe, org, subscription, invoice, open, renewal } = await fixtures(t);
  open.push(invoice);
  await db.update(tables.organization).set({
    autoTopUpAmountMicros: BigInt(10), autoTopUpThresholdMicros: BigInt(0), autoTopUpMonthlyLimitMicros: BigInt(1),
  }).where(eq(tables.organization.id, org)).returning().then(([row]) => requireRow(row));
  const where = { stripeInvoiceId: renewal.id };
  await db.insert(tables.creditGrant).values({
    ...where, organizationId: org, source: "subscription", amountMicros: BigInt(1), remainingMicros: BigInt(1),
    expiresAt: addCalendarMonth(periodEnd),
  });
  let expiryAtVoid: Date | null = null;
  let settingsAtVoid: bigint | null = BigInt(-1);
  const voidInvoice = t.mock.method(stripe.invoices, "voidInvoice", async () => {
    expiryAtVoid = (await db.query.creditGrant.findFirst({ where }).then(requireRow)).expiresAt;
    settingsAtVoid = (await db.query.organization.findFirst({ where: { id: org } }).then(requireRow)).autoTopUpAmountMicros;
    throw new Error("Payment in progress");
  });
  await endSubscription(stripe, subscription, periodStart);
  assert.equal(voidInvoice.mock.callCount(), 1);
  assert.deepEqual(expiryAtVoid, new Date(periodStart * 1_000));
  assert.equal(settingsAtVoid, null);
});

it("voids the ended subscription's open renewal invoice", async (t) => {
  const { stripe, subscription, open, renewal } = await fixtures(t);
  subscription.currency = "usd";
  renewal.currency = "usd";
  const other: Stripe.Invoice = {
    ...renewal,
    id: renewal.id + "_replacement",
    parent: {
      type: "subscription_details",
      quote_details: null,
      subscription_details: { metadata: null, subscription: subscription.id + "_replacement" },
    },
  };
  const paid = { ...renewal, id: renewal.id + "_paid", status: "paid" } as const;
  const purchases = ["top_up", "auto_top_up"].map((waka_kind) => ({
    ...renewal, id: renewal.id + waka_kind, parent: null, metadata: { waka_kind },
  }));
  open.push(renewal, other, paid, ...purchases);

  await endSubscription(stripe, subscription, periodStart);

  assert.equal(renewal.status, "void");
  assert.deepEqual(purchases.map(({ status }) => status), ["void", "void"]);
  assert.equal(other.status, "open");
  assert.equal(paid.status, "paid");
});

it("logs a failed renewal void at subscription end and still expires credits and turns auto top-up off", async (t) => {
  const { stripe, org, subscription, invoice, open, renewal } = await fixtures(t);
  open.push(renewal, invoice);
  await db.update(tables.organization).set({
    autoTopUpAmountMicros: BigInt(10), autoTopUpThresholdMicros: BigInt(0), autoTopUpMonthlyLimitMicros: BigInt(1),
  }).where(eq(tables.organization.id, org)).returning().then(([row]) => requireRow(row));
  const where = { stripeInvoiceId: renewal.id };
  await db.insert(tables.creditGrant).values({
    ...where, organizationId: org, source: "subscription", amountMicros: BigInt(1), remainingMicros: BigInt(1),
    expiresAt: addCalendarMonth(periodEnd),
  });
  const warn = t.mock.method(console, "warn", () => {});
  t.mock.method(stripe.invoices, "voidInvoice", async (id: string) => {
    if (id === renewal.id) throw new Error("Payment in progress");
    assert.equal(id, invoice.id);
    invoice.status = "void";
    return invoice;
  });

  await endSubscription(stripe, subscription, periodStart);

  assert.deepEqual(warn.mock.calls.map(({ arguments: args }) => args), [["[billing] Could not void invoice", renewal.id, "Error"]]);
  assert.equal(renewal.status, "open");
  assert.equal(invoice.status, "void");
  assert.deepEqual((await db.query.creditGrant.findFirst({ where }).then(requireRow)).expiresAt, new Date(periodStart * 1_000));
  const settings = await db.query.organization.findFirst({ where: { id: org } }).then(requireRow);
  assert.equal(settings.autoTopUpAmountMicros, null);
  assert.equal(settings.autoTopUpThresholdMicros, null);
  assert.equal(settings.autoTopUpMonthlyLimitMicros, null);
});

it("ends the old subscription while preserving renewed settings, grants and invoices for its replacement", async (t) => {
  const { stripe, org, subscription, invoice, open, renewal } = await fixtures(t);
  const replacementId = subscription.id + "_replacement";
  await db.update(tables.organization).set({
    autoTopUpAmountMicros: BigInt(10), autoTopUpThresholdMicros: BigInt(0), autoTopUpMonthlyLimitMicros: BigInt(1),
  }).where(eq(tables.organization.id, org)).returning().then(([row]) => requireRow(row));
  await db.insert(tables.subscription).values({
    id: replacementId, stripeSubscriptionId: replacementId, referenceId: org, plan: "plus", status: "active",
    periodStart: new Date(periodStart * 1_000),
  });
  const old = { ...invoice, id: invoice.id + "_old" };
  invoice.metadata!.subscriptionId = replacementId;
  old.metadata = { ...invoice.metadata, subscriptionId: subscription.id };
  open.push(invoice, old);
  const grant = { organizationId: org, source: "subscription", amountMicros: BigInt(1), remainingMicros: BigInt(1), expiresAt: addCalendarMonth(periodEnd) };
  await db.insert(tables.creditGrant).values([
    { ...grant, stripeInvoiceId: renewal.id, createdAt: new Date(periodStart * 1_000) },
    { ...grant, stripeInvoiceId: old.id, createdAt: new Date((periodStart - 1) * 1_000) },
  ]);
  await endSubscription(stripe, subscription, periodStart);
  assert.equal(invoice.status, "open");
  assert.equal(old.status, "void");
  assert.equal((await db.query.organization.findFirst({ where: { id: org } }).then(requireRow)).autoTopUpAmountMicros, BigInt(10));
  const grants = await db.query.creditGrant.findMany({ where: { organizationId: org }, orderBy: { createdAt: "asc" } });
  assert.deepEqual(grants.map(({ expiresAt }) => expiresAt), [new Date(periodStart * 1_000), grant.expiresAt]);

  await db
    .update(tables.subscription)
    .set({ periodStart: null })
    .where(eq(tables.subscription.id, replacementId))
    .returning()
    .then(([row]) => requireRow(row));
  await endSubscription(stripe, subscription, periodStart);
  assert.deepEqual((await db.query.creditGrant.findFirst({ where: { stripeInvoiceId: renewal.id } }).then(requireRow)).expiresAt, grant.expiresAt);
});

it("applies a paid Pix invoice before opening another, and only credits the invoice that changed the plan", async (t) => {
  const { stripe, org, subscription, invoice, open, plus, create, update } = await fixtures(t);
  invoice.status = "paid";
  const duplicate = { ...invoice, id: invoice.id + "_open", status: "open" } as Stripe.Invoice;
  open.push(invoice, duplicate);
  assert.equal((await startPixUpgrade(stripe, org, subscription, plus.id)).status, "paid");
  assert.equal(duplicate.status, "void");
  assert.equal(create.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 1);
  const count = () => db.$count(tables.creditGrant, eq(tables.creditGrant.organizationId, org));
  assert.equal(await count(), 1);
  const log = t.mock.method(console, "error", () => {});
  await applyPaidPixUpgrade(stripe, { ...invoice, id: invoice.id + "_duplicate" });
  assert.match(log.mock.calls[0]!.arguments[0], /Manual refund required/);
  assert.equal(await count(), 1);
  // Recover a failed local commit after Stripe has already applied this invoice.
  await db.delete(tables.creditGrant).where(eq(tables.creditGrant.stripeInvoiceId, invoice.id));
  await applyPaidPixUpgrade(stripe, invoice);
  assert.equal(await count(), 1);
  assert.equal(update.mock.callCount(), 1);
});

it("preserves a replacement subscription's credits and purchases before its webhook arrives", async (t) => {
  const { stripe, org, subscription, open, renewal } = await fixtures(t);
  t.mock.method(stripe.subscriptions, "list", async function* () {
    yield { ...subscription, id: subscription.id + "_new" };
  });
  const purchase = { ...renewal, parent: null, metadata: { waka_kind: "top_up" } };
  open.push(purchase);
  await db.insert(tables.creditGrant).values({
    organizationId: org, source: "subscription", stripeInvoiceId: renewal.id, amountMicros: BigInt(10), remainingMicros: BigInt(10),
    createdAt: new Date(periodStart * 1000), expiresAt: addCalendarMonth(periodEnd),
  });
  await endSubscription(stripe, subscription, periodStart);
  assert.equal(purchase.status, "open");
  const grant = await db.query.creditGrant.findFirst({ where: { stripeInvoiceId: renewal.id } }).then(requireRow);
  assert.deepEqual(grant.expiresAt, addCalendarMonth(periodEnd));
});
