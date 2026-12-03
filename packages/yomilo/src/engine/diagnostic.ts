import { pascalCase } from "./text.ts";
import type {
  Diagnostic,
  DiagnosticClass,
  DiagnosticCode,
  RelatedLocation,
  SourceSpan,
} from "./types.ts";

export function diagnostic(
  diagnosticClass: DiagnosticClass,
  code: DiagnosticCode,
  span: SourceSpan,
  message: string,
): Diagnostic {
  return { class: diagnosticClass, code, message, span, related: [] };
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

export function fail(
  diagnosticClass: DiagnosticClass,
  code: DiagnosticCode,
  span: SourceSpan,
  message: string,
): never {
  throw new Failure(diagnostic(diagnosticClass, code, span, message));
}

export class StructureError extends Error {
  readonly invariant: boolean;
  readonly diagnostics: Diagnostic[];

  constructor(diagnostics: Diagnostic[], invariant: boolean) {
    const first = diagnostics[0] as Diagnostic;
    super(
      `${pascalCase(first.code)} at ${first.span.start.line}:${first.span.start.column}: ${first.message}`,
    );
    this.name = "StructureError";
    this.invariant = invariant;
    this.diagnostics = diagnostics;
  }

  static from(value: Diagnostic): StructureError {
    return new StructureError([value], isInvariant(value));
  }

  static invariant(value: Diagnostic): StructureError {
    return new StructureError([value], true);
  }
}

export type SegmentErrorKind = "invalid-cursor" | "invalid-syntax" | "invalid-id-prefix";

export class SegmentError extends Error {
  readonly kind: SegmentErrorKind | "structure";
  readonly structure: StructureError | null;

  constructor(kind: SegmentErrorKind | "structure", message: string, structure?: StructureError) {
    super(message);
    this.name = "SegmentError";
    this.kind = kind;
    this.structure = structure ?? null;
  }

  static structure(error: StructureError): SegmentError {
    return new SegmentError("structure", error.message, error);
  }

  static fromDiagnostic(value: Diagnostic): SegmentError {
    return SegmentError.structure(StructureError.from(value));
  }
}

export type Captured<T> = { value: T } | null;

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

  intoValues(): Diagnostic[] {
    this.values.sort((a, b) => a.span.start.byteOffset - b.span.start.byteOffset);
    const invariant = this.values.find(isInvariant);
    if (invariant !== undefined) throw StructureError.from(invariant);
    return this.values;
  }
}

export type { RelatedLocation };
