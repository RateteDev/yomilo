import { defineRule, sourceSpan, spanText } from "@yomilo/core";
import { inlinesWithin } from "./walk.ts";

const DELIMITER = /\\[!-/:-@[-`{-~]|(\*\*|`)/g;

export const noUnpairedMarks = defineRule({
  name: "no-unpaired-marks",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const node of inlinesWithin([segment.node])) {
        if (node.type !== "text") continue;
        for (const match of spanText(source, node.span).matchAll(DELIMITER)) {
          const delimiter = match[1];
          if (delimiter === undefined) continue;
          const start = node.span.start.offset + match.index;
          report(
            segment,
            `The ${delimiter} here is shown as it is because it does not form a pair`,
            undefined,
            sourceSpan(source, start, start + delimiter.length),
          );
        }
      }
    }
  },
});
