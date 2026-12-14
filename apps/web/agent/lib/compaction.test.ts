import assert from "node:assert/strict";
import { test } from "node:test";

import { compactionThreshold } from "./compaction";

test("converts a token budget to a fraction of the assumed one-million-token window", () => {
  assert.equal(compactionThreshold(" 80000 "), 0.08);
  assert.equal(compactionThreshold("1000000"), 1);
});

test("keeps Eve's default when unset, empty, malformed or out of range", () => {
  for (const value of [undefined, "", "  ", "abc", "12k", "0", "-1", "60000.5", "Infinity", "1000001"]) {
    assert.equal(compactionThreshold(value), undefined, JSON.stringify(value));
  }
});
