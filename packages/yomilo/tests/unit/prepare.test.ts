import { expect, test } from "bun:test";
import {
  renderSegment as prepareSegment,
  type RenderBlockNode,
  type RenderCodeBlock,
  type RenderDirective,
} from "../../src/prepare.ts";
import { type Segment, segmentSource as segment } from "../../src/segment.ts";
import { conformance, standard } from "../utils/support.ts";

test("preparing gives every heading but h1 its section ID", () => {
  const batch = segment("# 題\n\n## 一\n\n### 小\n", standard, "");
  expect(
    batch.map((item) => {
      const prepared = prepareSegment(item);
      return prepared.type === "block" ? prepared.node : null;
    }),
  ).toEqual([
    { type: "heading", level: "h1", id: null, children: [{ type: "text", value: "題" }] },
    { type: "heading", level: "h2", id: "section-01", children: [{ type: "text", value: "一" }] },
    {
      type: "heading",
      level: "h3",
      id: "section-01-01",
      children: [{ type: "text", value: "小" }],
    },
  ]);
});

test("preparing keeps directive attributes, nested blocks and code entries", () => {
  const batch = segment(conformance, standard, "p-");
  const prepared = batch.map((item) => prepareSegment(item));
  const directives: RenderDirective[] = [];
  const visit = (nodes: readonly RenderBlockNode[]) => {
    for (const node of nodes) {
      if (node.type === "directive") {
        directives.push(node);
        if (node.content.type === "markdown") visit(node.content.blocks);
      } else if (node.type === "list") {
        for (const item of node.items) visit(item.blocks);
      } else if (node.type === "quote") visit(node.blocks);
    }
  };
  for (const item of prepared) if (item.type === "block") visit([item.node]);
  expect(directives.length).toBeGreaterThan(5);
  for (const node of directives) expect(node.data).toBeNull();
  const group = directives.find((node) => node.name === "code-group");
  if (group?.content.type !== "code-entries") throw new Error("Expected the code group");
  expect(group.content.entries.map((entry) => [entry.index, entry.label])).toEqual([
    [0, "npm"],
    [1, "pnpm"],
  ]);
  expect(group.id).toBe("p-code-group-001");
  const code: RenderCodeBlock | undefined = group.content.entries[0]?.code;
  expect(code?.language).toBe("bash");
  expect(code?.id).toMatch(/^p-code-block-\d{3}$/);
});

test("preparing passes frontmatter and rejected segments through unchanged", () => {
  const batch = segment("---\na: 1\n---\n\n**bad\n", standard, "");
  const [frontmatter, rejected] = batch.map((item) => prepareSegment(item));
  expect(frontmatter).toEqual({ type: "frontmatter", index: 0, format: "yaml", value: "a: 1" });
  const { span, ...unchanged } = batch[1] as Segment;
  expect(rejected).toEqual(unchanged as never);
});

test("preparing does not modify its input or share its inline nodes", () => {
  const batch = segment("# 題\n\n段落 *強調*\n\n| a |\n| - |\n", standard, "");
  const before = JSON.stringify(batch);
  const prepared = batch.map((item) => prepareSegment(item));
  expect(JSON.stringify(batch)).toBe(before);
  const paragraph = prepared[1];
  if (paragraph?.type !== "block" || paragraph.node.type !== "paragraph") {
    throw new Error("Expected a paragraph");
  }
  paragraph.node.children.length = 0;
  expect(JSON.stringify(batch)).toBe(before);
});
