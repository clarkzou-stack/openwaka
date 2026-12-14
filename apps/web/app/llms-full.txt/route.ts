import { llmsFullTxt } from "@/lib/product-docs";

/** Every published Docs article's Markdown in one file, beside /llms.txt. */
export const dynamic = "force-static";

export function GET() {
  return new Response(llmsFullTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
