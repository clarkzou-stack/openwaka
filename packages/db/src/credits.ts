export const MICROS_PER_USD = BigInt(1_000_000);
export const MICROS_PER_CENT = BigInt(10_000);
export const STARTER_USD = BigInt(25);
export const AUTO_TOP_UP_LIMITS = { maxThresholdUsd: BigInt(1_000), maxPeriodMoney: BigInt(10_000) } as const;

export function billingEnabled(env = process.env): boolean {
  return env.WAKA_BILLING === "1";
}

export function positiveDecimal(value: string, name: string): string {
  const decimal = value.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(decimal) || !/[1-9]/.test(decimal)) {
    throw new Error(name + " must be a positive decimal number");
  }
  return decimal;
}

export function readCreditUsd(env: Record<string, string | undefined> = process.env): string {
  return positiveDecimal(env.WAKA_CREDIT_USD ?? "0.0025", "WAKA_CREDIT_USD");
}

export function readCreditMarkup(env: Record<string, string | undefined> = process.env): string {
  const value = positiveDecimal(env.WAKA_CREDIT_MARKUP ?? "1", "WAKA_CREDIT_MARKUP");
  const { numerator, denominator } = decimalRatio(value);
  if (numerator < denominator) throw new Error("WAKA_CREDIT_MARKUP must be at least 1");
  return value;
}

export function decimalRatio(decimal: string) {
  const [whole, fraction = ""] = decimal.split(".");
  return { numerator: BigInt(whole + fraction), denominator: BigInt(10) ** BigInt(fraction.length) };
}

export function roundRatio(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / BigInt(2)) / denominator;
}

/** Round marked-up segment costs to whole micro-USD. */
export function markedUpMicros(cost: number, markup = readCreditMarkup()): bigint {
  const { numerator, denominator } = decimalRatio(markup);
  return roundRatio(BigInt(cost) * numerator, denominator);
}

export type CreditUsageAlert = { level: 70 | 90 | 100; remainingMicros: string };
