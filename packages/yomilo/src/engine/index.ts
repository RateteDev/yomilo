import { PreparationFailure } from "./code.ts";
import { SegmentError, StructureError } from "./diagnostic.ts";
import { preparationError, simpleError, structureError, YomiloError } from "./error.ts";
import { formatDocument } from "./format.ts";
import { parseCursor, parseInputState, parseSegment, parseSyntax } from "./input.ts";
import { prepareSegmentValue } from "./prepare.ts";
import { segmentSource } from "./segment.ts";
import { checkCanonicalSource, structureSource } from "./structure.ts";
import { wellFormed } from "./text.ts";
import type {
  CanonicalCheckResult,
  Cursor,
  InputState,
  RenderSegment,
  Segment,
  SegmentBatch,
  Syntax,
} from "./types.ts";

export {
  codeLanguages,
  recognizeCodeLanguage,
} from "./code.ts";
export { YomiloError } from "./error.ts";
export { PLAIN_LANGUAGE_NAMES } from "./languages.ts";
export type * from "./types.ts";
export { checkReference } from "./validate.ts";

function convert(error: unknown): never {
  if (error instanceof SegmentError) {
    if (error.structure !== null) throw new YomiloError(structureError(error.structure));
    const code = {
      "invalid-cursor": "invalid-cursor",
      "invalid-syntax": "invalid-syntax",
      "invalid-id-prefix": "invalid-id-prefix",
      structure: "",
    }[error.kind];
    throw new YomiloError(simpleError("invalid-input", code, error.message));
  }
  if (error instanceof StructureError) throw new YomiloError(structureError(error));
  if (error instanceof PreparationFailure) {
    throw new YomiloError(preparationError(error.error, error.message));
  }
  throw error;
}

export function segment(
  source: string,
  cursor: Cursor | null,
  input: InputState,
  syntax: Syntax,
  idPrefix: string,
): SegmentBatch {
  try {
    const parsedCursor = parseCursor(cursor);
    const parsedSyntax = parseSyntax(syntax);
    const state = parseInputState(input);
    return segmentSource(
      wellFormed(source),
      parsedCursor,
      state,
      parsedSyntax,
      wellFormed(idPrefix),
    );
  } catch (error) {
    return convert(error);
  }
}

export function prepareSegment(value: Segment): RenderSegment {
  try {
    return prepareSegmentValue(parseSegment(value));
  } catch (error) {
    return convert(error);
  }
}

export function formatSource(source: string, syntax: Syntax): string {
  try {
    const parsedSyntax = parseSyntax(syntax);
    return formatDocument(structureSource(wellFormed(source), parsedSyntax));
  } catch (error) {
    return convert(error);
  }
}

export function checkCanonical(source: string, syntax: Syntax): CanonicalCheckResult {
  try {
    const parsedSyntax = parseSyntax(syntax);
    try {
      checkCanonicalSource(wellFormed(source), parsedSyntax);
      return { canonical: true, error: null };
    } catch (error) {
      if (error instanceof StructureError) {
        return { canonical: false, error: structureError(error) };
      }
      throw error;
    }
  } catch (error) {
    return convert(error);
  }
}
