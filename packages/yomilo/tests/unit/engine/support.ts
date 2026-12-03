import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StructureError } from "../../../src/engine/diagnostic.ts";
import { formatDocument } from "../../../src/engine/format.ts";
import { segmentSource } from "../../../src/engine/segment.ts";
import { checkCanonicalSource, structureSource } from "../../../src/engine/structure.ts";
import type {
  BlockNode,
  Diagnostic,
  Segment,
  SegmentContent,
  Syntax,
} from "../../../src/engine/types.ts";

export const standard: Syntax = JSON.parse(
  readFileSync(join(import.meta.dir, "../../fixtures/syntax.json"), "utf8"),
);

export const conformance = readFileSync(
  join(import.meta.dir, "../../fixtures/conformance.md"),
  "utf8",
);

export const empty: Syntax = { directives: [] };

export const youtube: Syntax["directives"][number] = {
  name: "youtube",
  content: "none",
  attributes: [
    { name: "id", type: "string", required: true },
    { name: "title", type: "string", required: true },
    { name: "autoplay", type: "boolean", required: false },
  ],
};

export const note: Syntax["directives"][number] = {
  name: "note",
  content: "markdown",
  attributes: [],
};

export function kinds(segments: readonly Segment[]): string[] {
  return segments.map((segment) => {
    const content: SegmentContent = segment.content;
    if (content.kind !== "block") return content.kind;
    return content.value.kind === "directive" ? content.value.value.name : content.value.kind;
  });
}

export function block(segment: Segment | undefined): BlockNode {
  if (segment === undefined || segment.content.kind !== "block") {
    throw new Error(`Expected a block segment, got ${JSON.stringify(segment?.content.kind)}`);
  }
  return segment.content.value;
}

export function complete(source: string, syntax: Syntax = standard, prefix = ""): Segment[] {
  return segmentSource(source, null, "complete", syntax, prefix).segments;
}

export function formatSource(source: string, syntax: Syntax): string {
  return formatDocument(structureSource(source, syntax));
}

export function canonicalProblems(source: string, syntax: Syntax): Diagnostic[] {
  try {
    checkCanonicalSource(source, syntax);
    return [];
  } catch (error) {
    if (error instanceof StructureError) return error.diagnostics;
    throw error;
  }
}
