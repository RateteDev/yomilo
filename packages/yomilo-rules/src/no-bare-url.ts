import { defineRule, spanText } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

export const noBareUrl = defineRule({
  name: "no-bare-url",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "link" || spanText(source, node.span).startsWith("[")) continue;
        report(segment, "Write a URL as [text](url)", undefined, node.span);
      }
    }
  },
});
