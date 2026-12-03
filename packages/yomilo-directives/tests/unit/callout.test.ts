import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";

test("a callout with an unknown type is rejected at the type attribute", () => {
  const yomilo = createYomilo({ directives: [callout], rules: [] });
  const result = yomilo.check(':::callout{type="tip"}\n本文\n:::\n');
  expect(result.segments[0]?.content.kind).toBe("rejected");
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.column])).toEqual([
    ["callout", 17],
  ]);
});

test("a callout type that starts only one known type is fixed to it", () => {
  const yomilo = createYomilo({ directives: [callout], rules: [] });
  expect(yomilo.fix(":::callout{type=warn}\n本文\n:::\n").source).toBe(
    ':::callout{type="warning"}\n本文\n:::\n',
  );
});

test("a callout type that names no known type is left for the check", () => {
  const yomilo = createYomilo({ directives: [callout], rules: [] });
  expect(yomilo.fix(':::callout{type="tip"}\n本文\n:::\n').fixes).toEqual([]);
});
