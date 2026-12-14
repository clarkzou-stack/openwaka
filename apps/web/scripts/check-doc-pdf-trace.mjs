import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const manifest = join(dirname(require.resolve("playwright-core/package.json")), "browsers.json");
const fontCss = require.resolve("@fontsource-variable/noto-sans-sc/index.css");
const tracePath = resolve(process.env.WAKA_NEXT_DIST_DIR || ".next", "server/app/api/docs/[docId]/pdf/route.js.nft.json");
const { files } = JSON.parse(await readFile(tracePath, "utf8"));
const traced = new Set(files.map((file) => resolve(dirname(tracePath), file)));

if (!traced.has(manifest)) {
  throw new Error("Docs PDF output trace is missing Playwright's browsers.json");
}
if (!traced.has(fontCss)) {
  throw new Error("Docs PDF output trace is missing @fontsource-variable/noto-sans-sc/index.css");
}
