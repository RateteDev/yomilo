import { expect, test } from "bun:test";
import {
  checkCanonical,
  type Diagnostic,
  formatSource,
  type Segment,
  type Syntax,
  segment,
  YomiloError,
} from "../../../src/engine/index.ts";
import { block, conformance, empty, kinds, note, standard, youtube } from "./support.ts";

function complete(source: string, syntax: Syntax = standard): Segment[] {
  return segment(source, null, "complete", syntax, "").segments;
}

function diagnosticsOf(source: string, syntax: Syntax = standard): Diagnostic[] {
  return complete(source, syntax).flatMap((item) =>
    item.content.kind === "rejected" ? item.content.value.diagnostics : [],
  );
}

function failure(call: () => unknown): YomiloError {
  try {
    call();
  } catch (error) {
    if (error instanceof YomiloError) return error;
    throw error;
  }
  throw new Error("Expected the call to throw a YomiloError");
}

function inlineText(value: unknown): string {
  return JSON.stringify(value);
}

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
    expect(paragraph.value.content).toEqual([{ kind: "text", value: expected }]);
    expect(formatSource(input, standard)).toBe(`${expected}\n`);
    expect(checkCanonical(`${expected}\n`, standard)).toEqual({ canonical: true, error: null });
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
  const canonical = formatSource(input, standard);
  expect(canonical.startsWith("前\n**強い\n強調**\n*斜体\n文字*\n")).toBe(true);
  expect(formatSource(canonical, standard)).toBe(canonical);
  expect(checkCanonical(canonical, standard).canonical).toBe(true);
});

test("canonical formatting is idempotent over structured documents", () => {
  const document = `---
version: 99
custom: [uninterpreted, yes]
---

# 記事

## 節

残す本文: **強調**と*斜体*と\`code\`と[リンク](https://example.com/article)。

- 最初
- 次

1. 一番
2. 二番

> 引用本文
>
> - 引用内の項目

\`\`\`rust
println!("kept");
\`\`\`

| 名前 | 値 |
| :--- | ---: |
| 項目 | 保持 |

---

### > 閉じた補足

補足本文
`;
  const components = `:::callout
既定の本文
:::

:::callout{type=warning}
警告本文
:::

:::code-group
\`\`\`bash npm
npm install package
\`\`\`
\`\`\`bash pnpm
pnpm add package
\`\`\`
:::

:::svg{alt="静的 図" caption="図の 説明" zoom}
<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>
:::

::image{src=figure.png alt="図の 説明" ratio=16/9 caption="画像の 説明" zoom}

::video{src=clip.mp4 ratio=4/3 caption="動画の 説明" loop}

::url-card{href=https://example.com/article}
`;
  for (const input of [
    document,
    components,
    conformance,
    "保持する本文\n\n\n次の段落",
    "````text\n```\n:::\n````\n",
  ]) {
    const once = formatSource(input, standard);
    expect(formatSource(once, standard)).toBe(once);
    expect(checkCanonical(once, standard)).toEqual({ canonical: true, error: null });
  }
  expect(formatSource("a\n\n\n\nb", standard)).toBe("a\n\nb\n");
  expect(formatSource("", standard)).toBe("");
  expect(components).toContain(":::callout");
});

test("canonical format has no trailing whitespace and keeps negative table cells", () => {
  const canonical = formatSource(
    "> 引用\n> \n> - 項目\n\n| 値 | 差分 |\n| --- | --- |\n| -12.9% | -1 |\n",
    standard,
  );
  for (const line of canonical.split("\n")) expect(line).toBe(line.trimEnd());
  expect(canonical).toContain("> 引用\n>\n> - 項目\n");
  expect(canonical).toContain("| -12.9% | -1 |\n");
  expect(canonical).not.toContain("\\-12.9%");
});

test("continuation syntax and adjacent spaces stay text in canonical output", () => {
  for (const source of [
    "前\n\\- 項目\n",
    "前\n\\+ 項目\n",
    "前\n1\\. 項目\n",
    "前\n1\\) 項目\n",
    "前\n\\===\n",
    "前 &#32;\n&#32;後\n",
    "&#10;前&#10;\n",
    "前&#10;&#10;後\n",
    "## 前&#10;後\n",
    "| 前&#10;後 |\n| --- |\n",
  ]) {
    expect(formatSource(source, standard)).toBe(source);
    expect(checkCanonical(source, standard).canonical).toBe(true);
  }
});

test("a non canonical source reports the whole source", () => {
  const result = checkCanonical("x\n\n\ny", standard);
  expect(result.canonical).toBe(false);
  expect(result.error?.kind).toBe("structure");
  expect(result.error?.message).toBe(
    "NonCanonicalSource at 1:1: Source does not match canonical formatting",
  );
  expect(result.error?.diagnostics[0]).toEqual({
    class: "non-canonical",
    code: "non-canonical-source",
    message: "Source does not match canonical formatting",
    span: {
      start: { byteOffset: 0, line: 1, column: 1 },
      end: { byteOffset: 5, line: 4, column: 2 },
    },
    related: [],
  });
});

test("a rejected source fails formatting with every diagnostic", () => {
  const error = failure(() => formatSource("#### 見出し\n\n![image](figure.png)\n", standard));
  expect(error.details.kind).toBe("structure");
  expect(error.details.diagnostics.map((item) => item.message)).toEqual([
    "Only h1, h2, and h3 headings are supported",
    "Markdown images are not supported",
  ]);
  expect(error.details.diagnostics.map((item) => item.span?.start.byteOffset)).toEqual([0, 16]);
  const checked = checkCanonical("#### 見出し\n", standard);
  expect(checked.canonical).toBe(false);
  expect(checked.error?.diagnostics[0]?.class).toBe("unsupported");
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
  expect(paragraph.value.content).toEqual([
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

test("code fences must be closed, named and unadorned", () => {
  expect(diagnosticsOf("```rust\nfn main() {\n").map((item) => item.code)).toEqual([
    "unclosed-code-fence",
  ]);
  expect(diagnosticsOf("```\nno language\n```\n").map((item) => item.code)).toEqual([
    "missing-code-language",
  ]);
  expect(diagnosticsOf("```rust extra\nx\n```\n").map((item) => item.code)).toEqual([
    "unexpected-code-metadata",
  ]);
  expect(diagnosticsOf("```rüst\nx\n```\n").map((item) => item.code)).toEqual([
    "invalid-code-fence",
  ]);
  expect(kinds(complete("````rust\n```\ninner\n```\n````\n"))).toEqual(["code"]);
});

test("heading fold markers are removed from the heading text", () => {
  const segments = complete("### > 閉じた\n\n### v 開いた\n\n### 通常\n\n### &#118; 文字\n");
  const folds = segments.map((item) => {
    const heading = block(item);
    if (heading.kind !== "heading") throw new Error("Expected a heading");
    return [heading.value.fold, inlineText(heading.value.content)];
  });
  expect(folds).toEqual([
    ["initially-closed", '[{"kind":"text","value":"閉じた"}]'],
    ["initially-open", '[{"kind":"text","value":"開いた"}]'],
    ["none", '[{"kind":"text","value":"通常"}]'],
    ["none", '[{"kind":"text","value":"v 文字"}]'],
  ]);
  expect(formatSource("### &#118; 文字\n", standard)).toBe("### &#118; 文字\n");
});

test("a declared directive is read with its attributes in declaration order", () => {
  const syntax: Syntax = { directives: [youtube, note] };
  const segments = complete('::youtube{id="dQw4w9WgXcQ" title="Demo"}\n', syntax);
  const directive = block(segments[0]);
  if (directive.kind !== "directive") throw new Error("Expected a directive");
  expect(directive.value.name).toBe("youtube");
  expect(directive.value.attributes.map((attribute) => [attribute.name, attribute.value])).toEqual([
    ["id", { kind: "string", value: "dQw4w9WgXcQ" }],
    ["title", { kind: "string", value: "Demo" }],
    ["autoplay", { kind: "boolean", value: false }],
  ]);
  expect(directive.value.attributes[0]?.span).toEqual({
    start: { byteOffset: 13, line: 1, column: 14 },
    end: { byteOffset: 26, line: 1, column: 27 },
  });
});

test("directive declarations decide what is rejected", () => {
  const syntax: Syntax = { directives: [youtube, note] };
  const codes = (source: string) => diagnosticsOf(source, syntax).map((item) => item.code);
  expect(codes('::youtube{id="dQw4w9WgXcQ" title="Demo"}\n')).toEqual([]);
  expect(codes('::youtube{id="dQw4w9WgXcQ" title="Demo"}\n')).toEqual([]);
  expect(diagnosticsOf('::youtube{id="x" title="Demo"}\n', empty).map((item) => item.code)).toEqual(
    ["unknown-directive"],
  );
  expect(codes('::youtube{id="x"}\n')).toEqual(["missing-attribute"]);
  expect(codes('::youtube{id="x" title="y" start="10"}\n')).toEqual(["unknown-attribute"]);
  expect(codes('::youtube{id="x" id="y" title="z"}\n')).toContain("duplicate-attribute");
  expect(codes("::youtube{id=x title=y autoplay=maybe}\n")).toEqual(["attribute-type"]);
  expect(codes(":::youtube{id=x title=y}\nbody\n:::\n")).toEqual(["directive-form"]);
  expect(codes("::note\n")).toEqual(["directive-form"]);
  expect(codes("::youtube\n")).toEqual(["attribute-syntax"]);
  expect(codes(":::note\nSee **this**.\n:::\n")).toEqual([]);
  expect(formatSource(":::note\nSee **this**.\n:::\n", syntax)).toBe(
    ":::note\nSee **this**.\n:::\n",
  );
  expect(
    formatSource(
      '::youtube{id="dQw4w9WgXcQ" title="Demo" autoplay}\n\n:::note\nSee **this**.\n:::\n',
      syntax,
    ),
  ).toBe('::youtube{id="dQw4w9WgXcQ" title="Demo" autoplay}\n\n:::note\nSee **this**.\n:::\n');
});

test("directive placement, nesting and closing are validated", () => {
  const codes = (source: string) => diagnosticsOf(source).map((item) => item.code);
  expect(codes("text\n:::callout\nbody\n:::\n")).toContain("directive-placement");
  expect(codes(":::callout\nbody\n:::\nafter\n")).toContain("directive-placement");
  expect(codes(":::callout\n:::callout\ninner\n:::\n:::\n")).toContain("nested-directive");
  expect(codes(":::\n")).toEqual(["unexpected-directive-close"]);
  expect(codes(":::callout\nbody\n")).toEqual(["unclosed-directive"]);
  expect(codes(":::callout\n```text\n:::\n```\n:::\n")).toEqual([]);
  expect(codes(':::callout{type="x\n body\n:::\n')).toContain("attribute-syntax");
});

test("ratios are reduced and bounded", () => {
  const ratio = (value: string) => {
    const segments = complete(`::image{src=a.png ratio=${value}}\n`);
    if (segments[0]?.content.kind !== "block") return null;
    const directive = block(segments[0]);
    if (directive.kind !== "directive") return null;
    return directive.value.attributes.find((attribute) => attribute.name === "ratio")?.value;
  };
  expect(ratio("16/9")).toEqual({ kind: "ratio", value: { width: 16, height: 9 } });
  expect(ratio("1920/1080")).toEqual({ kind: "ratio", value: { width: 16, height: 9 } });
  expect(ratio("4294967295/4294967295")).toEqual({ kind: "ratio", value: { width: 1, height: 1 } });
  for (const value of ["0/9", "1/0", "4294967296/1", "a/b", "/", "1/2/3", "16"]) {
    expect(ratio(value)).toBeNull();
  }
});

test("code entries need unique printable labels", () => {
  const codes = (source: string) => diagnosticsOf(source).map((item) => item.code);
  expect(codes(":::code-group\n```bash npm\nx\n```\n```bash pnpm\ny\n```\n:::\n")).toEqual([]);
  expect(codes(":::code-group\n```bash\nx\n```\n:::\n")).toEqual(["missing-code-entry-label"]);
  expect(codes(":::code-group\n```bash a\nx\n```\n```sh a\ny\n```\n:::\n")).toEqual([
    "duplicate-code-entry-label",
  ]);
  expect(codes(":::code-group\ntext\n:::\n")).toEqual(["invalid-code-entries"]);
  expect(codes(":::code-group\n:::\n")).toEqual(["invalid-code-entries"]);
  expect(formatSource(":::code-group\n```bash a&#96;b\nx\n```\n:::\n", standard)).toBe(
    ":::code-group\n```bash a&#96;b\nx\n```\n:::\n",
  );
});

test("list item numbering, spread and nesting keep Markdown meaning", () => {
  const list = block(complete("- a\n\n- b\n")[0]);
  if (list.kind !== "list") throw new Error("Expected a list");
  expect(list.value.spread).toBe(true);
  const items = block(complete("- a\n  - b\n- c\n")[0]);
  if (items.kind !== "list") throw new Error("Expected a list");
  expect(items.value.spread).toBe(false);
  expect(items.value.items).toHaveLength(2);
  expect(formatSource("1. a\n2. b\n\n   x\n3. c\n", standard)).toBe("1. a\n2. b\n\n   x\n3. c\n");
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
  expect(paragraph.value.content).toEqual([{ kind: "text", value: "a\u0000b" }]);
});

test("an invalid syntax declaration is an invariant violation when formatting", () => {
  const duplicated: Syntax = {
    directives: [
      { name: "a", content: "none", attributes: [] },
      { name: "a", content: "none", attributes: [] },
    ],
  };
  const error = failure(() => formatSource("a", duplicated));
  expect(error.details).toEqual({
    kind: "invariant-violation",
    message: "InvalidSyntaxDeclaration at 1:1: Directive 'a' is declared twice",
    diagnostics: [
      {
        class: "semantic",
        code: "invalid-syntax-declaration",
        message: "Directive 'a' is declared twice",
        span: {
          start: { byteOffset: 0, line: 1, column: 1 },
          end: { byteOffset: 1, line: 1, column: 2 },
        },
        related: [],
      },
    ],
    preparation: null,
    inputLocation: null,
  });
  const checked = checkCanonical("a", duplicated);
  expect(checked.canonical).toBe(false);
  expect(checked.error).toEqual(error.details);
});

test("lone surrogates become replacement characters like they do when crossing into WASM", () => {
  const paragraph = block(complete("a\ud800b\udc00c\n")[0]);
  if (paragraph.kind !== "paragraph") throw new Error("Expected a paragraph");
  expect(paragraph.value.content).toEqual([{ kind: "text", value: "a�b�c" }]);
  expect(formatSource("a\ud800b\n", standard)).toBe("a�b\n");
});
