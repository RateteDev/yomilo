import { expect, test } from "bun:test";
import { segmentSource as segment } from "../../../src/engine/segment.ts";
import type { Segment } from "../../../src/engine/types.ts";
import { block, complete, empty, kinds, standard } from "./support.ts";

test("a violation rejects only its own segment with its source and position", () => {
  const source = "## 節\n\n前の段落。\n\nこれは**重要。**次の文。\n\n- 後の項目\n";
  const segments = complete(source);
  expect(kinds(segments)).toEqual(["heading", "paragraph", "rejected", "list"]);
  const content = (segments[2] as Segment).content;
  if (content.kind !== "rejected") throw new Error("Expected a rejected segment");
  expect(content.value.source).toBe("これは**重要。**次の文。");
  expect(content.value.diagnostics).toHaveLength(1);
  expect(content.value.diagnostics[0]?.code).toBe("invalid-inline-syntax");
  expect(content.value.diagnostics[0]?.span.start.line).toBe(5);
});

test("spans use UTF-8 byte offsets with line and code point columns", () => {
  const segments = complete("日本語😀 text\n\n😀 *強調*\r\n\r\n- 項目\r\n");
  expect((segments[0] as Segment).span).toEqual({
    start: { byteOffset: 0, line: 1, column: 1 },
    end: { byteOffset: 18, line: 1, column: 10 },
  });
  expect((segments[1] as Segment).span).toEqual({
    start: { byteOffset: 20, line: 3, column: 1 },
    end: { byteOffset: 33, line: 3, column: 7 },
  });
  expect((segments[2] as Segment).span.start).toEqual({ byteOffset: 37, line: 5, column: 1 });
});

test("line endings of every kind are counted as a single line break", () => {
  const segments = complete("a\r\n\r\nb\r\rc\n\nd");
  expect(segments.map((item) => item.span.start.line)).toEqual([1, 3, 5, 7]);
  expect(kinds(segments)).toEqual(["paragraph", "paragraph", "paragraph", "paragraph"]);
});

test("frontmatter is recognised only at the start of the document", () => {
  const start = complete("---\ntitle: x\n---\n\n# 題\n");
  expect(kinds(start)).toEqual(["frontmatter", "heading"]);
  const later = complete("# 題\n\n---\ntitle: x\n---\n");
  expect(kinds(later)).toContain("rejected");
  const toml = complete("+++\ntitle = 'x'\n+++\n");
  expect((toml[0] as Segment).content).toEqual({
    kind: "frontmatter",
    value: { format: "toml", value: "title = 'x'" },
  });
});

test("reference IDs follow the section hierarchy and the id prefix", () => {
  const source =
    "# 題\n\n## 一\n\n### 一の一\n\n```text\nx\n```\n\n### 一の二\n\n## 二\n\n### 二の一\n\n| a |\n| - |\n";
  const ids = complete(source, standard, "doc_1-").map((item) => {
    const value = block(item);
    if (value.kind === "heading") return value.value.id;
    if (value.kind === "code" || value.kind === "table") return value.value.id;
    return undefined;
  });
  expect(ids).toEqual([
    null,
    "doc_1-section-01",
    "doc_1-section-01-01",
    "doc_1-code-block-001",
    "doc_1-section-01-02",
    "doc_1-section-02",
    "doc_1-section-02-01",
    "doc_1-table-001",
  ]);
});

test("a third level heading before any section takes a section number", () => {
  const ids = complete("### 孤立\n\n### 次\n").map((item) => {
    const value = block(item);
    return value.kind === "heading" ? value.value.id : undefined;
  });
  expect(ids).toEqual(["section-01", "section-02"]);
});

test("counts that overflow a reference ID reject the segment and keep counting", () => {
  const sections = Array.from({ length: 100 }, (_, index) => `## 節${index}`).join("\n\n");
  const segments = complete(`${sections}\n`);
  expect(
    kinds(segments)
      .slice(0, 99)
      .every((kind) => kind === "heading"),
  ).toBe(true);
  const last = segments[99] as Segment;
  expect(last.content.kind).toBe("rejected");
  if (last.content.kind !== "rejected") return;
  expect(last.content.value.diagnostics[0]).toMatchObject({
    class: "semantic",
    code: "resource-limit",
    message: "section holds at most 99 entries. Split the document.",
  });
  const codes = Array.from({ length: 1000 }, (_, index) => `\`\`\`text\n${index}\n\`\`\``).join(
    "\n\n",
  );
  const blocks = complete(`${codes}\n`);
  const final = blocks[999] as Segment;
  expect(final.content.kind).toBe("rejected");
  if (final.content.kind === "rejected") {
    expect(final.content.value.diagnostics[0]?.message).toBe(
      "code-block holds at most 999 entries. Split the document.",
    );
  }
});

test("a directive named like a built-in counter keeps its own counter", () => {
  const syntax = {
    directives: [{ name: "constructor", content: "none" as const, attributes: [] }],
  };
  const segments = segment("::constructor{}\n\n::constructor{}\n", syntax, "");
  const ids = segments.map((item) => {
    const value = block(item);
    return value.kind === "directive" ? value.value.id : undefined;
  });
  expect(ids).toEqual(["constructor-001", "constructor-002"]);
});

test("the source must stay within the supported size", () => {
  expect(() => complete("a".repeat(8 * 1024 * 1024 + 1), empty)).toThrow(
    "resource-limit at 1:1: Source exceeds the supported byte limit",
  );
});

test("nesting beyond the supported depth is rejected, not parsed", () => {
  const nested = (depth: number) =>
    `${Array.from({ length: depth }, (_, level) => `${"  ".repeat(level)}- level`).join("\n")}\n`;
  const ok = complete(nested(30));
  expect(kinds(ok)).toEqual(["list"]);
  const deep = complete(nested(40));
  expect(deep[0]?.content.kind).toBe("rejected");
  if (deep[0]?.content.kind === "rejected") {
    expect(deep[0].content.value.diagnostics[0]?.code).toBe("resource-limit");
  }
});

test("an id prefix that cannot start an HTML id is refused", () => {
  expect(() => complete("a", empty, "1-")).toThrow(
    "ID prefix '1-' must start with a letter and hold only letters, digits, '-' and '_'",
  );
});
