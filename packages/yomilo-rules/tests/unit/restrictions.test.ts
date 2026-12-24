import { expect, test } from "bun:test";
import { createYomilo, type RulePlugin } from "@yomilo/core";
import { callout } from "@yomilo/directives/callout";
import { flatContainers } from "@yomilo/rules/flat-containers";
import { maxHeadingLevel } from "@yomilo/rules/max-heading-level";
import { noBareUrl } from "@yomilo/rules/no-bare-url";
import { noHtml } from "@yomilo/rules/no-html";
import { noStrikethrough } from "@yomilo/rules/no-strikethrough";
import { noTaskList } from "@yomilo/rules/no-task-list";
import { noUnevenTable } from "@yomilo/rules/no-uneven-table";
import { noUnpairedMarks } from "@yomilo/rules/no-unpaired-marks";

const cases: [RulePlugin, string, string][] = [
  [maxHeadingLevel(3), "### 三\n", "- 項目\n- #### 四\n"],
  [noBareUrl, "[x](https://example.com)\n", "前\nhttps://example.com\n"],
  [noHtml, "a < b `<br>` \\<br>\n", "前\na<br>b\n"],
  [noStrikethrough, "~\n", "前\n**~~a~~**\n"],
  [noTaskList, "- a\n", "- a\n- [ ] b\n"],
  [noUnpairedMarks, "**a** \\*\\* `**`\n", "前\n**重要な次\n"],
  [noUnevenTable, "| a |\n|---|\n| 1 |\n", "| a | b |\n|---|---|\n| 1 |\n"],
  [flatContainers, "> a\n>\n> - b\n", ':::callout{type="note" label="L"}\n## 題\n:::\n'],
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
