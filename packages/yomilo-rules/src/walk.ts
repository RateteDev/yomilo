import type { BlockNode, InlineNode } from "@yomilo/core";

export function* siblingGroups(blocks: readonly BlockNode[]): Generator<readonly BlockNode[]> {
  yield blocks;
  for (const block of blocks) {
    if (block.type === "quote") yield* siblingGroups(block.blocks);
    if (block.type === "list") for (const item of block.items) yield* siblingGroups(item.blocks);
    if (block.type === "directive" && block.content.type === "markdown") {
      yield* siblingGroups(block.content.blocks);
    }
  }
}

export function* blocksWithin(blocks: readonly BlockNode[]): Generator<BlockNode> {
  for (const block of blocks) {
    yield block;
    if (block.type === "quote") yield* blocksWithin(block.blocks);
    if (block.type === "list") for (const item of block.items) yield* blocksWithin(item.blocks);
    if (block.type === "directive") {
      const { content } = block;
      if (content.type === "markdown") yield* blocksWithin(content.blocks);
      if (content.type === "code-entries") for (const { code } of content.entries) yield code;
    }
  }
}

export function* inlineGroups(blocks: readonly BlockNode[]): Generator<InlineNode[]> {
  for (const block of blocksWithin(blocks)) {
    if (block.type === "heading" || block.type === "paragraph") yield block.children;
    if (block.type === "table") {
      for (const row of [block.header, ...block.rows]) {
        for (const cell of row.cells) yield cell.children;
      }
    }
  }
}

function* within(nodes: readonly InlineNode[]): Generator<InlineNode> {
  for (const node of nodes) {
    yield node;
    if ("children" in node) yield* within(node.children);
  }
}

export function* inlinesWithin(blocks: readonly BlockNode[]): Generator<InlineNode> {
  for (const nodes of inlineGroups(blocks)) yield* within(nodes);
}
