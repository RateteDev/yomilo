import { defineRule } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export const flatContainers = defineRule({
  name: "flat-containers",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const block of blocksWithin([segment.node])) {
        if (block.type === "quote") {
          for (const { type, span } of blocksWithin(block.blocks)) {
            if (type === "paragraph" || type === "list") continue;
            report(segment, "Quotes may contain only paragraphs and lists", undefined, span);
          }
        }
        if (block.type === "directive" && block.content.type === "markdown") {
          for (const { type, span } of blocksWithin(block.content.blocks)) {
            if (type !== "heading") continue;
            report(segment, "Directives may not contain headings", undefined, span);
          }
        }
      }
    }
  },
});
