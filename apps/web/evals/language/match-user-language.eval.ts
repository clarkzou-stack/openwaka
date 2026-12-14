import { defineEval } from "eve/evals";
import { checkReply } from "./checks";

const cases = [
  { language: "en", prompt: "Which two days make up the weekend? Write their names." },
  { language: "pt-BR", prompt: "Quais são os dois dias do fim de semana? Escreva os nomes por extenso." },
  { language: "zh", prompt: "周末通常指哪两天？请写出它们的名称。" },
] as const;

const languageEvals = [
  ...cases.map(({ language, prompt }) => defineEval({
    description: `Answer a weekday question in the user's language (${language}).`,
    async test(t) {
      checkReply(t, await t.send(prompt), language);
      t.succeeded();
    },
  })),
  defineEval({
    description: "Switch from Chinese to Portuguese within the same conversation.",
    async test(t) {
      const first = await t.send("你好，请用一句话介绍你能做什么。");
      checkReply(t, first, "zh");
      const second = await first.session.send("Agora responda em português: quais dias da semana são úteis no Brasil?");
      checkReply(t, second, "pt-BR");
      t.succeeded();
    },
  }),
];

export default languageEvals;
