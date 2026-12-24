import { defineRule } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export const noTaskList = defineRule({
  name: "no-task-list",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const block of blocksWithin([segment.node])) {
        if (block.type !== "list") continue;
        for (const item of block.items) {
          if (item.checked === null) continue;
          report(segment, "Task lists are not allowed", undefined, item.span);
        }
      }
    }
  },
});
