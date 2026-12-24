import { defineRule, sourceSpan, spanText } from "@yomilo/core";
import { blocksWithin } from "./walk.ts";

export const requireCodeLanguage = defineRule({
  name: "require-code-language",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      for (const code of blocksWithin([segment.node])) {
        if (code.type !== "code" || code.language !== null) continue;
        const message = "Name the language of the code block";
        const fence = /^(?:`+|~+)/.exec(spanText(source, code.span))?.[0];
        if (fence === undefined) {
          report(segment, message, undefined, code.span);
          continue;
        }
        const at = code.span.start.offset + fence.length;
        report(segment, message, { span: sourceSpan(source, at, at), text: "text" });
      }
    }
  },
});
