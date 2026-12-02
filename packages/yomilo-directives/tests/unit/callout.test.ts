import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import * as engine from "@yomilo/wasm";

test("a callout with an unknown type is rejected at the type attribute", () => {
  const yomilo = createYomilo({ engine, directives: [callout], rules: [] });
  const result = yomilo.check(':::callout{type="tip"}\n本文\n:::\n');
  expect(result.segments[0]?.content.kind).toBe("rejected");
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.column])).toEqual([
    ["callout", 17],
  ]);
});
