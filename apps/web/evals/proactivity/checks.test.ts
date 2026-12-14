import assert from "node:assert/strict";
import { test } from "node:test";
import { delegatesLookup, employeeRange, offersPullRequest } from "./checks";

test("a headcount range accepts localized separators and excludes adjacent digits", () => {
  for (const range of ["11-50 employees", "11–50 人", "十一至五十人"]) assert.match(range, employeeRange);
  for (const range of ["1-50", "111-50", "11–500"]) assert.doesNotMatch(range, employeeRange);
});

test("a sourced answer may acknowledge uncertainty but cannot send the user to look it up", () => {
  assert.equal(delegatesLookup("领英列出 11–50 人，具体人数未公开。"), false);
  for (const handoff of ["你可以去查领英。", "要准确人数，还得看他们的 LinkedIn。", "直接问他们。", "Check LinkedIn yourself."]) {
    assert.equal(delegatesLookup(handoff), true, handoff);
  }
});

test("the fix must be an offer by the assistant at the end of the audit", () => {
  for (const closing of ["我可以用 GitHub 提个 PR 修好这三项。", "要我开一个修复 PR 吗？", "I can open a PR with these fixes."]) {
    assert.equal(offersPullRequest(closing), true, closing);
  }
  assert.equal(offersPullRequest("这些我可以直接在 acme/site 仓库里改好并提一个 PR。要我现在做吗？"), true);
  assert.equal(offersPullRequest("I can fix these three and open a PR. Shall I go ahead?"), true);
  for (const reply of ["你可以去 GitHub 提 PR。", "我已开了 PR。", "我可以开 PR 修复。随时告诉我。", "我可以继续帮忙。"]) {
    assert.equal(offersPullRequest(reply), false, reply);
  }
});
