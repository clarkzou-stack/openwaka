import assert from "node:assert/strict";
import { test } from "node:test";

import { databaseSecret } from "./deployment-secret";

test("database keys depend on credentials and labels rather than pooler host or URL options", () => {
  const env = { DATABASE_URL: "postgres://owner:local-p%40ss-0123456789@pooled.example.test/openwaka?sslmode=require" };
  const key = databaseSecret("better-auth", env);
  assert.equal(Buffer.from(key!, "base64url").length, 32);
  assert.equal(key, databaseSecret("better-auth", { DATABASE_URL: "postgres://owner:local-p%40ss-0123456789@direct.example.test/openwaka" }));
  assert.notEqual(key, databaseSecret("channel-secret", env));
  assert.notEqual(key, databaseSecret("better-auth", { DATABASE_URL: env.DATABASE_URL.replace("local-p%40ss-0123456789", "rotated") }));
  assert.equal(databaseSecret("better-auth", { DATABASE_URL: "postgres://owner@localhost/openwaka" }), undefined);
});

test("short database passwords, like the example waka:waka, derive no key", () => {
  assert.equal(databaseSecret("better-auth", { DATABASE_URL: "postgresql://waka:waka@localhost:5432/waka" }), undefined);
  assert.equal(databaseSecret("better-auth", { DATABASE_URL: "postgres://owner:eleven-char@db.example.test/openwaka" }), undefined);
  assert.ok(databaseSecret("better-auth", { DATABASE_URL: "postgres://owner:npg_abcdef123456@db.example.test/openwaka" }));
});
