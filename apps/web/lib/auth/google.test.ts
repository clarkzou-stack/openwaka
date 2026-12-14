import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { googleLoginEnabled } from "./google";

describe("googleLoginEnabled", () => {
  it("is on only when both credentials are set", () => {
    assert.equal(
      googleLoginEnabled({ GOOGLE_CLIENT_ID: "client", GOOGLE_CLIENT_SECRET: "secret" }),
      true,
    );
  });

  it("is off when either credential is missing or blank", () => {
    assert.equal(googleLoginEnabled({}), false);
    assert.equal(googleLoginEnabled({ GOOGLE_CLIENT_ID: "client" }), false);
    assert.equal(googleLoginEnabled({ GOOGLE_CLIENT_SECRET: "secret" }), false);
    assert.equal(googleLoginEnabled({ GOOGLE_CLIENT_ID: "  ", GOOGLE_CLIENT_SECRET: "secret" }), false);
    assert.equal(googleLoginEnabled({ GOOGLE_CLIENT_ID: "client", GOOGLE_CLIENT_SECRET: "" }), false);
  });
});
