import { expect, test } from "bun:test";
import { createYomilo } from "@yomilo/core";
import type { InlineNode } from "../../src/nodes.ts";
import { block, complete, diagnosticsOf, kinds, standard } from "../utils/support.ts";

test("paragraph soft breaks keep newlines in every line ending style", () => {
  for (const [input, expected] of [
    ["一行目\n二行目\n", "一行目\n二行目"],
    ["一行目\r\n二行目\r\n", "一行目\n二行目"],
    ["first\rsecond\r", "first\nsecond"],
  ] as const) {
    const segments = complete(input);
    expect(segments).toHaveLength(1);
    const paragraph = block(segments[0]);
    expect(paragraph.type).toBe("paragraph");
    if (paragraph.type !== "paragraph") return;
    expect(paragraph.children).toMatchObject([{ type: "text", value: expected }]);
  }
});

test("soft breaks survive inline boundaries and link labels", () => {
  const input =
    "前\n**強い\n強調**\n*斜体\n文字*\n[表示\nhttps://example.com/](https://example.com/)\n`code\nspan`\n後\n";
  const segments = complete(input);
  expect(kinds(segments)).toEqual(["paragraph"]);
  const paragraph = block(segments[0]);
  if (paragraph.type !== "paragraph") return;
  expect(paragraph.children.map((node) => node.type)).toEqual([
    "text",
    "strong",
    "text",
    "emphasis",
    "text",
    "link",
    "text",
    "code",
    "text",
  ]);
  expect(paragraph.children[7]).toMatchObject({ type: "code", value: "code span" });
});

test("independent errors are collected in document order", () => {
  const found = diagnosticsOf("::image{src=figure.png ratio=broken mystery=value zoom=wrong}\n");
  expect(found.map((item) => item.code)).toEqual([
    "invalid-attribute-value",
    "unknown-attribute",
    "attribute-type",
  ]);
  const starts = found.map((item) => item.span.start.offset);
  expect(starts).toEqual([...starts].sort((a, b) => a - b));
  const unclosed = diagnosticsOf("[^1]: 注x文字だ\n\n:::callout{type=note}\n本文\n");
  expect(unclosed.map((item) => item.code)).toEqual(["unsupported-syntax", "unclosed-directive"]);
  expect(unclosed[1]?.related).toEqual([
    {
      message: "Reached end of input",
      span: {
        start: { offset: 38, line: 5, column: 1 },
        end: { offset: 38, line: 5, column: 1 },
      },
    },
  ]);
});

function inlines(source: string): InlineNode[] {
  const paragraph = block(complete(source)[0]);
  if (paragraph.type !== "paragraph") throw new Error("Expected a paragraph");
  return paragraph.children;
}

test("bare URLs become links that end before Japanese text and punctuation", () => {
  const cases: [string, [string, string][]][] = [
    ["（https://example.com/a）を見る", [["https://example.com/a", "https://example.com/a"]]],
    ["https://example.comを見る", [["https://example.com", "https://example.com"]]],
    [
      "https://ja.wikipedia.org/wiki/日本",
      [["https://ja.wikipedia.org/wiki/日本", "https://ja.wikipedia.org/wiki/日本"]],
    ],
    [
      "https://a.example/x、https://b.example/y。",
      [
        ["https://a.example/x", "https://a.example/x"],
        ["https://b.example/y", "https://b.example/y"],
      ],
    ],
    ["www.example.com", [["http://www.example.com", "www.example.com"]]],
    ["<https://example.com/>", [["https://example.com/", "https://example.com/"]]],
  ];
  for (const [source, expected] of cases) {
    const links = inlines(source).flatMap((node) =>
      node.type === "link" ? [[node.href, (node.children[0] as { value: string }).value]] : [],
    );
    expect(links).toEqual(expected);
  }
});

test("unsafe link destinations are refused", () => {
  for (const href of ["javascript:alert(1)", "//evil.example/x", "http://", "ftp://x.example"]) {
    const found = diagnosticsOf(`[x](${href})\n`);
    expect(found.some((item) => item.code === "unsafe-reference")).toBe(true);
  }
  for (const href of ["https://example.com/a", "mailto:a@example.com", "#anchor", "./path?x=1"]) {
    expect(diagnosticsOf(`[x](${href})\n`)).toEqual([]);
  }
});

test("markup around a bare URL still works", () => {
  for (const [source, types] of [
    ["（https://example.com/a）。~~古い~~", ["text", "link", "text", "strikethrough"]],
    ["**https://example.com/a**です", ["strong", "text"]],
    ["*https://example.com/a*です", ["emphasis", "text"]],
    ["[表示 https://example.com/a](https://example.com/b)", ["link"]],
    ["https://example.com/A_(B)_c, x", ["link", "text"]],
  ] as const) {
    expect([source, inlines(source).map((node) => node.type)]).toEqual([source, [...types]]);
  }
});

test("emphasis closes after Japanese punctuation even when a letter follows", () => {
  for (const source of ["これは**重要。**続き", "これは**「注意」**です", "前*（補足）*後"]) {
    expect(inlines(source).map((node) => node.type)).toEqual([
      "text",
      source.includes("**") ? "strong" : "emphasis",
      "text",
    ]);
  }
});

test("Japanese strikethrough is read in a document with frontmatter", () => {
  const paragraph = block(complete("---\na: 1\n---\n\n~~古い。~~続き\n")[1]);
  expect(paragraph).toMatchObject({ children: [{ type: "strikethrough" }, { type: "text" }] });
});

test("many bare URLs without spaces are read in linear time", () => {
  const started = performance.now();
  expect(inlines("、https://e.com/a".repeat(4000))).toHaveLength(8000);
  expect(performance.now() - started).toBeLessThan(3000);
});

test("strikethrough closes after Japanese punctuation even when a letter follows", () => {
  expect(inlines("前~~古い。~~次").map((node) => node.type)).toEqual([
    "text",
    "strikethrough",
    "text",
  ]);
});

test("link schemes given by the host are accepted and dangerous ones are refused", () => {
  const syntax = { ...standard, linkSchemes: ["tel"] };
  expect(diagnosticsOf("[電話](tel:0312345678)\n", syntax)).toEqual([]);
  expect(diagnosticsOf("[x](vscode://file/a)\n", syntax)).toHaveLength(1);
  expect(() => createYomilo({ directives: [], rules: [], linkSchemes: ["javascript"] })).toThrow(
    "Link scheme 'javascript' would run code from any link",
  );
});

test("ordinary Markdown spellings are accepted", () => {
  const sources = [
    "Setext\n======\n",
    "###### six\n",
    "text ~~strike~~ text\n",
    "text _under_ __strong__ text\n",
    "line one  \nline two\\\nline three\n",
    '[x](https://example.com "title")\n',
    "* star\n+ plus\n",
    "-\ttab\n",
    "- [ ] task\n- [x] done\n",
    "3) three\n4) four\n",
    "1. a\n1. b\n",
    "***\n",
    "> # heading\n>\n> ```ts\n> x\n> ```\n>\n> | a |\n> |---|\n",
    "``double`` code\n",
    "~~~rust\nx\n~~~\n",
    "    indented\n",
    "```rust title=x\nx\n```\n",
    "```\n\n```\n",
    "```ts\nx\n",
    "- a\n\n  ```ts\n  x\n  ```\n",
    "| a | b |\n|---|---|\n| 1 |\n",
    "これは**重要な次の`文\n",
    "配列[0][1]と[^1]\n",
    "CSSの ::before を使う\n",
  ];
  for (const source of sources) expect([source, diagnosticsOf(source)]).toEqual([source, []]);
});

test("HTML right after a list item stays readable", () => {
  for (const source of ["- a\n<b>\n", "- a\n<br>\n\nb\n", "1. a\n<b>"]) {
    expect(kinds(complete(source))[0]).toBe("list");
  }
});

test("Markdown images are read with the same reference checks as links", () => {
  expect(inlines('![図](./a.png "題")\n')).toMatchObject([
    { type: "image", src: "./a.png", alt: "図", title: "題" },
  ]);
  expect(diagnosticsOf("![x](javascript:alert(1))\n").map((item) => item.code)).toEqual([
    "unsafe-reference",
  ]);
});

test("raw HTML is kept as text", () => {
  expect(inlines("a<br>Array<string>")).toMatchObject([
    { type: "text", value: "a<br>Array<string>" },
  ]);
  expect(inlines("<script>alert(1)</script>\n")).toMatchObject([
    { type: "text", value: "<script>alert(1)</script>" },
  ]);
});

test("constructs that need other parts of the document are rejected", () => {
  for (const [source, message] of [
    ["[ref]: https://example.com\n", "Reference link definitions are not supported"],
    ["[^1]: 注\n", "Footnotes are not supported"],
    ["![図][ref]\n\n[ref]: a.png\n", "Reference links are not supported"],
  ] as const) {
    expect(diagnosticsOf(source).map((item) => item.message)).toContain(message);
  }
});

test("a list followed by blank lines keeps the span Markdown assigns to it", () => {
  const spans = (source: string) =>
    complete(source).map((item) => [item.span.start.offset, item.span.end.offset]);
  expect(spans("- a\n")).toEqual([[0, 3]]);
  expect(spans("- a\n\n")).toEqual([[0, 4]]);
  expect(spans("- a\n\n\nb")).toEqual([
    [0, 5],
    [6, 7],
  ]);
  expect(spans("- a\n  \n\npara")).toEqual([
    [0, 7],
    [8, 12],
  ]);
  expect(spans("> - a\n>\n\npara")).toEqual([
    [0, 7],
    [9, 13],
  ]);
});

test("a byte order mark at the start of a block is skipped", () => {
  const segments = complete("﻿# 題\n");
  expect(kinds(segments)).toEqual(["heading"]);
  expect(segments[0]?.span.end.offset).toBe(4);
});
