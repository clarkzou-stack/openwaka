import assert from "node:assert/strict";
import { test } from "node:test";
import type { ToolContext } from "eve/tools";
import { webFetch } from "eve/tools/web_fetch";

const ctx = { abortSignal: new AbortController().signal } as ToolContext;

test("web_fetch accepts public HTTP links and follows public HTTPS redirects", async (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    requests.push(url.href);
    assert.equal(init.redirect, "manual");
    return requests.length === 1 ? Response.redirect("https://shop.example/catalog") : new Response("Catalog");
  });
  const result = await webFetch.execute({ url: "http://shop.example/" }, ctx);
  assert.ok("content" in result);
  assert.equal(result.content, "Catalog");
  assert.deepEqual(requests, ["http://shop.example/", "https://shop.example/catalog"]);
});

test("web_fetch applies Eve's destination checks to HTTP and to redirect targets", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.redirect("http://localhost/"));
  for (const url of ["http://localhost/", "file:///catalog", "https://shop.example/"]) {
    await assert.rejects(async () => webFetch.execute({ url }, ctx), /URL must/);
  }
  assert.equal(fetch.mock.callCount(), 1);
});
