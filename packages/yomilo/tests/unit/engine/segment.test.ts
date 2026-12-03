import { expect, test } from "bun:test";
import {
  type Cursor,
  type InputState,
  type Segment,
  segment,
  YomiloError,
} from "../../../src/engine/index.ts";
import { block, conformance, empty, kinds, standard } from "./support.ts";

function complete(source: string, prefix = ""): Segment[] {
  return segment(source, null, "complete", standard, prefix).segments;
}

function streamed(source: string, step: number): Segment[] {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(source);
  const segments: Segment[] = [];
  let cursor: Cursor | null = null;
  let end = 0;
  while (end < bytes.length) {
    end = Math.min(end + step, bytes.length);
    while (end < bytes.length && ((bytes[end] as number) & 0xc0) === 0x80) end += 1;
    const batch = segment(
      new TextDecoder().decode(bytes.slice(0, end)),
      cursor,
      "partial",
      standard,
      "",
    );
    segments.push(...batch.segments);
    cursor = batch.cursor;
  }
  segments.push(...segment(source, cursor, "complete", standard, "").segments);
  return segments;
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

test("streamed input confirms the same segments as the complete source", () => {
  const violations =
    "## 節\n\nこれは**重要。**次の文。\n\n1. 項目\n\n2. 項目\n\n| a | b |\n|---|---|\n| 1 |\n\n```rust\nfn main() {}\n```\n\n### 小節\n";
  for (const source of [conformance, violations]) {
    const expected = complete(source);
    for (const step of [1, 3, 17]) expect(streamed(source, step)).toEqual(expected);
  }
});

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

test("partial input leaves the growing tail pending until completed", () => {
  const source = "前の段落。\n\n```rust\nfn main() {\n";
  const batch = segment(source, null, "partial", standard, "");
  expect(kinds(batch.segments)).toEqual(["paragraph"]);
  expect(batch.pending).toBe("```rust\nfn main() {\n");
  const rest = segment(source, batch.cursor, "complete", standard, "");
  expect(kinds(rest.segments)).toEqual(["rejected"]);
  expect(rest.pending).toBe("");
});

test("a line that has not ended yet is never analysed in partial input", () => {
  const first = segment("1. 項目\n\n2", null, "partial", standard, "");
  expect(kinds(first.segments)).toEqual([]);
  expect(first.pending).toBe("1. 項目\n\n2");
  const next = segment("1. 項目\n\n2. 項目\n\n段落\n", first.cursor, "partial", standard, "");
  expect(kinds(next.segments)).toEqual(["list"]);
});

test("a partial source that may still become frontmatter stays pending", () => {
  const open = segment("---\ntitle: x\n", null, "partial", standard, "");
  expect(open.segments).toEqual([]);
  expect(open.pending).toBe("---\ntitle: x\n");
  expect(open.cursor.offset).toBe(0);
  const closed = segment("---\ntitle: x\n---\n\n# 題\n", null, "complete", standard, "");
  expect(kinds(closed.segments)).toEqual(["frontmatter", "heading"]);
});

test("the cursor carries a UTF-8 byte offset and the next index", () => {
  const batch = segment("一つ目の段落。\n\n二つ目\n", null, "partial", standard, "");
  expect(kinds(batch.segments)).toEqual(["paragraph"]);
  expect(batch.cursor.offset).toBe(new TextEncoder().encode("一つ目の段落。\n\n").length);
  expect(batch.cursor.nextIndex).toBe(1);
  expect(batch.pending).toBe("二つ目\n");
});

test("a cursor from another source is refused instead of misreading", () => {
  const batch = segment("一つ目の段落。\n\n二つ目\n", null, "partial", standard, "");
  const error = failure(() => segment("短い", batch.cursor, "partial", standard, ""));
  expect(error.details.kind).toBe("invalid-input");
  expect(error.details.diagnostics[0]?.code).toBe("invalid-cursor");
  const inside = failure(() =>
    segment("あ\n\nい\n", { ...batch.cursor, offset: 1 }, "partial", standard, ""),
  );
  expect(inside.details.diagnostics[0]?.code).toBe("invalid-cursor");
  const midLine = failure(() =>
    segment("abc\n\ndef\n", { ...batch.cursor, offset: 2 }, "partial", standard, ""),
  );
  expect(midLine.details.diagnostics[0]?.code).toBe("invalid-cursor");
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
  const ids = complete(source, "doc_1-").map((item) => {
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

test("reference IDs continue across calls through the cursor", () => {
  const first = segment("## 一\n\n```text\nx\n```\n\n## 二\n", null, "partial", standard, "");
  const second = segment(
    "## 一\n\n```text\nx\n```\n\n## 二\n\n```text\ny\n```\n",
    first.cursor,
    "complete",
    standard,
    "",
  );
  const all = [...first.segments, ...second.segments];
  const ids = all.map((item) => {
    const value = block(item);
    return value.kind === "heading" || value.kind === "code" ? value.value.id : undefined;
  });
  expect(ids).toEqual(["section-01", "code-block-001", "section-02", "code-block-002"]);
  expect(second.cursor.ids.code).toBe(2);
  expect(second.cursor.ids.section).toBe(2);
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
    message: "IdNumberOverflow: section holds at most 99 entries. Split the document.",
  });
  const codes = Array.from({ length: 1000 }, (_, index) => `\`\`\`text\n${index}\n\`\`\``).join(
    "\n\n",
  );
  const blocks = complete(`${codes}\n`);
  const final = blocks[999] as Segment;
  expect(final.content.kind).toBe("rejected");
  if (final.content.kind === "rejected") {
    expect(final.content.value.diagnostics[0]?.message).toBe(
      "IdNumberOverflow: code-block holds at most 999 entries. Split the document.",
    );
  }
});

test("a directive named like a built-in counter keeps its own counter", () => {
  const syntax = {
    directives: [{ name: "constructor", content: "none" as const, attributes: [] }],
  };
  const batch = segment("::constructor{}\n\n::constructor{}\n", null, "complete", syntax, "");
  const ids = batch.segments.map((item) => {
    const value = block(item);
    return value.kind === "directive" ? value.value.id : undefined;
  });
  expect(ids).toEqual(["constructor-001", "constructor-002"]);
  expect(batch.cursor.ids.directives).toEqual({ constructor: 2 });
});

test("the source must stay within the supported size", () => {
  const error = failure(() =>
    segment("a".repeat(8 * 1024 * 1024 + 1), null, "complete", empty, ""),
  );
  expect(error.details.kind).toBe("structure");
  expect(error.details.message).toBe(
    "ResourceLimit at 1:1: Source exceeds the supported byte limit",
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

test("invalid arguments fail with a structured YomiloError", () => {
  const prefix = failure(() => segment("a", null, "complete", empty, "1-"));
  expect(prefix.name).toBe("YomiloError");
  expect(prefix.details).toEqual({
    kind: "invalid-input",
    message: "ID prefix '1-' must start with a letter and hold only letters, digits, '-' and '_'",
    diagnostics: [
      {
        class: "semantic",
        code: "invalid-id-prefix",
        message:
          "ID prefix '1-' must start with a letter and hold only letters, digits, '-' and '_'",
        span: null,
        related: [],
      },
    ],
    preparation: null,
    inputLocation: null,
  });
  const state = failure(() => segment("a", null, "xx" as InputState, empty, ""));
  expect(state.details.diagnostics[0]?.code).toBe("invalid-input-state");
  expect(state.message).toBe("unknown variant `xx`, expected `partial` or `complete`");
  const twice = failure(() =>
    segment(
      "a",
      null,
      "complete",
      {
        directives: [
          { name: "a", content: "none", attributes: [] },
          { name: "a", content: "none", attributes: [] },
        ],
      },
      "",
    ),
  );
  expect(twice.details.diagnostics[0]?.code).toBe("invalid-syntax");
  expect(twice.message).toBe("Directive 'a' is declared twice");
});

test("malformed JSON arguments are reported the way serde reports them", () => {
  const unknown = failure(() =>
    segment("a", null, "complete", { directives: [], extra: 1 } as never, ""),
  );
  expect(unknown.details.diagnostics[0]?.code).toBe("invalid-input-json");
  expect(unknown.message).toBe("unknown field `extra`, expected `directives` at line 1 column 24");
  expect(unknown.details.inputLocation).toEqual({ line: 1, column: 24 });
  const type = failure(() => segment("a", null, "complete", { directives: 5 } as never, ""));
  expect(type.message).toBe("invalid type: integer `5`, expected a sequence at line 1 column 15");
  const missing = failure(() => segment("a", null, "complete", {} as never, ""));
  expect(missing.message).toBe("missing field `directives` at line 1 column 2");
  const cursor = {
    offset: -1,
    nextIndex: 0,
    ids: { section: 0, parent: null, child: 0, code: 0, table: 0, directives: {} },
  };
  expect(failure(() => segment("a", cursor, "complete", empty, "")).message).toBe(
    "invalid value: integer `-1`, expected usize at line 1 column 12",
  );
  expect(failure(() => segment("a", "x" as never, "complete", empty, "")).message).toBe(
    'invalid type: string "x", expected struct Cursor at line 1 column 3',
  );
});

test("an undeclared directive in the source is rejected without failing the call", () => {
  const segments = segment("::youtube{id=a}\n", null, "complete", empty, "").segments;
  expect(kinds(segments)).toEqual(["rejected"]);
});

test("reference ID counters are bounded by 32-bit integers like the WASM engine", () => {
  const ids = (section: number): Cursor => ({
    offset: 0,
    nextIndex: 0,
    ids: { section, parent: null, child: 0, code: 0, table: 0, directives: {} },
  });
  expect(failure(() => segment("## a\n", ids(4294967296), "complete", empty, "")).message).toBe(
    "invalid value: integer `4294967296`, expected usize at line 1 column 53",
  );
  const batch = segment("## a\n\n## b\n", ids(98), "complete", empty, "");
  expect(kinds(batch.segments)).toEqual(["heading", "rejected"]);
  expect(batch.cursor.ids).toMatchObject({ section: 99, parent: 99 });
});
