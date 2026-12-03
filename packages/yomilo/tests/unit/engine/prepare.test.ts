import { expect, test } from "bun:test";
import { prepareSegmentValue as prepareSegment } from "../../../src/engine/prepare.ts";
import { segmentSource as segment } from "../../../src/engine/segment.ts";
import type { RenderBlockNode, RenderCodeBlock } from "../../../src/engine/types.ts";
import { conformance, standard } from "./support.ts";

test("preparing gives every heading but h1 its section ID", () => {
  const batch = segment("# 題\n\n## 一\n\n### 小\n", standard, "");
  expect(
    batch.map((item) => {
      const content = prepareSegment(item).content;
      return content.kind === "block" ? content.value : null;
    }),
  ).toEqual([
    { kind: "heading", value: { level: "h1", id: null, content: [{ kind: "text", value: "題" }] } },
    {
      kind: "heading",
      value: { level: "h2", id: "section-01", content: [{ kind: "text", value: "一" }] },
    },
    {
      kind: "heading",
      value: { level: "h3", id: "section-01-01", content: [{ kind: "text", value: "小" }] },
    },
  ]);
});

test("preparing keeps directive attributes, nested blocks and code entries", () => {
  const batch = segment(conformance, standard, "p-");
  const prepared = batch.map((item) => prepareSegment(item));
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
  expect(group.value.id).toBe("p-code-group-001");
  const code: RenderCodeBlock | undefined = group.value.content.value[0]?.code;
  expect(code?.language).toBe("bash");
  expect(code?.id).toMatch(/^p-code-block-\d{3}$/);
});

test("preparing passes frontmatter and rejected segments through unchanged", () => {
  const batch = segment("---\na: 1\n---\n\n**bad\n", standard, "");
  const [frontmatter, rejected] = batch.map((item) => prepareSegment(item));
  expect(frontmatter).toEqual({
    index: 0,
    content: { kind: "frontmatter", value: { format: "yaml", value: "a: 1" } },
  });
  expect(rejected?.content.kind).toBe("rejected");
  expect(JSON.stringify(rejected?.content)).toBe(JSON.stringify(batch[1]?.content));
});

test("preparing does not modify its input or share its inline nodes", () => {
  const batch = segment("# 題\n\n段落 *強調*\n\n| a |\n| - |\n", standard, "");
  const before = JSON.stringify(batch);
  const prepared = batch.map((item) => prepareSegment(item));
  expect(JSON.stringify(batch)).toBe(before);
  const paragraph = prepared[1]?.content;
  if (paragraph?.kind === "block" && paragraph.value.kind === "paragraph") {
    paragraph.value.value.content.length = 0;
  }
  expect(JSON.stringify(batch)).toBe(before);
});
