import type { Diagnostic } from "./diagnostic.ts";
import type { AnyDirectivePlugin } from "./directive.ts";
import type {
  AttributeValue,
  BlockNode,
  CodeBlock,
  CodeEntry,
  ColumnAlignment,
  Directive,
  DirectiveContent,
  Frontmatter,
  HeadingLevel,
  InlineNode,
  ReferenceId,
  TableRow,
} from "./nodes.ts";
import type { Segment } from "./segment.ts";

export type CodeRole =
  | "comment"
  | "keyword"
  | "string"
  | "constant"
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
  type: "code";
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
  | { type: "text"; value: string }
  | { type: "emphasis"; children: RenderInlineNode[] }
  | { type: "strong"; children: RenderInlineNode[] }
  | { type: "strikethrough"; children: RenderInlineNode[] }
  | { type: "code"; value: string }
  | { type: "image"; src: string; alt: string; title: string | null }
  | { type: "link"; href: string; title: string | null; children: RenderInlineNode[] };

export interface RenderHeading {
  type: "heading";
  level: HeadingLevel;
  id: ReferenceId | null;
  children: RenderInlineNode[];
}

export interface RenderParagraph {
  type: "paragraph";
  children: RenderInlineNode[];
}

export interface RenderListItem {
  checked: boolean | null;
  spread: boolean;
  blocks: RenderBlockNode[];
}

export interface RenderList {
  type: "list";
  ordered: boolean;
  start: number;
  spread: boolean;
  items: RenderListItem[];
}

export interface RenderQuote {
  type: "quote";
  blocks: RenderBlockNode[];
}

export interface RenderTableCell {
  children: RenderInlineNode[];
}

export interface RenderTableRow {
  cells: RenderTableCell[];
}

export interface RenderTable {
  type: "table";
  id: ReferenceId;
  align: ColumnAlignment[];
  header: RenderTableRow;
  rows: RenderTableRow[];
}

export interface RenderThematicBreak {
  type: "thematic-break";
}

export interface RenderDirectiveAttribute {
  name: string;
  value: AttributeValue;
}

export type RenderDirectiveContent =
  | { type: "none" }
  | { type: "markdown"; blocks: RenderBlockNode[] }
  | { type: "text"; value: string }
  | { type: "code-entries"; entries: RenderCodeEntry[] };

export interface RenderDirective {
  type: "directive";
  name: string;
  id: ReferenceId;
  attributes: RenderDirectiveAttribute[];
  content: RenderDirectiveContent;
  data: unknown;
}

export type RenderBlockNode =
  | RenderHeading
  | RenderParagraph
  | RenderList
  | RenderQuote
  | RenderCodeBlock
  | RenderTable
  | RenderThematicBreak
  | RenderDirective;

export interface RenderFrontmatterSegment extends Frontmatter {
  type: "frontmatter";
  index: number;
}

export interface RenderBlockSegment {
  type: "block";
  index: number;
  node: RenderBlockNode;
}

export interface RenderRejectedSegment {
  type: "rejected";
  index: number;
  source: string;
  diagnostics: Diagnostic[];
}

export type RenderSegment = RenderFrontmatterSegment | RenderBlockSegment | RenderRejectedSegment;

function inline(node: InlineNode): RenderInlineNode {
  switch (node.type) {
    case "text":
    case "code":
      return { type: node.type, value: node.value };
    case "image":
      return { type: "image", src: node.src, alt: node.alt, title: node.title };
    case "link":
      return {
        type: "link",
        href: node.href,
        title: node.title,
        children: inlines(node.children),
      };
    case "emphasis":
    case "strong":
    case "strikethrough":
      return { type: node.type, children: inlines(node.children) };
  }
}

function inlines(nodes: readonly InlineNode[]): RenderInlineNode[] {
  return nodes.map(inline);
}

function row(source: TableRow, columns: number): RenderTableRow {
  const cells = source.cells.map((cell) => ({ children: inlines(cell.children) }));
  while (cells.length < columns) cells.push({ children: [] });
  return { cells };
}

function renderCode(code: CodeBlock): RenderCodeBlock {
  const { id, language, value } = code;
  return { type: "code", id, language, value, tokens: null };
}

function blocks(source: readonly BlockNode[]): RenderBlockNode[] {
  return source.map(renderBlock);
}

function codeEntries(entries: readonly CodeEntry[]): RenderCodeEntry[] {
  return entries.map((entry, index) => ({
    index,
    label: entry.label,
    code: renderCode(entry.code),
  }));
}

function renderContent(content: DirectiveContent): RenderDirectiveContent {
  switch (content.type) {
    case "none":
      return { type: "none" };
    case "markdown":
      return { type: "markdown", blocks: blocks(content.blocks) };
    case "text":
      return { type: "text", value: content.value };
    case "code-entries":
      return { type: "code-entries", entries: codeEntries(content.entries) };
  }
}

function renderDirective(directive: Directive): RenderDirective {
  return {
    type: "directive",
    name: directive.name,
    id: directive.id,
    attributes: directive.attributes.map(({ name, value }) => ({
      name,
      value: structuredClone(value),
    })),
    content: renderContent(directive.content),
    data: null,
  };
}

function renderBlock(block: BlockNode): RenderBlockNode {
  switch (block.type) {
    case "heading":
      return {
        type: "heading",
        level: block.level,
        id: block.id,
        children: inlines(block.children),
      };
    case "paragraph":
      return { type: "paragraph", children: inlines(block.children) };
    case "list":
      return {
        type: "list",
        ordered: block.ordered,
        start: block.start,
        spread: block.spread,
        items: block.items.map((item) => ({
          checked: item.checked,
          spread: item.spread,
          blocks: blocks(item.blocks),
        })),
      };
    case "quote":
      return { type: "quote", blocks: blocks(block.blocks) };
    case "code":
      return renderCode(block);
    case "table":
      return {
        type: "table",
        id: block.id,
        align: [...block.align],
        header: row(block.header, 0),
        rows: block.rows.map((item) => row(item, block.header.cells.length)),
      };
    case "thematic-break":
      return { type: "thematic-break" };
    case "directive":
      return renderDirective(block);
  }
}

export function renderSegment(segment: Segment): RenderSegment {
  const { index } = segment;
  switch (segment.type) {
    case "frontmatter":
      return { type: "frontmatter", index, format: segment.format, value: segment.value };
    case "block":
      return { type: "block", index, node: renderBlock(segment.node) };
    case "rejected":
      return {
        type: "rejected",
        index,
        source: segment.source,
        diagnostics: structuredClone(segment.diagnostics),
      };
  }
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
      if (node.type === "code") {
        highlight(node);
      } else if (node.type === "list") {
        for (const item of node.items) await visit(item.blocks);
      } else if (node.type === "quote") {
        await visit(node.blocks);
      } else if (node.type === "directive") {
        const plugin = directives.get(node.name);
        if (plugin === undefined) {
          throw new Error(`Undeclared directive "${node.name}" was parsed`);
        }
        node.data = await plugin.prepare(node, { host: options as never });
        const content = node.content;
        if (content.type === "markdown") await visit(content.blocks);
        if (content.type === "code-entries") {
          for (const entry of content.entries) highlight(entry.code);
        }
      }
    }
  };
  return Promise.all(
    segments.map(async (segment) => {
      const ready = renderSegment(segment);
      if (ready.type === "block") await visit([ready.node]);
      return ready;
    }),
  );
}
