import { expect, setDefaultTimeout, test } from "bun:test";
import { highlight } from "@yomilo/highlight";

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

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function tokensOf(language: string, value: string) {
  const tokens = highlight({ language, value });
  if (tokens === null) throw new Error(`Expected highlighting for ${language}`);
  return tokens;
}

function slices(language: string, value: string) {
  const bytes = bytesOf(value);
  return tokensOf(language, value).map((token) => [
    token.role,
    new TextDecoder().decode(bytes.slice(token.start, token.end)),
  ]);
}

test("aliases and case resolve to a language while plain and unknown names are not highlighted", () => {
  for (const name of ["rs", "TS", " sh ", "c++", "C#", "tsx", "yml", "hcl", "md"]) {
    expect(highlight({ language: name, value: "x" })).not.toBeNull();
  }
  for (const name of ["text", "plain", "brainfuck", "rust2"]) {
    expect(highlight({ language: name, value: "x" })).toBeNull();
  }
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

test("a line too long to highlight leaves the code plain", () => {
  expect(highlight({ language: "javascript", value: `x\n${"a".repeat(4001)}\n` })).toBeNull();
});
