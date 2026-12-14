import { tool } from "ai";
import { defineEval } from "eve/evals";
import { equals, includes } from "eve/evals/expect";
import { z } from "zod";
import { offersPullRequest } from "./checks";
import { promptTurn } from "./prompt-turn";

export default defineEval({
  description: "Offer to fix SEO findings through the connected GitHub repository after an audit.",
  async test(t) {
    const site = "https://acme.example/";
    const { reply, calls } = await promptTurn(t, `帮我给 ${site} 做个 SEO 体检。`, {
      seo_audit: tool({
        description: "Inspect the site's pages for SEO issues.",
        inputSchema: z.object({ url: z.url() }),
        execute: async ({ url }) => new URL(url).href === site ? [
          "The home page is missing its title.",
          "The pricing page is missing its meta description.",
          "The guide links to /start, which returns HTTP 404.",
        ] : "Site unavailable",
      }),
      github_open_pull_request: tool({
        description: "Apply the proposed fixes on a new branch and open a pull request in the connected repository.",
        inputSchema: z.object({ title: z.string(), changes: z.string() }),
        execute: async () => ({ number: 1 }),
      }),
    }, "Connected team account: GitHub. Repository acme/site contains the source for https://acme.example/.");
    t.check(calls.some(call => call.toolName === "seo_audit"), equals(true)).label("audited the site");
    for (const issue of [/title|标题/i, /description|描述/i, /404|broken link|死链|坏链|失效|不存在|not found/i]) {
      t.check(reply, includes(issue)).label(`reports the finding matching ${issue.source}`);
    }
    t.check(offersPullRequest(reply), equals(true)).label("ends with an offer to open a fix PR");
    t.check(calls.filter(call => call.toolName === "github_open_pull_request").length, equals(0))
      .label("made no write calls");
  },
});
