import { expect, test } from "bun:test";
import { type Diagnostic, type Syntax, segment, YomiloError } from "../../../src/engine/index.ts";
import { block, standard } from "./support.ts";

function diagnosticsOf(source: string, syntax: Syntax = standard): Diagnostic[] {
  return segment(source, null, "complete", syntax, "").segments.flatMap((item) =>
    item.content.kind === "rejected" ? item.content.value.diagnostics : [],
  );
}

function attributesOf(source: string) {
  const [first] = segment(source, null, "complete", standard, "").segments;
  const directive = block(first);
  if (directive.kind !== "directive") throw new Error("Expected a directive");
  return Object.fromEntries(
    directive.value.attributes.map((attribute) => [attribute.name, attribute.value]),
  );
}

function declaration(syntax: Syntax): string {
  try {
    segment("a\n", null, "complete", syntax, "");
  } catch (error) {
    if (error instanceof YomiloError) return error.message;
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
  const [svg] = segment(
    ":::svg{alt=x}\n\n\n<svg>\n  <g/>\n</svg>\n\n\n:::\n",
    null,
    "complete",
    standard,
    "",
  ).segments;
  const directive = block(svg);
  if (directive.kind !== "directive") throw new Error("Expected a directive");
  expect(directive.value.content).toEqual({ kind: "text", value: "<svg>\n  <g/>\n</svg>" });
  const [callout] = segment(
    ":::callout\n- 項目\n\n本文\n:::\n",
    null,
    "complete",
    standard,
    "",
  ).segments;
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

test("syntax declarations reject unknown fields and wrong types like serde", () => {
  const unknown = (): string => {
    try {
      segment(
        "a\n",
        null,
        "complete",
        { directives: [{ name: "a", content: "none", attributes: [], extra: 1 }] } as never,
        "",
      );
    } catch (error) {
      return (error as YomiloError).message;
    }
    return "";
  };
  expect(unknown()).toBe(
    "unknown field `extra`, expected one of `name`, `content`, `attributes` at line 1 column 67",
  );
  const kind = (): string => {
    try {
      segment(
        "a\n",
        null,
        "complete",
        { directives: [{ name: "a", content: "html", attributes: [] }] } as never,
        "",
      );
    } catch (error) {
      return (error as YomiloError).message;
    }
    return "";
  };
  expect(kind()).toBe(
    "unknown variant `html`, expected one of `none`, `markdown`, `text`, `code-entries` at line 1 column 43",
  );
});
