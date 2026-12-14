import { db } from "@waka/db";
import { decimalRatio, MICROS_PER_USD, readCreditUsd } from "@waka/db/credits";
import type Stripe from "stripe";

import { PIX_UPGRADE } from "./pix-upgrades";
import { isBillingCurrency, stripeRequest } from "./stripe";
import { addCalendarMonth } from "./stripe-invoices";
import { invoiceCreditValue, invoiceTopUpSource } from "./top-ups";

export function unpaidRenewal(organizationId: string, periodStart: Date, periodEnd: Date) {
  return db.query.creditGrant
    .findFirst({
      where: {
        organizationId,
        source: "subscription",
        createdAt: { gte: periodStart },
        expiresAt: { gt: periodStart, lt: addCalendarMonth(periodEnd.getTime() / 1_000) },
      },
      orderBy: { expiresAt: "asc" },
      columns: { expiresAt: true, stripeInvoiceId: true },
    })
    .then((row) => row ?? null);
}

function invoiceKind(invoice: Stripe.Invoice) {
  const topUp = invoiceTopUpSource(invoice);
  if (topUp) return topUp;
  if (invoice.metadata?.waka_kind === PIX_UPGRADE || invoice.billing_reason === "subscription_update") return "plan_change";
  if (invoice.billing_reason === "subscription_create" || invoice.billing_reason === "subscription_cycle") return "plan";
}

export async function readInvoiceHistory(stripe: Stripe, organizationId: string, customer: string, after?: string) {
  const page = await stripe.invoices.list({ customer, starting_after: after, limit: 20 }, stripeRequest);
  const grants = await db.query.creditGrant.findMany({
    where: { organizationId, stripeInvoiceId: { in: page.data.map(({ id }) => id) } },
    columns: { stripeInvoiceId: true, amountMicros: true },
  });
  const amounts = new Map(grants.map((grant) => [grant.stripeInvoiceId, grant.amountMicros]));
  const credit = decimalRatio(readCreditUsd());
  const invoices = page.data.flatMap((invoice) => {
    const kind = invoiceKind(invoice);
    const currency = invoice.currency;
    if (!kind || !isBillingCurrency(currency) || invoice.status === "draft") return [];
    const pendingPurchase = invoice.status === "open" && (invoiceTopUpSource(invoice) || invoice.metadata?.waka_kind === PIX_UPGRADE);
    const value = amounts.get(invoice.id) ?? (pendingPurchase ? invoiceCreditValue(invoice) : null) ?? BigInt(0);
    return [{
      id: invoice.id, date: new Date(invoice.created * 1_000).toISOString(), kind, status: invoice.status,
      credits: (value * credit.denominator / (credit.numerator * MICROS_PER_USD)).toString(),
      valueMicros: value.toString(), amountMinor: invoice.total, currency, pdfUrl: invoice.invoice_pdf ?? null,
      ...(invoice.status === "open" && { invoiceUrl: invoice.hosted_invoice_url }),
    }];
  });
  return { invoices, invoiceNextCursor: page.has_more ? page.data.at(-1)?.id ?? null : null };
}
