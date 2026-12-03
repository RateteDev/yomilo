import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BlockNode, Segment, SegmentContent, Syntax } from "../../../src/engine/index.ts";

export const standard: Syntax = JSON.parse(
  readFileSync(
    join(import.meta.dir, "../../../../../crates/yomilo-core/tests/fixtures/syntax.json"),
    "utf8",
  ),
);

export const conformance = readFileSync(
  join(import.meta.dir, "../../../../../crates/yomilo-core/tests/fixtures/conformance.md"),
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
