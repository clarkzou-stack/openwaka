import assert from "node:assert/strict";
import { it } from "node:test";
import { platformRequest } from "./platform-auth";
import { API_VERSIONS, LATEST_API_VERSION, WAKA_VERSION_HEADER, applyVersionTransforms, resolveApiVersion } from "./versioning";

function request(version?: string) {
  const headers = new Headers({ authorization: "Bearer version-test" });
  if (version !== undefined) headers.set("wAkA-vErSiOn", version);
  return new Request("https://example.test/", { headers });
}

it("defaults omitted and empty headers to latest and resolves each published version", () => {
  assert.deepEqual(API_VERSIONS, [...new Set(API_VERSIONS)].sort());
  for (const value of [undefined, ""]) assert.deepEqual(resolveApiVersion(request(value)), { ok: true, version: LATEST_API_VERSION });
  for (const version of API_VERSIONS) assert.deepEqual(resolveApiVersion(request(version)), { ok: true, version });
});

it("rejects malformed, impossible and unpublished dates", () => {
  for (const requested of ["v1", "2026-02-30", "2020-01-01", "2026-1-1"]) {
    assert.deepEqual(resolveApiVersion(request(requested)), { ok: false, requested });
  }
});

it("downgrades newest first and stops before undoing the pinned release", () => {
  const transforms = {
    "2026-10-01": (value: string) => value.replace("credits", "balance"),
    "2026-12-10": (value: string) => value.replace("balanceCredits", "credits"),
  };
  assert.equal(applyVersionTransforms("balanceCredits", "2026-09-01", transforms), "balance");
  assert.equal(applyVersionTransforms("balanceCredits", "2026-10-01", transforms), "credits");
  assert.equal(applyVersionTransforms("balanceCredits", "2026-12-10", transforms), "balanceCredits");
});

it("passes the negotiated version to the handler and preserves existing Vary values and error status", async (t) => {
  t.mock.method(console, "error", () => {});
  const original = process.env.WAKA_PLATFORM_API_TOKEN;
  process.env.WAKA_PLATFORM_API_TOKEN = "version-test";
  t.after(() => {
    if (original === undefined) delete process.env.WAKA_PLATFORM_API_TOKEN;
    else process.env.WAKA_PLATFORM_API_TOKEN = original;
  });
  for (const vary of ["Accept", "Accept, waka-version"]) {
    const response = await platformRequest(request(), async ({ version }) => {
      assert.equal(version, LATEST_API_VERSION);
      return new Response("missing", { status: 404, headers: { Vary: vary } });
    });
    assert.equal(response.status, 404);
    assert.equal(await response.text(), "missing");
    assert.equal(response.headers.get(WAKA_VERSION_HEADER), LATEST_API_VERSION);
    assert.equal(response.headers.get("vary")?.toLowerCase(), "accept, waka-version");
  }
  const failed = await platformRequest(request(), async () => { throw new Error("test failure"); });
  assert.equal(failed.status, 500);
  assert.equal(failed.headers.get(WAKA_VERSION_HEADER), LATEST_API_VERSION);
  assert.equal(failed.headers.get("Vary"), WAKA_VERSION_HEADER);
});
