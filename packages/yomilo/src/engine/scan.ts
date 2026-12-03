import { type Attributes, parseAttributes } from "./attributes.ts";
import { type DiagnosticBag, diagnostic, Failure, related } from "./diagnostic.ts";
import type { Line, Source } from "./source.ts";
import { countLeading, isAsciiDigit, isAsciiLower, isBlank, trimEndOf, trimStart } from "./text.ts";
import type { ContentKind, Diagnostic, Syntax } from "./types.ts";

export interface RawDirective {
  index: number;
  content: ContentKind;
  header: ReturnType<Source["span"]>;
  attributes: Attributes;
  body: { start: number; end: number } | null;
  span: ReturnType<Source["span"]>;
}

export type SourcePart =
  | { kind: "markdown"; start: number; end: number }
  | { kind: "directive"; start: number; end: number; directive: RawDirective | null };

interface Fence {
  marker: string;
  length: number;
  quoteDepth: number;
  listIndent: number;
}

function spaces(text: string): number {
  return countLeading(text, " ");
}

function quotePrefix(input: string): [string, number] {
  let text = input;
  let depth = 0;
  for (;;) {
    const indent = spaces(text);
    if (indent > 3 || text.charAt(indent) !== ">") break;
    text = text.slice(indent + 1);
    if (text.startsWith(" ")) text = text.slice(1);
    depth += 1;
  }
  return [text, depth];
}

function listMarker(text: string): number | null {
  let markerEnd: number;
  const first = text.charAt(0);
  if (first === "-" || first === "+" || first === "*") {
    markerEnd = 1;
  } else {
    let digits = 0;
    while (isAsciiDigit(text.charCodeAt(digits))) digits += 1;
    const delimiter = text.charAt(digits);
    if (digits === 0 || digits > 9 || !(delimiter === "." || delimiter === ")")) return null;
    markerEnd = digits + 1;
  }
  if (text.charAt(markerEnd) !== " ") return null;
  return markerEnd + Math.min(spaces(text.slice(markerEnd)), 4);
}

class FenceTracker {
  active: Fence | null = null;
  listIndents: number[] = [];

  protected(line: string): boolean {
    const fence = this.active;
    if (fence === null) return false;
    const [quoted, quoteDepth] = quotePrefix(line);
    if (!isBlank(line) && (quoteDepth !== fence.quoteDepth || spaces(quoted) < fence.listIndent)) {
      this.active = null;
      return false;
    }
    let content = quoted.length >= fence.listIndent ? quoted.slice(fence.listIndent) : "";
    const indent = spaces(content);
    content = content.slice(indent);
    const count = countLeading(content, fence.marker);
    if (indent <= 3 && count >= fence.length && isBlank(content.slice(count))) {
      this.active = null;
    }
    return true;
  }

  open(line: string): void {
    const [quoted, quoteDepth] = quotePrefix(line);
    let indent = spaces(quoted);
    let content = quoted.slice(indent);
    let listIndent = 0;
    const marker = listMarker(content);
    if (marker !== null) {
      const nextIndent = indent + marker;
      this.listIndents = this.listIndents.filter((existing) => existing <= indent);
      this.listIndents.push(nextIndent);
      listIndent = nextIndent;
      content = content.slice(marker);
      indent = spaces(content);
      content = content.slice(indent);
    } else {
      const existing = [...this.listIndents].reverse().find((value) => value <= indent);
      if (existing !== undefined) {
        listIndent = existing;
        indent -= listIndent;
      } else if (!isBlank(line)) {
        this.listIndents = [];
      }
    }
    if (indent > 3) return;
    const first = content.charAt(0);
    if (first !== "`" && first !== "~") return;
    const length = countLeading(content, first);
    if (length >= 3 && (first !== "`" || !content.slice(length).includes("`"))) {
      this.active = { marker: first, length, quoteDepth, listIndent };
    }
  }
}

function blank(line: Line): boolean {
  return isBlank(line.text);
}

function header(
  source: Source,
  line: Line,
  syntax: Syntax,
  diagnostics: DiagnosticBag,
): RawDirective {
  const text = trimEndOf(line.text, " \t");
  const span = source.span(line.start, line.start + text.length);
  const colons = countLeading(text, ":");
  if (text === ":::") {
    throw new Failure(
      diagnostic(
        "invalid-syntax",
        "unexpected-directive-close",
        span,
        "Unexpected directive closing marker",
      ),
    );
  }
  let nameEnd = colons;
  while (nameEnd < text.length) {
    const code = text.charCodeAt(nameEnd);
    if (isAsciiLower(code) || code === 45) nameEnd += 1;
    else break;
  }
  const name = text.slice(colons, nameEnd);
  const index = syntax.directives.findIndex((directive) => directive.name === name);
  if (index === -1) {
    throw new Failure(
      diagnostic("unsupported", "unknown-directive", span, `Unknown directive '${name}'`),
    );
  }
  const content = (syntax.directives[index] as Syntax["directives"][number]).content;
  const block = content !== "none";
  if (colons !== (block ? 3 : 2)) {
    throw new Failure(
      diagnostic(
        "unsupported",
        "directive-form",
        span,
        "Directive uses the wrong block or single-line form",
      ),
    );
  }
  const remaining = text.slice(nameEnd);
  const attributes: Attributes =
    remaining === "" && block
      ? new Map()
      : parseAttributes(source, line.start + nameEnd, remaining, diagnostics);
  return { index, content, header: span, attributes, body: null, span };
}

function placement(source: Source, line: Line): Diagnostic {
  return diagnostic(
    "unsupported",
    "directive-placement",
    source.span(line.start, line.end),
    "Directives must be standalone blocks at column one",
  );
}

function directiveContent(text: string): string {
  const [quoted] = quotePrefix(text);
  const content = trimStart(quoted);
  const marker = listMarker(content);
  return marker === null ? content : content.slice(marker);
}

function blockEnd(
  source: Source,
  lines: readonly Line[],
  start: number,
  verbatim: boolean,
  diagnostics: DiagnosticBag,
  reportNested: boolean,
  misplaced: boolean,
): number | null {
  const tracker = new FenceTracker();
  let depth = 0;
  let nestedReported = !reportNested;
  for (let index = start + 1; index < lines.length; index += 1) {
    const candidate = lines[index] as Line;
    if (!verbatim && tracker.protected(candidate.text)) continue;
    const content = misplaced ? directiveContent(candidate.text) : candidate.text;
    if (trimEndOf(content, " \t") === ":::") {
      if (depth === 0) return index;
      depth -= 1;
    } else if (trimStart(content).startsWith("::")) {
      if (!nestedReported) {
        diagnostics.push(
          diagnostic(
            "unsupported",
            "nested-directive",
            source.span(candidate.start, candidate.end),
            "Nested or indented directives are not supported",
          ),
        );
        nestedReported = true;
      }
      if (content.startsWith(":::")) depth += 1;
    }
    if (!verbatim) tracker.open(candidate.text);
  }
  return null;
}

export type FrontmatterScan =
  | { kind: "absent" }
  | { kind: "open" }
  | { kind: "closed"; close: number };

export function scanFrontmatter(lines: readonly Line[]): FrontmatterScan {
  const first = lines[0];
  if (first === undefined) return { kind: "absent" };
  const marker = trimEndOf(first.text, " \t");
  if (marker !== "---" && marker !== "+++") return { kind: "absent" };
  for (let index = 1; index < lines.length; index += 1) {
    if (trimEndOf((lines[index] as Line).text, " \t") === marker) {
      return { kind: "closed", close: index };
    }
  }
  return { kind: "open" };
}

export function scan(
  source: Source,
  start: number,
  syntax: Syntax,
  diagnostics: DiagnosticBag,
): SourcePart[] {
  const lines = source.lines(0, source.text.length);
  const parts: SourcePart[] = [];
  let normalStart = start;
  let tracker = new FenceTracker();
  let index = lines.findIndex((line) => line.start >= start);
  if (index === -1) index = lines.length;
  let reportedBoundary: number | null = null;
  if (start === 0) {
    const frontmatter = scanFrontmatter(lines);
    if (frontmatter.kind === "closed") index = frontmatter.close + 1;
  }
  while (index < lines.length) {
    const line = lines[index] as Line;
    if (tracker.protected(line.text)) {
      index += 1;
      continue;
    }
    if (line.text.startsWith("::")) {
      if (normalStart < line.start) {
        parts.push({ kind: "markdown", start: normalStart, end: line.start });
      }
      const previous = lines[index - 1];
      if (index > 0 && previous !== undefined && !blank(previous) && reportedBoundary !== index) {
        diagnostics.push(placement(source, line));
      }
      const parsedHeader = diagnostics.capture(() => header(source, line, syntax, diagnostics));
      let directive: RawDirective | null = parsedHeader === null ? null : parsedHeader.value;
      const headerEnd = diagnostics.length;
      const structuralClean =
        directive !== null && (index === 0 || blank(lines[index - 1] as Line));
      const block =
        directive === null
          ? line.text.startsWith(":::") && trimEndOf(line.text, " \t") !== ":::"
          : directive.content !== "none";
      let endIndex: number;
      if (block) {
        const verbatim = directive !== null && directive.content === "text";
        const end = blockEnd(source, lines, index, verbatim, diagnostics, structuralClean, false);
        if (end === null) {
          if (structuralClean && diagnostics.length === headerEnd && directive !== null) {
            diagnostics.push(
              related(
                diagnostic(
                  "invalid-syntax",
                  "unclosed-directive",
                  directive.header,
                  "Unclosed block directive",
                ),
                source.span(source.text.length, source.text.length),
                "Reached end of input",
              ),
            );
          }
          parts.push({
            kind: "directive",
            start: line.start,
            end: source.text.length,
            directive: null,
          });
          normalStart = source.text.length;
          break;
        }
        const last = lines[end] as Line;
        if (directive !== null) {
          directive.body = { start: line.end, end: last.start };
          directive.span = source.span(line.start, last.start + trimEndOf(last.text, " \t").length);
        }
        endIndex = end;
      } else {
        endIndex = index;
      }
      let valid = structuralClean && diagnostics.length === headerEnd;
      const closing = lines[endIndex] as Line;
      const following = lines[endIndex + 1];
      if (valid && following !== undefined && !blank(following)) {
        diagnostics.push(placement(source, closing));
        reportedBoundary = endIndex + 1;
        valid = false;
      }
      if (!valid) directive = null;
      parts.push({
        kind: "directive",
        start: line.start,
        end: closing.start + closing.text.length,
        directive,
      });
      normalStart = closing.end;
      index = endIndex + 1;
      tracker = new FenceTracker();
      continue;
    }
    const content = directiveContent(line.text);
    if (content.startsWith("::")) {
      diagnostics.push(placement(source, line));
      const end =
        content.startsWith(":::") && trimEndOf(content, " \t") !== ":::"
          ? (blockEnd(source, lines, index, false, diagnostics, false, true) ?? lines.length - 1)
          : index;
      diagnostics.suppress(source.byte(line.start), source.byte((lines[end] as Line).end));
      index = end + 1;
      tracker = new FenceTracker();
      continue;
    }
    tracker.open(line.text);
    index += 1;
  }
  if (normalStart < source.text.length) {
    parts.push({ kind: "markdown", start: normalStart, end: source.text.length });
  }
  return parts;
}
