import type { Code, TableRow as MdastTableRow, Nodes, Root, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { cjkFriendlyExtension } from "micromark-extension-cjk-friendly";
import { gfmStrikethroughCjkFriendly } from "micromark-extension-cjk-friendly-gfm-strikethrough";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";
import { bareUrl } from "./bare-url.ts";
import { type DiagnosticBag, diagnostic, Failure } from "./diagnostic.ts";
import { misplacedDirectives } from "./markdown-inline.ts";
import { adjustPositions, gfmExtensions } from "./markdown-positions.ts";
import type { BlockNode, CodeBlock, Frontmatter, InlineNode, TableRow } from "./nodes.ts";
import { checkReferenceValue } from "./reference.ts";
import type { Line, Source, SourceSpan } from "./source.ts";
import type { Syntax } from "./syntax.ts";
import { normalizeLineEndings, trimEndOf } from "./text.ts";

interface Context {
  directive: boolean;
  insideLink: boolean;
  syntax: Syntax;
}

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
        ? [
            gfm({ singleTilde: false }),
            cjkFriendlyExtension(),
            bareUrl,
            frontmatter([...FRONTMATTER_FORMATS]),
          ]
        : [
            gfm({ singleTilde: false }),
            cjkFriendlyExtension(),
            gfmStrikethroughCjkFriendly({ singleTilde: false }),
            bareUrl,
          ],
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

function pushInline(nodes: InlineNode[], node: InlineNode): void {
  const previous = nodes[nodes.length - 1];
  if (previous !== undefined) {
    if (
      previous.type === "text" &&
      node.type === "text" &&
      previous.span.end.offset === node.span.start.offset
    ) {
      previous.value += node.value;
      previous.span = { start: previous.span.start, end: node.span.end };
      return;
    }
    if (
      (previous.type === "emphasis" && node.type === "emphasis") ||
      (previous.type === "strong" && node.type === "strong")
    ) {
      for (const child of node.children) pushInline(previous.children, child);
      previous.span = { start: previous.span.start, end: node.span.end };
      return;
    }
  }
  nodes.push(node);
}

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
    switch (node.type) {
      case "heading":
        return {
          type: "heading",
          level: `h${node.depth}`,
          id: null,
          children: this.inlines(node.children, context, diagnostics),
          span,
        };
      case "paragraph":
        return {
          type: "paragraph",
          children: this.inlines(node.children, context, diagnostics),
          span,
        };
      case "list":
        return {
          type: "list",
          ordered: node.ordered === true,
          start: node.start ?? 1,
          spread: node.spread === true,
          items: node.children.map((item) => ({
            checked: item.checked ?? null,
            spread: item.spread === true,
            blocks: this.blocks(item.children, context, diagnostics),
            span: this.span(item),
          })),
          span,
        };
      case "blockquote":
        return { type: "quote", blocks: this.blocks(node.children, context, diagnostics), span };
      case "code":
        return this.code(node);
      case "table": {
        const [header, ...rows] = node.children.map((row) =>
          this.tableRow(row, context, diagnostics),
        );
        if (header === undefined) throw unsupported(span, "A table requires a header row");
        const align = (node.align ?? []).map((alignment) => alignment ?? "unspecified");
        return { type: "table", id: "", align, header, rows, span };
      }
      case "thematicBreak":
        return { type: "thematic-break", span };
      case "html":
        return {
          type: "paragraph",
          children: [{ type: "text", value: normalizeLineEndings(node.value), span }],
          span,
        };
      case "footnoteDefinition":
        throw unsupported(span, "Footnotes are not supported");
      case "definition":
        throw unsupported(span, "Reference link definitions are not supported");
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
  }

  private tableRow(node: MdastTableRow, context: Context, diagnostics: DiagnosticBag): TableRow {
    const cells = node.children.map((cell) => ({
      children: this.inlines(cell.children, context, diagnostics),
    }));
    return { cells, span: this.span(node) };
  }

  code(node: Code): CodeBlock {
    const [from, to] = this.range(node);
    const span = this.source.span(from, to);
    const value = normalizeLineEndings(node.value);
    const fence = /^(?:`{3,}|~{3,})/.exec(this.source.text.slice(from, to))?.[0];
    if (fence !== undefined) {
      const lines = this.source.lines(from, to);
      const [first, last] = [lines[0] as Line, lines[lines.length - 1] as Line];
      const closing = /(`{3,}|~{3,})[ \t]*$/.exec(last.text)?.[1];
      if (
        lines.length < 2 ||
        closing === undefined ||
        !closing.startsWith(fence) ||
        (value !== "" && value.split("\n").length !== lines.length - 2)
      ) {
        throw new Failure(
          diagnostic(
            "invalid-syntax",
            "unclosed-code-fence",
            this.source.span(first.start, first.start + first.text.length),
            "Code fence requires an explicit closing fence",
          ),
        );
      }
    }
    return { type: "code", id: "", language: node.lang || null, value, span };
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
    switch (node.type) {
      case "text":
        misplacedDirectives(this.source, from, to, diagnostics);
        return { type: "text", value: normalizeLineEndings(node.value), span };
      case "html":
        return { type: "text", value: normalizeLineEndings(node.value), span };
      case "break":
        return { type: "text", value: "\n", span };
      case "emphasis":
      case "strong":
        return {
          type: node.type,
          children: this.inlines(node.children, context, diagnostics),
          span,
        };
      case "delete":
        return {
          type: "strikethrough",
          children: this.inlines(node.children, context, diagnostics),
          span,
        };
      case "inlineCode":
        return {
          type: "code",
          value: normalizeLineEndings(node.value).replace(/\n/g, " "),
          span,
        };
      case "link": {
        const problem = checkReferenceValue(
          node.url,
          span,
          ["mailto", ...context.syntax.linkSchemes],
          false,
        );
        const children = this.inlines(node.children, { ...context, insideLink: true }, diagnostics);
        if (problem !== null) throw new Failure(problem);
        return { type: "link", href: node.url, title: node.title ?? null, children, span };
      }
      case "footnoteReference":
        throw unsupported(span, "Footnotes are not supported");
      case "linkReference":
        throw unsupported(span, "Reference links are not supported");
      case "image":
      case "imageReference":
        throw unsupported(span, "Markdown images are not supported");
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
