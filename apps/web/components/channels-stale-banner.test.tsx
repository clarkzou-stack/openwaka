import assert from "node:assert/strict";
import { it } from "node:test";

import { staleClock } from "./channels-stale-banner";

it("formats the stale time in the viewer's time zone", () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    assert.equal(staleClock("2026-01-15T12:05:00Z", "en"), "07:05");
    process.env.TZ = "Asia/Tokyo";
    assert.equal(staleClock("2026-01-15T12:05:00Z", "en"), "21:05");
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
