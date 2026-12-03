import { prepareCode } from "./code.ts";
import type {
  BlockNode,
  CodeEntry,
  Directive,
  FoldIntent,
  InlineNode,
  RenderBlockNode,
  RenderCodeEntry,
  RenderDirective,
  RenderDirectiveContent,
  RenderInlineNode,
  RenderSegment,
  RenderSegmentContent,
  RenderTableRow,
  SectionFold,
  Segment,
  TableRow,
} from "./types.ts";

function sectionFold(fold: FoldIntent): SectionFold {
  return fold === "none" ? "none" : fold === "initially-open" ? "open" : "closed";
}

function inlines(nodes: readonly InlineNode[]): RenderInlineNode[] {
  return nodes.map((node): RenderInlineNode => {
    if (node.kind === "text") return { kind: "text", value: node.value };
    if (node.kind === "code") return { kind: "code", value: node.value };
    if (node.kind === "link") {
      return {
        kind: "link",
        value: { content: inlines(node.value.content), href: node.value.href },
      };
    }
    return { kind: node.kind, value: inlines(node.value) };
  });
}

function row(source: TableRow): RenderTableRow {
  return { cells: source.cells.map((cell) => ({ content: inlines(cell.content) })) };
}

function blocks(source: readonly BlockNode[]): RenderBlockNode[] {
  return source.map(renderBlock);
}

function codeEntries(group: readonly CodeEntry[]): RenderCodeEntry[] {
  return group.map((entry, index) => ({
    index,
    label: entry.label,
    code: prepareCode(entry.code),
  }));
}

function renderDirective(directive: Directive): RenderDirective {
  const content = directive.content;
  let rendered: RenderDirectiveContent;
  switch (content.kind) {
    case "none":
      rendered = { kind: "none" };
      break;
    case "blocks":
      rendered = { kind: "blocks", value: blocks(content.value) };
      break;
    case "text":
      rendered = { kind: "text", value: content.value };
      break;
    case "code-entries":
      rendered = { kind: "code-entries", value: codeEntries(content.value) };
      break;
  }
  return {
    name: directive.name,
    id: directive.id,
    attributes: directive.attributes.map((attribute) => ({
      name: attribute.name,
      value: structuredClone(attribute.value),
    })),
    content: rendered,
    data: null,
  };
}

function renderBlock(block: BlockNode): RenderBlockNode {
  switch (block.kind) {
    case "heading": {
      const heading = block.value;
      const fold = sectionFold(heading.fold);
      if (heading.level === "h1") {
        return { kind: "title", value: { fold, content: inlines(heading.content) } };
      }
      if (heading.id === null) throw new Error("A section heading must have a Core-assigned ID");
      return {
        kind: "section-heading",
        value: {
          id: heading.id,
          level: heading.level,
          fold,
          content: inlines(heading.content),
        },
      };
    }
    case "paragraph":
      return { kind: "paragraph", value: { content: inlines(block.value.content) } };
    case "list":
      return {
        kind: "list",
        value: {
          kind: block.value.kind,
          spread: block.value.spread,
          items: block.value.items.map((item) => ({
            spread: item.spread,
            blocks: blocks(item.blocks),
          })),
        },
      };
    case "quote":
      return { kind: "quote", value: { blocks: blocks(block.value.blocks) } };
    case "code":
      return { kind: "code", value: prepareCode(block.value) };
    case "table":
      return {
        kind: "table",
        value: {
          id: block.value.id,
          align: [...block.value.align],
          header: row(block.value.header),
          rows: block.value.rows.map(row),
        },
      };
    case "thematic-break":
      return { kind: "thematic-break" };
    case "directive":
      return { kind: "directive", value: renderDirective(block.value) };
  }
}

export function prepareSegmentValue(segment: Segment): RenderSegment {
  const content = segment.content;
  let rendered: RenderSegmentContent;
  switch (content.kind) {
    case "frontmatter":
      rendered = { kind: "frontmatter", value: structuredClone(content.value) };
      break;
    case "block":
      rendered = { kind: "block", value: renderBlock(content.value) };
      break;
    case "rejected":
      rendered = { kind: "rejected", value: structuredClone(content.value) };
      break;
  }
  return { index: segment.index, content: rendered };
}
