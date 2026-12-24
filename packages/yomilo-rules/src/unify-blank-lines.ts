import { defineRule, sourceSpan } from "@yomilo/core";

export const unifyBlankLines = defineRule({
  name: "unify-blank-lines",
  body: ({ source, segments }, report) => {
    const text = (start: number, end: number): string => source.slice(start, end);
    const blank = (start: number, end: number): boolean => /^\s*$/.test(text(start, end));
    const fix = (start: number, end: number, replacement: string, message: string): void => {
      report(null, message, { span: sourceSpan(source, start, end), text: replacement });
    };
    let previous: number | null = null;
    for (const segment of segments) {
      const start = segment.span.start.offset;
      if (previous === null) {
        if (start > 0 && blank(0, start))
          fix(0, start, "", "Remove the blank lines before the first block");
      } else if (blank(previous, start) && text(previous, start).split("\n").length > 3) {
        fix(previous, start, "\n\n", "Separate blocks with one blank line");
      }
      let end = segment.span.end.offset;
      while (end > start && "\r\n".includes(source.charAt(end - 1))) end -= 1;
      previous = end;
    }
    if (previous === null) {
      if (source.length > 0 && blank(0, source.length)) {
        fix(0, source.length, "", "Remove the blank source");
      }
    } else if (text(previous, source.length) !== "\n" && blank(previous, source.length)) {
      fix(previous, source.length, "\n", "End the source with one line break");
    }
  },
});
