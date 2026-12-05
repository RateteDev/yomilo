import { expect, test } from "bun:test";
import type { Syntax } from "../../src/syntax.ts";
import { block, complete, diagnosticsOf, empty, note, youtube } from "../utils/support.ts";

function attributesOf(source: string) {
  const [first] = complete(source);
  const directive = block(first);
  if (directive.kind !== "directive") throw new Error("Expected a directive");
  return Object.fromEntries(
    directive.value.attributes.map((attribute) => [attribute.name, attribute.value]),
  );
}

function declaration(syntax: Syntax): string {
  try {
    complete("a\n", syntax);
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw error;
  }
  return "";
}

test("attribute values may be quoted, unquoted, escaped and non-ASCII", () => {
  expect(
    attributesOf('::image{src="a%20b.png" alt=\'it\\\'s\' caption="say \\"hi\\" \\\\ 日本語😀"}\n'),
  ).toEqual({
    src: { kind: "string", value: "a%20b.png" },
    alt: { kind: "string", value: "it's" },
    caption: { kind: "string", value: 'say "hi" \\ 日本語😀' },
    zoom: { kind: "boolean", value: false },
  });
  expect(attributesOf("::image{src=a.png zoom}\n").zoom).toEqual({ kind: "boolean", value: true });
  expect(attributesOf("::image{src=a.png zoom=true}\n").zoom).toEqual({
    kind: "boolean",
    value: true,
  });
  expect(attributesOf("::image{src=a.png zoom=false}\n").zoom).toEqual({
    kind: "boolean",
    value: false,
  });
  expect(attributesOf("::image{ src=a.png\t alt=x }\n").alt).toEqual({
    kind: "string",
    value: "x",
  });
});

test("malformed attribute blocks report where they went wrong", () => {
  const cases: [string, string, number, number][] = [
    ["::image{src=a.png\n", "Expected a complete attribute block", 7, 17],
    ["::image{Src=a.png}\n", "Invalid attribute name", 8, 9],
    ["::image{src=}\n", "Missing attribute value", 8, 12],
    ['::image{src="a.png}\n', "Unclosed attribute quote", 12, 18],
    ['::image{src="a\\n"}\n', "Invalid attribute escape", 12, 15],
    ['::image{src="a\u0007"}\n', "Control characters are not allowed in attributes", 12, 15],
    ["::image{src=a{b}\n", "Invalid unquoted attribute value", 12, 14],
    ['::image{src="a"alt=b}\n', "Attributes must be separated by whitespace", 8, 16],
  ];
  for (const [source, message, start, end] of cases) {
    const [found] = diagnosticsOf(source);
    expect(found?.code).toBe("attribute-syntax");
    expect(found?.message).toBe(message);
    expect([found?.span.start.byteOffset, found?.span.end.byteOffset]).toEqual([start, end]);
  }
});

test("duplicate attributes point at both declarations", () => {
  const [found] = diagnosticsOf("::image{src=a.png src=b.png}\n");
  expect(found).toMatchObject({
    class: "semantic",
    code: "duplicate-attribute",
    message: "Duplicate attribute 'src'",
    related: [{ message: "First declaration" }],
  });
  expect(found?.span.start.byteOffset).toBe(18);
  expect(found?.related[0]?.span.start.byteOffset).toBe(8);
});

test("attribute values are checked against their declared type", () => {
  expect(diagnosticsOf("::image{src=javascript:alert(1)}\n").map((item) => item.code)).toEqual([
    "unsafe-reference",
  ]);
  expect(diagnosticsOf("::url-card{href=figure.png}\n").map((item) => item.code)).toEqual([
    "unsafe-reference",
  ]);
  expect(diagnosticsOf("::url-card{href=https://example.com/a}\n")).toEqual([]);
  expect(diagnosticsOf("::image{src=a.png ratio=16:9}\n").map((item) => item.code)).toEqual([
    "invalid-attribute-value",
  ]);
  expect(diagnosticsOf("::image{src=a.png alt}\n").map((item) => item.code)).toEqual([
    "attribute-type",
  ]);
  expect(diagnosticsOf("::image{alt=x}\n").map((item) => item.code)).toEqual(["missing-attribute"]);
});

test("block directives keep their text verbatim and their blocks structured", () => {
  const [svg] = complete(":::svg{alt=x}\n\n\n<svg>\n  <g/>\n</svg>\n\n\n:::\n");
  const directive = block(svg);
  if (directive.kind !== "directive") throw new Error("Expected a directive");
  expect(directive.value.content).toMatchObject({ kind: "text", value: "<svg>\n  <g/>\n</svg>" });
  const [callout] = complete(":::callout\n- 項目\n\n本文\n:::\n");
  const blocks = block(callout);
  if (blocks.kind !== "directive" || blocks.value.content.kind !== "blocks") {
    throw new Error("Expected block content");
  }
  expect(blocks.value.content.value.map((item) => item.kind)).toEqual(["list", "paragraph"]);
  expect(diagnosticsOf(":::callout\n# heading\n:::\n").map((item) => item.message)).toEqual([
    "Headings inside directives are not supported",
  ]);
  expect(diagnosticsOf(":::callout\n---\na: 1\n---\n:::\n").map((item) => item.code)).not.toEqual(
    [],
  );
});

test("syntax declarations are validated before any source is read", () => {
  const make = (directives: Syntax["directives"]): Syntax => ({ directives });
  const base = { content: "none" as const, attributes: [] };
  expect(declaration(make([{ ...base, name: "Bad" }]))).toBe(
    "Directive name 'Bad' must be lowercase letters joined by single hyphens",
  );
  expect(declaration(make([{ ...base, name: "a--b" }]))).toContain("single hyphens");
  expect(declaration(make([{ ...base, name: "-a" }]))).toContain("single hyphens");
  expect(declaration(make([{ ...base, name: "a1" }]))).toContain("single hyphens");
  expect(declaration(make([{ ...base, name: "table" }]))).toBe(
    "Directive name 'table' is reserved for reference IDs of Markdown elements",
  );
  expect(declaration(make([{ ...base, name: "section" }]))).toContain("reserved");
  expect(declaration(make([{ ...base, name: "code-block" }]))).toContain("reserved");
  expect(
    declaration(
      make([{ ...base, name: "a", attributes: [{ name: "B", type: "string", required: false }] }]),
    ),
  ).toBe("Attribute name 'B' of directive 'a' must be lowercase letters, digits and hyphens");
  expect(
    declaration(
      make([
        {
          ...base,
          name: "a",
          attributes: [
            { name: "b", type: "string", required: false },
            { name: "b", type: "url", required: false },
          ],
        },
      ]),
    ),
  ).toBe("Attribute 'b' of directive 'a' is declared twice");
  expect(
    declaration(
      make([{ ...base, name: "a", attributes: [{ name: "b", type: "boolean", required: true }] }]),
    ),
  ).toBe("Boolean attribute 'b' of directive 'a' cannot be required");
  expect(declaration(make([{ ...base, name: "ok-name" }]))).toBe("");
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
});
