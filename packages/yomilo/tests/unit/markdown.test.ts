import { expect, test } from "bun:test";
import { block, complete, diagnosticsOf, kinds } from "../utils/support.ts";

test("paragraph soft breaks keep newlines in every line ending style", () => {
  for (const [input, expected] of [
    ["一行目\n二行目\n", "一行目\n二行目"],
    ["first 123\nsecond 456\n", "first 123\nsecond 456"],
    ["一行目\r\n二行目\r\n", "一行目\n二行目"],
    ["first\rsecond\r", "first\nsecond"],
  ] as const) {
    const segments = complete(input);
    expect(segments).toHaveLength(1);
    const paragraph = block(segments[0]);
    expect(paragraph.kind).toBe("paragraph");
    if (paragraph.kind !== "paragraph") return;
    expect(paragraph.value.content).toMatchObject([{ kind: "text", value: expected }]);
  }
});

test("soft breaks survive inline boundaries and link labels", () => {
  const input =
    "前\n**強い\n強調**\n*斜体\n文字*\n[表示\nhttps://example.com/](https://example.com/)\n`code\nspan`\n後\n";
  const segments = complete(input);
  expect(kinds(segments)).toEqual(["paragraph"]);
  const paragraph = block(segments[0]);
  if (paragraph.kind !== "paragraph") return;
  expect(paragraph.value.content.map((node) => node.kind)).toEqual([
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
  expect(paragraph.value.content[7]).toEqual({ kind: "code", value: "code span" });
});

test("a rejected source reports every diagnostic", () => {
  const found = complete("#### 見出し\n\n![image](figure.png)\n").flatMap((segment) =>
    segment.content.kind === "rejected" ? segment.content.value.diagnostics : [],
  );
  expect(found.map((item) => [item.message, item.span.start.byteOffset])).toEqual([
    ["Only h1, h2, and h3 headings are supported", 0],
    ["Markdown images are not supported", 16],
  ]);
});

test("independent errors are collected in document order", () => {
  const found = diagnosticsOf("::image{src=figure.png ratio=broken mystery=value zoom=wrong}\n");
  expect(found.map((item) => item.code)).toEqual([
    "invalid-attribute-value",
    "unknown-attribute",
    "attribute-type",
  ]);
  const starts = found.map((item) => item.span.start.byteOffset);
  expect(starts).toEqual([...starts].sort((a, b) => a - b));
  const unclosed = diagnosticsOf("#### 見出し\n\n:::callout{type=note}\n本文\n");
  expect(unclosed.map((item) => item.code)).toEqual(["unsupported-syntax", "unclosed-directive"]);
  expect(unclosed[1]?.related).toEqual([
    {
      message: "Reached end of input",
      span: {
        start: { byteOffset: 45, line: 5, column: 1 },
        end: { byteOffset: 45, line: 5, column: 1 },
      },
    },
  ]);
});

test("explicit links keep a URL as display text while bare URLs are rejected", () => {
  const label = complete("[https://astro.build/](https://astro.build/)\n");
  const paragraph = block(label[0]);
  if (paragraph.kind !== "paragraph") throw new Error("Expected a paragraph");
  expect(paragraph.value.content).toMatchObject([
    {
      kind: "link",
      value: {
        content: [{ kind: "text", value: "https://astro.build/" }],
        href: "https://astro.build/",
      },
    },
  ]);
  for (const input of [
    "https://astro.build/ を見る\n",
    "<https://astro.build/>\n",
    "参照\nhttps://astro.build/ を見る\n",
    "参照\n<https://astro.build/>\n",
    "参照\nwww.example.com\n",
  ]) {
    const found = diagnosticsOf(input);
    expect(found.length).toBeGreaterThan(0);
    for (const item of found) expect(item.class).toBe("unsupported");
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

test("unsupported Markdown constructs are rejected with their reasons", () => {
  const cases: [string, string][] = [
    ["Setext\n======\n", "Setext headings are not supported"],
    ["###### six\n", "Only h1, h2, and h3 headings are supported"],
    ["text ~~strike~~ text\n", "Strikethrough is not supported"],
    ["text _under_ text\n", "Underscore emphasis is not supported"],
    ["line one  \nline two\n", "Hard line breaks are not supported"],
    ["<div>block</div>\n", "Raw HTML and JSX are not supported"],
    ["[ref]: https://example.com\n", "Reference link definitions are not supported"],
    ['[x](https://example.com "title")\n', "Link titles are not supported"],
    ["* star\n", "Unordered lists must use '- '"],
    ["- [ ] task\n", "Task lists are not supported"],
    ["***\n", "Thematic breaks must use '---'"],
    ["> # heading\n", "Quotes may contain only paragraphs and lists"],
    ["``double`` code\n", "Inline code must use a single backtick delimiter"],
    ["~~~rust\nx\n~~~\n", "Code blocks must use backtick fences"],
  ];
  for (const [input, message] of cases) {
    expect(diagnosticsOf(input).map((item) => item.message)).toContain(message);
  }
  expect(diagnosticsOf("1. a\n3. b\n").map((item) => item.code)).toContain("invalid-list-number");
  expect(diagnosticsOf("| a | b |\n|---|---|\n| 1 |\n").map((item) => item.code)).toContain(
    "invalid-table",
  );
});

test("code fences must be closed and unadorned, and may omit the language", () => {
  expect(diagnosticsOf("```rust\nfn main() {\n").map((item) => item.code)).toEqual([
    "unclosed-code-fence",
  ]);
  expect(kinds(complete("```\nno language\n```\n"))).toEqual(["code"]);
  expect(diagnosticsOf("```rust extra\nx\n```\n").map((item) => item.code)).toEqual([
    "unexpected-code-metadata",
  ]);
  expect(diagnosticsOf("```rüst\nx\n```\n").map((item) => item.code)).toEqual([
    "invalid-code-fence",
  ]);
  expect(kinds(complete("````rust\n```\ninner\n```\n````\n"))).toEqual(["code"]);
});

test("list item numbering, spread and nesting keep Markdown meaning", () => {
  const list = block(complete("- a\n\n- b\n")[0]);
  if (list.kind !== "list") throw new Error("Expected a list");
  expect(list.value.spread).toBe(true);
  const items = block(complete("- a\n  - b\n- c\n")[0]);
  if (items.kind !== "list") throw new Error("Expected a list");
  expect(items.value.spread).toBe(false);
  expect(items.value.items).toHaveLength(2);
});

test("a list followed by blank lines keeps the span Markdown assigns to it", () => {
  const spans = (source: string) =>
    complete(source).map((item) => [item.span.start.byteOffset, item.span.end.byteOffset]);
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
  expect(segments[0]?.span.end.byteOffset).toBe(8);
});

test("NUL characters stay in the text", () => {
  const paragraph = block(complete("a\u0000b\n")[0]);
  if (paragraph.kind !== "paragraph") throw new Error("Expected a paragraph");
  expect(paragraph.value.content).toMatchObject([{ kind: "text", value: "a\u0000b" }]);
});
