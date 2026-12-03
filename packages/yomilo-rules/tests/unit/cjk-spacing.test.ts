import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { cjkSpacing } from "@yomilo/rules/cjk-spacing";

test("a space between CJK and Latin text rejects the paragraph that holds it", () => {
  const yomilo = createYomilo({ directives: [], rules: [cjkSpacing] });
  const result = yomilo.check("# 題\n\nYomilo は便利です。\n");
  expect(result.segments.map((segment) => segment.content.kind)).toEqual(["block", "rejected"]);
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["cjk-spacing", 3],
  ]);
});

test("the fix removes spaces between CJK and plain Latin words, code, emphasis and links", () => {
  const yomilo = createYomilo({ directives: [], rules: [cjkSpacing] });
  const source = "# 題\n\nYomilo は `check` で **Bun** と [Node.js](https://nodejs.org) を使う。\n";
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\nYomiloは`check`で**Bun**と[Node.js](https://nodejs.org)を使う。\n",
  );
});

test("spaces beside mentions, tags and paths and ideographic spaces stay", () => {
  const yomilo = createYomilo({ directives: [], rules: [cjkSpacing] });
  const source = "# 題\n\n@owner こんな感じ。#yomilo で探し、./src を見る。日本語\u3000English\n";
  expect(yomilo.check(source, { fix: "safe" }).fixes).toEqual([]);
});
