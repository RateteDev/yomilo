import {
  type BlockNode,
  type CodeBlock,
  defineRule,
  type SourcePoint,
  spanText,
} from "@yomilo/core";

function codeBlocks(blocks: readonly BlockNode[], found: CodeBlock[]): void {
  for (const block of blocks) {
    switch (block.type) {
      case "code":
        found.push(block);
        break;
      case "list":
        for (const item of block.items) codeBlocks(item.blocks, found);
        break;
      case "quote":
        codeBlocks(block.blocks, found);
        break;
      case "directive": {
        const content = block.content;
        if (content.type === "markdown") codeBlocks(content.blocks, found);
        if (content.type === "code-entries")
          found.push(...content.entries.map((entry) => entry.code));
        break;
      }
      default:
        break;
    }
  }
}

export const codeLanguage = defineRule({
  name: "code-language",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      const found: CodeBlock[] = [];
      codeBlocks([segment.node], found);
      for (const code of found) {
        if (code.language !== null) continue;
        const fence = /^`+/.exec(spanText(source, code.span))?.[0];
        if (fence === undefined) throw new Error("A code block must start with its fence");
        const { start } = code.span;
        const point: SourcePoint = {
          offset: start.offset + fence.length,
          line: start.line,
          column: start.column + fence.length,
        };
        report(segment, "Name the language of the code block", {
          span: { start: point, end: point },
          text: "text",
        });
      }
    }
  },
});
