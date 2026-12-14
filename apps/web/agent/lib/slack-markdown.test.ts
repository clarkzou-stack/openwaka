import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linkifySlackMarkdown } from "./slack-markdown";

describe("linkifySlackMarkdown", () => {
  it("wraps bare URLs adjacent to Chinese full-width punctuation", () => {
    const input =
      "报告做好了：https://openwaka.ai/p/c9c087f6-f578-4bed-9a59-3de7e051a5ba，Excel 明细也发给你了。AIsa 花费 US$0.065。";
    const expected =
      "报告做好了：[https://openwaka.ai/p/c9c087f6-f578-4bed-9a59-3de7e051a5ba](https://openwaka.ai/p/c9c087f6-f578-4bed-9a59-3de7e051a5ba)，Excel 明细也发给你了。AIsa 花费 US$0.065。";
    assert.equal(linkifySlackMarkdown(input), expected);
    assert.equal(linkifySlackMarkdown(expected), expected);
  });

  it("handles full-width parentheses, CJK characters directly touching URLs, and English punctuation", () => {
    assert.equal(
      linkifySlackMarkdown("报告做好了：https://openwaka.ai/p/0fe6f993（两个 Excel 也发给你了）"),
      "报告做好了：[https://openwaka.ai/p/0fe6f993](https://openwaka.ai/p/0fe6f993)（两个 Excel 也发给你了）",
    );
    assert.equal(
      linkifySlackMarkdown("点击https://openwaka.ai/p/abc查看报告。"),
      "点击[https://openwaka.ai/p/abc](https://openwaka.ai/p/abc)查看报告。",
    );
    assert.equal(
      linkifySlackMarkdown("See (https://example.com/a_(b))."),
      "See ([https://example.com/a_(b)](https://example.com/a_%28b%29)).",
    );
    assert.equal(
      linkifySlackMarkdown("**https://openwaka.ai/p/abc?x=1&y=2#top**!"),
      "**[https://openwaka.ai/p/abc?x=1&y=2#top](https://openwaka.ai/p/abc?x=1&y=2#top)**!",
    );
  });

  it("preserves existing Markdown links, images, angle-bracket autolinks, and reference definitions", () => {
    const input = [
      "完整拆解在 [这份文档](https://openwaka.ai/p/63409ae4)，附件见 [report.pdf](<https://openwaka.ai/api/docs/1/pdf>)。",
      "Also ![Chart](https://cdn.example.com/a.png), [see https://example.com](https://other.example.com), and <https://example.com/auto>.",
      "",
      "[ref]: https://example.com/ref",
    ].join("\n");
    assert.equal(linkifySlackMarkdown(input), input);
  });

  it("does not touch URLs inside inline code spans or fenced code blocks", () => {
    const input = [
      "Inline `https://openwaka.ai/p/inline` and ``https://openwaka.ai/p/double`` stay literal.",
      "",
      "```bash",
      "curl https://openwaka.ai/p/fenced",
      "```",
      "",
      "~~~",
      "https://openwaka.ai/p/tilde",
      "~~~",
      "",
      "Outside: https://openwaka.ai/p/outside",
    ].join("\n");
    const expected = input.replace(
      "Outside: https://openwaka.ai/p/outside",
      "Outside: [https://openwaka.ai/p/outside](https://openwaka.ai/p/outside)",
    );
    assert.equal(linkifySlackMarkdown(input), expected);
  });

  it("stops before Markdown table pipes and backslashes", () => {
    assert.equal(
      linkifySlackMarkdown("|报告|https://openwaka.ai/p/abc|备注|"),
      "|报告|[https://openwaka.ai/p/abc](https://openwaka.ai/p/abc)|备注|",
    );
    assert.equal(
      linkifySlackMarkdown("链接 https://openwaka.ai/p/abc\\n下一行"),
      "链接 [https://openwaka.ai/p/abc](https://openwaka.ai/p/abc)\\n下一行",
    );
  });

  it("ignores malformed or word-prefixed URLs", () => {
    assert.equal(linkifySlackMarkdown("foohttps://example.com and https:// and http://localhost/ok"),
      "foohttps://example.com and https:// and [http://localhost/ok](http://localhost/ok)");
  });
});
