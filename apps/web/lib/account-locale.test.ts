import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { accountLocalePlan } from "@/lib/account-locale";

describe("accountLocalePlan", () => {
  it("writes the page language when the account has none", () => {
    assert.deepEqual(accountLocalePlan(null, "zh"), { adopt: null, report: "zh" });
    assert.deepEqual(accountLocalePlan(undefined, "en"), { adopt: null, report: "en" });
    assert.deepEqual(accountLocalePlan("fr", "en"), { adopt: null, report: "en" });
  });

  it("switches the page to the account's language and never overwrites it", () => {
    assert.deepEqual(accountLocalePlan("zh", "en"), { adopt: "zh", report: null });
    assert.deepEqual(accountLocalePlan("en", "en"), { adopt: null, report: null });
  });
});
