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
  expect(result.segments.map((segment) => segment.type)).toEqual(["block", "rejected"]);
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
  expect(result.segments.map((segment) => segment.type)).toEqual(["block", "block", "rejected"]);
  expect(result.problems.map((problem) => [problem.plugin, problem.span?.start.line])).toEqual([
    ["single-title", 5],
  ]);
});

test("a lone surrogate in the source is read as a replacement character", () => {
  const [segment] = createYomilo({ directives: [], rules: [] }).check("a\ud800b\n").segments;
  expect(segment).toMatchObject({
    type: "block",
    node: { type: "paragraph", children: [{ type: "text", value: "a\ufffdb" }] },
  });
});

test("a list nested as deep as the check accepts is prepared", async () => {
  const yomilo = createYomilo({ directives: [], rules: [] });
  const nested = Array.from({ length: 30 }, (_, level) => `${"  ".repeat(level)}- level`).join(
    "\n",
  );
  const { segments } = yomilo.check(`${nested}\n`);
  const [prepared] = await yomilo.prepare(segments);
  expect(prepared?.type).toBe("block");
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

test("prepare highlights code blocks with the highlighter passed to prepare", async () => {
  const plain = createYomilo({ directives: [], rules: [] });
  const { segments } = plain.check("```ts\nconst x = 1;\n```\n");
  const [prepared] = await plain.prepare(segments, {
    highlight: () => [{ start: 0, end: 5, role: "keyword" }],
  });
  expect(prepared).toMatchObject({
    type: "block",
    node: { type: "code", tokens: [{ start: 0, end: 5, role: "keyword" }] },
  });
});

const memo = defineDirective({
  name: "memo",
  content: "text",
  attributes: {},
  check: ({ content }, report) => {
    if (content.type !== "text") return;
    const index = content.value.indexOf("！！");
    if (index !== -1) report(null, "Use one ！", { start: index, end: index + 2, text: "！" });
  },
});

test("a fix inside text content points at its characters across lines and surrogate pairs", () => {
  const checker = createYomilo({ directives: [memo], rules: [] });
  const source = ":::memo\n😀a\n😀！！\n:::\n";
  expect(checker.check(source).problems[0]?.fix?.span).toEqual({
    start: { offset: 14, line: 3, column: 3 },
    end: { offset: 16, line: 3, column: 5 },
  });
  expect(checker.check(source, { fix: "safe" }).source).toBe(":::memo\n😀a\n😀！\n:::\n");
});

test("a fix inside text content with CRLF line breaks replaces the whole content", () => {
  const checker = createYomilo({ directives: [memo], rules: [] });
  const source = ":::memo\r\na\r\n😀！！\r\n:::\r\n";
  expect(checker.check(source).problems[0]?.fix).toEqual({
    span: {
      start: { offset: 9, line: 2, column: 1 },
      end: { offset: 16, line: 3, column: 5 },
    },
    text: "a\n😀！",
    unsafe: false,
  });
  expect(checker.check(source, { fix: "safe" }).source).toBe(":::memo\r\na\n😀！\r\n:::\r\n");
});
