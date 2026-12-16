export const RATE_PERCENT = 20;
export const COMMISSION_MONTHS = 12;
const PAYOUT_THRESHOLD = 50;

/** An illustration in whole USD at a constant monthly spend, before any payout or reversal. */
export function commissionEstimate(clients: number, plan: number, topUps: number, months: number) {
  const eligible = clients * (plan + topUps);
  const monthly = eligible * RATE_PERCENT / 100;
  const firstThreshold = Math.ceil(PAYOUT_THRESHOLD / monthly);
  return { eligible, monthly, total: monthly * months, firstThreshold: firstThreshold <= months ? firstThreshold : null };
}
