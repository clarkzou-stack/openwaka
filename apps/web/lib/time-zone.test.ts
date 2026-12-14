import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  COMMON_TIME_ZONES,
  canonicalTimeZone,
  defaultTimeZone,
  looksLikeIana,
  matchesTimeZone,
  pickerTimeZoneIds,
  timeZoneOptions,
} from "@/lib/time-zone";

// Use January for a fixed New York standard-time offset independent of when the test runs.
const JANUARY = new Date("2026-01-15T12:00:00Z");

function option(locale: string, id: string) {
  const found = timeZoneOptions(locale, [id], JANUARY)[0];
  assert.ok(found, id);
  return found;
}

describe("timeZoneOptions", () => {
  it("shows the offset as UTC±HH:MM", () => {
    assert.equal(option("zh", "Asia/Shanghai").offset, "UTC+08:00");
    assert.equal(option("en", "America/New_York").offset, "UTC-05:00");
    assert.equal(option("en", "Asia/Kolkata").offset, "UTC+05:30");
    assert.equal(option("en", "UTC").offset, "UTC+00:00");
  });

  it("uses Chinese city names for common zones in zh and the IANA tail otherwise", () => {
    assert.equal(option("zh", "Asia/Shanghai").city, "上海");
    assert.equal(option("en", "Asia/Shanghai").city, "Shanghai");
    assert.equal(option("zh", "America/Argentina/Buenos_Aires").city, "Buenos Aires");
  });

  it("sorts by offset, then city", () => {
    const ids = timeZoneOptions("en", ["Asia/Tokyo", "America/New_York", "UTC", "Asia/Shanghai", "Asia/Hong_Kong"], JANUARY).map(
      (item) => item.id,
    );
    assert.deepEqual(ids, ["America/New_York", "UTC", "Asia/Hong_Kong", "Asia/Shanghai", "Asia/Tokyo"]);
  });
});

describe("matchesTimeZone", () => {
  const shanghai = option("zh", "Asia/Shanghai");
  const kolkata = option("en", "Asia/Kolkata");

  it("matches the city, the IANA id and the localized name", () => {
    assert.ok(matchesTimeZone(shanghai, "上海"));
    assert.ok(matchesTimeZone(shanghai, "shanghai"));
    assert.ok(matchesTimeZone(shanghai, "Asia/Shang"));
    assert.ok(matchesTimeZone(option("en", "America/Los_Angeles"), "los angeles"));
  });

  it("matches offsets written several ways", () => {
    for (const query of ["+8", "utc+8", "UTC+08:00", "gmt+8", "+08:00"]) {
      assert.ok(matchesTimeZone(shanghai, query), query);
    }
    assert.ok(matchesTimeZone(kolkata, "+5:30"));
    assert.ok(!matchesTimeZone(shanghai, "+9"));
  });

  it("needs every word to match", () => {
    assert.ok(matchesTimeZone(shanghai, "asia +8"));
    assert.ok(!matchesTimeZone(shanghai, "asia tokyo"));
    assert.ok(matchesTimeZone(shanghai, "   "));
  });
});

describe("pickerTimeZoneIds", () => {
  it("adds the common zones and extras, swaps legacy names and drops duplicates", () => {
    const ids = pickerTimeZoneIds(["Asia/Calcutta", "Europe/Paris", null], ["Asia/Calcutta", "Asia/Shanghai"]);
    assert.ok(ids.includes("UTC"));
    assert.ok(ids.includes("Asia/Kolkata"));
    assert.ok(!ids.includes("Asia/Calcutta"));
    assert.equal(ids.filter((id) => id === "Europe/Paris").length, 1);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("keeps unknown names out", () => {
    assert.ok(!pickerTimeZoneIds(["Not/AZone"], []).includes("Not/AZone"));
  });

  it("only lists common zones this runtime understands", () => {
    for (const id of COMMON_TIME_ZONES) assert.ok(looksLikeIana(id), id);
    assert.equal(canonicalTimeZone("Asia/Saigon"), "Asia/Ho_Chi_Minh");
    assert.equal(canonicalTimeZone("Asia/Shanghai"), "Asia/Shanghai");
  });
});

describe("defaultTimeZone", () => {
  it("uses the browser zone when the picker lists it, under its current name", () => {
    assert.equal(defaultTimeZone("America/Sao_Paulo", ["America/Sao_Paulo"]), "America/Sao_Paulo");
    assert.equal(defaultTimeZone("Asia/Calcutta", ["Asia/Calcutta"]), "Asia/Kolkata");
  });

  it("falls back to UTC without a usable browser zone, never to Shanghai", () => {
    assert.equal(defaultTimeZone(null), "UTC");
    assert.equal(defaultTimeZone("+08:00"), "UTC");
    assert.equal(defaultTimeZone("Etc/GMT+3", ["America/Sao_Paulo"]), "UTC");
  });
});
