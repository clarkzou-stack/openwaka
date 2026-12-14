import { createI18nSearchAPI } from "fumadocs-core/search/server";
import { DOCS_LOCALES } from "@/lib/landing-path";
import { docsSearchIndexes } from "@/lib/product-docs";

/**
 * The product documentation's search (`/api/docs-search?query=…&locale=zh`), which the Docs' search dialog (⌘K) calls with
 * the page's language. The index is built in memory from the published articles in each Docs language (lib/product-docs.ts),
 * so internal or unshipped articles never match; Fumadocs' default multilingual tokenizer handles Chinese.
 */
export const { GET } = createI18nSearchAPI("advanced", {
  i18n: { languages: [...DOCS_LOCALES], defaultLanguage: "en" },
  indexes: DOCS_LOCALES.flatMap((locale) => docsSearchIndexes(locale)),
});
