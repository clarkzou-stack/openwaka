import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  hashWhatsappBindCode,
  newWhatsappBindCode,
  whatsappBindCodeIn,
  whatsappCurrentNumber,
  whatsappSenderCountry,
  whatsappAiChatAvailable,
  whatsappOrgAiChatExempt,
  whatsappSenderAiChatAvailable,
} from "./whatsapp.ts";

describe("whatsapp link codes", () => {
  it("issues codes in the documented shape and finds them in a short message", () => {
    const code = newWhatsappBindCode();
    assert.match(code, /^WAKA(?:-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
    assert.equal(whatsappBindCodeIn(code), code);
    assert.equal(whatsappBindCodeIn("WAKA-1234-5678"), "WAKA-1234-5678");
    assert.equal(whatsappBindCodeIn("WAKA-1234-5678-1234"), null);
    assert.equal(whatsappBindCodeIn(`  link ${code.toLowerCase()} please `), code);
    assert.equal(whatsappBindCodeIn("hello"), null);
    // Letters outside the alphabet (I, L, O, U) do not form a code.
    assert.equal(whatsappBindCodeIn("WAKA-ILOU-1234"), null);
    // A long message that quotes a code is a normal message, not a link attempt.
    assert.equal(whatsappBindCodeIn(`${"x".repeat(200)} ${code}`), null);
  });

  it("hashes the normalized code", () => {
    assert.equal(hashWhatsappBindCode("waka-7k2m-q9xd"), hashWhatsappBindCode("WAKA-7K2M-Q9XD"));
    assert.match(hashWhatsappBindCode("WAKA-7K2M-Q9XD"), /^[0-9a-f]{64}$/);
  });
});

describe("whatsapp sender region", () => {
  it("identifies signed phone and business-scoped senders separately from AI eligibility", () => {
    for (const [sender, country, eligible] of [
      ["5511987654321", "BR", true], ["351912345678", "PT", true], ["905321234567", "TR", true],
      ["8613812345678", "CN", false], ["BR.13491208655302741918", "BR", true],
      ["IE.ENT.12345", "IE", true], ["US.13491208655302741918", "US", false], ["BR.", null, false],
    ] as const) {
      assert.equal(whatsappSenderCountry(sender), country);
      assert.equal(whatsappAiChatAvailable(country), eligible);
    }
  });

  it("matches complete, case-sensitive organization IDs and ignores empty entries", () => {
    const env = { WHATSAPP_AI_EXEMPT_ORGS: " org-one, ,org-Two ,org-*, " };
    for (const id of ["org-one", " org-Two "]) assert.equal(whatsappOrgAiChatExempt(id, env), true);
    for (const id of [null, undefined, "", " ", "org", "org-two", "org-one-more", "org-other"]) {
      assert.equal(whatsappOrgAiChatExempt(id, env), false);
    }
    assert.equal(whatsappOrgAiChatExempt("org-one", {}), false);
  });

  it("applies the linked organization's exemption to phone and business-scoped senders", () => {
    const env = { WHATSAPP_AI_EXEMPT_ORGS: "team" };
    for (const sender of ["+14155550123", "+6581234567", "+8613812345678", "US.ENT.123"]) {
      assert.equal(whatsappSenderAiChatAvailable(sender, { env }), false);
      assert.equal(whatsappSenderAiChatAvailable(sender, { organizationId: "other", env }), false);
      assert.equal(whatsappSenderAiChatAvailable(sender, { organizationId: "team", env }), true);
    }
    assert.equal(whatsappSenderAiChatAvailable("BR.123", { env }), true);
    assert.equal(whatsappSenderAiChatAvailable("ID.123", { env: { WHATSAPP_AI_REGION_RESTRICTION: "off" } }), false);
    assert.equal(whatsappSenderAiChatAvailable("ID.123", { env: { WHATSAPP_AI_REGION_RESTRICTION: " False " } }), true);
  });
});

describe("whatsapp team number", () => {
  it("is the Cloud display number in digits, or null when unset", () => {
    assert.equal(whatsappCurrentNumber({ WHATSAPP_DISPLAY_NUMBER: "+1 (555) 000-1111" }), "15550001111");
    assert.equal(whatsappCurrentNumber({}), null);
  });
});
