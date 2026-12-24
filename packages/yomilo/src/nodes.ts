import type { SourceSpan } from "./source.ts";

export type ReferenceId = string;
export type HeadingLevel = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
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
  | { type: "emphasis"; children: InlineNode[]; span: SourceSpan }
  | { type: "strong"; children: InlineNode[]; span: SourceSpan }
  | { type: "strikethrough"; children: InlineNode[]; span: SourceSpan }
  | { type: "code"; value: string; span: SourceSpan }
  | { type: "image"; src: string; alt: string; title: string | null; span: SourceSpan }
  | {
      type: "link";
      href: string;
      title: string | null;
      children: InlineNode[];
      span: SourceSpan;
    };

export interface Heading {
  type: "heading";
  level: HeadingLevel;
  id: ReferenceId | null;
  children: InlineNode[];
  span: SourceSpan;
}

export interface Paragraph {
  type: "paragraph";
  children: InlineNode[];
  span: SourceSpan;
}

export interface ListItem {
  checked: boolean | null;
  spread: boolean;
  blocks: BlockNode[];
  span: SourceSpan;
}

export interface List {
  type: "list";
  ordered: boolean;
  start: number;
  spread: boolean;
  items: ListItem[];
  span: SourceSpan;
}

export interface Quote {
  type: "quote";
  blocks: BlockNode[];
  span: SourceSpan;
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
  span: SourceSpan;
}

export interface Table {
  type: "table";
  id: ReferenceId;
  align: ColumnAlignment[];
  header: TableRow;
  rows: TableRow[];
  span: SourceSpan;
}

export interface ThematicBreak {
  type: "thematic-break";
  span: SourceSpan;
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
  span: SourceSpan;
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
