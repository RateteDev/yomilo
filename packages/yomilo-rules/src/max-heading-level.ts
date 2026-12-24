import { defineRule, type RulePlugin } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export function maxHeadingLevel(deepest: 1 | 2 | 3 | 4 | 5): RulePlugin {
  return defineRule({
    name: "max-heading-level",
    body: ({ segments }, report) => {
      for (const segment of segments) {
        if (segment.type !== "block") continue;
        for (const block of blocksWithin([segment.node])) {
          if (block.type !== "heading" || Number(block.level.slice(1)) <= deepest) continue;
          report(
            segment,
            `Headings deeper than h${deepest} are not allowed`,
            undefined,
            block.span,
          );
        }
      }
    },
  });
}
