import { expect, setDefaultTimeout, test } from "bun:test";
import { highlight } from "@yomilo/highlight";

setDefaultTimeout(60000);

const ROLES = [
  "comment",
  "keyword",
  "string",
  "constant",
  "function",
  "type",
  "property",
  "variable",
  "punctuation",
];

function tokensOf(language: string, value: string) {
  const tokens = highlight({ language, value });
  if (tokens === null) throw new Error(`Expected highlighting for ${language}`);
  return tokens;
}

function slices(language: string, value: string) {
  return tokensOf(language, value).map((token) => [
    token.role,
    value.slice(token.start, token.end),
  ]);
}

test("aliases and case resolve to a language while plain and unknown names are not highlighted", () => {
  for (const name of ["rs", "TS", " sh ", "c++", "yml"]) {
    expect(highlight({ language: name, value: "x" })).not.toBeNull();
  }
  for (const name of ["text", "brainfuck"]) {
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
    const length = source.length;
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

test("token offsets are string indices", () => {
  const source = 'const s = "日本語😀"; // コメント\nconst t = "x";\n';
  const found = slices("javascript", source);
  expect(found).toContainEqual(["comment", "// コメント"]);
  expect(found).toContainEqual(["string", '"x"']);
});

test("a line too long to highlight leaves the code plain", () => {
  expect(highlight({ language: "javascript", value: `x\n${"a".repeat(4001)}\n` })).toBeNull();
});

test("constants, python function calls and html tags receive roles", () => {
  const py = slices(
    "python",
    "class Child(Base):\n    x = helper(max_length=200, required=False)\n",
  );
  expect(py).toContainEqual(["type", "Base"]);
  expect(py).toContainEqual(["function", "helper"]);
  expect(py).toContainEqual(["constant", "200"]);
  expect(py).toContainEqual(["constant", "False"]);

  const json = slices("json", '{"port": 8787, "ok": true, "none": null}\n');
  expect(json).toContainEqual(["constant", "8787"]);
  expect(json).toContainEqual(["constant", "true"]);
  expect(json).toContainEqual(["constant", "null"]);

  const html = slices("html", '<div class="a">hi</div>\n');
  expect(html).toContainEqual(["type", "div"]);
});

test("markdown headings, inline code, links, lists and quotes receive roles", () => {
  const md = slices(
    "markdown",
    "## Writing style\nUse `code`, **bold**, [docs](https://example.com)\n- item\n> quote\n",
  );
  expect(md).toContainEqual(["keyword", "## Writing style"]);
  expect(md).toContainEqual(["string", "`code`"]);
  expect(md).toContainEqual(["constant", "bold"]);
  expect(md).toContainEqual(["string", "docs"]);
  expect(md).toContainEqual(["property", "https://example.com"]);
  expect(md).toContainEqual(["keyword", "-"]);
  expect(md).toContainEqual(["comment", "> quote"]);
});
