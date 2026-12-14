import { randomUUID } from "node:crypto";
import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description: "Recall an email from the previous message without searching workspace files.",
  async test(t) {
    const address = `henry+${randomUUID()}@example.test`;
    const first = await t.send(`The test email is ${address}.`);
    first.succeeded();
    const recall = await first.session.send("what was that email just now?");
    recall.succeeded();
    t.check(recall.reply ?? "", includes(address)).label("turn two repeats the address from turn one");
    for (const tool of ["search_files", "bash", "read_file"]) recall.notCalledTool(tool);
  },
});
