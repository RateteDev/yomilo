import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as wasm from "@yomilo/wasm";
import * as engine from "../../../src/engine/index.ts";

const ROOT = join(import.meta.dir, "../../../../..");
const TESTS = join(ROOT, "crates/yomilo-core/tests");
const ARTICLES = "/home/agent/workspace/web/apps/web/src/content/articles";

type Syntax = engine.Syntax;
const standard: Syntax = JSON.parse(readFileSync(join(TESTS, "fixtures/syntax.json"), "utf8"));
const media: Syntax = {
  directives: [
    {
      name: "youtube",
      content: "none",
      attributes: [
        { name: "id", type: "string", required: true },
        { name: "title", type: "string", required: true },
        { name: "autoplay", type: "boolean", required: false },
      ],
    },
    { name: "note", content: "markdown", attributes: [] },
  ],
};
const empty: Syntax = { directives: [] };
const syntaxes: [string, Syntax][] = [
  ["standard", standard],
  ["media", media],
  ["empty", empty],
];

function walk(directory: string, extension: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) found.push(...walk(path, extension));
    else if (path.endsWith(extension)) found.push(path);
  }
  return found.sort();
}

function rustStrings(text: string): string[] {
  const found: string[] = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    if (rest.startsWith("//")) {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end;
    } else if (rest.startsWith("/*")) {
      const end = text.indexOf("*/", index);
      index = end === -1 ? text.length : end + 2;
    } else if (/^b?r#*"/.test(rest)) {
      const match = /^b?r(#*)"/.exec(rest) as RegExpExecArray;
      const close = `"${match[1]}`;
      const start = index + match[0].length;
      const end = text.indexOf(close, start);
      found.push(text.slice(start, end));
      index = end + close.length;
    } else if (rest.startsWith('"') || rest.startsWith('b"')) {
      let position = index + (rest.startsWith("b") ? 2 : 1);
      let value = "";
      while (text.charAt(position) !== '"') {
        const character = text.charAt(position);
        if (character !== "\\") {
          value += character;
          position += 1;
          continue;
        }
        const next = text.charAt(position + 1);
        if (next === "\n" || next === "\r") {
          position += 2;
          while (/\s/.test(text.charAt(position))) position += 1;
          continue;
        }
        if (next === "u") {
          const close = text.indexOf("}", position);
          value += String.fromCodePoint(Number.parseInt(text.slice(position + 3, close), 16));
          position = close + 1;
          continue;
        }
        if (next === "x") {
          value += String.fromCharCode(Number.parseInt(text.slice(position + 2, position + 4), 16));
          position += 4;
          continue;
        }
        const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", "0": "\0" };
        value += map[next] ?? next;
        position += 2;
      }
      found.push(value);
      index = position + 1;
    } else if (/^'(\\u\{[0-9a-fA-F]+\}|\\.|[^\\'])'/.test(rest)) {
      index += (/^'(\\u\{[0-9a-fA-F]+\}|\\.|[^\\'])'/.exec(rest) as RegExpExecArray)[0].length;
    } else {
      index += 1;
    }
  }
  return found;
}

const nested = (depth: number, open: string, close = "") =>
  `${open.repeat(depth)}deep${close.repeat(depth)}\n`;

const hostile: string[] = [
  "",
  "\n",
  "\r\n",
  "a",
  "# 見出し\n\n本文",
  "#### h4\n",
  "# t\r\n\r\n## s\r\n\r\ntext\r\nmore\r\n",
  "a\rb\rc\r",
  "a\r\n\r\nb\r\n",
  "\ufeff# bom\n",
  "# nul \u0000 here\n",
  "絵文字 😀 と **強調😀** と `😀` と [😀](https://example.com/😀)\n",
  "😀😀😀 *😀*\n\n😀 ~~x~~ 😀\n",
  "日本語の段落。\n二行目。\n\n- 項目一\n- 項目二\n\n1. 順序\n2. 順序\n",
  "| 日本語 | 😀 |\n| --- | :---: |\n| あ | い |\n",
  "```rust\nfn main() {\n",
  "```rust\nfn main() {}\n",
  "````rust\n```\ninner\n```\n````\n",
  "~~~rust\nx\n~~~\n",
  "```\nno lang\n```\n",
  "```rust extra\nx\n```\n",
  "```rust\nx\n``` trailing\n",
  "```rust\r\nx\r\n```\r\n",
  "   ```rust\n   x\n   ```\n",
  "- ```rust\n  x\n  ```\n",
  "> ```rust\n> x\n> ```\n",
  ":::callout\nbody\n",
  ":::callout\n:::\n",
  ":::callout\ntext\n:::\n:::\n",
  ":::\n",
  ":::callout\n:::callout\ninner\n:::\n:::\n",
  ":::callout{type=note}\n```text\n:::\n```\n:::\n",
  ":::callout{type=note\nbody\n:::\n",
  ":::callout{type='x' type=y}\nbody\n:::\n",
  ":::callout{bad attr}\nbody\n:::\n",
  ':::callout{type="a\\q"}\nbody\n:::\n',
  ':::callout{type="unclosed}\nbody\n:::\n',
  ":::callout{type=あ}\nbody\n:::\n",
  ':::callout{type="\u0007"}\nbody\n:::\n',
  "text\n:::callout\nbody\n:::\n",
  "text\n\n:::callout\nbody\n:::\nafter\n",
  "  :::callout\nbody\n:::\n",
  "- :::callout\n  body\n  :::\n",
  "> :::callout\n> body\n> :::\n",
  "::image{src=figure.png}\n",
  "::image{src=figure.png}\ntext right after\n",
  "text right before\n::image{src=figure.png}\n",
  '::image{src="javascript:alert(1)"}\n',
  "::image{src=//evil.example/x}\n",
  "::image{src=figure.png ratio=16/9}\n",
  "::image{src=figure.png ratio=0/9}\n",
  "::image{src=figure.png ratio=99999999999/9}\n",
  "::image{src=figure.png ratio=4294967295/4294967295}\n",
  "::image{src=figure.png ratio=1/0}\n",
  "::image{src=figure.png ratio=/}\n",
  "::image{src=figure.png ratio=a/b}\n",
  "::image{src=figure.png zoom=false}\n",
  "::image{src=figure.png zoom=yes}\n",
  "::image{src=figure.png zoom zoom}\n",
  '::image{src=figure.png caption="日本語 😀"}\n',
  "::image{}\n",
  "::image\n",
  "::image{src}\n",
  "::image{src=}\n",
  "::nothing{a=b}\n",
  "::url-card{href=https://example.com/a?b#c}\n",
  "::url-card{href=ftp://example.com}\n",
  "::url-card{href=https://}\n",
  "::url-card{href=mailto:a@example.com}\n",
  ":::svg\n<svg>\n:::\n</svg>\n:::\n",
  ":::svg{alt=x}\n\n\n<svg/>\n\n\n:::\n",
  ":::code-group\n```bash npm\nnpm i\n```\n```bash npm\nnpm i\n```\n:::\n",
  ":::code-group\n```bash\nx\n```\n:::\n",
  ":::code-group\ntext\n:::\n",
  ":::code-group\n:::\n",
  ":::code-group\n```bash a b\nx\n```\n```sh `bad`\nx\n```\n:::\n",
  ":::callout\n# heading\n:::\n",
  ":::callout\n---\ntitle: x\n---\ntext\n:::\n",
  "---\ntitle: x\n---\n\n# t\n",
  "---\ntitle: x\n",
  "---\n",
  "---",
  "+++\ntitle = 'x'\n+++\n\n# t\n",
  "---\r\ntitle: x\r\n---\r\n\r\ntext\r\n",
  "text\n\n---\ntitle: x\n---\n",
  "---\na: 1\n---\n---\nb: 2\n---\n",
  "---\n---\n",
  "--- \na: b\n--- \n",
  "# a\n---\n",
  "a\n---\nb\n",
  "***\n",
  "___\n",
  "- - -\n",
  "Setext\n======\n",
  "Setext\n------\n",
  "# t #\n",
  "#no space\n",
  "### > closed\n\n### v open\n\n### vx\n\n### > \n\n### v \n",
  "### v\n### >\n### v a\n",
  "### &#118; x\n",
  "## > not h3\n",
  "###### six\n",
  "####### seven\n",
  "# a\n\n## b\n\n### c\n\n### d\n\n## e\n\n### f\n",
  "### orphan\n\n### orphan2\n\n## sec\n\n### sub\n",
  "text <b>html</b> text\n",
  "<div>block</div>\n",
  "<!-- comment -->\n",
  "text ![img](x.png) text\n",
  "![img](x.png)\n",
  "text [^1] text\n\n[^1]: note\n",
  "[^1]: note\n",
  "[ref]: https://example.com\n",
  "[ref][id]\n\n[id]: https://example.com\n",
  "[ref][]\n",
  "text ~~strike~~ text\n",
  "text ~single~ text\n",
  "~~unclosed\n",
  "https://example.com bare\n",
  "www.example.com\n",
  "user@example.com\n",
  "<https://example.com>\n",
  "<user@example.com>\n",
  '[link](https://example.com "title")\n',
  "[link](<https://example.com>)\n",
  "[link](https://example.com/a(b)c)\n",
  "[link](https://example.com/a\\(b)\n",
  "[link](javascript:alert(1))\n",
  "[link](mailto:a@example.com)\n",
  "[link](#anchor)\n",
  "[link](./relative/path)\n",
  "[link](../up?x=1#y)\n",
  "[link](//host/path)\n",
  "[link](http://)\n",
  "[link](http:/x)\n",
  "[link](https://a b)\n",
  "[](https://example.com)\n",
  "[a [nested](https://x.example/) b](https://y.example/)\n",
  "[https://astro.build/](https://astro.build/)\n",
  "[www.example.com](https://example.com)\n",
  "text _under_ and __strong__ text\n",
  "text *star* and **strong** and ***both*** text\n",
  "**unclosed\n",
  "*unclosed\n",
  "`unclosed\n",
  "``double`` and ` ` and `  a  ` and ` a`\n",
  "`a|b`\n\n| `a|b` |\n| --- |\n| `c\\|d` |\n",
  "line one  \nline two\n",
  "line one\\\nline two\n",
  "line\n```text\ncode\n```\nafter\n",
  "para\n> quote\n",
  "> quote\n> - item\n",
  "> # heading in quote\n",
  "> ```text\n> x\n> ```\n",
  "> > nested quote\n",
  "> a\n>\n> b\n",
  "- a\n  - b\n    - c\n",
  "- a\n\n- b\n",
  "- a\n\n  b\n- c\n",
  "* star item\n",
  "+ plus item\n",
  "1) paren\n",
  "2. starts at two\n3. three\n",
  "1. a\n3. b\n",
  "1. a\n1. b\n",
  "01. a\n",
  "- [ ] task\n- [x] done\n",
  "-  two spaces\n",
  "-     five spaces code\n",
  "1.  two spaces\n    nested\n",
  "10. ten\n11. eleven\n",
  "1. ```rust\n   x\n   ```\n",
  "9999999999. big\n",
  "| a | b |\n| - | - |\n| 1 | 2 |\n",
  "| a | b |\n|---|---|\n| 1 |\n",
  "| a | b |\n|---|---|\n| 1 | 2 | 3 |\n",
  "a | b\n--|--\n1 | 2\n",
  "| a |\n| --- |\n",
  "|\n|-|\n",
  "| a | b |\n| :-- | --: |\n| x \\| y | `z|w` |\n",
  "| a | b |\n| --- |\n",
  "| a |\n| --- |\n| |\n",
  "| ![i](x) | b |\n| --- | --- |\n",
  "$$\nmath\n$$\n",
  "$inline$\n",
  "* * *\n",
  "&amp; &#10; &#32; &lt; &copy; &unknown;\n",
  "&#10;前&#10;\n",
  "前\n\\- 項目\n",
  "前\n1\\. 項目\n",
  "前 &#32;\n&#32;後\n",
  "\\# not heading\n",
  "a\\\\b \\* \\[ \\] \\< \\> \\! \\| \\~ \\:\n",
  "text :: not directive\n",
  "text ::callout{} inline\n",
  "a\tb\n",
  "\ttab indented code\n",
  "    four space code\n",
  "text\n\n\n\n\nmany blanks\n",
  "   \n  \n",
  "\u3000ideographic\n",
  "- item\n\u3000\n- item\n",
  "```text\n\u3000\n```\n",
  "- ```text\n\u3000\n  ```\n",
  "# t\n\n  \n\n## s\n",
  "a\u2028b\u2029c\n",
  "ＡＢＣ　全角\n",
  "\u0085next line\n",
  "a\u000bb\u000cc\n",
  nested(10, "> "),
  nested(63, "> "),
  nested(64, "> "),
  nested(65, "> "),
  nested(200, "> "),
  `${Array.from({ length: 70 }, (_, i) => `${"  ".repeat(i)}- level${i}`).join("\n")}\n`,
  `${Array.from({ length: 30 }, (_, i) => `${"  ".repeat(i)}- level${i}`).join("\n")}\n`,
  `${"*".repeat(40)}a${"*".repeat(40)}\n`,
  `${"**a ".repeat(30)}\n`,
  `${"[".repeat(50)}x${"](https://e.example/)".repeat(50)}\n`,
  `${Array.from({ length: 100 }, (_, i) => `## s${i}`).join("\n\n")}\n`,
  `## a\n\n${Array.from({ length: 100 }, (_, i) => `### s${i}`).join("\n\n")}\n`,
  `${Array.from({ length: 1000 }, (_, i) => `\`\`\`text\n${i}\n\`\`\``).join("\n\n")}\n`,
  `${Array.from({ length: 1000 }, (_, i) => `| a${i} |\n| --- |`).join("\n\n")}\n`,
  `${Array.from({ length: 1000 }, (_, i) => `::url-card{href=https://example.com/${i}}`).join("\n\n")}\n`,
  `${Array.from({ length: 1000 }, (_, i) => `:::callout\n${i}\n:::`).join("\n\n")}\n`,
  `${Array.from({ length: 12 }, (_, i) => `${"#".repeat(2)} h${i}\n\n${"### x\n\n".repeat(100)}`).join("")}`,
  `${"x".repeat(10000)}\n`,
  `${"日本語".repeat(5000)}\n\n${"😀".repeat(3000)}\n`,
  "\n\n\n# after blanks\n",
  "text without newline at end",
  "# heading without newline",
  "- item without newline",
  "```rust\nfn x() {}\n```",
  "::image{src=a.png}",
  ":::callout\nbody\n:::",
  ":::callout\nbody\n:::   \n",
  "::image{src=a.png}   \n",
  ":::callout  \nbody\n:::  \n",
  ":::callout\tx\nbody\n:::\n",
  "    d\n2. o\n\n",
  "1) \n_\n    d",
  "1. a\n\n_b_\n    c\n",
  "---\r- b\n\n\td",
  "> > a\nb\n> - c\n",
  "mailto:a@b.co\n",
  "x xmpp:a@b.co/res y\n",
  "xmpp:a@b.co/\n",
  "see https://example.com now\n",
  "http://a.b/c(d) and https://x.example/a_b_c and http://localhost and http://a\n",
  "www.example.com/path?x=1. and www.a.b_c and www.-x.com\n",
  "mail email@example.com or mailto:a@b.co or xmpp:a@b.co/res or a.b+c@d-e.example.\n",
  'https://example.com. (https://example.com) "https://example.com" https://example.com/a,b;c! https://x.example/?q=(a)\n',
  "[a](https://x.example) https://y.example [b](https://z.example)\n",
  "[https://x.example](https://y.example) [www.x.example](https://y.example) [a@b.co](mailto:a@b.co)\n",
  "**https://x.example** *www.x.example* `https://x.example` ~~https://x.example~~\n",
  "https://例え.jp/パス and https://x.example/日本語\n",
  "[nested [inner](https://a.example) text](https://b.example) https://c.example\n",
  "[x](https://a.example)](https://b.example) https://c.example/(d)\n",
  "a\nhttps://x.example\nb\nwww.y.example\n",
  "| https://x.example | www.y.example |\n| --- | --- |\n| a@b.co | c |\n",
  "- https://x.example\n- www.y.example\n",
  "> https://x.example\n",
  "## https://x.example\n",
  "\u0000text\u0000 `\u0000` [\u0000](a\u0000b)\n",
  "```text\n\u0000\n```\n",
  "x\n\n```rust\n\u0000\n```\n",
  "\ufeff\ufeff# two\n",
  "> - a\n>\n> - b\n>\n\npara\n",
  "> - a\n> \n> - b\n>   \n",
  "> > - a\n> >\n> > - b\n> >\n\npara\n",
  "- a\n  - b\n  \n- c\n  \n\n",
  "1. a\n\n2. b\n   \n\n3. c\n\n\n",
  "- a\n\n\n  - b\n\n\n    c\n\n\n",
  "- a\n\n  ```text\n  x\n\n  ```\n\n\n- b\n",
  "- a\r\n\r\n- b\r\n  \r\n\r\n",
  "* a\n  \n* b\n  \n  \n",
  "+ a\n\n+ b\n\n",
  "- a\n- b\n\n  \n\n\n\n",
];

const FRAGMENTS = [
  "# 見出し",
  "## 節",
  "### 小節",
  "### > 閉じた",
  "### v 開いた",
  "#### h4",
  "#nospace",
  "Setext",
  "===",
  "---",
  "***",
  "- a",
  "- b",
  "* star",
  "+ plus",
  "1. one",
  "2. two",
  "1) paren",
  "3. three",
  "  - nested",
  "    - deeper",
  "  continuation",
  "    code indented",
  "\tTabbed",
  "> quote",
  "> > nested",
  ">",
  "> - in quote",
  "text with **strong** and *em* and `code`",
  "text with [link](https://example.com/a) here",
  "text with [bad](javascript:x) link",
  "bare https://example.com/x url",
  "www.example.com",
  "a@example.com",
  "unclosed **strong",
  "unclosed `code",
  "~~strike~~",
  "<b>html</b>",
  "![img](a.png)",
  "[^1]: note",
  "[ref]: https://example.com",
  "line with trailing  ",
  "line\\",
  "&#10; &amp; &#32;",
  "\\* escaped \\# marks",
  "日本語の文章。",
  "絵文字😀と漢字",
  "\u3000全角空白",
  "```rust",
  "```",
  "````text",
  "````",
  "~~~",
  "```rust meta",
  "fn main() {}",
  "| a | b |",
  "| --- | --- |",
  "|---|---|",
  "| 1 | 2 |",
  "| 1 |",
  "a | b",
  ":::callout",
  ":::callout{type=warning}",
  ":::code-group",
  ":::svg{alt=x}",
  ":::",
  "::image{src=a.png}",
  "::image{src=a.png ratio=16/9 zoom}",
  "::video{src=a.mp4 loop}",
  "::url-card{href=https://example.com}",
  "::url-card{href=bad}",
  "::unknown{a=b}",
  "::image{",
  '::image{src="x}',
  "---",
  "+++",
  "title: x",
  "",
  "",
  "",
  "  ",
  "   ",
  "\t",
  "\u0000",
  "\ufeff",
  "- [ ] task",
  "- [x] done",
  "<!-- c -->",
  "$$",
  "* * *",
  "_under_",
  "**bold**text",
  "a  b",
  '[a](b "t")',
  "[a](<b c>)",
  "[a][b]",
  "<https://a.example>",
  "&lt;tag&gt;",
];

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) & 0xffffffff;
    return (state >>> 0) / 0x100000000;
  };
}

function fuzz(count: number): string[] {
  const next = random(20260101);
  const separators = ["\n", "\n", "\n", "\n\n", "\r\n", "\n\n\n", "\r"];
  const results: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const size = 1 + Math.floor(next() * 9);
    let text = "";
    for (let part = 0; part < size; part += 1) {
      text += FRAGMENTS[Math.floor(next() * FRAGMENTS.length)] ?? "";
      text += separators[Math.floor(next() * separators.length)] ?? "\n";
    }
    results.push(next() < 0.2 ? text.replace(/\n$/, "") : text);
  }
  return results;
}

const fuzzed = new Set<string>();

function gather(): string[] {
  const inputs = new Set<string>();
  for (const file of walk(TESTS, ".rs")) {
    for (const value of rustStrings(readFileSync(file, "utf8"))) inputs.add(value);
  }
  inputs.add(readFileSync(join(TESTS, "fixtures/conformance.md"), "utf8"));
  for (const file of walk(ARTICLES, ".md")) inputs.add(readFileSync(file, "utf8"));
  for (const value of hostile) inputs.add(value);
  for (const value of fuzz(Number(process.env.DIFF_FUZZ ?? "1500"))) {
    if (!inputs.has(value)) fuzzed.add(value);
    inputs.add(value);
  }
  return [...inputs];
}

function canon(value: unknown): string {
  return (
    JSON.stringify(value, (_key, item: unknown) => {
      if (item !== null && typeof item === "object" && !Array.isArray(item)) {
        return Object.fromEntries(
          Object.entries(item as Record<string, unknown>).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0,
          ),
        );
      }
      return item;
    }) ?? "undefined"
  );
}

function firstDiff(a: unknown, b: unknown, path = "$"): string | null {
  if (
    typeof a !== typeof b ||
    Array.isArray(a) !== Array.isArray(b) ||
    (a === null) !== (b === null)
  ) {
    return `${path}: ${canon(a).slice(0, 200)} <> ${canon(b).slice(0, 200)}`;
  }
  if (a === null || typeof a !== "object") {
    return a === b ? null : `${path}: ${canon(a).slice(0, 200)} <> ${canon(b).slice(0, 200)}`;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      const found = firstDiff(a[index], b[index], `${path}[${index}]`);
      if (found !== null) return found;
    }
    return null;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const found = firstDiff(left[key], right[key], `${path}.${key}`);
    if (found !== null) return found;
  }
  return null;
}

type Outcome = { ok: unknown } | { error: unknown } | { panic: string };

function run(call: () => unknown): Outcome {
  try {
    return { ok: call() };
  } catch (error) {
    if (
      error instanceof engine.YomiloError ||
      (error instanceof Error && error.name === "YomiloError")
    ) {
      return { error: (error as engine.YomiloError).details };
    }
    return { panic: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
}

const mismatches: string[] = [];
const panics: string[] = [];
let comparisons = 0;

function isRustInvariantViolation(outcome: Outcome): boolean {
  if ("error" in outcome)
    return (outcome.error as { kind?: string }).kind === "invariant-violation";
  if ("ok" in outcome) {
    const result = outcome.ok as { error?: { kind?: string } | null };
    return (
      result !== null && typeof result === "object" && result.error?.kind === "invariant-violation"
    );
  }
  return false;
}

function record(entry: string, input: string): void {
  const reason = KNOWN_DIFFERENCES.get(input);
  if (reason === undefined) mismatches.push(entry);
  else knownDifferences.push(`${reason}: ${entry.split("\n")[0]}`);
}

function compare(
  label: string,
  input: string,
  wasmCall: () => unknown,
  tsCall: () => unknown,
): Outcome {
  comparisons += 1;
  const expected = run(wasmCall);
  if ("panic" in expected) {
    panics.push(`${label}: ${expected.panic} :: ${JSON.stringify(input.slice(0, 80))}`);
    return expected;
  }
  const actual = run(tsCall);
  if ("panic" in actual) {
    mismatches.push(`${label}: TS threw ${actual.panic} :: ${JSON.stringify(input.slice(0, 200))}`);
    return actual;
  }
  if (isRustInvariantViolation(expected) && !isRustInvariantViolation(actual)) {
    knownDifferences.push(
      `markdown-rs rejects the document with an invariant violation, the TS engine parses it: ${label}`,
    );
    return expected;
  }
  if (canon(expected) !== canon(actual)) {
    record(
      `${label} :: ${JSON.stringify(input.slice(0, 300))}\n  ${firstDiff(expected, actual)}`,
      input,
    );
  }
  return expected;
}

function boundaries(input: string): number[] {
  const points = new Set<number>();
  const encoder = new TextEncoder();
  const bytes = encoder.encode(input);
  const isBoundary = (offset: number) =>
    offset === bytes.length || ((bytes[offset] as number) & 0xc0) !== 0x80;
  const total = bytes.length;
  if (total <= 300) {
    for (let offset = 0; offset <= total; offset += 1) if (isBoundary(offset)) points.add(offset);
  } else {
    let offset = 0;
    const lines = input.split(/(?<=\n)/);
    const stride = Math.max(1, Math.floor(lines.length / 60));
    lines.forEach((line, index) => {
      if (index % stride === 0) {
        for (const delta of [-1, 0, 1, 2]) {
          const point = offset + delta;
          if (point >= 0 && point <= total && isBoundary(point)) points.add(point);
        }
      }
      offset += encoder.encode(line).length;
    });
    let seed = 12345;
    for (let count = 0; count < 40; count += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const point = seed % (total + 1);
      if (isBoundary(point)) points.add(point);
    }
  }
  return [...points].sort((a, b) => a - b);
}

function slice(input: string, byteLength: number): string {
  const bytes = new TextEncoder().encode(input).slice(0, byteLength);
  return new TextDecoder().decode(bytes);
}

const INDENTED_CODE =
  "markdown-rs starts an indented code block, micromark a paragraph continuation, after a list-related construct";

const KNOWN_DIFFERENCES = new Map<string, string>([
  ["    d\n2. o\n\n", INDENTED_CODE],
  ["1) \n_\n    d", INDENTED_CODE],
  ["1. a\n\n_b_\n    c\n", INDENTED_CODE],
  ["1) paren\n\n\n_under_\n    code indented\n```\n\tTabbed\n    code indented\n\n", INDENTED_CODE],
  [
    "\t\n> > nested\n\n::url-card{href=bad}\n\n    code indented\n2. two\n\n\n````text\n\n:::\r\n",
    INDENTED_CODE,
  ],
  ["---\r- b\n\n\td", "markdown-rs mishandles containers after an unclosed frontmatter fence"],
  [
    "---\r- b\n| 1 |\n\n\tTabbed\n\tTabbed",
    "markdown-rs mishandles containers after an unclosed frontmatter fence",
  ],
  ["> > a\nb\n> - c\n", "micromark ends a nested quote after the prefix of the next line"],
  [
    "日本語の文章。\r  \n&#10; &amp; &#32;\r\n3. three\n3. three\nfn main() {}\n> > nested\r\ntitle: x\n> - in quote\n",
    "micromark ends a nested quote after the prefix of the next line",
  ],
  [
    "mailto:a@b.co\n",
    "mailto: and xmpp: prefixes are part of the autolink in markdown-rs, not in micromark",
  ],
  [
    "x xmpp:a@b.co/res y\n",
    "mailto: and xmpp: prefixes are part of the autolink in markdown-rs, not in micromark",
  ],
  [
    "xmpp:a@b.co/\n",
    "an xmpp: address whose domain ends in '/' is plain text in markdown-rs, a bare autolink in micromark",
  ],
  [
    "mail email@example.com or mailto:a@b.co or xmpp:a@b.co/res or a.b+c@d-e.example.\n",
    "mailto: and xmpp: prefixes are part of the autolink in markdown-rs, not in micromark",
  ],
  [
    `${"[".repeat(50)}x${"](https://e.example/)".repeat(50)}\n`,
    "a URL after an inactive link label is split at ')' by markdown-rs, not by micromark",
  ],
]);
const knownDifferences: string[] = [];

const inputs = gather().slice(0, Number(process.env.DIFF_MAX ?? "100000"));
const part = process.env.DIFF_PART ?? "all";

test("the corpus is gathered", () => {
  console.log(`corpus: ${inputs.length} inputs, ${syntaxes.length} syntaxes`);
  expect(inputs.length).toBeGreaterThan(500);
});

test.skipIf(part === "stream")(
  "complete segmentation, preparation, formatting and canonical checks are identical",
  () => {
    for (const [name, syntax] of syntaxes) {
      for (const input of inputs) {
        for (const prefix of ["", "p1-"]) {
          const expected = compare(
            `segment[${name},${JSON.stringify(prefix)}]`,
            input,
            () => wasm.segment(input, null, "complete", syntax, prefix),
            () => engine.segment(input, null, "complete", syntax, prefix),
          );
          if (prefix === "p1-" && "ok" in expected) {
            for (const item of (expected.ok as engine.SegmentBatch).segments) {
              compareBoth(`prepare[${name}]`, input, item);
            }
          }
        }
        compare(
          `format[${name}]`,
          input,
          () => wasm.formatSource(input, syntax),
          () => engine.formatSource(input, syntax),
        );
        compare(
          `canonical[${name}]`,
          input,
          () => wasm.checkCanonical(input, syntax),
          () => engine.checkCanonical(input, syntax),
        );
      }
    }
    report();
  },
  900000,
);

function stripTokens(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (key, item: unknown) => {
      if (key === "highlighting" && item !== null && typeof item === "object") {
        const highlighting = item as {
          kind: string;
          value: { language?: string; reason?: unknown };
        };
        return highlighting.kind === "highlighted"
          ? { kind: "highlighted", value: { language: highlighting.value.language } }
          : item;
      }
      return item;
    }),
  );
}

function compareBoth(label: string, input: string, item: engine.Segment): void {
  const expected = run(() => wasm.prepareSegment(item));
  const actual = run(() => engine.prepareSegment(item));
  comparisons += 1;
  if ("panic" in expected) {
    panics.push(`${label}: ${expected.panic}`);
    return;
  }
  if ("panic" in actual) {
    mismatches.push(`${label}: TS threw ${actual.panic}`);
    return;
  }
  const left = canon("ok" in expected ? stripTokens(expected.ok) : expected);
  const right = canon("ok" in actual ? stripTokens(actual.ok) : actual);
  if (left !== right) {
    record(
      `${label} :: ${JSON.stringify(input.slice(0, 200))}\n  ${firstDiff(JSON.parse(left), JSON.parse(right))}`,
      input,
    );
  }
  if ("ok" in actual) checkTokens(actual.ok as engine.RenderSegment, label);
}

function checkTokens(value: unknown, label: string): void {
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node === null || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    if (typeof record.sourceLanguage === "string" && typeof record.value === "string") {
      const highlighting = record.highlighting as engine.RenderCodeBlock["highlighting"];
      if (highlighting.kind === "highlighted") {
        const length = new TextEncoder().encode(record.value).length;
        let previous = 0;
        for (const token of highlighting.value.tokens) {
          if (token.start < previous || token.end <= token.start || token.end > length) {
            mismatches.push(
              `${label}: invalid token ${JSON.stringify(token)} in ${JSON.stringify(record.value.slice(0, 80))}`,
            );
          }
          previous = token.end;
        }
      }
    }
    Object.values(record).forEach(visit);
  };
  visit(value);
}

function streamed(name: string, input: string, syntax: Syntax, prefix: string): void {
  let counter = 0;
  let wasmCursor: engine.Cursor | null = null;
  let tsCursor: engine.Cursor | null = null;
  for (const point of boundaries(input)) {
    const text = slice(input, point);
    const left: Outcome = run(() => wasm.segment(text, wasmCursor, "partial", syntax, prefix));
    const right: Outcome = run(() => engine.segment(text, tsCursor, "partial", syntax, prefix));
    comparisons += 1;
    if ("panic" in left) {
      panics.push(`stream[${name}] @${point}: ${left.panic} :: ${JSON.stringify(text.slice(-40))}`);
      return;
    }
    if ("panic" in right || canon(left) !== canon(right)) {
      record(
        `stream[${name},${JSON.stringify(prefix)}] @${point} :: ${JSON.stringify(text.slice(-120))}\n  ${firstDiff(left, right)}`,
        input,
      );
      return;
    }
    if ("ok" in left) {
      wasmCursor = (left.ok as engine.SegmentBatch).cursor;
      tsCursor = (right as { ok: engine.SegmentBatch }).ok.cursor;
    }
    counter += 1;
    if (counter % 3 === 0) {
      compare(
        `partial-alone[${name}] @${point}`,
        text,
        () => wasm.segment(text, null, "partial", syntax, prefix),
        () => engine.segment(text, null, "partial", syntax, prefix),
      );
    }
  }
  compare(
    `stream-complete[${name}]`,
    input,
    () => wasm.segment(input, wasmCursor, "complete", syntax, prefix),
    () => engine.segment(input, tsCursor, "complete", syntax, prefix),
  );
}

test.skipIf(part === "complete")(
  "partial streaming at many split points is identical, with and without id prefixes",
  () => {
    for (const [name, syntax] of syntaxes) {
      let sampled = 0;
      for (const input of inputs) {
        if (fuzzed.has(input)) {
          if (name !== "standard" || sampled >= 250) continue;
          sampled += 1;
          streamed(name, input, syntax, "");
          continue;
        }
        if (input.length > 1500 && name !== "standard") continue;
        streamed(name, input, syntax, "");
        if (input.length < 1500) streamed(name, input, syntax, "doc_1-");
      }
    }
    report();
  },
  900000,
);

function report(): void {
  console.log(`comparisons so far: ${comparisons}, wasm panics skipped: ${panics.length}`);
  if (panics.length > 0)
    console.log(`wasm panics:\n${[...new Set(panics)].slice(0, 20).join("\n")}`);
  const seen = new Set<string>();
  const distinct = mismatches.filter((entry) => {
    const key = entry.split("\n")[0]?.replace(/^[^:]*(\[[^\]]*\])?[^:]*:: /, "") ?? entry;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (process.env.DIFF_DUMP) writeFileSync(process.env.DIFF_DUMP, mismatches.join("\n\n"));
  console.log(
    `mismatches: ${mismatches.length}, distinct inputs: ${distinct.length}, known differences: ${knownDifferences.length}`,
  );
  if (knownDifferences.length > 0) {
    console.log(`known differences:\n${[...new Set(knownDifferences)].join("\n")}`);
  }
  expect(distinct.slice(0, 30).join("\n\n")).toBe("");
}
