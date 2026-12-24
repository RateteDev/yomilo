import { defineRule, sourceSpan, spanText } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

const DIRECTIVE = /(?<=^|\s)(::)(?=[A-Za-z:])/g;

export const noInlineDirective = defineRule({
  name: "no-inline-directive",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "text") continue;
        for (const match of spanText(source, node.span).matchAll(DIRECTIVE)) {
          const marker = match[1];
          if (marker === undefined) continue;
          const start = node.span.start.offset + match.index;
          report(
            null,
            "A directive needs its own line. Put :: in backticks if it is plain text",
            undefined,
            sourceSpan(source, start, start + marker.length),
          );
        }
      }
    }
  },
});
