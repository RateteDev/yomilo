import type { Fix } from "./fix.ts";
import type { SourceSpan } from "./source.ts";

export type DiagnosticClass = "invalid-syntax" | "unsupported" | "semantic";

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
  | "unexpected-code-metadata"
  | "invalid-code-entries"
  | "missing-code-entry-label"
  | "duplicate-code-entry-label"
  | "invalid-list-number"
  | "invalid-table"
  | "unsafe-reference"
  | "parser-failure"
  | "missing-position"
  | "resource-limit"
  | "plugin";

export interface RelatedLocation {
  message: string;
  span: SourceSpan;
}

export interface Diagnostic {
  class: DiagnosticClass;
  code: DiagnosticCode;
  message: string;
  span: SourceSpan;
  related: RelatedLocation[];
  fix: Fix | null;
}

export function diagnostic(
  diagnosticClass: DiagnosticClass,
  code: DiagnosticCode,
  span: SourceSpan,
  message: string,
  fix: Fix | null = null,
): Diagnostic {
  return { class: diagnosticClass, code, message, span, related: [], fix };
}

export function related(value: Diagnostic, span: SourceSpan, message: string): Diagnostic {
  value.related.push({ message, span });
  return value;
}

export function isInvariant(value: Diagnostic): boolean {
  return value.code === "missing-position" || value.code === "parser-failure";
}

export class Failure {
  readonly diagnostic: Diagnostic;

  constructor(value: Diagnostic) {
    this.diagnostic = value;
  }
}

export function diagnosticError(value: Diagnostic): Error {
  return new Error(
    `${value.code} at ${value.span.start.line}:${value.span.start.column}: ${value.message}`,
  );
}

type Captured<T> = { value: T } | null;

export class DiagnosticBag {
  private readonly values: Diagnostic[] = [];
  private readonly seen = new Set<string>();
  private suppressed: [number, number][] = [];

  get length(): number {
    return this.values.length;
  }

  push(value: Diagnostic): void {
    const start = value.span.start.byteOffset;
    const end = value.span.end.byteOffset;
    if (!isInvariant(value)) {
      let low = 0;
      let high = this.suppressed.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if ((this.suppressed[middle] as [number, number])[0] <= start) low = middle + 1;
        else high = middle;
      }
      const covering = this.suppressed[low - 1];
      if (
        covering !== undefined &&
        covering[0] <= start &&
        start < covering[1] &&
        end <= covering[1]
      ) {
        return;
      }
    }
    const key = JSON.stringify([start, end, value.code, value.message]);
    if (!this.seen.has(key)) {
      this.seen.add(key);
      this.values.push(value);
    }
  }

  capture<T>(operation: () => T): Captured<T> {
    try {
      return { value: operation() };
    } catch (error) {
      if (error instanceof Failure) {
        this.push(error.diagnostic);
        return null;
      }
      throw error;
    }
  }

  suppress(rangeStart: number, rangeEnd: number): void {
    let start = rangeStart;
    let end = rangeEnd;
    const keep: [number, number][] = [];
    for (const [existingStart, existingEnd] of this.suppressed) {
      const touchesBefore = existingStart <= start && existingEnd >= start;
      const touchesInside = existingStart >= start && existingStart <= end;
      if (touchesBefore || touchesInside) {
        start = Math.min(start, existingStart);
        end = Math.max(end, existingEnd);
      } else keep.push([existingStart, existingEnd]);
    }
    keep.push([start, end]);
    keep.sort((a, b) => a[0] - b[0]);
    this.suppressed = keep;
  }

  ordered(): Diagnostic[] {
    this.values.sort((a, b) => a.span.start.byteOffset - b.span.start.byteOffset);
    const invariant = this.values.find(isInvariant);
    if (invariant !== undefined) throw diagnosticError(invariant);
    return this.values;
  }
}

export interface Problem {
  readonly plugin: string | null;
  readonly code: string;
  readonly message: string;
  readonly span: SourceSpan | null;
  readonly related: readonly RelatedLocation[];
  readonly fix: Fix | null;
}

function at(span: SourceSpan | null): string {
  return span === null ? "-" : `${span.start.line}:${span.start.column}`;
}

function indent(message: string): string {
  return message.replace(/\r?\n/g, "\n    ");
}

export function formatProblems(path: string, problems: readonly Problem[]): string {
  return [
    path,
    ...problems.flatMap((problem) => [
      `  ${at(problem.span)}  ${problem.plugin ?? problem.code}: ${indent(problem.message)}`,
      ...problem.related.map(
        (related) => `    ${at(related.span)}  related: ${indent(related.message)}`,
      ),
    ]),
  ].join("\n");
}
