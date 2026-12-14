import { billingEnabled, readCreditUsd } from "@waka/db/credits";
import { notFound } from "next/navigation";
import { BillingView } from "@/components/billing-view";

export const dynamic = "force-dynamic";

export default async function BillingPage({ searchParams }: {
  searchParams: Promise<{ checkout?: string; plan?: string }>;
}) {
  if (!billingEnabled()) notFound();
  const { checkout, plan } = await searchParams;
  return <BillingView creditUsd={readCreditUsd()} checkoutReturned={checkout === "success"} expectedPlan={typeof plan === "string" ? plan : undefined} />;
}
