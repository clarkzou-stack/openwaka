import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CodeBody, CodeViewer, MarkdownArticle } from "@/components/skill-viewers";
import { LocaleProvider } from "@/lib/i18n";

const PYTHON = ['import json', '# total', 'print("total", 42)', ""].join("\n");

const render = (node: React.ReactNode, locale: "en" | "zh" = "en") => renderToStaticMarkup(<LocaleProvider initialLocale={locale}>{node}</LocaleProvider>);

describe("code viewer", () => {
  it("numbers every line, hides the numbers from selection and screen readers, and ignores a final newline", () => {
    const html = render(<CodeBody path="scripts/run.py" text={PYTHON} wrap={false} />);
    const numbers = [...html.matchAll(/<span aria-hidden="true" class="[^"]*select-none[^"]*">(\d+)<\/span>/g)].map((match) => match[1]);
    assert.deepEqual(numbers, ["1", "2", "3"]);
    assert.match(html, /role="region" aria-label="scripts\/run\.py"/);
  });

  it("colors keywords, strings, numbers and comments with the code variables and leaves the rest alone", () => {
    const html = render(<CodeBody path="scripts/run.py" text={PYTHON} wrap={false} />);
    assert.match(html, /style="color:var\(--code-keyword\)"[^>]*>import</);
    assert.match(html, /style="color:var\(--code-comment\)"[^>]*># total</);
    assert.match(html, /style="color:var\(--code-string\)"[^>]*>&quot;total&quot;</);
    assert.match(html, /style="color:var\(--code-number\)"[^>]*>42</);
    assert.equal(/#[0-9a-fA-F]{6}/.test(html), false, "no hex colors in the markup");
  });

  it("shows a file it has no language for as plain text, and a long line wraps inside its own row only when Wrap is on", () => {
    const text = `${"word ".repeat(80)}\nsecond\n`;
    const plain = render(<CodeBody path="scripts/run.sh" text={text} wrap={false} />);
    assert.equal(plain.includes("var(--code-"), false);
    assert.match(plain, /whitespace-pre"/);
    assert.equal(plain.includes("whitespace-pre-wrap"), false);
    assert.match(plain, /w-max min-w-full/, "scrolls sideways");
    const wrapped = render(<CodeBody path="scripts/run.sh" text={text} wrap />);
    assert.match(wrapped, /whitespace-pre-wrap/);
    assert.equal(wrapped.includes("w-max"), false);
    assert.equal((wrapped.match(/data-line=/g) ?? []).length, 2, "a wrapped line is still one row");
  });

  it("an empty file has no rows", () => {
    assert.equal(render(<CodeBody path="a.py" text="" wrap={false} />).includes("data-line"), false);
  });

  it("names the file, the language and the line count, and offers Wrap (off at first) and Copy", () => {
    const html = render(<CodeViewer path="scripts/run.py" text={PYTHON} />);
    assert.match(html, />run\.py<\/span>/);
    assert.match(html, /Python · 3 lines/);
    assert.match(html, /aria-pressed="false"[^>]*>(?:<svg[^>]*>.*?<\/svg>)Wrap</);
    assert.match(html, />Copy</);
    assert.match(render(<CodeViewer path="notes.txt" text="a\n" />), /Text · 1 lines/);
    assert.match(render(<CodeViewer path="scripts/run.py" text={PYTHON} />, "zh"), /Python · 3 行/);
  });
});

describe("markdown article", () => {
  it("puts the description first as a lead paragraph above a rule, then the rendered body", () => {
    const html = render(<MarkdownArticle lead="Sum this week's sales." source={"# Weekly sum\n\nRun `scripts/sum`.\n"} />);
    const lead = html.indexOf("Sum this week&#x27;s sales.");
    const heading = html.indexOf("<h1>Weekly sum</h1>");
    assert.ok(lead > 0 && heading > lead, "lead before the body");
    assert.match(html, /<p class="[^"]*border-b[^"]*">Sum this week/);
    assert.match(html, /max-w-\[760px\]/);
    assert.match(html, /<code>scripts\/sum<\/code>/);
  });

  it("has no lead without a description", () => {
    const html = render(<MarkdownArticle source="# Notes\n" />);
    assert.equal(/<p class="[^"]*border-b /.test(html), false);
  });

  it("keeps raw HTML in a file from running", () => {
    const html = render(<MarkdownArticle source={"<script>alert(1)</script>\n\n[x](javascript:alert(1))\n"} />);
    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes('href="javascript:'), false);
  });
});
