import assert from "node:assert/strict";
import { test } from "node:test";
import { docReaderPath } from "./doc-path";

test("Doc reader links use /p/ and keep a pinned version", () => {
  assert.equal(docReaderPath("2f6c1d4e-1111-4222-8333-444455556666"), "/p/2f6c1d4e-1111-4222-8333-444455556666");
  assert.equal(docReaderPath("doc_1", 3), "/p/doc_1?version=3");
  assert.equal(docReaderPath("doc_1", "4"), "/p/doc_1?version=4");
  assert.equal(docReaderPath("doc_1", null), "/p/doc_1");
  assert.equal(docReaderPath("a/b"), "/p/a%2Fb");
});
