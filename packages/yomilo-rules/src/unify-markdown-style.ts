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
import { blocksWithin, inlinesWithin } from "./walk.ts";

const HARD_BREAK = /\\[!-/:-@[-`{-~]|( {2,}|\\)(?=\r\n|\r|\n)/g;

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

function* blockFindings(source: string, block: BlockNode): Generator<Finding> {
  const { span } = block;
  const raw = spanText(source, span).trimStart();
  if (block.type === "heading" && !raw.startsWith("#")) {
    yield { message: "Write a heading with #", span };
  }
  const closing = block.type === "heading" ? /^#.*?([ \t]+#+)[ \t]*$/.exec(raw)?.[1] : undefined;
  if (closing !== undefined) {
    const end = span.start.offset + spanText(source, span).trimEnd().length;
    const at = sourceSpan(source, end - closing.length, end);
    yield { message: "Write a heading without closing #", span: at, fix: { span: at, text: "" } };
  }
  if (block.type === "thematic-break" && raw.trim() !== "---") {
    yield { message: "Write a thematic break as ---", span, fix: { span, text: "---" } };
  }
  if (block.type !== "list") return;
  for (const [index, item] of block.items.entries()) {
    const text = spanText(source, item.span);
    const marker = /^[ \t]*(\d+[.)]|[-*+])([ \t]*)/.exec(text);
    if (marker === null) throw new Error("A list item must start with its marker");
    const [whole, found, space] = marker as unknown as [string, string, string];
    const spaceEnd = item.span.start.offset + whole.length;
    const markerEnd = spaceEnd - space.length;
    const at = sourceSpan(source, markerEnd - found.length, markerEnd);
    if (block.ordered && found !== `${index + 1}.`) {
      yield { message: "Number list items 1. 2. 3. in order", span: at };
    }
    if (!block.ordered && found !== "-") {
      yield { message: "Write a bullet as -", span: at, fix: { span: at, text: "-" } };
    }
    if (whole.length < text.trimEnd().length && /^(?: {2,4}|\t)$/.test(space)) {
      const gap = sourceSpan(source, markerEnd, spaceEnd);
      const message = "Put one space after a list marker";
      yield /[\r\n]/.test(text.trimEnd())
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
  if (node.type !== "text") return;
  for (const match of raw.matchAll(HARD_BREAK)) {
    const marker = match[1];
    if (marker === undefined) continue;
    const start = span.start.offset + match.index;
    const at = sourceSpan(source, start, start + marker.length);
    const message = "Break a line without a marker";
    const before = source.slice(start - at.start.column + 1, start);
    yield EMPTY_LINE.test(before)
      ? { message, span: at }
      : { message, span: at, fix: { span: at, text: "" } };
  }
}

export const unifyMarkdownStyle = defineRule({
  name: "unify-markdown-style",
  body: ({ source, segments }, report) => {
    for (const segment of segments) {
      if (segment.type !== "block") continue;
      const { node } = segment;
      const labelled = node.type === "directive" && node.content.type === "code-entries";
      const findings: Finding[] = [];
      for (const block of blocksWithin([node])) {
        findings.push(...blockFindings(source, block));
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
