import { defineRule, spanText } from "@yomilo/core";
import { stripCjkSpaces } from "./strip-cjk-spaces.js";

export const cjkSpacing = defineRule({
  name: "cjk-spacing",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      const before = spanText(source, segment.span);
      const after = stripCjkSpaces(before);
      if (after === before) continue;
      report(
        segment,
        "Remove the space between CJK and Latin text, or the rendered text will not match the source",
        { span: segment.span, text: after },
      );
    }
  },
});
