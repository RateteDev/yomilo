import type { SourceSpan } from "./source.ts";

export type ReferenceId = string;
export type HeadingLevel = "h1" | "h2" | "h3";
export type ListKind = "unordered" | "ordered";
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

export interface Link {
  content: InlineNode[];
  href: string;
}

export type InlineNode =
  | { kind: "text"; value: string; span: SourceSpan }
  | { kind: "emphasis"; value: InlineNode[] }
  | { kind: "strong"; value: InlineNode[] }
  | { kind: "code"; value: string }
  | { kind: "link"; value: Link };

export interface Heading {
  level: HeadingLevel;
  content: InlineNode[];
  id: ReferenceId | null;
}

export interface Paragraph {
  content: InlineNode[];
}

export interface ListItem {
  spread: boolean;
  blocks: BlockNode[];
}

export interface List {
  kind: ListKind;
  spread: boolean;
  items: ListItem[];
}

export interface Quote {
  blocks: BlockNode[];
}

export interface CodeBlock {
  id: ReferenceId;
  language: string | null;
  value: string;
  span: SourceSpan;
}

export interface TableCell {
  content: InlineNode[];
}

export interface TableRow {
  cells: TableCell[];
}

export interface Table {
  id: ReferenceId;
  align: ColumnAlignment[];
  header: TableRow;
  rows: TableRow[];
}

export type AttributeValue =
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "ratio"; value: Ratio };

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
  | { kind: "none" }
  | { kind: "blocks"; value: BlockNode[] }
  | { kind: "text"; value: string; span: SourceSpan }
  | { kind: "code-entries"; value: CodeEntry[] };

export interface Directive {
  name: string;
  id: ReferenceId;
  attributes: DirectiveAttribute[];
  content: DirectiveContent;
}

export type BlockNode =
  | { kind: "heading"; value: Heading }
  | { kind: "paragraph"; value: Paragraph }
  | { kind: "list"; value: List }
  | { kind: "quote"; value: Quote }
  | { kind: "code"; value: CodeBlock }
  | { kind: "table"; value: Table }
  | { kind: "thematic-break" }
  | { kind: "directive"; value: Directive };
