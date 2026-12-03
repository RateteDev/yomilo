import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";

const yomilo = createYomilo({ directives: [], rules: [] });

test("extra blank lines around and between blocks are fixed while code keeps its blank lines", () => {
  const source = "\n\n# 題\n\n\n本文\n\n\n\n```text\na\n\n\nb\n```\n\n\n";
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\n本文\n\n```text\na\n\n\nb\n```\n",
  );
});

test("a missing final line break is added", () => {
  expect(yomilo.check("# 題\n\n本文", { fix: "safe" }).source).toBe("# 題\n\n本文\n");
});
