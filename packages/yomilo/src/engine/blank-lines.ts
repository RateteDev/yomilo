import { diagnostic } from "./diagnostic.ts";
import { indexOfByte, Source } from "./source.ts";
import type { Diagnostic, Segment } from "./types.ts";

function charIndex(text: string, byte: number): number {
  const index = indexOfByte(text, byte);
  if (index === null) throw new Error(`Byte offset ${byte} is not on a character boundary`);
  return index;
}

function contentEnd(text: string, start: number, end: number): number {
  let index = end;
  while (index > start && (text[index - 1] === "\n" || text[index - 1] === "\r")) index -= 1;
  return index;
}

function lineBreaks(value: string): number {
  return value.split("\n").length - 1;
}

export function blankLineDiagnostics(text: string, segments: readonly Segment[]): Diagnostic[] {
  const source = new Source(text);
  const result: Diagnostic[] = [];
  const report = (start: number, end: number, expected: string, message: string): void => {
    const span = source.span(start, end);
    result.push(
      diagnostic("non-canonical", "extra-blank-line", span, message, {
        span,
        text: expected,
        unsafe: false,
      }),
    );
  };
  let previous: number | null = null;
  for (const segment of segments) {
    const start = charIndex(text, segment.span.start.byteOffset);
    const gapStart = previous ?? 0;
    const gap = text.slice(gapStart, start);
    if (previous === null && gap !== "" && /^\s*$/.test(gap)) {
      report(gapStart, start, "", "Remove the blank lines before the first block");
    } else if (previous !== null && lineBreaks(gap) > 2 && /^\s*$/.test(gap)) {
      report(gapStart, start, "\n\n", "Separate blocks with one blank line");
    }
    const end = charIndex(text, segment.span.end.byteOffset);
    previous = contentEnd(text, start, end);
  }
  if (previous === null) {
    if (text !== "" && /^\s*$/.test(text)) report(0, text.length, "", "Remove the blank source");
  } else {
    const tail = text.slice(previous);
    if (tail !== "\n" && /^\s*$/.test(tail)) {
      report(previous, text.length, "\n", "End the source with one line break");
    }
  }
  return result;
}
