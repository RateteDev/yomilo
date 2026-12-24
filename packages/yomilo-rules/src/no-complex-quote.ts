import { defineRule } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export const noComplexQuote = defineRule({
  name: "no-complex-quote",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const block of blocksWithin([segment.node])) {
        if (block.type !== "quote") continue;
        for (const { type, span } of blocksWithin(block.blocks)) {
          if (type === "paragraph" || type === "list") continue;
          report(segment, "Quotes may contain only paragraphs and lists", undefined, span);
        }
      }
    }
  },
});
