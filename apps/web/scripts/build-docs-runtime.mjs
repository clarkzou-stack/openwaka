import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(join(root, "package.json"));
const outDir = join(root, "public/docs-runtime/v1");

await mkdir(outDir, { recursive: true });
const mermaidDist = join(dirname(require.resolve("mermaid/package.json")), "dist/mermaid.min.js");
await copyFile(mermaidDist, join(outDir, "mermaid.min.js"));

await build({
  absWorkingDir: root,
  entryPoints: ["lib/docs-runtime/v1/ui.ts"],
  outfile: "public/docs-runtime/v1/ui.js",
  platform: "browser",
  target: ["es2022"],
  format: "iife",
  bundle: true,
  minify: true,
});

// Keep the bytes referenced by published documents available at their original URLs.
for (const [file, expected] of Object.entries({
  "ui.js": "5057b9438e53ab302f7c06d60f617c4d181179220c459117cae1071263eacc00",
  "mermaid.min.js": "336df803d87a38b70a01e736e666c8f7601d2ce42f5e47c8fafe5d721074b9a3",
})) {
  const digest = createHash("sha256").update(await readFile(join(outDir, file))).digest("hex");
  if (digest !== expected) throw new Error("Published v1 runtime changed: " + file);
}
