import { PreparationFailure, prepareCode } from "./code.ts";
import type {
  BlockNode,
  CodeEntry,
  Directive,
  FoldIntent,
  RenderBlockNode,
  RenderCodeEntry,
  RenderDirective,
  RenderDirectiveContent,
  RenderSegment,
  RenderSegmentContent,
  SectionFold,
  Segment,
  SourceSpan,
} from "./types.ts";

const ZERO_SPAN: SourceSpan = {
  start: { byteOffset: 0, line: 0, column: 0 },
  end: { byteOffset: 0, line: 0, column: 0 },
};

function sectionFold(fold: FoldIntent): SectionFold {
  return fold === "none" ? "none" : fold === "initially-open" ? "open" : "closed";
}

function blocks(source: readonly BlockNode[]): RenderBlockNode[] {
  return source.map((block) => renderBlock(block, ZERO_SPAN));
}

function codeEntries(group: readonly CodeEntry[], span: SourceSpan): RenderCodeEntry[] {
  if (group.length === 0) {
    throw new PreparationFailure({
      kind: "invalid-document",
      value: {
        message: "Code entries must contain at least one labelled code block",
        span,
      },
    });
  }
  const labels = new Set<string>();
  return group.map((entry, index) => {
    if (/^\p{White_Space}*$/u.test(entry.label) || labels.has(entry.label)) {
      throw new PreparationFailure({
        kind: "invalid-document",
        value: { message: "Code entry labels must be nonempty and unique", span: ZERO_SPAN },
      });
    }
    labels.add(entry.label);
    return { index, label: entry.label, code: prepareCode(entry.code) };
  });
}

function renderDirective(directive: Directive, span: SourceSpan): RenderDirective {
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
      rendered = { kind: "code-entries", value: codeEntries(content.value, span) };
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

function renderBlock(block: BlockNode, span: SourceSpan): RenderBlockNode {
  switch (block.kind) {
    case "heading": {
      const heading = block.value;
      const fold = sectionFold(heading.fold);
      if (heading.level === "h1") {
        return { kind: "title", value: { fold, content: structuredClone(heading.content) } };
      }
      if (heading.id === null) {
        throw new PreparationFailure({
          kind: "invalid-document",
          value: { message: "A section heading must have a Core-assigned ID", span },
        });
      }
      return {
        kind: "section-heading",
        value: {
          id: heading.id,
          level: heading.level,
          fold,
          content: structuredClone(heading.content),
        },
      };
    }
    case "paragraph":
      return { kind: "paragraph", value: structuredClone(block.value) };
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
      return { kind: "table", value: structuredClone(block.value) };
    case "thematic-break":
      return { kind: "thematic-break" };
    case "directive":
      return { kind: "directive", value: renderDirective(block.value, span) };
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
      rendered = { kind: "block", value: renderBlock(content.value, segment.span) };
      break;
    case "rejected":
      rendered = { kind: "rejected", value: structuredClone(content.value) };
      break;
  }
  return { index: segment.index, content: rendered };
}
