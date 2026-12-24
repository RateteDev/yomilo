import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { noCjkSpacing } from "@yomilo/rules/no-cjk-spacing";

test("a space between CJK and Latin text rejects the paragraph that holds it", () => {
  const yomilo = createYomilo({ directives: [], rules: [noCjkSpacing] });
  const result = yomilo.check("# 題\n\nYomilo は便利です。\n");
  expect(result.segments.map((segment) => segment.type)).toEqual(["block", "rejected"]);
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["no-cjk-spacing", 3],
  ]);
});

test("the fix removes spaces between CJK and plain Latin words, code, emphasis and links", () => {
  const yomilo = createYomilo({ directives: [], rules: [noCjkSpacing] });
  const source = "# 題\n\nYomilo は `check` で **Bun** と [Node.js](https://nodejs.org) を使う。\n";
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\nYomiloは`check`で**Bun**と[Node.js](https://nodejs.org)を使う。\n",
  );
});

test("spaces beside mentions, tags and paths and ideographic spaces stay", () => {
  const yomilo = createYomilo({ directives: [], rules: [noCjkSpacing] });
  const source = "# 題\n\n@owner こんな感じ。#yomilo で探し、./src を見る。日本語\u3000English\n";
  expect(yomilo.check(source, { fix: "safe" }).fixes).toEqual([]);
});

test("spans count UTF-16 units across surrogate pairs and CRLF line breaks", () => {
  const yomilo = createYomilo({ directives: [], rules: [noCjkSpacing] });
  const source = "# 題\n\n😀 Yomilo は便利。\r\n次も Bun だ。\n";
  const spans = yomilo.check(source).problems.map((problem) => problem.fix?.span);
  expect(spans).toEqual([
    { start: { offset: 14, line: 3, column: 10 }, end: { offset: 15, line: 3, column: 11 } },
    { start: { offset: 23, line: 4, column: 3 }, end: { offset: 24, line: 4, column: 4 } },
    { start: { offset: 27, line: 4, column: 7 }, end: { offset: 28, line: 4, column: 8 } },
  ]);
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\n😀 Yomiloは便利。\r\n次もBunだ。\n",
  );
});
