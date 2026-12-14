/** The usage records Eve passes to `limits.sessionUsage`; only the cost matters here. */
type Usage = { costUsd?: number };

/**
 * Whether a session must pause for a continuation prompt. It first asks at `limitUsd` of model cost, then the
 * threshold doubles past the cost at the last approval ($5, $10, $20, ...). Sessions here are long-lived (one per
 * member and chat), so a fixed cap on the window would ask before every turn once a member had spent `limitUsd` in
 * total. This is the doubling example from Eve's agent-config docs, on cost instead of input tokens.
 */
export function sessionUsageReached(limitUsd: number, { total, window }: { total: Usage; window: Usage }): boolean {
  const used = total.costUsd ?? 0;
  // Total cost when the last continuation was approved; 0 before the first.
  const approvedAt = used - (window.costUsd ?? 0);
  let next = limitUsd;
  while (next <= approvedAt) next *= 2;
  return used >= next;
}
