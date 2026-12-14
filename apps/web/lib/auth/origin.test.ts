import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { appBaseURL, previewTrustedOrigins } from "./origin";

describe("appBaseURL", () => {
  it("uses BETTER_AUTH_URL whenever it is set, even on a preview", () => {
    assert.equal(
      appBaseURL({ BETTER_AUTH_URL: "https://example-app.vercel.app", VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "b.vercel.app" }),
      "https://example-app.vercel.app",
    );
  });

  it("falls back to the branch alias, then the deployment url, on a preview", () => {
    assert.equal(
      appBaseURL({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "example-app-git-x-example-team.vercel.app", VERCEL_URL: "example-app-abc-example-team.vercel.app" }),
      "https://example-app-git-x-example-team.vercel.app",
    );
    assert.equal(appBaseURL({ VERCEL_ENV: "preview", VERCEL_URL: "example-app-abc-example-team.vercel.app" }), "https://example-app-abc-example-team.vercel.app");
  });

  it("uses the production project domain, then branch and deployment URLs", () => {
    const env = { VERCEL_ENV: "production", VERCEL_URL: "d.vercel.app", VERCEL_BRANCH_URL: "b.vercel.app" };
    assert.equal(appBaseURL({ ...env, VERCEL_PROJECT_PRODUCTION_URL: "p.vercel.app" }), "https://p.vercel.app");
    assert.equal(appBaseURL(env), "https://b.vercel.app");
    assert.equal(appBaseURL({ VERCEL_URL: "d.vercel.app" }), "https://d.vercel.app");
    assert.equal(appBaseURL({ BETTER_AUTH_URL: "  " }), undefined);
    assert.equal(appBaseURL({}), undefined);
  });
});

describe("previewTrustedOrigins", () => {
  it("trusts both preview hosts and nothing elsewhere", () => {
    assert.deepEqual(
      previewTrustedOrigins({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "b.vercel.app", VERCEL_URL: "d.vercel.app" }),
      ["https://b.vercel.app", "https://d.vercel.app"],
    );
    assert.deepEqual(previewTrustedOrigins({ VERCEL_ENV: "production", VERCEL_URL: "d.vercel.app" }), []);
  });
});
