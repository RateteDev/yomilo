import { defineRule, sourceSpan, spanText } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

const TAG = /\\[!-/:-@[-`{-~]|(<)(?=\/?[A-Za-z][^<>]*>|[!?])/g;

export const noHtml = defineRule({
  name: "no-html",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "text") continue;
        for (const match of spanText(source, node.span).matchAll(TAG)) {
          const tag = match[1];
          if (tag === undefined) continue;
          const start = node.span.start.offset + match.index;
          report(
            segment,
            "HTML is shown as text. Escape < or put it in backticks",
            undefined,
            sourceSpan(source, start, start + tag.length),
          );
        }
      }
    }
  },
});
