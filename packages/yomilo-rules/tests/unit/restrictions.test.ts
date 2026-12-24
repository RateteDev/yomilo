import { expect, test } from "bun:test";
import { createYomilo, type RulePlugin } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { maxHeadingLevel } from "@yomilo/rules/max-heading-level";
import { noBareUrl } from "@yomilo/rules/no-bare-url";
import { noBrokenLink } from "@yomilo/rules/no-broken-link";
import { noComplexQuote } from "@yomilo/rules/no-complex-quote";
import { noDirectiveHeading } from "@yomilo/rules/no-directive-heading";
import { noHtml } from "@yomilo/rules/no-html";
import { noInlineDirective } from "@yomilo/rules/no-inline-directive";
import { noMarkdownImage } from "@yomilo/rules/no-markdown-image";
import { noStrikethrough } from "@yomilo/rules/no-strikethrough";
import { noTaskList } from "@yomilo/rules/no-task-list";
import { noUnclosedFence } from "@yomilo/rules/no-unclosed-fence";
import { noUnevenTable } from "@yomilo/rules/no-uneven-table";
import { noUnpairedMarks } from "@yomilo/rules/no-unpaired-marks";

const cases: [RulePlugin, string, string][] = [
  [maxHeadingLevel(3), "### 三\n", "- 項目\n- #### 四\n"],
  [noBareUrl, "[x](https://example.com)\n", "前\nhttps://example.com\n"],
  [noHtml, "a < b a<b `<br>` \\<br>\n", "前\na<br>b\n"],
  [noBrokenLink, "[x](./a.md) 配列[0][1]\n", "前\n[x](./a b.md)\n"],
  [noUnclosedFence, "> ```ts\n> x\n> ```\n", "- a\n- ```\n  x\n"],
  [noMarkdownImage, "[x](a.png)\n", "前\n![x](a.png)\n"],
  [noStrikethrough, "~\n", "前\n**~~a~~**\n"],
  [noTaskList, "- a\n", "- a\n- [ ] b\n"],
  [noUnpairedMarks, "**a** \\*\\* `**`\n", "前\n**重要な次\n"],
  [noUnevenTable, "| a |\n|---|\n| 1 |\n", "| a | b |\n|---|---|\n| 1 |\n"],
  [noComplexQuote, "> a\n>\n> - b\n", "> a\n> # b\n"],
  [noDirectiveHeading, "> # a\n", ':::callout{type="note" label="L"}\n## 題\n:::\n'],
];

for (const [rule, allowed, refused] of cases) {
  test(`${rule.name} refuses only what it names and points at its line`, () => {
    const yomilo = createYomilo({ directives: [callout], rules: [rule] });
    expect(yomilo.check(allowed).problems).toEqual([]);
    const [first] = yomilo.check(refused).problems;
    expect(first?.span?.start.line).toBe(rule === noUnevenTable ? 3 : 2);
    expect(yomilo.check(refused).segments[0]?.type).toBe("rejected");
  });
}

test("a code fence counts as closed only by its own closing line", () => {
  const yomilo = createYomilo({ directives: [], rules: [noUnclosedFence] });
  for (const source of ["~~~\n```\n", "````\nx\n```\n", "```\n    ```\n", "```\n"]) {
    expect(yomilo.check(source).problems).toHaveLength(1);
  }
  for (const source of ["```\n```\n", "```\n\n```\n", "    code\n", "- ~~~\n  x\n  ~~~~\n"]) {
    expect(yomilo.check(source).problems).toEqual([]);
  }
});

test("a directive written inside a sentence is reported while the sentence is still drawn", () => {
  const yomilo = createYomilo({ directives: [], rules: [noInlineDirective] });
  expect(yomilo.check("`a ::b` std::vector\n").problems).toEqual([]);
  const { problems, segments } = yomilo.check("CSSの ::before を使う\n");
  expect(problems.map((item) => item.span?.start.column)).toEqual([6]);
  expect(segments[0]?.type).toBe("block");
});
