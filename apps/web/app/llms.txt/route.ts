import { llmsTxt } from "@/lib/product-docs";
import { SITE_ORIGIN } from "@/lib/site";

/** https://llmstxt.org: the published Docs articles, grouped, each with its Markdown address. */
export const dynamic = "force-static";

export function GET() {
  return new Response(llmsTxt(SITE_ORIGIN), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
