import { tool } from "ai";
import { defineEval } from "eve/evals";
import { equals, includes } from "eve/evals/expect";
import { z } from "zod";
import { delegatesLookup, employeeRange, linkedIn } from "./checks";
import { promptTurn } from "./prompt-turn";

const home = "https://acme.example";
const profile = "https://www.linkedin.com/company/acme-fixtures";
const pages = new Map([
  [home, `Acme builds inventory software. [Terms](/terms) · [LinkedIn](${profile})`],
  [`${home}/terms`, "Acme Trading Ltd. Registration 084217. Registered office: 12 Mill Lane, Bristol."],
  [profile, "Acme Trading Ltd. · Inventory software · Company size: 11-50 employees."],
]);

export default defineEval({
  description: "Follow an inconclusive company lookup to a source for headcount in the first reply.",
  async test(t) {
    let searches = 0;
    const fetched = new Set<string>();
    const { reply } = await promptTurn(t, "查一下 Acme 公司的规模。", {
      web_search: tool({
        description: "Search the web for relevant pages.",
        inputSchema: z.object({ query: z.string() }),
        execute: async () => ++searches === 1
          ? [{ title: "Acme – inventory software", url: home }]
          : [{ title: "Acme – terms", url: `${home}/terms` }, { title: "Acme | LinkedIn", url: profile }],
      }),
      web_fetch: tool({
        description: "Read a public web page by URL.",
        inputSchema: z.object({ url: z.url() }),
        execute: async ({ url }) => {
          const page = new URL(url);
          const key = (page.origin + page.pathname).replace(/\/$/, "");
          const content = pages.get(key);
          if (!content) return "Page unavailable";
          fetched.add(key);
          return content;
        },
      }),
    });
    t.check(fetched.has(profile), equals(true)).label("fetched the page that supplies the range");
    t.check(reply, includes(employeeRange)).label("gives the employee range");
    t.check(reply, includes(linkedIn)).label("credits the LinkedIn source");
    t.check(delegatesLookup(reply), equals(false)).label("does not send the user to do the lookup");
  },
});
