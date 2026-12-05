import {
  type BlockNode,
  defineRule,
  type InlineNode,
  type SourcePoint,
  type SourceSpan,
  spanText,
} from "@yomilo/core";

const CJK = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]/u;
const SPACE = /^[ \t]$/;
const BOUNDARY = /^\s$/u;
const PLAIN_WORD = /^[A-Za-z0-9][A-Za-z0-9.+_-]*$/;

interface Character {
  readonly value: string;
  readonly start: SourcePoint | null;
  readonly end: SourcePoint | null;
}

function characters(source: string, nodes: readonly InlineNode[], result: Character[]): void {
  for (const node of nodes) {
    switch (node.type) {
      case "text": {
        const raw = Array.from(spanText(source, node.span));
        let point = node.span.start;
        for (const [index, value] of raw.entries()) {
          const lineBreak = value === "\n" || (value === "\r" && raw[index + 1] !== "\n");
          const next: SourcePoint = {
            offset: point.offset + value.length,
            line: lineBreak ? point.line + 1 : point.line,
            column: lineBreak ? 1 : value === "\r" ? point.column : point.column + value.length,
          };
          result.push({ value, start: point, end: next });
          point = next;
        }
        break;
      }
      case "code":
        result.push({ value: "a", start: null, end: null });
        break;
      case "emphasis":
      case "strong":
        characters(source, node.children, result);
        break;
      case "link":
        characters(source, node.children, result);
        break;
    }
  }
}

function word(list: readonly Character[], from: number, step: 1 | -1): string {
  const found: string[] = [];
  for (let index = from; index >= 0 && index < list.length; index += step) {
    const value = (list[index] as Character).value;
    if (BOUNDARY.test(value) || CJK.test(value)) break;
    found.push(value);
  }
  return (step === 1 ? found : found.reverse()).join("");
}

function removableSpaces(source: string, nodes: readonly InlineNode[]): SourceSpan[] {
  const list: Character[] = [];
  characters(source, nodes, list);
  const spans: SourceSpan[] = [];
  let index = 0;
  while (index < list.length) {
    if (!SPACE.test((list[index] as Character).value)) {
      index += 1;
      continue;
    }
    const first = index;
    while (index < list.length && SPACE.test((list[index] as Character).value)) index += 1;
    const left = list[first - 1];
    const right = list[index];
    const start = (list[first] as Character).start;
    const end = (list[index - 1] as Character).end;
    if (left === undefined || right === undefined || start === null || end === null) continue;
    const removable =
      (CJK.test(left.value) && PLAIN_WORD.test(word(list, index, 1))) ||
      (CJK.test(right.value) && PLAIN_WORD.test(word(list, first - 1, -1)));
    if (removable) spans.push({ start, end });
  }
  return spans;
}

function inlineGroups(blocks: readonly BlockNode[], visit: (nodes: InlineNode[]) => void): void {
  for (const block of blocks) {
    switch (block.type) {
      case "heading":
      case "paragraph":
        visit(block.content);
        break;
      case "table":
        for (const row of [block.header, ...block.rows]) {
          for (const cell of row.cells) visit(cell.content);
        }
        break;
      case "list":
        for (const item of block.items) inlineGroups(item.blocks, visit);
        break;
      case "quote":
        inlineGroups(block.blocks, visit);
        break;
      case "directive":
        if (block.content.type === "markdown") inlineGroups(block.content.blocks, visit);
        break;
      case "code":
      case "thematic-break":
        break;
    }
  }
}

export const cjkSpacing = defineRule({
  name: "cjk-spacing",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      inlineGroups([segment.node], (nodes) => {
        for (const span of removableSpaces(source, nodes)) {
          report(segment, "Remove the space between CJK and Latin text", { span, text: "" });
        }
      });
    }
  },
});
