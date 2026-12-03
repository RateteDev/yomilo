import type { StructureError } from "./diagnostic.ts";
import type { JsonApiError, JsonApiErrorKind, PreparationError, SourceSpan } from "./types.ts";

export class YomiloError extends Error {
  readonly details: JsonApiError;

  constructor(details: JsonApiError) {
    super(details.message);
    this.name = "YomiloError";
    this.details = details;
  }
}

export function simpleError(
  kind: JsonApiErrorKind,
  code: string,
  message: string,
  span: SourceSpan | null = null,
): JsonApiError {
  return {
    kind,
    message,
    diagnostics: [{ class: "semantic", code, message, span, related: [] }],
    preparation: null,
    inputLocation: null,
  };
}

export function structureError(error: StructureError): JsonApiError {
  return {
    kind: error.invariant ? "invariant-violation" : "structure",
    message: error.message,
    diagnostics: error.diagnostics.map((value) => ({
      class: value.class,
      code: value.code,
      message: value.message,
      span: value.span,
      related: value.related,
    })),
    preparation: null,
    inputLocation: null,
  };
}

export function preparationError(error: PreparationError, message: string): JsonApiError {
  const span = error.kind === "invalid-document" ? error.value.span : null;
  const code = error.kind === "invalid-document" ? "invalid-document" : "missing-syntax";
  return { ...simpleError("preparation", code, message, span), preparation: error };
}
