import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import { codeGroup } from "@yomilo/directives/code-group";
import { createHtmlRenderer } from "@yomilo/html";
import { unifyMarkdownStyle } from "@yomilo/rules/unify-markdown-style";

const yomilo = createYomilo({ directives: [codeGroup], rules: [unifyMarkdownStyle] });

test("safe spellings are fixed to one form", () => {
  const source =
    "# 題 #\n\n*   項目\n* 項目\n\n***\n\n前  \n中\\\n後\n\n~~~ts\nconst a = ```;\n~~~\n\n> + 引用\n> + 引用\n";
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(
    "# 題\n\n- 項目\n- 項目\n\n---\n\n前\n中\n後\n\n````ts\nconst a = ```;\n````\n\n> - 引用\n> - 引用\n",
  );
});

test("code metadata is removed only by unsafe fixes and labels in a code group stay", () => {
  const group = ":::code-group\n```bash npm\nx\n```\n:::\n";
  const source = `\`\`\`ts title=a\nx\n\`\`\`\n\n${group}`;
  expect(yomilo.check(source, { fix: "safe" }).source).toBe(source);
  expect(yomilo.check(source, { fix: "unsafe" }).source).toBe(`\`\`\`ts\nx\n\`\`\`\n\n${group}`);
});

test("spellings without a fix are reported where they are", () => {
  for (const [source, line] of [
    ["題\n===\n", 1],
    ["a\n_b_\n", 2],
    ["1. a\n3. b\n", 2],
    ["a ``b``\n", 1],
    ["    code\n", 1],
    ["-   a\n\n    b\n", 1],
  ] as const) {
    expect(yomilo.check(source).problems.map((item) => item.span?.start.line)).toEqual([line]);
  }
});

test("spellings that carry meaning are left alone", () => {
  const source = '# C#\n\n``a`b`` [x](https://example.com "t")\n\n1. a\n2. b\n    ※ 補足\n3. c\n';
  expect(yomilo.check(source).problems).toEqual([]);
});

test("safe fixes never change what is drawn", async () => {
  const plain = createYomilo({ directives: [], rules: [] });
  const toHtml = createHtmlRenderer(plain, {});
  const draw = async (source: string) =>
    toHtml(await plain.prepare(plain.check(source).segments)).html;
  for (const source of [
    "* 買う物\n\n- 別の一覧\n",
    "> * 一\n>\n> + 二\n",
    "# 題 #\n\n+   一\n+   二\n",
    "前  \n中\\\n後\n",
    "- a\n\\\n  b\n",
    "~~~ts\nx ``` y\n~~~\n",
    "段落\n***\n",
    "***\n\n本文\n\n---\n",
    "* ---\n",
    "- ***\n",
  ]) {
    const fixed = yomilo.check(source, { fix: "safe" }).source;
    expect([source, await draw(fixed)]).toEqual([source, await draw(source)]);
  }
});
