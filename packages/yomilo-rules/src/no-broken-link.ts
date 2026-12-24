import { defineRule, sourceSpan, spanText } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

const BROKEN = /\\[!-/:-@[-`{-~]|(\]\()/g;

export const noBrokenLink = defineRule({
  name: "no-broken-link",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "text") continue;
        for (const match of spanText(source, node.span).matchAll(BROKEN)) {
          const bracket = match[1];
          if (bracket === undefined) continue;
          const start = node.span.start.offset + match.index;
          report(
            segment,
            "The link is broken and shown as text. Check its URL",
            undefined,
            sourceSpan(source, start, start + bracket.length),
          );
        }
      }
    }
  },
});
