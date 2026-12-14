import { parseArgs } from "node:util";
import { db } from "../src/client";
import { grantManualCredits, readCreditBalance } from "../src/credit-grants";
import { MICROS_PER_USD } from "../src/credits";

async function main(args: string[]) {
  const { values } = parseArgs({
    args: args[0] === "--" ? args.slice(1) : args,
    options: { org: { type: "string" }, usd: { type: "string" }, expires: { type: "string" } },
  });
  if (!values.org?.trim()) throw new Error("--org must be an organization ID");
  const decimal = /^(\d*)(?:\.(\d{1,6}))?$/.exec(values.usd?.trim() ?? "");
  if (!decimal) throw new Error("--usd must be a positive decimal with at most six fractional digits");
  const unit = MICROS_PER_USD;
  const amount = BigInt(decimal[1] || "0") * unit + BigInt((decimal[2] ?? "").padEnd(6, "0"));
  if (amount <= 0n || amount > 9_223_372_036_854_775_807n) throw new Error("--usd is outside the supported positive range");
  const expiresAt = values.expires === undefined ? null : new Date(values.expires);
  if (expiresAt && (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2}))?$/.test(values.expires!) || !Number.isFinite(expiresAt.getTime()))) {
    throw new Error("--expires must be an ISO date or timestamp with a time zone");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  await grantManualCredits(values.org, amount, expiresAt);
  const balance = await readCreditBalance(values.org);
  const fraction = (balance % unit).toString().padStart(6, "0").replace(/0+$/, "");
  console.log(`Balance: ${balance / unit}${fraction ? `.${fraction}` : ""} USD`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error && !("code" in error && /^P\d+$/.test(String(error.code)))
    ? error.message : "Could not grant credits. Check DATABASE_URL and the organization ID.");
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
