import type { AnyDirectivePlugin } from "./directive.ts";
import type {
  AttributeValue,
  BlockNode,
  CodeBlock,
  CodeEntry,
  ColumnAlignment,
  Directive,
  Frontmatter,
  InlineNode,
  ListKind,
  ReferenceId,
  TableRow,
} from "./nodes.ts";
import type { RejectedSegment, Segment } from "./segment.ts";

export type CodeRole =
  | "comment"
  | "keyword"
  | "string"
  | "function"
  | "type"
  | "property"
  | "variable"
  | "punctuation";

export interface CodeToken {
  start: number;
  end: number;
  role: CodeRole;
}

export interface RenderCodeBlock {
  id: ReferenceId;
  language: string | null;
  value: string;
  tokens: CodeToken[] | null;
}

export interface RenderCodeEntry {
  index: number;
  label: string;
  code: RenderCodeBlock;
}

export type RenderInlineNode =
  | { kind: "text"; value: string }
  | { kind: "emphasis"; value: RenderInlineNode[] }
  | { kind: "strong"; value: RenderInlineNode[] }
  | { kind: "code"; value: string }
  | { kind: "link"; value: RenderLink };

export interface RenderLink {
  content: RenderInlineNode[];
  href: string;
}

export interface RenderParagraph {
  content: RenderInlineNode[];
}

export interface RenderTableCell {
  content: RenderInlineNode[];
}

export interface RenderTableRow {
  cells: RenderTableCell[];
}

export interface RenderTable {
  id: ReferenceId;
  align: ColumnAlignment[];
  header: RenderTableRow;
  rows: RenderTableRow[];
}

export type RenderHeading =
  | { level: "h1"; id: null; content: RenderInlineNode[] }
  | { level: "h2" | "h3"; id: ReferenceId; content: RenderInlineNode[] };

export interface RenderListItem {
  spread: boolean;
  blocks: RenderBlockNode[];
}

export interface RenderList {
  kind: ListKind;
  spread: boolean;
  items: RenderListItem[];
}

export interface RenderQuote {
  blocks: RenderBlockNode[];
}

export interface RenderDirectiveAttribute {
  name: string;
  value: AttributeValue;
}

export type RenderDirectiveContent =
  | { kind: "none" }
  | { kind: "blocks"; value: RenderBlockNode[] }
  | { kind: "text"; value: string }
  | { kind: "code-entries"; value: RenderCodeEntry[] };

export interface RenderDirective {
  name: string;
  id: ReferenceId;
  attributes: RenderDirectiveAttribute[];
  content: RenderDirectiveContent;
  data: unknown;
}

export type RenderBlockNode =
  | { kind: "heading"; value: RenderHeading }
  | { kind: "paragraph"; value: RenderParagraph }
  | { kind: "list"; value: RenderList }
  | { kind: "quote"; value: RenderQuote }
  | { kind: "code"; value: RenderCodeBlock }
  | { kind: "table"; value: RenderTable }
  | { kind: "thematic-break" }
  | { kind: "directive"; value: RenderDirective };

export type RenderSegmentContent =
  | { kind: "frontmatter"; value: Frontmatter }
  | { kind: "block"; value: RenderBlockNode }
  | { kind: "rejected"; value: RejectedSegment };

export interface RenderSegment {
  index: number;
  content: RenderSegmentContent;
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

function prepareCode(code: CodeBlock): RenderCodeBlock {
  return { id: code.id, language: code.language, value: code.value, tokens: null };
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
      const { level, id } = block.value;
      const content = inlines(block.value.content);
      if (level === "h1") return { kind: "heading", value: { level, id: null, content } };
      if (id === null) throw new Error(`An ${level} heading must have an ID`);
      return { kind: "heading", value: { level, id, content } };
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

export function renderSegment(segment: Segment): RenderSegment {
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

export type Highlight = (code: {
  readonly language: string;
  readonly value: string;
}) => CodeToken[] | null;

export interface PrepareOptions {
  readonly highlight?: Highlight;
}

export function prepareSegments(
  segments: readonly Segment[],
  directives: ReadonlyMap<string, AnyDirectivePlugin>,
  options: PrepareOptions | undefined,
): Promise<RenderSegment[]> {
  const highlightCode = options?.highlight;
  const highlight = (code: RenderCodeBlock): void => {
    if (highlightCode === undefined || code.language === null) return;
    code.tokens = highlightCode({ language: code.language, value: code.value });
  };
  const visit = async (nodes: readonly RenderBlockNode[]): Promise<void> => {
    for (const node of nodes) {
      if (node.kind === "code") {
        highlight(node.value);
      } else if (node.kind === "list") {
        for (const item of node.value.items) await visit(item.blocks);
      } else if (node.kind === "quote") {
        await visit(node.value.blocks);
      } else if (node.kind === "directive") {
        const plugin = directives.get(node.value.name);
        if (plugin === undefined) {
          throw new Error(`Undeclared directive "${node.value.name}" was parsed`);
        }
        node.value.data = await plugin.prepare(node.value, { host: options as never });
        const content = node.value.content;
        if (content.kind === "blocks") await visit(content.value);
        if (content.kind === "code-entries") {
          for (const entry of content.value) highlight(entry.code);
        }
      }
    }
  };
  return Promise.all(
    segments.map(async (segment) => {
      const ready = renderSegment(segment);
      if (ready.content.kind === "block") await visit([ready.content.value]);
      return ready;
    }),
  );
}
