import assert from "node:assert/strict";
import { test } from "node:test";

import { sessionUsageReached } from "./session-usage";

const at = (total: number, window = total) => ({ total: { costUsd: total }, window: { costUsd: window } });

test("asks first when the session reaches the limit", () => {
  assert.equal(sessionUsageReached(5, at(4.99)), false);
  assert.equal(sessionUsageReached(5, at(5)), true);
});

test("after an approval the next prompt waits until the doubled threshold", () => {
  // Approved at $5.20: the next ask is at $10, not on the very next turn.
  assert.equal(sessionUsageReached(5, at(5.2, 0)), false);
  assert.equal(sessionUsageReached(5, at(9.99, 4.79)), false);
  assert.equal(sessionUsageReached(5, at(10, 4.8)), true);
  // Approved at $10.40: next ask at $20.
  assert.equal(sessionUsageReached(5, at(19, 8.6)), false);
  assert.equal(sessionUsageReached(5, at(20, 9.6)), true);
});

test("no reported cost never pauses", () => {
  assert.equal(sessionUsageReached(5, { total: {}, window: {} }), false);
});
