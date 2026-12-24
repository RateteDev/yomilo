import { diagnostic, Failure } from "./diagnostic.ts";
import type { BlockNode, Heading, ReferenceId } from "./nodes.ts";
import type { SourceSpan } from "./source.ts";

export interface IdCounters {
  section: number;
  parent: number | null;
  child: number;
  code: number;
  table: number;
  directives: Record<string, number>;
}

export function emptyCounters(): IdCounters {
  return { section: 0, parent: null, child: 0, code: 0, table: 0, directives: {} };
}

type Counter = "section" | "child" | "code" | "table";

function next(
  counters: IdCounters,
  counter: Counter | { directive: string },
  prefix: string,
  kind: string,
  width: number,
  span: SourceSpan,
): ReferenceId {
  const limit = 10 ** width - 1;
  const current =
    typeof counter === "string"
      ? counters[counter]
      : Object.hasOwn(counters.directives, counter.directive)
        ? (counters.directives[counter.directive] as number)
        : 0;
  if (current >= limit) {
    throw new Failure(
      diagnostic(
        "semantic",
        "resource-limit",
        span,
        `${kind} holds at most ${limit} entries. Split the document.`,
      ),
    );
  }
  const value = current + 1;
  if (typeof counter === "string") counters[counter] = value;
  else counters.directives[counter.directive] = value;
  return `${prefix}${kind}-${String(value).padStart(width, "0")}`;
}

function headingId(heading: Heading, counters: IdCounters, prefix: string): ReferenceId | null {
  const { level, span } = heading;
  if (level === "h1") {
    counters.parent = null;
    counters.child = 0;
    return null;
  }
  if (level === "h2") {
    const id = next(counters, "section", prefix, "section", 2, span);
    counters.parent = counters.section;
    counters.child = 0;
    return id;
  }
  if (level !== "h3") return null;
  if (counters.parent === null) return next(counters, "section", prefix, "section", 2, span);
  const parent = `section-${String(counters.parent).padStart(2, "0")}`;
  return next(counters, "child", prefix, parent, 2, span);
}

function visit(blocks: readonly BlockNode[], counters: IdCounters, prefix: string): void {
  for (const block of blocks) {
    switch (block.type) {
      case "code":
        block.id = next(counters, "code", prefix, "code-block", 3, block.span);
        break;
      case "table":
        block.id = next(counters, "table", prefix, "table", 3, block.span);
        break;
      case "list":
        for (const item of block.items) visit(item.blocks, counters, prefix);
        break;
      case "quote":
        visit(block.blocks, counters, prefix);
        break;
      case "directive": {
        block.id = next(counters, { directive: block.name }, prefix, block.name, 3, block.span);
        if (block.content.type === "markdown") {
          visit(block.content.blocks, counters, prefix);
        } else if (block.content.type === "code-entries") {
          for (const { code } of block.content.entries) {
            code.id = next(counters, "code", prefix, "code-block", 3, code.span);
          }
        }
        break;
      }
      case "heading":
      case "paragraph":
      case "thematic-break":
        break;
    }
  }
}

export function assignIds(block: BlockNode, counters: IdCounters, prefix: string): void {
  if (block.type === "heading") block.id = headingId(block, counters, prefix);
  else visit([block], counters, prefix);
}
