import {
  type BlockNode,
  type CodeBlock,
  defineRule,
  type FixInput,
  type InlineNode,
  type SourceSpan,
  sourceSpan,
  spanText,
} from "@yomilo/core";
import { fenceIsClosed } from "./code-fence.ts";
import { blocksWithin, inlinesWithin, siblingGroups } from "./walk.ts";

const HARD_BREAK = /\\[!-/:-@[-`{-~]|( {2,}|\\)(?=\r\n|\r|\n)/g;

const OPEN_FRONTMATTER = /^---[ \t]*[\r\n](?![\s\S]*[\r\n]---[ \t]*(?:[\r\n]|$))/;
const EMPTY_LINE = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*$/;

interface Finding {
  readonly message: string;
  readonly span: SourceSpan;
  readonly fix?: FixInput;
}

function codeFinding(source: string, code: CodeBlock, labelled: boolean): Finding | null {
  const { span } = code;
  const raw = spanText(source, span);
  const { offset } = span.start;
  const [first = ""] = raw.split(/\r\n|\r|\n/, 1);
  if (raw.startsWith("~~~")) {
    const message = "Write a code fence with backticks";
    if (first.includes("`") || !fenceIsClosed(source, code)) return { message, span };
    const runs = raw.match(/`+/g) ?? [];
    const fence = "`".repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
    const text = raw.replace(/^~+/, fence).replace(/~+(?=[ \t]*$)/, fence);
    return { message, span, fix: { span, text } };
  }
  if (!raw.startsWith("```")) return { message: "Write a code block with a fence", span };
  const info = /^`+(.*?)[ \t]*$/.exec(first);
  if (labelled || info === null || !/\S\s+\S/.test(info[1] as string)) return null;
  const start = offset + first.length - first.replace(/^`+/, "").length;
  return {
    message: "Write only the language after a code fence",
    span,
    fix: {
      span: sourceSpan(source, start, offset + first.length),
      text: code.language ?? "",
      unsafe: true,
    },
  };
}

function lineStartOf(span: SourceSpan): number {
  return span.start.offset - span.start.column + 1;
}

function standsAlone(source: string, span: SourceSpan): boolean {
  const start = lineStartOf(span);
  if (start === 0 || OPEN_FRONTMATTER.test(source)) return false;
  const previous =
    source
      .slice(0, start)
      .split(/\r\n|\r|\n/)
      .at(-2) ?? "";
  return /^[\s>]*$/.test(source.slice(start, span.start.offset)) && /^[\s>]*$/.test(previous);
}

function looksLikeBreak(source: string, span: SourceSpan): boolean {
  const [line = ""] = source.slice(lineStartOf(span)).split(/[\r\n]/, 1);
  return /(?:^|\s|>)(?:[-*+]\s*){3,}\\?$/.test(line);
}

function bulletNeighbours(blocks: readonly BlockNode[]): Set<BlockNode> {
  const found = new Set<BlockNode>();
  const isBullets = (block: BlockNode | undefined) => block?.type === "list" && !block.ordered;
  for (const siblings of siblingGroups(blocks)) {
    for (const [index, block] of siblings.entries()) {
      if (isBullets(siblings[index - 1]) || isBullets(siblings[index + 1])) found.add(block);
    }
  }
  return found;
}

function* blockFindings(
  source: string,
  block: BlockNode,
  besideBullets: boolean,
): Generator<Finding> {
  const { span } = block;
  const raw = spanText(source, span).trimStart();
  if (block.type === "heading" && !raw.startsWith("#")) {
    yield { message: "Write a heading with #", span };
  }
  const closing = block.type === "heading" ? /^#.*?([ \t]+#+)[ \t]*$/.exec(raw)?.[1] : undefined;
  if (closing !== undefined) {
    const end = span.start.offset + spanText(source, span).trimEnd().length;
    const at = sourceSpan(source, end - closing.length, end);
    const message = "Write a heading without closing #";
    yield /#[ \t]*$/.test(source.slice(lineStartOf(at), at.start.offset))
      ? { message, span: at }
      : { message, span: at, fix: { span: at, text: "" } };
  }
  if (block.type === "thematic-break" && raw.trim() !== "---") {
    const message = "Write a thematic break as ---";
    yield standsAlone(source, span)
      ? { message, span, fix: { span, text: "---" } }
      : { message, span };
  }
  if (block.type !== "list") return;
  const keepsMarker = besideBullets || block.items.some(({ span }) => looksLikeBreak(source, span));
  for (const [index, item] of block.items.entries()) {
    const text = spanText(source, item.span);
    const marker = /^[ \t]*(\d+[.)]|[-*+])([ \t]*)/.exec(text);
    if (marker === null) throw new Error("A list item must start with its marker");
    const [whole, found, space] = marker as unknown as [string, string, string];
    const spaceEnd = item.span.start.offset + whole.length;
    const markerEnd = spaceEnd - space.length;
    const at = sourceSpan(source, markerEnd - found.length, markerEnd);
    if (block.ordered && found !== `${index + 1}.`) {
      yield {
        message: "Number list items 1. 2. 3. in order, and indent text that belongs to an item",
        span: at,
      };
    }
    if (!block.ordered && found !== "-") {
      const message = "Write a bullet as -";
      yield keepsMarker
        ? { message, span: at }
        : { message, span: at, fix: { span: at, text: "-" } };
    }
    if (whole.length < text.trimEnd().length && /^(?: {2,4}|\t)$/.test(space)) {
      const gap = sourceSpan(source, markerEnd, spaceEnd);
      const message = "Put one space after a list marker";
      yield /[\r\n]|\t./.test(text.trimEnd())
        ? { message, span: gap }
        : { message, span: gap, fix: { span: gap, text: " " } };
    }
  }
}

function* inlineFindings(source: string, node: InlineNode): Generator<Finding> {
  const { span } = node;
  const raw = spanText(source, span);
  if ((node.type === "emphasis" || node.type === "strong") && raw.startsWith("_")) {
    yield { message: "Write emphasis with *", span };
  }
  if (node.type === "code" && raw.startsWith("``") && !node.value.includes("`")) {
    yield { message: "Write inline code with one backtick", span };
  }
  if (node.type !== "text" || node.value.includes("\\\n")) return;
  for (const match of raw.matchAll(HARD_BREAK)) {
    const marker = match[1];
    if (marker === undefined) continue;
    const start = span.start.offset + match.index;
    const at = sourceSpan(source, start, start + marker.length);
    const message = "Break a line without a marker";
    const before = source.slice(lineStartOf(at), start);
    yield EMPTY_LINE.test(before) || /[-+*_#~=`|>\\]\s*$/.test(before)
      ? { message, span: at }
      : { message, span: at, fix: { span: at, text: "" } };
  }
}

export const unifyMarkdownStyle = defineRule({
  name: "unify-markdown-style",
  body: ({ source, segments }, report) => {
    const neighbours = bulletNeighbours(
      segments.flatMap((segment) => (segment.type === "block" ? [segment.node] : [])),
    );
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      const { node } = segment;
      const labelled = node.type === "directive" && node.content.type === "code-entries";
      const findings: Finding[] = [];
      for (const block of blocksWithin([node])) {
        findings.push(...blockFindings(source, block, neighbours.has(block)));
        const code = block.type === "code" ? codeFinding(source, block, labelled) : null;
        if (code !== null) findings.push(code);
      }
      for (const inline of inlinesWithin([node])) {
        findings.push(...inlineFindings(source, inline));
      }
      for (const { message, fix, span } of findings) report(segment, message, fix, span);
    }
  },
});
