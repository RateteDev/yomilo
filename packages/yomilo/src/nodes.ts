import type { SourceSpan } from "./source.ts";

export type ReferenceId = string;
export type HeadingLevel = "h1" | "h2" | "h3";
export type ColumnAlignment = "unspecified" | "left" | "center" | "right";
export type FrontmatterFormat = "yaml" | "toml";

export interface Frontmatter {
  format: FrontmatterFormat;
  value: string;
}

export interface Ratio {
  width: number;
  height: number;
}

export type InlineNode =
  | { type: "text"; value: string; span: SourceSpan }
  | { type: "emphasis"; children: InlineNode[] }
  | { type: "strong"; children: InlineNode[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: InlineNode[] };

export interface Heading {
  type: "heading";
  level: HeadingLevel;
  id: ReferenceId | null;
  children: InlineNode[];
}

export interface Paragraph {
  type: "paragraph";
  children: InlineNode[];
}

export interface ListItem {
  spread: boolean;
  blocks: BlockNode[];
}

export interface List {
  type: "list";
  ordered: boolean;
  spread: boolean;
  items: ListItem[];
}

export interface Quote {
  type: "quote";
  blocks: BlockNode[];
}

export interface CodeBlock {
  type: "code";
  id: ReferenceId;
  language: string | null;
  value: string;
  span: SourceSpan;
}

export interface TableCell {
  children: InlineNode[];
}

export interface TableRow {
  cells: TableCell[];
}

export interface Table {
  type: "table";
  id: ReferenceId;
  align: ColumnAlignment[];
  header: TableRow;
  rows: TableRow[];
}

export interface ThematicBreak {
  type: "thematic-break";
}

export type AttributeValue = string | boolean | Ratio;

export interface DirectiveAttribute {
  name: string;
  value: AttributeValue;
  span: SourceSpan;
}

export interface CodeEntry {
  label: string;
  code: CodeBlock;
}

export type DirectiveContent =
  | { type: "none" }
  | { type: "markdown"; blocks: BlockNode[] }
  | { type: "text"; value: string; span: SourceSpan }
  | { type: "code-entries"; entries: CodeEntry[] };

export interface Directive {
  type: "directive";
  name: string;
  id: ReferenceId;
  attributes: DirectiveAttribute[];
  content: DirectiveContent;
}

export type BlockNode =
  | Heading
  | Paragraph
  | List
  | Quote
  | CodeBlock
  | Table
  | ThematicBreak
  | Directive;
