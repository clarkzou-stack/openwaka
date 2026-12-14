import type { SessionEvent } from "eve/client";
import type { EveEvalContext, EveEvalTurn } from "eve/evals";
import { equals, includes, satisfies } from "eve/evals/expect";

type Language = "en" | "pt-BR" | "zh";

export function hasHanCharacters(text: string) {
  return /\p{Script=Han}/u.test(text);
}

// Short weekday and planning replies should have more markers in their own language.
const markers = {
  en: /^(the|and|on|to|from|with|your|for|is|are|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/,
  "pt-BR": /^(de|da|do|das|dos|em|na|no|os|uma|para|com|que|e|ou|à|às|ao|são|segunda|terça|quarta|quinta|sexta|sábado|domingo|feira|manhã|contato|restaurantes)$/,
};

export function matchesLanguage(text: string, language: Language) {
  if (language === "zh") return hasHanCharacters(text);
  const words = text.normalize("NFC").toLowerCase().match(/\p{L}+/gu) ?? [];
  const count = (pattern: RegExp) => words.filter((word) => pattern.test(word)).length;
  const expected = count(markers[language]);
  return expected >= 2 && expected > count(markers[language === "en" ? "pt-BR" : "en"]);
}

// Web chat also displays streamed text and narration before the final reply.
export function turnHasHan(events: readonly SessionEvent[]) {
  const textParts = new Set<string>();
  let visible = "";
  for (const event of events) {
    if (event.type === "content.delta") {
      if (event.data.kind === "text") textParts.add(event.data.partId);
      if (textParts.has(event.data.partId)) visible += event.data.delta;
    } else if (event.type === "content.completed" && event.data.kind === "text" && typeof event.data.value === "string") {
      visible += event.data.value;
    }
  }
  return hasHanCharacters(visible);
}

export function checkReply(t: EveEvalContext, turn: EveEvalTurn, language: Language) {
  const finalReply = turn.reply ?? "";
  t.check(finalReply, includes(/\S/u)).label("non-empty reply");
  t.check(finalReply, satisfies((text: string) => matchesLanguage(text, language), `reply in ${language}`));

  if (language !== "zh") {
    t.check(turnHasHan(turn.events), equals(false)).label("no Han in visible text");
  }
}
