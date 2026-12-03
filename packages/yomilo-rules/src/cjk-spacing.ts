import { defineRule } from "@yomilo/core";
import { stripCjkSpaces } from "./strip-cjk-spaces.js";

export { stripCjkSpaces };

export const cjkSpacing = defineRule({
  name: "cjk-spacing",
  body: ({ source, segments }, report) => {
    const before = source.split("\n");
    const after = stripCjkSpaces(source).split("\n");
    for (const [index, line] of before.entries()) {
      if (line === after[index]) continue;
      const number = index + 1;
      const segment = segments.find(
        (item) => item.span.start.line <= number && number <= item.span.end.line,
      );
      report(
        segment ?? null,
        `Line ${number}: remove the space between CJK and Latin text, or the rendered text will not match the source`,
      );
    }
  },
});
