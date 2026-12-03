import { expect, test } from "bun:test";
import { createYomilo, defineDirective, defineRule, headingLevel } from "@yomilo/core";

const youtube = defineDirective({
  name: "youtube",
  content: "none",
  attributes: {
    id: { type: "string", required: true },
    title: { type: "string", required: true },
  },
  check: ({ attributes }, report) => {
    if (!/^[\w-]{11}$/.test(attributes.id)) report("id", "id must be 11 characters");
  },
});

const singleTitle = defineRule({
  name: "single-title",
  body: ({ segments }, report) => {
    const titles = segments.filter((segment) => headingLevel(segment) === "h1");
    for (const extra of titles.slice(1)) report(extra, "A body can have only one # title");
  },
});

const yomilo = createYomilo({ directives: [youtube], rules: [singleTitle] });

test("a failed directive check rejects the segment and points at the attribute", () => {
  const source = '# 回答\n\n::youtube{id="abc" title="設定"}\n';
  const result = yomilo.check(source);
  expect(result.segments.map((segment) => segment.content.kind)).toEqual(["block", "rejected"]);
  expect(result.problems).toEqual([
    {
      plugin: "youtube",
      code: "plugin",
      message: "id must be 11 characters",
      span: expect.objectContaining({ start: expect.objectContaining({ line: 3, column: 14 }) }),
      related: [],
    },
  ]);
});

test("a body rule rejects every title after the first", () => {
  const result = yomilo.check("# 回答\n\n本文\n\n# まとめ\n");
  expect(result.segments.map((segment) => segment.content.kind)).toEqual([
    "block",
    "block",
    "rejected",
  ]);
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["single-title", 5],
  ]);
});

test("the canonical check fails on a plugin problem that the engine alone would accept", () => {
  const result = yomilo.checkCanonical('::youtube{id="abc" title="設定"}\n');
  expect(result.canonical).toBe(false);
  expect(result.problems.map((problem) => [problem.plugin, problem.code])).toEqual([
    ["youtube", "plugin"],
  ]);
});

test("a lone surrogate in the source is read as a replacement character", () => {
  const [segment] = createYomilo({ directives: [], rules: [] }).check("a\ud800b\n").segments;
  expect(segment?.content).toEqual({
    kind: "block",
    value: { kind: "paragraph", value: { content: [{ kind: "text", value: "a\ufffdb" }] } },
  });
});

test("a list nested as deep as the check accepts is prepared", async () => {
  const yomilo = createYomilo({ directives: [], rules: [] });
  const nested = Array.from({ length: 30 }, (_, level) => `${"  ".repeat(level)}- level`).join(
    "\n",
  );
  const { segments } = yomilo.check(`${nested}\n`);
  const [prepared] = await yomilo.prepare(segments, undefined as never);
  expect(prepared?.content.kind).toBe("block");
});
