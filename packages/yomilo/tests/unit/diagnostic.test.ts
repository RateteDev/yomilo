import { expect, test } from "bun:test";
import { createYomilo, defineDirective, formatProblems } from "@yomilo/core";

const yomilo = createYomilo({
  directives: [
    defineDirective({ name: "mark", content: "none", attributes: { src: { type: "string" } } }),
  ],
  rules: [],
});

test("every problem is listed under the path with its position and related declarations", () => {
  const { problems } = yomilo.check('# Title\n\n#### Too deep\n\n::mark{src="a" src="b"}\n');
  const lines = formatProblems("article.md", problems).split("\n");
  expect(lines[0]).toBe("article.md");
  expect(lines).toContain("  3:1  unsupported-syntax: Only h1, h2, and h3 headings are supported");
  expect(lines.some((line) => /^ {4}5:8 {2}related: /.test(line))).toBe(true);
});
