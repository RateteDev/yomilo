import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { cjkSpacing } from "@yomilo/rules/cjk-spacing";
import * as engine from "@yomilo/wasm";

test("a space between CJK and Latin text rejects the paragraph that holds it", () => {
  const yomilo = createYomilo({ engine, directives: [], rules: [cjkSpacing] });
  const result = yomilo.check("# 題\n\nYomilo は便利です。\n");
  expect(result.segments.map((segment) => segment.content.kind)).toEqual(["block", "rejected"]);
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["cjk-spacing", 3],
  ]);
});
