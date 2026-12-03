import { DiagnosticBag, diagnostic, Failure, SegmentError, StructureError } from "./diagnostic.ts";
import { structureDirective } from "./directive.ts";
import { assignIds, emptyCounters } from "./ids.ts";
import { DEFAULT_CONTEXT, parse, tree } from "./markdown.ts";
import { scan } from "./scan.ts";
import { Source } from "./source.ts";
import { idPrefixIsValid, validateSyntax } from "./syntax.ts";
import { utf8Length } from "./text.ts";
import type {
  BlockNode,
  Diagnostic,
  Frontmatter,
  Segment,
  SegmentContent,
  SourceSpan,
  Syntax,
} from "./types.ts";

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

type Content = { kind: "frontmatter"; value: Frontmatter } | { kind: "block"; value: BlockNode };

interface Element {
  start: number;
  end: number;
  content: Content | null;
}

function structureFailure(failure: Failure): SegmentError {
  return SegmentError.fromDiagnostic(failure.diagnostic);
}

function single(parsed: ReturnType<typeof parse>, span: SourceSpan): Content | null {
  const blocks = parsed.blocks;
  if (parsed.frontmatter !== null && blocks.length === 0) {
    return { kind: "frontmatter", value: parsed.frontmatter };
  }
  if (parsed.frontmatter === null && blocks.length === 0) return null;
  if (parsed.frontmatter === null && blocks.length === 1) {
    return { kind: "block", value: blocks[0] as BlockNode };
  }
  throw SegmentError.fromDiagnostic(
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
    if (part.kind === "markdown") {
      let parsedTree: ReturnType<typeof tree>;
      try {
        parsedTree = tree(text, part.start, part.end, part.start === 0);
      } catch (error) {
        if (!(error instanceof Failure)) throw error;
        const structure = StructureError.from(error.diagnostic);
        if (structure.invariant) throw SegmentError.structure(structure);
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
          if (error instanceof Failure) throw structureFailure(error);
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
        if (block !== null && block.value !== null) content = { kind: "block", value: block.value };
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
  if (syntaxProblem !== null) throw new SegmentError("invalid-syntax", syntaxProblem);
  if (!idPrefixIsValid(idPrefix)) {
    throw new SegmentError(
      "invalid-id-prefix",
      `ID prefix '${idPrefix}' must start with a letter and hold only letters, digits, '-' and '_'`,
    );
  }
  const ids = emptyCounters();
  if (utf8Length(source) > MAX_SOURCE_BYTES) {
    throw SegmentError.fromDiagnostic(
      diagnostic(
        "semantic",
        "resource-limit",
        new Source("").wholeSpan(),
        "Source exceeds the supported byte limit",
      ),
    );
  }
  const text = new Source(source);
  const diagnostics = new DiagnosticBag();
  const parts = elements(text, 0, syntax, diagnostics);
  const grouped: Diagnostic[][] = parts.map(() => []);
  let ordered: Diagnostic[];
  try {
    ordered = diagnostics.intoValues();
  } catch (error) {
    if (error instanceof StructureError) throw SegmentError.structure(error);
    throw error;
  }
  for (const value of ordered) {
    const offset = value.span.start.byteOffset;
    let index = partitionPoint(parts, (element) => text.byte(element.start) <= offset) - 1;
    if (index < 0 && parts.length > 0) index = 0;
    if (index < 0) {
      throw SegmentError.fromDiagnostic(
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
    let content: SegmentContent | null = null;
    if (found.length === 0 && element.content !== null) {
      if (element.content.kind === "frontmatter") {
        content = { kind: "frontmatter", value: element.content.value };
      } else {
        try {
          assignIds(text, element.content.value, ids, idPrefix);
          content = { kind: "block", value: element.content.value };
        } catch (error) {
          if (!(error instanceof Failure)) throw error;
          found.push(error.diagnostic);
        }
      }
    }
    if (content === null && found.length === 0) {
      found.push(
        diagnostic(
          "semantic",
          "unsupported-node",
          text.span(element.start, element.end),
          "This element could not be structured",
        ),
      );
    }
    return {
      index,
      content: content ?? {
        kind: "rejected",
        value: { source: source.slice(element.start, element.end), diagnostics: found },
      },
      span: text.span(element.start, element.end),
    };
  });
}
