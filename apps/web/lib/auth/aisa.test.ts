import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { aisaDisplayName, aisaLoginEnabled, aisaOAuthConfig } from "./aisa";

describe("aisaLoginEnabled", () => {
  it("is on only when both credentials are set", () => {
    assert.equal(aisaLoginEnabled({ AISA_OAUTH_CLIENT_ID: "client", AISA_OAUTH_CLIENT_SECRET: "secret" }), true);
  });

  it("is off when either credential is missing or blank", () => {
    assert.equal(aisaLoginEnabled({}), false);
    assert.equal(aisaLoginEnabled({ AISA_OAUTH_CLIENT_ID: "client" }), false);
    assert.equal(aisaLoginEnabled({ AISA_OAUTH_CLIENT_SECRET: "secret" }), false);
    assert.equal(aisaLoginEnabled({ AISA_OAUTH_CLIENT_ID: "  ", AISA_OAUTH_CLIENT_SECRET: "secret" }), false);
    assert.equal(aisaLoginEnabled({ AISA_OAUTH_CLIENT_ID: "client", AISA_OAUTH_CLIENT_SECRET: "" }), false);
  });
});

describe("aisaOAuthConfig", () => {
  it("discovers AIsa's Clerk issuer by default and trims both credentials", () => {
    const config = aisaOAuthConfig({ AISA_OAUTH_CLIENT_ID: " client ", AISA_OAUTH_CLIENT_SECRET: " secret " });
    assert.equal(config.providerId, "aisa");
    assert.equal(config.clientId, "client");
    assert.equal(config.discoveryUrl, "https://clerk.aisa.one/.well-known/openid-configuration");
    assert.equal(config.clientSecret, "secret");
    assert.deepEqual(config.scopes, ["openid", "profile", "email"]);
    assert.equal(config.pkce, true);
  });

  it("honours an issuer override and strips trailing slashes", () => {
    const config = aisaOAuthConfig({ AISA_OAUTH_CLIENT_ID: "client", AISA_OAUTH_CLIENT_SECRET: "secret", AISA_OAUTH_ISSUER: "https://clerk.staging.example/" });
    assert.equal(config.discoveryUrl, "https://clerk.staging.example/.well-known/openid-configuration");
  });
});

describe("aisaDisplayName", () => {
  it("prefers name, then given + family, then username, then the email local part", () => {
    assert.equal(aisaDisplayName({ name: "Ada Lovelace", given_name: "A" }), "Ada Lovelace");
    assert.equal(aisaDisplayName({ given_name: "Ada", family_name: "Lovelace" }), "Ada Lovelace");
    assert.equal(aisaDisplayName({ given_name: "Ada" }), "Ada");
    assert.equal(aisaDisplayName({ preferred_username: "ada" }), "ada");
    assert.equal(aisaDisplayName({ email: "ada@example.com" }), "ada");
    assert.equal(aisaDisplayName({ name: "  " }), "AIsa");
  });
});
