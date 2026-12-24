import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { maxHeadingLevel } from "@yomilo/rules/max-heading-level";
import { strict } from "@yomilo/rules/strict";

test("strict keeps features and can be spread with further rules", () => {
  const source = "#### 深い見出し\n\n- [x] ~~済~~\n";
  expect(createYomilo({ directives: [], rules: strict }).check(source).problems).toEqual([]);
  const limited = createYomilo({ directives: [], rules: [...strict, maxHeadingLevel(3)] });
  expect(limited.check(source).problems.map((item) => item.plugin)).toEqual(["max-heading-level"]);
});
