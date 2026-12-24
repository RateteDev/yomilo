import { defineRule } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export const noUnevenTable = defineRule({
  name: "no-uneven-table",
  body: ({ segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const block of blocksWithin([segment.node])) {
        if (block.type !== "table") continue;
        const columns = block.header.cells.length;
        for (const { cells, span } of block.rows) {
          if (cells.length === columns) continue;
          report(
            segment,
            `The table row has ${cells.length} cells instead of ${columns}`,
            undefined,
            span,
          );
        }
      }
    }
  },
});
