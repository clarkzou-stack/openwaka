import { docHref } from "@/lib/landing-path";
import { articleMarkdown, publishedArticle } from "@/lib/product-docs";
import { SITE_ORIGIN } from "@/lib/site";

/**
 * `/docs/<id>.md`: an article as Markdown, in English only (`/zh/docs/<id>.md` is a 404), the same text as its Copy Markdown
 * button. proxy.ts rewrites the public address
 * here (lib/landing-path.ts docsMarkdownRewrite) and answers a request for this internal path with a 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; topic: string }> }) {
  const { locale, topic } = await params;
  const article = publishedArticle(topic);
  if (locale !== "en" || !article) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(articleMarkdown(article), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      // The article page is the address search engines should list.
      Link: `<${SITE_ORIGIN}${docHref(article.id)}>; rel="canonical"`,
    },
  });
}
