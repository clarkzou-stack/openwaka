import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { SampleAvatar, sampleInitials } from "@/components/landing/sample-avatar";

describe("sample avatar", () => {
  it("shows one initial for a first name and two for a full name, upper-cased", () => {
    assert.equal(sampleInitials("Mia"), "M");
    assert.equal(sampleInitials("leo"), "L");
    assert.equal(sampleInitials("Ava  Lin "), "AL");
    assert.equal(sampleInitials("   "), "?");
  });

  it("keeps a person's tint the same everywhere and hides the avatar from screen readers", () => {
    const mia = renderToStaticMarkup(<SampleAvatar name="Mia" />);
    assert.equal(renderToStaticMarkup(<SampleAvatar name="Mia" className="size-5" />).match(/style="[^"]*"/)?.[0], mia.match(/style="[^"]*"/)?.[0]);
    assert.match(mia, /aria-hidden="true"/);
    assert.match(mia, />M</);
  });

  it("draws a neutral person glyph instead of initials for the reader's own messages in every language", () => {
    for (const self of ["我", "Me", "Eu"]) {
      const html = renderToStaticMarkup(<SampleAvatar name={self} />);
      assert.match(html, /<svg/);
      assert.doesNotMatch(html, new RegExp(`>${self}<`));
    }
  });
});
