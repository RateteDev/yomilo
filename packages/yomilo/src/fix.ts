import type { Problem } from "./diagnostic.ts";
import { type SourceSpan, spanText } from "./source.ts";

export interface Fix {
  span: SourceSpan;
  text: string;
  unsafe: boolean;
}

export type FixLevel = "safe" | "unsafe";

export interface AppliedFix {
  readonly plugin: string | null;
  readonly code: string;
  readonly message: string;
  readonly before: string;
  readonly after: string;
  readonly unsafe: boolean;
}

export function chooseFixes<T>(items: readonly T[], fixOf: (item: T) => Fix): T[] {
  const sorted = [...items].sort((a, b) => fixOf(a).span.start.offset - fixOf(b).span.start.offset);
  const chosen: T[] = [];
  for (const item of sorted) {
    const previous = chosen[chosen.length - 1];
    const start = fixOf(item).span.start.offset;
    if (
      previous === undefined ||
      (start >= fixOf(previous).span.end.offset && start !== fixOf(previous).span.start.offset)
    ) {
      chosen.push(item);
    }
  }
  return chosen;
}

export function applyFixes(source: string, fixes: readonly Fix[]): string {
  let result = "";
  let cursor = 0;
  for (const fix of fixes) {
    result += source.slice(cursor, fix.span.start.offset) + fix.text;
    cursor = fix.span.end.offset;
  }
  return result + source.slice(cursor);
}

export function fixProblems(
  source: string,
  problems: readonly Problem[],
  level: FixLevel,
): { source: string; fixes: AppliedFix[] } {
  const chosen = chooseFixes(
    problems.flatMap((problem) =>
      problem.fix === null || (problem.fix.unsafe && level === "safe")
        ? []
        : [{ problem, fix: problem.fix }],
    ),
    (item) => item.fix,
  );
  return {
    source: applyFixes(
      source,
      chosen.map((item) => item.fix),
    ),
    fixes: chosen.map(({ problem, fix }) => ({
      plugin: problem.plugin,
      code: problem.code,
      message: problem.message,
      before: spanText(source, fix.span),
      after: fix.text,
      unsafe: fix.unsafe,
    })),
  };
}
