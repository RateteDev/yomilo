import { defineRule } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

export const noMarkdownImage = defineRule({
  name: "no-markdown-image",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "image") continue;
        report(segment, "Markdown images are not allowed", undefined, node.span);
      }
    }
  },
});
