export type AttributeKind = "string" | "boolean" | "ratio" | "reference" | "url";
export type ContentKind = "none" | "markdown" | "text" | "code-entries";

export interface AttributeSyntax {
  name: string;
  type: AttributeKind;
  required: boolean;
}

export interface DirectiveSyntax {
  name: string;
  content: ContentKind;
  attributes: AttributeSyntax[];
}

export interface Syntax {
  directives: DirectiveSyntax[];
}

export type InputState = "partial" | "complete";

export interface IdCounters {
  section: number;
  parent: number | null;
  child: number;
  code: number;
  table: number;
  directives: Record<string, number>;
}

export interface Cursor {
  offset: number;
  nextIndex: number;
  ids: IdCounters;
}

export interface SourcePoint {
  byteOffset: number;
  line: number;
  column: number;
}

export interface SourceSpan {
  start: SourcePoint;
  end: SourcePoint;
}

export type DiagnosticClass = "invalid-syntax" | "unsupported" | "semantic" | "non-canonical";

export type DiagnosticCode =
  | "unclosed-directive"
  | "unexpected-directive-close"
  | "unknown-directive"
  | "directive-form"
  | "directive-placement"
  | "nested-directive"
  | "attribute-syntax"
  | "duplicate-attribute"
  | "unknown-attribute"
  | "attribute-type"
  | "missing-attribute"
  | "invalid-attribute-value"
  | "unsupported-node"
  | "unsupported-syntax"
  | "invalid-inline-syntax"
  | "unclosed-code-fence"
  | "invalid-code-fence"
  | "missing-code-language"
  | "unexpected-code-metadata"
  | "invalid-code-entries"
  | "missing-code-entry-label"
  | "duplicate-code-entry-label"
  | "invalid-list-number"
  | "invalid-table"
  | "unsafe-reference"
  | "non-canonical-source"
  | "extra-blank-line"
  | "parser-failure"
  | "missing-position"
  | "round-trip-mismatch"
  | "resource-limit"
  | "invalid-syntax-declaration"
  | "plugin";

export interface RelatedLocation {
  message: string;
  span: SourceSpan;
}

export interface Fix {
  span: SourceSpan;
  text: string;
  unsafe: boolean;
}

export interface Diagnostic {
  class: DiagnosticClass;
  code: DiagnosticCode;
  message: string;
  span: SourceSpan;
  related: RelatedLocation[];
  fix: Fix | null;
}

export type ReferenceId = string;
export type HeadingLevel = "h1" | "h2" | "h3";
export type FoldIntent = "none" | "initially-closed" | "initially-open";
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
  fold: FoldIntent;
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
  language: string;
  value: string;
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
  | { kind: "text"; value: string }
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

export interface RejectedSegment {
  source: string;
  diagnostics: Diagnostic[];
}

export type SegmentContent =
  | { kind: "frontmatter"; value: Frontmatter }
  | { kind: "block"; value: BlockNode }
  | { kind: "rejected"; value: RejectedSegment };

export interface Segment {
  index: number;
  content: SegmentContent;
  span: SourceSpan;
}

export interface SegmentBatch {
  segments: Segment[];
  pending: string;
  cursor: Cursor;
}

export type SectionFold = "none" | "open" | "closed";

export type CodeLanguage =
  | "bash"
  | "c"
  | "clojure"
  | "cmake"
  | "cpp"
  | "csharp"
  | "css"
  | "dart"
  | "diff"
  | "dockerfile"
  | "elixir"
  | "go"
  | "graphql"
  | "haskell"
  | "html"
  | "ini"
  | "java"
  | "javascript"
  | "json"
  | "julia"
  | "kotlin"
  | "lua"
  | "makefile"
  | "markdown"
  | "perl"
  | "php"
  | "python"
  | "r"
  | "ruby"
  | "rust"
  | "scala"
  | "scss"
  | "sql"
  | "swift"
  | "terraform"
  | "toml"
  | "typescript"
  | "typescriptreact"
  | "xml"
  | "yaml";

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

export type PlainCodeReason =
  | { kind: "no-language" }
  | { kind: "explicit-plain" }
  | { kind: "unknown-language" }
  | { kind: "tokenization-failed"; value: { message: string } };

export type CodeHighlighting =
  | { kind: "highlighted"; value: { language: CodeLanguage; tokens: CodeToken[] } }
  | { kind: "plain"; value: { reason: PlainCodeReason } };

export interface RenderCodeBlock {
  id: ReferenceId;
  sourceLanguage: string;
  value: string;
  highlighting: CodeHighlighting;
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

export interface RenderTitle {
  fold: SectionFold;
  content: RenderInlineNode[];
}

export interface RenderSectionHeading {
  id: ReferenceId;
  level: HeadingLevel;
  fold: SectionFold;
  content: RenderInlineNode[];
}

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
  | { kind: "title"; value: RenderTitle }
  | { kind: "section-heading"; value: RenderSectionHeading }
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
