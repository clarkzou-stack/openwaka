import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site";

// Block AI training/scraping bots from user-shared Docs (/p/) while keeping User-agent: *
// able to reach /p/ so search engines read X-Robots-Tag: noindex (instead of indexing bare
// URLs or keeping stale entries) and chat apps (Slack, WhatsApp) preserve link previews.
const AI_TRAINING_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "CCBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Bytespider",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "Amazonbot",
  "Meta-ExternalAgent",
  "FacebookBot",
  "Diffbot",
  "cohere-ai",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: "/api/" },
      { userAgent: AI_TRAINING_BOTS, allow: "/", disallow: ["/api/", "/p/"] },
    ],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
