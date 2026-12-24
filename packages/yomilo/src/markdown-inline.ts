import { type DiagnosticBag, diagnostic } from "./diagnostic.ts";
import type { Source } from "./source.ts";

const DIRECTIVE = /(?<=^|[ \t\r\n\f])::(?=[A-Za-z:])/g;
export function misplacedDirectives(
  source: Source,
  start: number,
  end: number,
  diagnostics: DiagnosticBag,
): void {
  for (const match of source.text.slice(start, end).matchAll(DIRECTIVE)) {
    diagnostics.push(
      diagnostic(
        "unsupported",
        "unsupported-syntax",
        source.span(start + match.index, start + match.index + 1),
        "Directive syntax must be a standalone block",
      ),
    );
  }
}
