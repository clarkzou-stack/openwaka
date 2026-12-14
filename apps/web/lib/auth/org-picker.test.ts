import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { organizationPickerResult } from "./org-picker";

const rows = [{ id: "org_1", name: "星河", role: "admin" }];

describe("organizationPickerResult", () => {
  it("sends 401 to login without reading the list", () => {
    assert.deepEqual(organizationPickerResult(401, rows), { kind: "login" });
  });

  it("treats only a successful empty list as onboarding", () => {
    assert.deepEqual(organizationPickerResult(200, []), { kind: "onboarding" });
    assert.deepEqual(organizationPickerResult(200, undefined), { kind: "onboarding" });
    assert.deepEqual(organizationPickerResult(200, [{ id: 1, name: "x" }]), { kind: "onboarding" });
  });

  it("keeps a successful list and does not send other statuses to onboarding", () => {
    assert.deepEqual(organizationPickerResult(200, rows), { kind: "list", rows });
    assert.deepEqual(organizationPickerResult(200, [{ id: "org_2", name: "Northwind" }]), {
      kind: "list",
      rows: [{ id: "org_2", name: "Northwind", role: "member" }],
    });
    assert.equal(organizationPickerResult(500, []).kind, "error");
    assert.equal(organizationPickerResult(503, { error: "unavailable" }).kind, "error");
    assert.equal(organizationPickerResult(0, rows).kind, "error");
  });
});