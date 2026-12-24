import { defineRule } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

export const noStrikethrough = defineRule({
  name: "no-strikethrough",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "strikethrough") continue;
        report(segment, "Strikethrough is not allowed", undefined, node.span);
      }
    }
  },
});
