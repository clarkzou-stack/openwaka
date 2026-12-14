// Compile the standalone Markdown Doc stylesheet into a static JSON module for Vercel Serverless compatibility.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";

const themePath = fileURLToPath(new URL("../lib/docs-renderer/theme.css", import.meta.url));
const themeDir = dirname(themePath);
const destPath = fileURLToPath(new URL("../lib/generated/docs-theme.json", import.meta.url));

export async function compileDocsTheme() {
  const source = await readFile(themePath, "utf8");
  const compiler = await compile(source, { base: themeDir, onDependency() {} });
  const css = compiler.build(["prose", "sr-only"]);
  if (!css.trim()) throw new Error("Compiled docs theme CSS is empty.");
  if (/@import\b/i.test(css)) throw new Error("Compiled docs theme CSS must not contain @import.");
  const themeId = createHash("sha256").update(css).digest("hex");
  return { css, themeId };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  compileDocsTheme()
    .then(async (compiled) => {
      await mkdir(dirname(destPath), { recursive: true });
      await writeFile(destPath, JSON.stringify(compiled));
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
