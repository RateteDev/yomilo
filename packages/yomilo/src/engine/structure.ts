import { diagnostic, SegmentError, StructureError } from "./diagnostic.ts";
import { formatDocument, type StructuredDocument } from "./format.ts";
import { segmentSource } from "./segment.ts";
import { Source } from "./source.ts";
import type { BlockNode, Diagnostic, Frontmatter, Syntax } from "./types.ts";

function meaning(document: StructuredDocument): string {
  return JSON.stringify(document, (key, value: unknown) => (key === "span" ? undefined : value));
}

function structureOnce(text: string, syntax: Syntax): StructuredDocument {
  let batch: ReturnType<typeof segmentSource>;
  try {
    batch = segmentSource(text, null, "complete", syntax, "");
  } catch (error) {
    if (!(error instanceof SegmentError)) throw error;
    if (error.structure !== null) throw error.structure;
    if (error.kind === "invalid-syntax") {
      throw StructureError.invariant(
        diagnostic(
          "semantic",
          "invalid-syntax-declaration",
          new Source(text).wholeSpan(),
          error.message,
        ),
      );
    }
    throw new Error(
      `the initial cursor and the empty ID prefix are always valid: ${error.message}`,
    );
  }
  let frontmatter: Frontmatter | null = null;
  const blocks: BlockNode[] = [];
  const rejected: Diagnostic[] = [];
  for (const segment of batch.segments) {
    const content = segment.content;
    if (content.kind === "frontmatter") frontmatter = content.value;
    else if (content.kind === "block") blocks.push(content.value);
    else rejected.push(...content.value.diagnostics);
  }
  if (rejected.length > 0) throw new StructureError(rejected, false);
  return { frontmatter, blocks };
}

export function structureSource(source: string, syntax: Syntax): StructuredDocument {
  const document = structureOnce(source, syntax);
  const canonical = formatDocument(document);
  let roundtrip: StructuredDocument;
  try {
    roundtrip = structureOnce(canonical, syntax);
  } catch (error) {
    if (!(error instanceof StructureError)) throw error;
    throw StructureError.invariant(
      diagnostic(
        "semantic",
        "round-trip-mismatch",
        new Source(source).wholeSpan(),
        `Canonical source could not be structured: ${error.message}`,
      ),
    );
  }
  if (meaning(document) !== meaning(roundtrip)) {
    throw StructureError.invariant(
      diagnostic(
        "semantic",
        "round-trip-mismatch",
        new Source(source).wholeSpan(),
        "Canonical formatting changed the document meaning",
      ),
    );
  }
  return document;
}

export function checkCanonicalSource(source: string, syntax: Syntax): void {
  const document = structureSource(source, syntax);
  if (formatDocument(document) === source) return;
  throw StructureError.from(
    diagnostic(
      "non-canonical",
      "non-canonical-source",
      new Source(source).wholeSpan(),
      "Source does not match canonical formatting",
    ),
  );
}
