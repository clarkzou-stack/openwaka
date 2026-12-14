import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { resolveFontCssPath } from "./doc-pdf";

test("resolveFontCssPath finds the bundled Noto Sans SC stylesheet on disk", () => {
  const resolved = resolveFontCssPath();
  assert.equal(typeof resolved, "string");
  assert.ok(resolved && existsSync(resolved), "expected font CSS file to exist");
});

test("resolveFontCssPath finds traced node_modules files without calling require.resolve", async () => {
  const root = await mkdtemp(join(tmpdir(), "doc-pdf-font-"));
  try {
    const css = join(root, "node_modules", "@fontsource-variable", "noto-sans-sc", "index.css");
    await mkdir(join(root, "node_modules", "@fontsource-variable", "noto-sans-sc"), { recursive: true });
    await writeFile(css, "@font-face {}");
    const resolved = resolveFontCssPath(root, () => {
      throw new Error("should not call require.resolve when file exists under cwd");
    });
    assert.equal(resolved, css);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("resolveFontCssPath ignores non-string or missing bundler resolve results", async () => {
  const empty = await mkdtemp(join(tmpdir(), "doc-pdf-empty-"));
  try {
    assert.equal(resolveFontCssPath(empty, () => undefined), undefined);
    assert.equal(resolveFontCssPath(empty, () => 42), undefined);
    assert.equal(resolveFontCssPath(empty, () => join(empty, "missing.css")), undefined);
    assert.equal(resolveFontCssPath(empty, () => {
      throw new Error("not found");
    }), undefined);
  } finally {
    await rm(empty, { recursive: true, force: true });
  }
});
