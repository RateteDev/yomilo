import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { unifyBlankLines } from "@yomilo/rules/unify-blank-lines";

const yomilo = createYomilo({ directives: [], rules: [unifyBlankLines] });

test("extra blank lines around and between blocks are fixed while code keeps its blank lines", () => {
  const source = "\n\n# 題\n\n\n本文\n\n\n\n```text\na\n\n\nb\n```\n\n\n";
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\n本文\n\n```text\na\n\n\nb\n```\n",
  );
});

test("a missing final line break is added", () => {
  expect(yomilo.check("# 題\n\n本文", { fix: "safe" }).source).toBe("# 題\n\n本文\n");
});

test("blank lines are reported with their position without rejecting a block", () => {
  const result = yomilo.check("# 題\n\n\n本文\n");
  expect(result.segments.map((segment) => segment.type)).toEqual(["block", "block"]);
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["unify-blank-lines", 1],
  ]);
});
