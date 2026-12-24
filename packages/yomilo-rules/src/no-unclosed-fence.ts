import { defineRule, spanText } from "@yomilo/core";
import { fenceIsClosed } from "./code-fence.ts";
import { blocksWithin } from "./walk.ts";

export const noUnclosedFence = defineRule({
  name: "no-unclosed-fence",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const block of blocksWithin([segment.node])) {
        if (block.type !== "code" || !/^[`~]/.test(spanText(source, block.span))) continue;
        if (fenceIsClosed(source, block)) continue;
        report(segment, "Close the code fence", undefined, block.span);
      }
    }
  },
});
