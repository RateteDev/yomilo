import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { requireCodeLanguage } from "@yomilo/rules/require-code-language";

const yomilo = createYomilo({ directives: [], rules: [requireCodeLanguage] });

test("a code block without a language rejects its block and is fixed to the text language", () => {
  const source = "# 題\n\n- 項目\n\n  ```\n  x\n  ```\n";
  expect(yomilo.check(source).segments.map((segment) => segment.type)).toEqual([
    "block",
    "rejected",
  ]);
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\n- 項目\n\n  ```text\n  x\n  ```\n",
  );
});
