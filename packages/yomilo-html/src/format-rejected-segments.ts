import type { Diagnostic, RenderSegment, Segment } from "@yomilo/core";

type Position = { line: number; column: number };

function at(position: Position): string {
  return `${position.line}:${position.column}`;
}

function indent(message: string): string {
  return message.replace(/\r?\n/g, "\n    ");
}

function diagnosticLines(diagnostics: Diagnostic[]): string[] {
  return diagnostics.flatMap((diagnostic) => [
    `  ${at(diagnostic.span.start)}  ${diagnostic.class} ${diagnostic.code}: ${indent(diagnostic.message)}`,
    ...diagnostic.related.map(
      (related) => `    ${at(related.span.start)}  related: ${indent(related.message)}`,
    ),
  ]);
}

export function formatRejectedSegments(
  filePath: string,
  segments: Array<Segment | RenderSegment>,
): string | null {
  const diagnostics = segments.flatMap((segment) =>
    segment.content.kind === "rejected" ? segment.content.value.diagnostics : [],
  );
  if (diagnostics.length === 0) return null;
  const rejected = segments.filter((segment) => segment.content.kind === "rejected").length;
  return [
    filePath,
    `  structure: ${rejected} segment(s) violate the strict Markdown rules`,
    ...diagnosticLines(diagnostics),
  ].join("\n");
}
