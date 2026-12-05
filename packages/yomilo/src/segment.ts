import {
  type Diagnostic,
  DiagnosticBag,
  diagnostic,
  diagnosticError,
  Failure,
  isInvariant,
} from "./diagnostic.ts";
import { structureDirective } from "./directive-parse.ts";
import { assignIds, emptyCounters } from "./ids.ts";
import { DEFAULT_CONTEXT, parse, tree } from "./markdown.ts";
import type { BlockNode, Frontmatter } from "./nodes.ts";
import { scan } from "./scan.ts";
import { Source, type SourceSpan } from "./source.ts";
import { idPrefixIsValid, type Syntax, validateSyntax } from "./syntax.ts";

interface Located {
  index: number;
  span: SourceSpan;
}

export interface FrontmatterSegment extends Located, Frontmatter {
  type: "frontmatter";
}

export interface BlockSegment extends Located {
  type: "block";
  node: BlockNode;
}

export interface RejectedSegment extends Located {
  type: "rejected";
  source: string;
  diagnostics: Diagnostic[];
}

export type Segment = FrontmatterSegment | BlockSegment | RejectedSegment;

const MAX_SOURCE_LENGTH = 8 * 1024 * 1024;

type Content = { type: "frontmatter"; value: Frontmatter } | { type: "block"; node: BlockNode };

interface Element {
  start: number;
  end: number;
  content: Content | null;
}

function single(parsed: ReturnType<typeof parse>, span: SourceSpan): Content | null {
  const blocks = parsed.blocks;
  if (parsed.frontmatter !== null && blocks.length === 0) {
    return { type: "frontmatter", value: parsed.frontmatter };
  }
  if (parsed.frontmatter === null && blocks.length === 0) return null;
  if (parsed.frontmatter === null && blocks.length === 1) {
    return { type: "block", node: blocks[0] as BlockNode };
  }
  throw diagnosticError(
    diagnostic(
      "semantic",
      "parser-failure",
      span,
      "A top-level element did not reparse as a single segment",
    ),
  );
}

function elements(
  text: Source,
  start: number,
  syntax: Syntax,
  diagnostics: DiagnosticBag,
): Element[] {
  const result: Element[] = [];
  for (const part of scan(text, start, syntax, diagnostics)) {
    if (part.type === "markdown") {
      let parsedTree: ReturnType<typeof tree>;
      try {
        parsedTree = tree(text, part.start, part.end, part.start === 0);
      } catch (error) {
        if (!(error instanceof Failure)) throw error;
        if (isInvariant(error.diagnostic)) throw diagnosticError(error.diagnostic);
        diagnostics.push(error.diagnostic);
        result.push({ start: part.start, end: part.end, content: null });
        continue;
      }
      const { nodes, mapper } = parsedTree;
      for (const node of nodes) {
        let range: [number, number];
        try {
          range = mapper.range(node);
        } catch (error) {
          if (error instanceof Failure) throw diagnosticError(error.diagnostic);
          throw error;
        }
        const start = text.lineStart(range[0]);
        const end = range[1];
        let content: Content | null = null;
        const parsed = diagnostics.capture(() =>
          parse(text, start, end, DEFAULT_CONTEXT, diagnostics),
        );
        if (parsed !== null) content = single(parsed.value, text.span(start, end));
        result.push({ start, end, content });
      }
    } else {
      let content: Content | null = null;
      if (part.directive !== null) {
        const raw = part.directive;
        const block = diagnostics.capture(() => structureDirective(text, raw, syntax, diagnostics));
        if (block !== null && block.value !== null) content = { type: "block", node: block.value };
      }
      result.push({ start: part.start, end: part.end, content });
    }
  }
  return result;
}

function partitionPoint<T>(values: readonly T[], predicate: (value: T) => boolean): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (predicate(values[middle] as T)) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function segmentSource(source: string, syntax: Syntax, idPrefix: string): Segment[] {
  const syntaxProblem = validateSyntax(syntax);
  if (syntaxProblem !== null) throw new Error(syntaxProblem);
  if (!idPrefixIsValid(idPrefix)) {
    throw new Error(
      `ID prefix '${idPrefix}' must start with a letter and hold only letters, digits, '-' and '_'`,
    );
  }
  const ids = emptyCounters();
  if (source.length > MAX_SOURCE_LENGTH) {
    throw diagnosticError(
      diagnostic(
        "semantic",
        "resource-limit",
        new Source("").wholeSpan(),
        "Source exceeds the supported length",
      ),
    );
  }
  const text = new Source(source);
  const diagnostics = new DiagnosticBag();
  const parts = elements(text, 0, syntax, diagnostics);
  const grouped: Diagnostic[][] = parts.map(() => []);
  const ordered = diagnostics.ordered();
  for (const value of ordered) {
    const offset = value.span.start.offset;
    let index = partitionPoint(parts, (element) => element.start <= offset) - 1;
    if (index < 0 && parts.length > 0) index = 0;
    if (index < 0) {
      throw diagnosticError(
        diagnostic(
          "semantic",
          "parser-failure",
          value.span,
          "A diagnostic does not belong to any segment",
        ),
      );
    }
    (grouped[index] as Diagnostic[]).push(value);
  }
  return parts.map((element, index): Segment => {
    const found = grouped[index] as Diagnostic[];
    const span = text.span(element.start, element.end);
    const content = element.content;
    if (found.length === 0 && content !== null) {
      if (content.type === "frontmatter")
        return { type: "frontmatter", index, span, ...content.value };
      try {
        assignIds(text, content.node, ids, idPrefix);
        return { type: "block", index, span, node: content.node };
      } catch (error) {
        if (!(error instanceof Failure)) throw error;
        found.push(error.diagnostic);
      }
    }
    if (found.length === 0) {
      found.push(
        diagnostic("semantic", "unsupported-node", span, "This element could not be structured"),
      );
    }
    return {
      type: "rejected",
      index,
      span,
      source: source.slice(element.start, element.end),
      diagnostics: found,
    };
  });
}
