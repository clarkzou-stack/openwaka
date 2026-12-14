import assert from "node:assert/strict";
import { test } from "node:test";
import config from "../evals.config";
import { hasHanCharacters, matchesLanguage, turnHasHan } from "./checks";

test("the eval config loads during secret-free CI (Eve 1.6.1 --list skips it)", () => {
  assert.equal(config._tag, "EveEvalConfig");
});

test("one Han character fails the scan, including outside the basic multilingual plane", () => {
  assert.ok(hasHanCharacters("Na segunda, entre em contato. 好"));
  assert.ok(hasHanCharacters("Monday 𠀀"));
  assert.equal(hasHanCharacters("Toda segunda de manhã, em São Paulo."), false);
});

test("short replies match the expected language", () => {
  for (const [language, reply] of [
    ["en", "Saturday and Sunday."],
    ["pt-BR", "Sábado e domingo.".normalize("NFD")],
    ["pt-BR", "Reserve meia hora para cada grupo e anote os retornos."],
    ["zh", "星期六和星期日。"],
  ] as const) {
    for (const candidate of ["en", "pt-BR", "zh"] as const) {
      assert.equal(matchesLanguage(reply, candidate), candidate === language);
    }
  }
});

test("empty, punctuation-only and proper-name replies cannot establish a language", () => {
  for (const text of ["  ", "✅", "São Paulo"]) {
    for (const language of ["en", "pt-BR", "zh"] as const) {
      assert.equal(matchesLanguage(text, language), false);
    }
  }
  assert.equal(matchesLanguage("On Monday, contact the restaurants in São Paulo.", "pt-BR"), false);
});

test("a clean final reply cannot hide Han in narration or a partial streamed message", () => {
  const final = { type: "content.completed", data: { partId: "final", kind: "text", phase: "reply", value: "Sábado e domingo." } } as const;
  assert.ok(turnHasHan([
    { type: "content.completed", data: { partId: "early", kind: "text", phase: "narration", value: "你好" } }, final,
  ]));
  assert.ok(turnHasHan([
    { type: "content.delta", data: { partId: "early", kind: "text", delta: "Olá " } },
    { type: "content.delta", data: { partId: "early", delta: "好" } }, final,
  ]));
  assert.equal(turnHasHan([
    { type: "content.delta", data: { partId: "thought", kind: "reasoning", delta: "好" } },
    { type: "content.delta", data: { partId: "thought", delta: "好" } }, final,
  ]), false);
});
