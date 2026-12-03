import { expect, test } from "bun:test";
import { createYomilo, defineDirective, defineRule, headingLevel, spanText } from "@yomilo/core";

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

const singleBang = defineRule({
  name: "single-bang",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      const text = spanText(source, segment.span);
      if (text.includes("！！")) {
        report(segment, "Use one ！", { span: segment.span, text: text.replaceAll("！！", "！") });
      }
    }
  },
});

const yomilo = createYomilo({ directives: [youtube], rules: [singleTitle, singleBang] });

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
      fix: null,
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
  expect(segment?.content).toMatchObject({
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

test("fixes that overlap in one segment are all applied and each is listed", () => {
  const result = yomilo.check("# 題\n\n* 項目！！\n", { fix: "safe" });
  expect([result.source, result.fixes.map((fix) => [fix.plugin, fix.before, fix.after])]).toEqual([
    "# 題\n\n- 項目！\n",
    [
      [null, "*", "-"],
      ["single-bang", "- 項目！！", "- 項目！"],
    ],
  ]);
});

test("a problem without a fix leaves the source as it is", () => {
  const source = '# 回答\n\n::youtube{id="abc" title="設定"}\n';
  const result = yomilo.check(source, { fix: "unsafe" });
  expect([result.source, result.fixes]).toEqual([source, []]);
});

test("a code block without a language is given the text language", () => {
  expect(yomilo.check("# 題\n\n```\nx\n```\n", { fix: "safe" }).source).toBe(
    "# 題\n\n```text\nx\n```\n",
  );
});

test("code metadata outside a code group is removed only when unsafe fixes are asked for", () => {
  const source = "# 題\n\n```ts title=a\nx\n```\n";
  expect([
    yomilo.check(source, { fix: "safe" }).source,
    yomilo.check(source, { fix: "unsafe" }).source,
  ]).toEqual([source, "# 題\n\n```ts\nx\n```\n"]);
});

test("a hard line break is fixed to a plain line break", () => {
  expect(yomilo.check("# 題\n\n前  \n中\\\n後\n", { fix: "safe" }).source).toBe(
    "# 題\n\n前\n中\n後\n",
  );
});

test("a tilde code fence becomes a backtick fence longer than any backtick run inside", () => {
  expect(yomilo.check("# 題\n\n~~~ts\nconst a = ```;\n~~~\n", { fix: "safe" }).source).toBe(
    "# 題\n\n````ts\nconst a = ```;\n````\n",
  );
});
