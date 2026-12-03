import type { Problem } from "./create.js";
import type { SourceSpan } from "./engine/types.ts";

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
