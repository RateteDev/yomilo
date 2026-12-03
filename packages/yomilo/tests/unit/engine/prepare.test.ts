import { expect, setDefaultTimeout, test } from "bun:test";
import {
  type CodeHighlighting,
  codeLanguages,
  PLAIN_LANGUAGE_NAMES,
  prepareSegment,
  type RenderBlockNode,
  type RenderCodeBlock,
  recognizeCodeLanguage,
  type Segment,
  segment,
  YomiloError,
} from "../../../src/engine/index.ts";
import { conformance, standard } from "./support.ts";

setDefaultTimeout(60000);

const ROLES = [
  "comment",
  "keyword",
  "string",
  "function",
  "type",
  "property",
  "variable",
  "punctuation",
];

function codeBlock(language: string, value: string): Segment {
  return {
    index: 0,
    content: {
      kind: "block",
      value: { kind: "code", value: { id: "code-block-001", language, value } },
    },
    span: {
      start: { byteOffset: 0, line: 1, column: 1 },
      end: { byteOffset: 0, line: 1, column: 1 },
    },
  };
}

function highlight(language: string, value: string): CodeHighlighting {
  const prepared = prepareSegment(codeBlock(language, value));
  if (prepared.content.kind !== "block" || prepared.content.value.kind !== "code") {
    throw new Error("Expected a code block");
  }
  return prepared.content.value.value.highlighting;
}

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function tokensOf(language: string, value: string) {
  const highlighting = highlight(language, value);
  if (highlighting.kind !== "highlighted") throw new Error(`Expected highlighting for ${language}`);
  return highlighting.value.tokens;
}

function slices(language: string, value: string) {
  const bytes = bytesOf(value);
  return tokensOf(language, value).map((token) => [
    token.role,
    new TextDecoder().decode(bytes.slice(token.start, token.end)),
  ]);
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

test("the language set is closed and every alias resolves to its language", () => {
  expect(codeLanguages().map((entry) => entry.language)).toEqual([
    "bash",
    "c",
    "clojure",
    "cmake",
    "cpp",
    "csharp",
    "css",
    "dart",
    "diff",
    "dockerfile",
    "elixir",
    "go",
    "graphql",
    "haskell",
    "html",
    "ini",
    "java",
    "javascript",
    "json",
    "julia",
    "kotlin",
    "lua",
    "makefile",
    "markdown",
    "perl",
    "php",
    "python",
    "r",
    "ruby",
    "rust",
    "scala",
    "scss",
    "sql",
    "swift",
    "terraform",
    "toml",
    "typescript",
    "typescriptreact",
    "xml",
    "yaml",
  ]);
  for (const entry of codeLanguages()) {
    expect(recognizeCodeLanguage(entry.name)).toBe(entry.language);
    expect(recognizeCodeLanguage(` ${entry.name.toUpperCase()} `)).toBe(entry.language);
    for (const alias of entry.aliases) expect(recognizeCodeLanguage(alias)).toBe(entry.language);
  }
  expect(codeLanguages().find((entry) => entry.language === "typescriptreact")?.aliases).toEqual([
    "tsx",
    "typescript-react",
  ]);
  expect(codeLanguages().find((entry) => entry.language === "csharp")?.aliases).toEqual([
    "c#",
    "cs",
    "csharp",
  ]);
  expect(recognizeCodeLanguage("brainfuck")).toBeNull();
  expect(recognizeCodeLanguage("rustc")).toBeNull();
  expect(recognizeCodeLanguage("")).toBeNull();
  expect(PLAIN_LANGUAGE_NAMES).toEqual(["text", "plain", "plaintext"]);
});

test("languages that are not highlighted say why", () => {
  expect(highlight("", "x")).toEqual({ kind: "plain", value: { reason: { kind: "no-language" } } });
  expect(highlight(" \t ", "x")).toEqual({
    kind: "plain",
    value: { reason: { kind: "no-language" } },
  });
  for (const name of ["text", "PLAIN", " plaintext "]) {
    expect(highlight(name, "x")).toEqual({
      kind: "plain",
      value: { reason: { kind: "explicit-plain" } },
    });
  }
  for (const name of ["brainfuck", "ru st", "rust2"]) {
    expect(highlight(name, "x")).toEqual({
      kind: "plain",
      value: { reason: { kind: "unknown-language" } },
    });
  }
});

test("a recognised language reports its canonical name whatever alias was written", () => {
  for (const [written, expected] of [
    ["rs", "rust"],
    ["TS", "typescript"],
    ["sh", "bash"],
    ["c++", "cpp"],
    ["C#", "csharp"],
    ["tsx", "typescriptreact"],
    ["yml", "yaml"],
    ["hcl", "terraform"],
    ["md", "markdown"],
  ] as const) {
    const highlighting = highlight(written, "x");
    expect(highlighting.kind).toBe("highlighted");
    if (highlighting.kind === "highlighted") expect(highlighting.value.language).toBe(expected);
  }
  expect(highlight("rust", "")).toEqual({
    kind: "highlighted",
    value: { language: "rust", tokens: [] },
  });
});

const SAMPLES: [string, string][] = [
  ["bash", 'echo "hi" # note\nls -la | grep x\n'],
  ["c", "int main(void) { return 0; } // end\n"],
  ["clojure", "(defn f [x] (+ x 1)) ; c\n"],
  ["cmake", "cmake_minimum_required(VERSION 3.0)\n# c\n"],
  ["cpp", 'std::string s = "a"; // c\n'],
  ["csharp", 'class A { string s = "a"; } // c\n'],
  ["css", "a { color: red; } /* c */\n"],
  ["dart", "void main() { print('a'); } // c\n"],
  ["diff", "--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n"],
  ["dockerfile", 'FROM node:20\nRUN echo "a" # c\n'],
  ["elixir", 'defmodule A do\n  def f(x), do: "a" # c\nend\n'],
  ["go", 'package main\nfunc main() { x := "a" } // c\n'],
  ["graphql", 'query Q { field(arg: "a") } # c\n'],
  ["haskell", "f :: Int -> Int\nf x = x + 1 -- c\n"],
  ["html", '<div class="a">text</div><!-- c -->\n'],
  ["ini", "[section]\nkey = value ; c\n"],
  ["java", 'class A { String s = "a"; } // c\n'],
  ["javascript", 'const x = "a"; // c\nfunction f() {}\n'],
  ["json", '{"key": "value", "n": 1}\n'],
  ["julia", 'function f(x) "a" end # c\n'],
  ["kotlin", 'fun main() { val s = "a" } // c\n'],
  ["lua", 'local s = "a" -- c\nfunction f() end\n'],
  ["makefile", 'all: dep\n\techo "a" # c\n'],
  ["markdown", "# Title\n\n*em* and `code`\n"],
  ["perl", 'my $s = "a"; # c\nprint $s;\n'],
  ["php", '<?php $s = "a"; // c\n'],
  ["python", 'def f(x):\n    return "a"  # c\n'],
  ["r", 'x <- "a" # c\nf <- function(y) y\n'],
  ["ruby", 'def f\n  "a" # c\nend\n'],
  ["rust", 'fn main() { let s = "a"; } // c\n'],
  ["scala", 'object A { val s = "a" } // c\n'],
  ["scss", "$a: red;\n.b { color: $a; } // c\n"],
  ["sql", "SELECT 'a' FROM t; -- c\n"],
  ["swift", 'func f() { let s = "a" } // c\n'],
  ["terraform", 'resource "a" "b" {\n  c = "d" # c\n}\n'],
  ["toml", '[table]\nkey = "value" # c\n'],
  ["typescript", 'const x: string = "a"; // c\ninterface A {}\n'],
  ["typescriptreact", 'const e = <div className="a">x</div>; // c\n'],
  ["xml", '<a b="c">text</a><!-- c -->\n'],
  ["yaml", 'key: value # c\nlist:\n  - "a"\n'],
];

test("every language tokenises, in order, without overlap, within the text and in known roles", () => {
  for (const [language, source] of SAMPLES) {
    const length = bytesOf(source).length;
    const tokens = tokensOf(language, source);
    let previous = 0;
    for (const token of tokens) {
      expect(ROLES).toContain(token.role);
      expect(token.start).toBeGreaterThanOrEqual(previous);
      expect(token.end).toBeGreaterThan(token.start);
      expect(token.end).toBeLessThanOrEqual(length);
      previous = token.end;
    }
    if (
      language !== "diff" &&
      language !== "html" &&
      language !== "xml" &&
      language !== "makefile"
    ) {
      expect(tokens.length).toBeGreaterThan(0);
    }
  }
  expect(SAMPLES).toHaveLength(40);
});

test("tokens carry the roles of the shared role vocabulary", () => {
  expect(slices("javascript", 'const x = "a"; // c\n')).toContainEqual(["string", '"a"']);
  expect(slices("javascript", 'const x = "a"; // c\n')).toContainEqual(["comment", "// c"]);
  expect(slices("rust", "fn main() {}\n")).toContainEqual(["keyword", "fn"]);
  expect(slices("python", "# c\ndef f(): pass\n")).toContainEqual(["comment", "# c"]);
  expect(slices("json", '{"key": "value"}\n')).toContainEqual(["property", '"key"']);
  expect(slices("json", '{"key": "value"}\n')).toContainEqual(["string", '"value"']);
  expect(slices("typescript", "o.key;\n")).toContainEqual(["property", "key"]);
  expect(slices("yaml", "key: value\n")).toContainEqual(["property", "key"]);
  expect(slices("javascript", "a + b;\n")).toContainEqual(["punctuation", "+"]);
});

test("token offsets are UTF-8 byte offsets", () => {
  const source = 'const s = "日本語😀"; // コメント\nconst t = "x";\n';
  const found = slices("javascript", source);
  expect(found).toContainEqual(["string", '"日本語😀"']);
  expect(found).toContainEqual(["comment", "// コメント"]);
  expect(found).toContainEqual(["string", '"x"']);
  const tokens = tokensOf("javascript", source);
  const bytes = bytesOf(source);
  const first = tokens.find((token) => token.role === "string");
  expect(first && bytes.slice(first.start, first.end).length).toBe(bytesOf('"日本語😀"').length);
});

test("tokens that span lines keep the offsets of the whole text", () => {
  const source = "/* 一\n二 */\nlet x = 1;\n";
  const found = slices("javascript", source);
  expect(found.some(([role, text]) => role === "comment" && text?.includes("一"))).toBe(true);
  expect(found.some(([role, text]) => role === "comment" && text?.includes("二 */"))).toBe(true);
  expect(found).toContainEqual(["keyword", "let"]);
  const tokens = tokensOf("javascript", source);
  const last = tokens[tokens.length - 1];
  expect(last?.end ?? 0).toBeLessThanOrEqual(bytesOf(source).length);
});

test("highlighting never needs a trailing newline and tolerates unusual input", () => {
  expect(tokensOf("rust", "fn main() {}").length).toBeGreaterThan(0);
  expect(tokensOf("rust", "\n\n").length).toBe(0);
  expect(tokensOf("javascript", "\u0000 \r\n 😀").length).toBeGreaterThanOrEqual(0);
  expect(highlight("json", `[${"1, ".repeat(1000)}2]\n`).kind).toBe("highlighted");
  expect(highlight("javascript", `x\n${"a".repeat(4001)}\n`)).toEqual({
    kind: "plain",
    value: {
      reason: {
        kind: "tokenization-failed",
        value: { message: "A line exceeds the 4000 character limit for highlighting" },
      },
    },
  });
});

test("preparing a segment turns headings into titles and section headings", () => {
  const batch = segment(
    "# 題\n\n## 一\n\n### > 閉\n\n### v 開\n\n### 通常\n",
    null,
    "complete",
    standard,
    "",
  );
  const prepared = batch.segments.map((item) => prepareSegment(item));
  expect(prepared.map((item) => item.index)).toEqual([0, 1, 2, 3, 4]);
  expect(
    prepared.map((item) => (item.content.kind === "block" ? item.content.value : null)),
  ).toEqual([
    { kind: "title", value: { fold: "none", content: [{ kind: "text", value: "題" }] } },
    {
      kind: "section-heading",
      value: {
        id: "section-01",
        level: "h2",
        fold: "none",
        content: [{ kind: "text", value: "一" }],
      },
    },
    {
      kind: "section-heading",
      value: {
        id: "section-01-01",
        level: "h3",
        fold: "closed",
        content: [{ kind: "text", value: "閉" }],
      },
    },
    {
      kind: "section-heading",
      value: {
        id: "section-01-02",
        level: "h3",
        fold: "open",
        content: [{ kind: "text", value: "開" }],
      },
    },
    {
      kind: "section-heading",
      value: {
        id: "section-01-03",
        level: "h3",
        fold: "none",
        content: [{ kind: "text", value: "通常" }],
      },
    },
  ]);
});

test("preparing keeps directive attributes, nested blocks and code entries", () => {
  const batch = segment(conformance, null, "complete", standard, "p-");
  const prepared = batch.segments.map((item) => prepareSegment(item));
  const directives: RenderBlockNode[] = [];
  const visit = (nodes: readonly RenderBlockNode[]) => {
    for (const node of nodes) {
      if (node.kind === "directive") {
        directives.push(node);
        if (node.value.content.kind === "blocks") visit(node.value.content.value);
      } else if (node.kind === "list") {
        for (const item of node.value.items) visit(item.blocks);
      } else if (node.kind === "quote") visit(node.value.blocks);
    }
  };
  for (const item of prepared) if (item.content.kind === "block") visit([item.content.value]);
  expect(directives.length).toBeGreaterThan(5);
  for (const node of directives) {
    if (node.kind === "directive") expect(node.value.data).toBeNull();
  }
  const group = directives.find(
    (node) => node.kind === "directive" && node.value.name === "code-group",
  );
  if (group?.kind !== "directive" || group.value.content.kind !== "code-entries") {
    throw new Error("Expected the code group");
  }
  expect(group.value.content.value.map((entry) => [entry.index, entry.label])).toEqual([
    [0, "npm"],
    [1, "pnpm"],
  ]);
  expect(group.value.content.value[0]?.code.highlighting.kind).toBe("highlighted");
  expect(group.value.id).toBe("p-code-group-001");
  const code: RenderCodeBlock | undefined = group.value.content.value[0]?.code;
  expect(code?.sourceLanguage).toBe("bash");
  expect(code?.id).toMatch(/^p-code-block-\d{3}$/);
});

test("preparing passes frontmatter and rejected segments through unchanged", () => {
  const batch = segment("---\na: 1\n---\n\n**bad\n", null, "complete", standard, "");
  const [frontmatter, rejected] = batch.segments.map((item) => prepareSegment(item));
  expect(frontmatter).toEqual({
    index: 0,
    content: { kind: "frontmatter", value: { format: "yaml", value: "a: 1" } },
  });
  expect(rejected?.content.kind).toBe("rejected");
  expect(JSON.stringify(rejected?.content)).toBe(JSON.stringify(batch.segments[1]?.content));
});

test("preparing does not modify its input or share its inline nodes", () => {
  const batch = segment("# 題\n\n段落 *強調*\n\n| a |\n| - |\n", null, "complete", standard, "");
  const before = JSON.stringify(batch.segments);
  const prepared = batch.segments.map((item) => prepareSegment(item));
  expect(JSON.stringify(batch.segments)).toBe(before);
  const paragraph = prepared[1]?.content;
  if (paragraph?.kind === "block" && paragraph.value.kind === "paragraph") {
    paragraph.value.value.content.length = 0;
  }
  expect(JSON.stringify(batch.segments)).toBe(before);
});

test("a section heading without an assigned ID is a preparation error at the segment", () => {
  const error = failure(() =>
    prepareSegment({
      index: 0,
      content: {
        kind: "block",
        value: {
          kind: "heading",
          value: { level: "h2", fold: "none", content: [], id: null },
        },
      },
      span: {
        start: { byteOffset: 0, line: 1, column: 1 },
        end: { byteOffset: 4, line: 1, column: 5 },
      },
    }),
  );
  expect(error.details.kind).toBe("preparation");
  expect(error.message).toBe(
    "Invalid structured document: A section heading must have a Core-assigned ID",
  );
  expect(error.details.preparation).toEqual({
    kind: "invalid-document",
    value: {
      message: "A section heading must have a Core-assigned ID",
      span: {
        start: { byteOffset: 0, line: 1, column: 1 },
        end: { byteOffset: 4, line: 1, column: 5 },
      },
    },
  });
  expect(error.details.diagnostics[0]).toMatchObject({
    class: "semantic",
    code: "invalid-document",
    span:
      error.details.preparation?.kind === "invalid-document"
        ? error.details.preparation.value.span
        : null,
  });
});

test("an invalid code entry group is reported where the segment says", () => {
  const span = {
    start: { byteOffset: 3, line: 2, column: 1 },
    end: { byteOffset: 9, line: 4, column: 4 },
  };
  const code = { id: "code-block-001", language: "bash", value: "x" };
  const directive = (entries: { label: string; code: typeof code }[]): Segment => ({
    index: 0,
    content: {
      kind: "block",
      value: {
        kind: "directive",
        value: {
          name: "code-group",
          id: "code-group-001",
          attributes: [],
          content: { kind: "code-entries", value: entries },
        },
      },
    },
    span,
  });
  const none = failure(() => prepareSegment(directive([])));
  expect(none.message).toBe(
    "Invalid structured document: Code entries must contain at least one labelled code block",
  );
  expect(none.details.preparation).toMatchObject({ kind: "invalid-document", value: { span } });
  const twice = failure(() =>
    prepareSegment(
      directive([
        { label: "a", code },
        { label: "a", code },
      ]),
    ),
  );
  expect(twice.message).toBe(
    "Invalid structured document: Code entry labels must be nonempty and unique",
  );
  expect(twice.details.preparation).toMatchObject({
    value: {
      span: {
        start: { byteOffset: 0, line: 0, column: 0 },
        end: { byteOffset: 0, line: 0, column: 0 },
      },
    },
  });
  expect(failure(() => prepareSegment(directive([{ label: " ", code }]))).message).toContain(
    "nonempty and unique",
  );
});

test("a segment that is not valid JSON-shaped input is refused like serde would", () => {
  const missing = failure(() => prepareSegment({ index: 0 } as never));
  expect(missing.details.kind).toBe("invalid-input");
  expect(missing.message).toBe("missing field `content` at line 1 column 11");
  const extra = failure(() =>
    prepareSegment({
      index: 0,
      content: { kind: "frontmatter", value: { format: "yaml", value: "" } },
      span: {
        start: { byteOffset: 0, line: 1, column: 1 },
        end: { byteOffset: 0, line: 1, column: 1 },
      },
      extra: true,
    } as never),
  );
  expect(extra.message).toStartWith(
    "unknown field `extra`, expected one of `index`, `content`, `span`",
  );
  const variant = failure(() =>
    prepareSegment({
      index: 0,
      content: { kind: "nope", value: null },
      span: {
        start: { byteOffset: 0, line: 1, column: 1 },
        end: { byteOffset: 0, line: 1, column: 1 },
      },
    } as never),
  );
  expect(variant.message).toStartWith(
    "unknown variant `nope`, expected one of `frontmatter`, `block`, `rejected`",
  );
  const deep = Array.from({ length: 30 }, (_, level) => `${"  ".repeat(level)}- level`).join("\n");
  const batch = segment(`${deep}\n`, null, "complete", standard, "");
  expect(batch.segments[0]?.content.kind).toBe("block");
  const tooDeep = failure(() => prepareSegment(batch.segments[0] as Segment));
  expect(tooDeep.message).toStartWith("recursion limit exceeded at line 1 column ");
  expect(tooDeep.details.diagnostics[0]?.code).toBe("invalid-input-json");
});
