import { db, tables } from "@waka/db";
import { inArray } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, describe, it } from "node:test";



// scripts/vercel-waf.mjs defines the WAF rules. Check that the app uses the same rule IDs and budgets.
import { SIGN_IN_CODE_EMAIL_RULE_ID as WAF_RULE_ID, WAKA_RULES } from "../../../../scripts/vercel-waf.mjs";
import { getAuth, resetAuthForTests } from "./auth";
import {
  SIGN_IN_CODE_EMAIL_RULE_ID,
  setSignInCodeEmailLimiterForTests,
  signInCodeEmailKey,
  wafSignInCodeEmailLimiter,
} from "./sign-in-code-limit";

process.env.BETTER_AUTH_SECRET ||= "local-test-secret-at-least-32-chars";
process.env.BETTER_AUTH_URL ||= "http://localhost:3000";
resetAuthForTests();
const BASE = process.env.BETTER_AUTH_URL;
const SECRET = process.env.BETTER_AUTH_SECRET;

const emails: string[] = [];
function newEmail(): string {
  const email = `waka.rate-limit.${randomUUID()}@example.com`;
  emails.push(email);
  return email;
}

afterEach(() => setSignInCodeEmailLimiterForTests(null));
after(async () => {
  await db.delete(tables.verification).where(inArray(tables.verification.identifier, emails.map((email) => `sign-in-otp-${email}`)));
  await db.$client.end();
});

async function post(path: string, body: unknown): Promise<Response> {
  return (await getAuth()).handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE ?? "", "x-vercel-forwarded-for": "198.18.0.1" },
      body: JSON.stringify(body),
    }),
  );
}

/** Run the callback and return the verification code it logged. Without Resend, codes appear only in server logs. */
async function sentCodes(run: () => Promise<void>): Promise<string[]> {
  const original = console.info;
  const lines: string[] = [];
  console.info = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  try {
    await run();
  } finally {
    console.info = original;
  }
  return lines.filter((line) => line.startsWith("[dev] sign-in code for "));
}

/** Fake limiter that records every key and blocks a key after max requests. */
function countingLimiter(max: number) {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  const limiter = async (key: string) => {
    keys.push(key);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return { limited: count > max };
  };
  return { limiter, keys };
}

describe("account rate limiting", () => {
  it("leaves per-IP limits to the Vercel WAF: Better Auth does not count", async () => {
    // Better Auth enables its in-memory limiter by default in production. Disable it explicitly even if tests pass without doing so.
    assert.equal((await getAuth()).options.rateLimit?.enabled, false);
    // The 11th code submission from an IP used to return 429. With Better Auth's limiter off, every wrong code reaches the endpoint and returns 400.
    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const response = await post("/sign-in/email-otp", { email: `waka.nobody.${randomUUID()}@example.com`, otp: "000000" });
      assert.equal(response.status, 400, `attempt ${attempt}`);
    }
  });

  it("returns 429 SIGN_IN_CODE_EMAIL_LIMIT and sends nothing once the per-email limiter says so", async () => {
    const { limiter, keys } = countingLimiter(5);
    setSignInCodeEmailLimiterForTests(limiter);
    const email = newEmail();
    const other = newEmail();

    const codes = await sentCodes(async () => {
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        // Treat case variants as the same email address.
        const response = await post("/email-otp/send-verification-otp", {
          email: attempt % 2 ? email : email.toUpperCase(),
          type: "sign-in",
        });
        assert.equal(response.status, 200, `send ${attempt}`);
      }
      const limited = await post("/email-otp/send-verification-otp", { email, type: "sign-in" });
      assert.equal(limited.status, 429);
      assert.equal((await limited.json()).code, "SIGN_IN_CODE_EMAIL_LIMIT");
      // Other email addresses have separate limits.
      assert.equal((await post("/email-otp/send-verification-otp", { email: other, type: "sign-in" })).status, 200);
    });
    assert.equal(codes.length, 6, "five codes for the first email, one for the other");

    // Pass the email's HMAC to the limiter to keep the address private.
    const key = signInCodeEmailKey(email, SECRET);
    assert.match(key, /^[0-9a-f]{64}$/);
    assert.deepEqual(keys, [...Array(6).fill(key), signInCodeEmailKey(other, SECRET)]);
  });

  it("does not count requests that never send a code", async () => {
    const { limiter, keys } = countingLimiter(0);
    setSignInCodeEmailLimiterForTests(limiter);
    const response = await post("/email-otp/send-verification-otp", { email: newEmail(), type: "forget-password" });
    assert.equal(response.status, 400);
    assert.deepEqual(keys, []);
  });

  it("returns 500 and sends nothing when the WAF cannot be asked", async () => {
    setSignInCodeEmailLimiterForTests(async () => {
      throw new Error("TimeoutError");
    });
    const original = console.error;
    console.error = () => {};
    try {
      const codes = await sentCodes(async () => {
        const response = await post("/email-otp/send-verification-otp", { email: newEmail(), type: "sign-in" });
        assert.equal(response.status, 500);
      });
      assert.deepEqual(codes, []);
    } finally {
      console.error = original;
    }
  });
});

describe("WAF per-email limiter", () => {
  const request = new Request("https://openwaka.com/api/auth/email-otp/send-verification-otp", {
    method: "POST",
    headers: { host: "openwaka.com", "x-real-ip": "203.0.113.7" },
  });

  /** Temporarily override the environment and replace fetch to record outgoing requests. */
  async function withVercel<T>(
    env: Record<string, string | undefined>,
    respond: (url: string) => Response,
    run: (calls: Array<{ url: string; headers: Headers }>) => Promise<T>,
  ): Promise<T> {
    const saved = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
    const originalFetch = globalThis.fetch;
    const calls: Array<{ url: string; headers: Headers }> = [];
    const mutableEnv = process.env as Record<string, string | undefined>;
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete mutableEnv[name];
      else mutableEnv[name] = value;
    }
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push({ url, headers: new Headers(init?.headers) });
      return respond(url);
    }) as typeof fetch;
    try {
      return await run(calls);
    } finally {
      globalThis.fetch = originalFetch;
      for (const [name, value] of Object.entries(saved)) {
        if (value === undefined) delete mutableEnv[name];
        else mutableEnv[name] = value;
      }
    }
  }

  it("never calls Vercel outside Vercel production", async () => {
    for (const env of [{ VERCEL_ENV: undefined, NODE_ENV: "development" }, { VERCEL_ENV: "preview", NODE_ENV: "production" }]) {
      await withVercel(env, () => new Response(null, { status: 429 }), async (calls) => {
        assert.deepEqual(await wafSignInCodeEmailLimiter("k".repeat(64), request), { limited: false });
        assert.deepEqual(calls, []);
      });
    }
  });

  it("asks the WAF rule with the HMAC key in production", async () => {
    const key = signInCodeEmailKey("someone@example.com", SECRET);
    const env = { VERCEL_ENV: "production", NODE_ENV: "production" };
    await withVercel(env, () => new Response(null, { status: 204 }), async (calls) => {
      assert.deepEqual(await wafSignInCodeEmailLimiter(key, request), { limited: false });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, `https://openwaka.com/.well-known/vercel/rate-limit-api/${SIGN_IN_CODE_EMAIL_RULE_ID}`);
      assert.equal(calls[0].headers.get("x-vercel-rate-limit-api"), SIGN_IN_CODE_EMAIL_RULE_ID);
      assert.ok(calls[0].headers.get("x-vercel-rate-limit-key")?.startsWith(`${key}-`));
      assert.ok(![...calls[0].headers.values()].some((value) => value.includes("someone@example.com")));
    });
    await withVercel(env, () => new Response(null, { status: 429 }), async () => {
      assert.deepEqual(await wafSignInCodeEmailLimiter(key, request), { limited: true });
    });
    // If the rule is missing, allow the request and log an error.
    const original = { error: console.error, warn: console.warn };
    const errors: string[] = [];
    console.error = (...args: unknown[]) => void errors.push(args.map(String).join(" "));
    console.warn = () => {};
    try {
      await withVercel(env, () => new Response(null, { status: 404 }), async () => {
        assert.deepEqual(await wafSignInCodeEmailLimiter(key, request), { limited: false });
      });
    } finally {
      console.error = original.error;
      console.warn = original.warn;
    }
    assert.equal(errors.length, 1);
  });

  it("uses the rule ID and budget that scripts/vercel-waf.mjs writes", () => {
    assert.equal(SIGN_IN_CODE_EMAIL_RULE_ID, WAF_RULE_ID);
    const rule = WAKA_RULES.find((candidate) =>
      candidate.conditionGroup.some((group) =>
        group.conditions.some(
          (condition: { type: string; value?: unknown }) =>
            condition.type === "rate_limit_api_id" && condition.value === WAF_RULE_ID,
        ),
      ),
    );
    assert.deepEqual(rule?.action.mitigate.rateLimit, {
      algo: "fixed_window",
      window: 3600,
      limit: 5,
      keys: ["header:x-vercel-rate-limit-key"],
      action: "rate_limit",
    });
  });
});
