import { defineRule } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export const noDirectiveHeading = defineRule({
  name: "no-directive-heading",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const block of blocksWithin([segment.node])) {
        if (block.type !== "directive" || block.content.type !== "markdown") continue;
        for (const { type, span } of blocksWithin(block.content.blocks)) {
          if (type !== "heading") continue;
          report(segment, "Directives may not contain headings", undefined, span);
        }
      }
    }
  },
});
