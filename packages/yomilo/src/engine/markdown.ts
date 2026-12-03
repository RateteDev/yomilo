import type { Code, Nodes, Root, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";
import { gfmExtensions } from "./autolink.ts";
import { type DiagnosticBag, diagnostic, Failure } from "./diagnostic.ts";
import { adjustPositions } from "./positions.ts";
import type { Line, Source } from "./source.ts";
import {
  countLeading,
  isAsciiDigit,
  isAsciiPunctuation,
  isBlank,
  normalizeLineEndings,
  trim,
  trimEndOf,
  trimStartOf,
} from "./text.ts";
import type {
  BlockNode,
  CodeBlock,
  ColumnAlignment,
  Fix,
  FoldIntent,
  Frontmatter,
  HeadingLevel,
  InlineNode,
  ListItem,
  SourceSpan,
  TableRow,
} from "./types.ts";
import { checkReferenceValue, textSyntax } from "./validate.ts";

interface Context {
  directive: boolean;
  quote: boolean;
  insideLink: boolean;
  containerIndent: number;
}

export const DEFAULT_CONTEXT: Context = {
  directive: false,
  quote: false,
  insideLink: false,
  containerIndent: 0,
};

export const DIRECTIVE_CONTEXT: Context = { ...DEFAULT_CONTEXT, directive: true };

interface Parsed {
  frontmatter: Frontmatter | null;
  blocks: BlockNode[];
}

const MAX_NESTING = 64;
const FRONTMATTER_FORMATS = ["yaml", "toml"] as const;

function unsupported(span: SourceSpan, message: string): Failure {
  return new Failure(diagnostic("unsupported", "unsupported-syntax", span, message));
}

function failureOf(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const reason = (error as { reason?: unknown }).reason;
    if (typeof reason === "string") return reason;
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return String(error);
}

const TEXT_FIELDS = ["value", "url", "title", "lang", "meta", "alt"] as const;

function unusedCharacter(text: string): string {
  for (let code = 0xe000; code < 0xf8ff; code += 1) {
    const character = String.fromCharCode(code);
    if (!text.includes(character)) return character;
  }
  return "\u{10ffff}";
}

function restoreNul(root: Root, sentinel: string): void {
  const pending: Nodes[] = [root];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const record = node as unknown as Record<string, unknown>;
    for (const field of TEXT_FIELDS) {
      const value = record[field];
      if (typeof value === "string" && value.includes(sentinel)) {
        record[field] = value.split(sentinel).join("\0");
      }
    }
    if ("children" in node) pending.push(...(node.children as Nodes[]));
  }
}

function startsWithFence(text: string): boolean {
  const marker = trimEndOf(text.split(/\r\n|\r|\n/, 1)[0] ?? "", " \t");
  return marker === "---" || marker === "+++";
}

function hasClosedFrontmatter(text: string): boolean {
  if (!startsWithFence(text)) return false;
  const lines = text.split(/\r\n|\r|\n/);
  const marker = trimEndOf(lines[0] ?? "", " \t");
  return lines.slice(1).some((line) => trimEndOf(line, " \t") === marker);
}

export function tree(
  source: Source,
  start: number,
  end: number,
  withFrontmatter: boolean,
): { nodes: RootContent[]; mapper: Mapper } {
  const text = source.text.slice(start, end);
  const matter = withFrontmatter && hasClosedFrontmatter(text);
  let root: Root;
  const sentinel = text.includes("\0") ? unusedCharacter(text) : null;
  const parsed = sentinel === null ? text : text.split("\0").join(sentinel);
  const search = parsed.charCodeAt(0) === 0xfeff ? parsed.slice(1) : parsed;
  try {
    root = fromMarkdown(parsed, {
      extensions: matter
        ? [gfm({ singleTilde: false }), frontmatter([...FRONTMATTER_FORMATS])]
        : [gfm({ singleTilde: false })],
      mdastExtensions: matter
        ? [...gfmExtensions(search), frontmatterFromMarkdown([...FRONTMATTER_FORMATS])]
        : gfmExtensions(search),
    });
  } catch (error) {
    throw new Failure(
      diagnostic("invalid-syntax", "parser-failure", source.span(start, end), failureOf(error)),
    );
  }
  if (sentinel !== null) restoreNul(root, sentinel);
  const pending: [Nodes, number][] = root.children.map((node) => [node, 1]);
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const [node, depth] = next;
    if (depth > MAX_NESTING) {
      throw new Failure(
        diagnostic(
          "semantic",
          "resource-limit",
          source.span(start, end),
          "Markdown nesting exceeds the supported limit",
        ),
      );
    }
    if ("children" in node) {
      for (const child of node.children as Nodes[]) pending.push([child, depth + 1]);
    }
  }
  adjustPositions(text, root, !(withFrontmatter && !matter && startsWithFence(text)));
  return { nodes: root.children, mapper: new Mapper(source, start, end) };
}

export function parse(
  source: Source,
  start: number,
  end: number,
  context: Context,
  diagnostics: DiagnosticBag,
): Parsed {
  const frontmatterEnabled = start === 0 && !context.directive;
  const { nodes, mapper } = tree(source, start, end, frontmatterEnabled);
  const parsed: Parsed = { frontmatter: null, blocks: [] };
  nodes.forEach((node, index) => {
    const span = mapper.span(node);
    const matter = node as { type: string; value: string };
    if (matter.type === "yaml" || matter.type === "toml") {
      if (index !== 0 || !frontmatterEnabled) {
        diagnostics.push(
          diagnostic(
            "unsupported",
            "unsupported-syntax",
            span,
            "Frontmatter is allowed only at the start of a document",
          ),
        );
        return;
      }
      parsed.frontmatter = {
        format: matter.type,
        value: normalizeLineEndings(matter.value),
      };
      return;
    }
    const block = diagnostics.capture(() => mapper.block(node, context, diagnostics));
    if (block !== null) parsed.blocks.push(block.value);
  });
  return parsed;
}

function tableColumns(input: string): number {
  const raw = trim(input);
  if (raw === "|") return 1;
  const pipes: number[] = [];
  let index = 0;
  while (index < raw.length) {
    if (
      raw.charCodeAt(index) === 92 &&
      index + 1 < raw.length &&
      isAsciiPunctuation(raw.charCodeAt(index + 1))
    ) {
      index += 2;
    } else {
      if (raw.charAt(index) === "|") pipes.push(index);
      index += 1;
    }
  }
  const leading = pipes[0] === 0;
  const trailing = pipes.length > 0 && (pipes[pipes.length - 1] as number) + 1 === raw.length;
  return pipes.length + 1 - Number(leading) - Number(trailing);
}

function tildeFenceFix(lines: readonly Line[], raw: string, span: SourceSpan): Fix | null {
  const first = lines[0];
  const last = lines[lines.length - 1];
  const tildes = countLeading(raw, "~");
  if (first === undefined || last === undefined || lines.length < 2 || tildes < 3) return null;
  const closingIndent = countLeading(last.text, " ");
  const closing = last.text.slice(closingIndent).trimEnd();
  if (closing.length < tildes || countLeading(closing, "~") !== closing.length) return null;
  const body = lines.slice(1, -1).map((line) => line.text);
  const longest = Math.max(
    0,
    ...body.map((line) => Math.max(0, ...(line.match(/`+/g) ?? []).map((run) => run.length))),
  );
  const fence = "`".repeat(Math.max(3, longest + 1));
  const indent = first.text.slice(0, first.text.length - raw.length);
  return {
    span,
    text: [
      `${indent}${fence}${raw.slice(tildes)}`,
      ...body,
      `${" ".repeat(closingIndent)}${fence}`,
    ].join("\n"),
    unsafe: false,
  };
}

function pushInline(nodes: InlineNode[], node: InlineNode): void {
  const previous = nodes[nodes.length - 1];
  if (previous !== undefined) {
    if (
      previous.kind === "text" &&
      node.kind === "text" &&
      previous.span.end.byteOffset === node.span.start.byteOffset
    ) {
      previous.value += node.value;
      previous.span = { start: previous.span.start, end: node.span.end };
      return;
    }
    if (
      (previous.kind === "emphasis" && node.kind === "emphasis") ||
      (previous.kind === "strong" && node.kind === "strong")
    ) {
      for (const child of node.value) pushInline(previous.value, child);
      return;
    }
  }
  nodes.push(node);
}

const ALIGNMENTS: Record<string, ColumnAlignment> = {
  left: "left",
  center: "center",
  right: "right",
};

class Mapper {
  private readonly source: Source;
  private readonly start: number;
  private readonly end: number;

  constructor(source: Source, start: number, end: number) {
    this.source = source;
    this.start = start;
    this.end = end;
  }

  range(node: Nodes): [number, number] {
    const position = node.position;
    if (
      position === undefined ||
      position.start.offset === undefined ||
      position.end.offset === undefined
    ) {
      throw new Failure(
        diagnostic(
          "semantic",
          "missing-position",
          this.source.span(this.start, this.end),
          "Markdown node has no source position",
        ),
      );
    }
    const from = this.start + position.start.offset;
    const to = this.start + position.end.offset;
    if (
      from > to ||
      to > this.end ||
      !this.source.isCharBoundary(from) ||
      !this.source.isCharBoundary(to)
    ) {
      throw new Failure(
        diagnostic(
          "semantic",
          "missing-position",
          this.source.span(this.start, this.end),
          "Markdown node position is outside its source",
        ),
      );
    }
    return [from, to];
  }

  span(node: Nodes): SourceSpan {
    const [from, to] = this.range(node);
    return this.source.span(from, to);
  }

  private raw(node: Nodes): string {
    const [from, to] = this.range(node);
    return this.source.text.slice(from, to);
  }

  private blocks(
    nodes: readonly Nodes[],
    context: Context,
    diagnostics: DiagnosticBag,
  ): BlockNode[] {
    const result: BlockNode[] = [];
    for (const node of nodes) {
      const block = diagnostics.capture(() => this.block(node, context, diagnostics));
      if (block !== null) result.push(block.value);
    }
    return result;
  }

  block(node: Nodes, context: Context, diagnostics: DiagnosticBag): BlockNode {
    const span = this.span(node);
    if (context.quote && node.type !== "paragraph" && node.type !== "list") {
      throw unsupported(span, "Quotes may contain only paragraphs and lists");
    }
    let value: BlockNode;
    switch (node.type) {
      case "heading": {
        if (context.directive)
          throw unsupported(span, "Headings inside directives are not supported");
        const raw = trimStartOf(this.raw(node), " \t");
        let level: HeadingLevel;
        if (node.depth === 1) level = "h1";
        else if (node.depth === 2) level = "h2";
        else if (node.depth === 3) level = "h3";
        else throw unsupported(span, "Only h1, h2, and h3 headings are supported");
        const count = countLeading(raw, "#");
        if (count !== node.depth) throw unsupported(span, "Setext headings are not supported");
        const headingText = trimStartOf(raw.slice(count), " \t");
        let fold: FoldIntent = "none";
        if (level === "h3" && headingText.startsWith("> ")) fold = "initially-closed";
        else if (level === "h3" && headingText.startsWith("v ")) fold = "initially-open";
        let content = this.inlines(node.children, context, diagnostics);
        if (fold !== "none") {
          const first = content[0];
          if (first !== undefined && first.kind === "text") {
            if (first.value.startsWith("> ") || first.value.startsWith("v ")) {
              first.value = first.value.slice(2);
            }
          }
          content = content.filter((inline) => !(inline.kind === "text" && inline.value === ""));
        }
        value = { kind: "heading", value: { level, fold, content, id: null } };
        break;
      }
      case "paragraph":
        value = {
          kind: "paragraph",
          value: { content: this.inlines(node.children, context, diagnostics) },
        };
        break;
      case "list": {
        const items: ListItem[] = [];
        node.children.forEach((item, index) => {
          const parsed = diagnostics.capture(() =>
            this.listItem(item, index, node.ordered === true, context, diagnostics),
          );
          if (parsed !== null) items.push(parsed.value);
        });
        value = {
          kind: "list",
          value: {
            kind: node.ordered === true ? "ordered" : "unordered",
            spread: node.spread === true,
            items,
          },
        };
        break;
      }
      case "blockquote":
        value = {
          kind: "quote",
          value: { blocks: this.blocks(node.children, { ...context, quote: true }, diagnostics) },
        };
        break;
      case "code":
        value = { kind: "code", value: this.code(node, false, context.containerIndent) };
        break;
      case "table": {
        if (node.children.length === 0) throw unsupported(span, "A table requires a header row");
        const rows: TableRow[] = [];
        let header: TableRow | null = null;
        let headerError: Failure | null = null;
        for (const [index, row] of node.children.entries()) {
          try {
            const parsed = this.tableRow(row, node.align?.length ?? 0, context, diagnostics);
            if (index === 0) header = parsed;
            else rows.push(parsed);
          } catch (error) {
            if (!(error instanceof Failure)) throw error;
            if (index === 0) headerError = error;
            diagnostics.push(error.diagnostic);
          }
        }
        if (header === null) throw headerError;
        const align = (node.align ?? []).map(
          (alignment): ColumnAlignment => ALIGNMENTS[alignment ?? ""] ?? "unspecified",
        );
        value = { kind: "table", value: { id: "", align, header, rows } };
        break;
      }
      case "thematicBreak":
        if (trim(this.raw(node)) !== "---")
          throw unsupported(span, "Thematic breaks must use '---'");
        value = { kind: "thematic-break" };
        break;
      case "footnoteDefinition":
        throw unsupported(span, "Footnotes are not supported");
      case "definition":
        throw unsupported(span, "Reference link definitions are not supported");
      case "html":
        throw unsupported(span, "Raw HTML and JSX are not supported");
      default:
        throw new Failure(
          diagnostic(
            "unsupported",
            "unsupported-node",
            span,
            "Node is not supported in block content",
          ),
        );
    }
    return this.source.locate(value, span);
  }

  private listItem(
    node: Nodes,
    index: number,
    ordered: boolean,
    context: Context,
    diagnostics: DiagnosticBag,
  ): ListItem {
    const span = this.span(node);
    if (node.type !== "listItem") throw unsupported(span, "Invalid list item");
    if (typeof node.checked === "boolean") throw unsupported(span, "Task lists are not supported");
    const raw = this.raw(node);
    let markerWidth: number;
    if (ordered) {
      let count = 0;
      while (isAsciiDigit(raw.charCodeAt(count))) count += 1;
      if (Number(raw.slice(0, count)) !== index + 1 || count === 0 || raw.charAt(count) !== ".") {
        throw new Failure(
          diagnostic(
            "semantic",
            "invalid-list-number",
            span,
            "Ordered list items must use consecutive numbers starting at 1 with '.'",
          ),
        );
      }
      markerWidth = count + 1;
    } else if (!raw.startsWith("- ")) {
      const [from] = this.range(node);
      const fix = /^[*+] /.test(raw)
        ? { span: this.source.span(from, from + 1), text: "-", unsafe: false }
        : null;
      throw new Failure(
        diagnostic("unsupported", "unsupported-syntax", span, "Unordered lists must use '- '", fix),
      );
    } else {
      markerWidth = 1;
    }
    const spaces = countLeading(raw, " ", markerWidth);
    const padding = spaces > 4 ? 1 : Math.max(spaces, 1);
    const inner: Context = {
      ...context,
      containerIndent: span.start.column - 1 + markerWidth + padding,
    };
    const item: ListItem = {
      spread: node.spread === true,
      blocks: this.blocks(node.children, inner, diagnostics),
    };
    return this.source.locate(item, span);
  }

  private tableRow(
    node: Nodes,
    columns: number,
    context: Context,
    diagnostics: DiagnosticBag,
  ): TableRow {
    const span = this.span(node);
    if (node.type !== "tableRow") throw unsupported(span, "Invalid table row");
    const size = node.children.length;
    const cells: TableRow["cells"] = [];
    for (const cell of node.children) {
      const cellSpan = this.span(cell);
      if (cell.type !== "tableCell") {
        diagnostics.push(
          diagnostic("unsupported", "unsupported-syntax", cellSpan, "Invalid table cell"),
        );
        continue;
      }
      cells.push({ content: this.inlines(cell.children, context, diagnostics) });
    }
    if (size !== columns || tableColumns(this.raw(node)) !== columns) {
      throw new Failure(
        diagnostic(
          "semantic",
          "invalid-table",
          span,
          "Every table row must have the same number of columns",
        ),
      );
    }
    return this.source.locate({ cells }, span);
  }

  code(node: Code, metadata: boolean, containerIndent: number): CodeBlock {
    const [from, to] = this.range(node);
    const span = this.source.span(from, to);
    const lines = this.source.lines(from, to);
    const first = lines[0];
    const last = lines[lines.length - 1];
    const raw = first === undefined ? "" : trimStartOf(first.text, " ");
    const count = countLeading(raw, "`");
    if (count < 3) {
      throw new Failure(
        diagnostic(
          "unsupported",
          "invalid-code-fence",
          span,
          "Code blocks must use backtick fences",
          tildeFenceFix(lines, raw, span),
        ),
      );
    }
    const closingRaw = last === undefined ? "" : last.text;
    const closingIndent = countLeading(closingRaw, " ");
    const closing = closingRaw.slice(closingIndent);
    const closeCount = countLeading(closing, "`");
    if (
      lines.length < 2 ||
      closeCount < count ||
      closingIndent < containerIndent ||
      closingIndent > containerIndent + 3 ||
      !isBlank(closing.slice(closeCount))
    ) {
      throw new Failure(
        diagnostic(
          "invalid-syntax",
          "unclosed-code-fence",
          first === undefined ? span : this.source.span(first.start, first.end),
          "Code fence requires an explicit closing fence",
        ),
      );
    }
    const language = node.lang;
    if (language === null || language === undefined || language === "") {
      const fence = (first?.start ?? from) + (first?.text.length ?? 0) - raw.length + count;
      throw new Failure(
        diagnostic(
          "semantic",
          "missing-code-language",
          span,
          "Code blocks require a language name",
          node.meta === null || node.meta === undefined
            ? { span: this.source.span(fence, fence), text: "text", unsafe: false }
            : null,
        ),
      );
    }
    if (!/^[A-Za-z0-9_+.#-]+$/.test(language)) {
      throw new Failure(
        diagnostic(
          "semantic",
          "invalid-code-fence",
          span,
          "Code language must be a single identifier",
        ),
      );
    }
    if (!metadata && node.meta !== null && node.meta !== undefined) {
      const info = (first?.start ?? from) + (first?.text.length ?? 0) - raw.length + count;
      const end = (first?.start ?? from) + (first?.text.length ?? 0);
      throw new Failure(
        diagnostic(
          "unsupported",
          "unexpected-code-metadata",
          span,
          "Code metadata is allowed only inside code entries",
          { span: this.source.span(info, end), text: language, unsafe: true },
        ),
      );
    }
    return { id: "", language, value: normalizeLineEndings(node.value) };
  }

  private inlines(
    nodes: readonly Nodes[],
    context: Context,
    diagnostics: DiagnosticBag,
  ): InlineNode[] {
    const result: InlineNode[] = [];
    for (const node of nodes) {
      if (node.type === "link" && context.insideLink) {
        for (const child of this.inlines(node.children, context, diagnostics)) {
          pushInline(result, child);
        }
        continue;
      }
      const inline = diagnostics.capture(() => this.inline(node, context, diagnostics));
      if (inline !== null) pushInline(result, inline.value);
    }
    return result;
  }

  private inline(node: Nodes, context: Context, diagnostics: DiagnosticBag): InlineNode {
    const [from, to] = this.range(node);
    const span = this.source.span(from, to);
    const raw = this.source.text.slice(from, to);
    switch (node.type) {
      case "text":
        textSyntax(this.source, from, to, context.insideLink, diagnostics);
        return { kind: "text", value: normalizeLineEndings(node.value), span };
      case "emphasis":
        if (!raw.startsWith("*")) throw unsupported(span, "Underscore emphasis is not supported");
        return { kind: "emphasis", value: this.inlines(node.children, context, diagnostics) };
      case "strong":
        if (!raw.startsWith("**")) throw unsupported(span, "Underscore emphasis is not supported");
        return { kind: "strong", value: this.inlines(node.children, context, diagnostics) };
      case "inlineCode":
        if (countLeading(raw, "`") !== 1) {
          throw unsupported(span, "Inline code must use a single backtick delimiter");
        }
        return { kind: "code", value: normalizeLineEndings(node.value).replace(/\n/g, " ") };
      case "link": {
        if (!raw.startsWith("[")) {
          throw unsupported(span, "Bare URLs and autolinks are not supported");
        }
        if (node.title !== null && node.title !== undefined) {
          throw unsupported(span, "Link titles are not supported");
        }
        const problem = checkReferenceValue(node.url, span, true, false);
        const content = this.inlines(node.children, { ...context, insideLink: true }, diagnostics);
        if (problem !== null) throw new Failure(problem);
        return { kind: "link", value: { content, href: node.url } };
      }
      case "break":
        throw new Failure(
          diagnostic(
            "unsupported",
            "unsupported-syntax",
            span,
            "Hard line breaks are not supported",
            { span: this.source.span(from, to), text: "\n", unsafe: false },
          ),
        );
      case "delete":
        throw unsupported(span, "Strikethrough is not supported");
      case "footnoteReference":
        throw unsupported(span, "Footnotes are not supported");
      case "linkReference":
        throw unsupported(span, "Reference links are not supported");
      case "image":
      case "imageReference":
        throw unsupported(span, "Markdown images are not supported");
      case "html":
        throw unsupported(span, "Raw HTML and JSX are not supported");
      default:
        throw new Failure(
          diagnostic(
            "unsupported",
            "unsupported-node",
            span,
            "Node is not supported in inline content",
          ),
        );
    }
  }
}
