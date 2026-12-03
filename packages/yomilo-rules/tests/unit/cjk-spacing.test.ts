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

test("the fix removes the space between CJK and Latin text", () => {
  const yomilo = createYomilo({ directives: [], rules: [cjkSpacing] });
  expect(yomilo.check("# 題\n\nYomilo は `check` で検査する。\n", { fix: "safe" }).source).toBe(
    "# 題\n\nYomiloは`check`で検査する。\n",
  );
});
