import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createOrganizationRetryingSlugCollision, organizationSlug } from "./org-slug";

describe("organizationSlug", () => {
  it("slugifies ascii and appends the suffix", () => {
    assert.equal(organizationSlug("Acme Corp", "ab12"), "acme-corp-ab12");
    assert.equal(organizationSlug("Hello, World!", "zz99"), "hello-world-zz99");
    assert.equal(organizationSlug("Café Team", "ab12"), "cafe-team-ab12");
    assert.equal(organizationSlug("A---B", "ab12"), "a-b-ab12");
  });

  it("falls back to the random part for chinese and empty names", () => {
    assert.equal(organizationSlug("星河", "ab12"), "ab12");
    assert.equal(organizationSlug("   ", "ab12"), "ab12");
    assert.equal(organizationSlug("！！", "ab12"), "ab12");
  });

  it("retries once on the create collision code and stops after the second attempt", async () => {
    const suffixes = ["aaaa", "bbbb", "cccc"];
    let index = 0;
    const slugs: string[] = [];
    const result = await createOrganizationRetryingSlugCollision(
      async (slug) => {
        slugs.push(slug);
        return { error: { code: "ORGANIZATION_ALREADY_EXISTS" }, data: null };
      },
      "星河",
      () => suffixes[index++] ?? "dddd",
    );
    assert.deepEqual(slugs, ["aaaa", "bbbb"]);
    assert.equal(result.error && (result.error as { code: string }).code, "ORGANIZATION_ALREADY_EXISTS");
  });

  it("also retries the check-slug collision code, and does not retry other errors", async () => {
    let takenCalls = 0;
    await createOrganizationRetryingSlugCollision(
      async () => {
        takenCalls += 1;
        return takenCalls === 1
          ? { error: { code: "ORGANIZATION_SLUG_ALREADY_TAKEN" } }
          : { error: null, data: { id: "org_1" } };
      },
      "Northwind",
      () => (takenCalls === 0 ? "aaaa" : "bbbb"),
    );
    assert.equal(takenCalls, 2);

    let otherCalls = 0;
    const other = await createOrganizationRetryingSlugCollision(
      async () => {
        otherCalls += 1;
        return { error: { code: "YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION" } };
      },
      "Northwind",
      () => "aaaa",
    );
    assert.equal(otherCalls, 1);
    assert.equal(
      other.error && (other.error as { code: string }).code,
      "YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION",
    );
  });

  it("keeps the suffix when the ascii part is long or the suffix is short", () => {
    assert.equal(organizationSlug("a".repeat(40), "abcd"), `${"a".repeat(32)}-abcd`);
    assert.equal(organizationSlug("Team", "ab-12"), "team-ab12");
    assert.equal(organizationSlug("Team", "ab"), "team-abxx");
    assert.equal(organizationSlug("星河", ""), "xxxx");
  });
});
