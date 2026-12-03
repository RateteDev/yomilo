import { defineRule, sourceSpan } from "@yomilo/core";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const blankLines = defineRule({
  name: "blank-lines",
  body: ({ source, segments }, report) => {
    const bytes = encoder.encode(source);
    const text = (start: number, end: number): string => decoder.decode(bytes.subarray(start, end));
    const blank = (start: number, end: number): boolean => /^\s*$/.test(text(start, end));
    const fix = (start: number, end: number, replacement: string, message: string): void => {
      report(null, message, { span: sourceSpan(source, start, end), text: replacement });
    };
    let previous: number | null = null;
    for (const segment of segments) {
      const start = segment.span.start.byteOffset;
      if (previous === null) {
        if (start > 0 && blank(0, start))
          fix(0, start, "", "Remove the blank lines before the first block");
      } else if (blank(previous, start) && text(previous, start).split("\n").length > 3) {
        fix(previous, start, "\n\n", "Separate blocks with one blank line");
      }
      let end = segment.span.end.byteOffset;
      while (end > start && (bytes[end - 1] === 0x0a || bytes[end - 1] === 0x0d)) end -= 1;
      previous = end;
    }
    if (previous === null) {
      if (bytes.length > 0 && blank(0, bytes.length)) {
        fix(0, bytes.length, "", "Remove the blank source");
      }
    } else if (text(previous, bytes.length) !== "\n" && blank(previous, bytes.length)) {
      fix(previous, bytes.length, "\n", "End the source with one line break");
    }
  },
});
