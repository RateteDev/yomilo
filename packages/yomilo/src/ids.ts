import { diagnostic, Failure } from "./diagnostic.ts";
import type { BlockNode, ReferenceId } from "./nodes.ts";
import type { Source, SourceSpan } from "./source.ts";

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

function visit(
  source: Source,
  blocks: readonly BlockNode[],
  counters: IdCounters,
  prefix: string,
): void {
  for (const block of blocks) {
    const span = source.spanOf(block);
    switch (block.type) {
      case "heading": {
        if (block.level === "h1") {
          block.id = null;
          counters.parent = null;
          counters.child = 0;
        } else if (block.level === "h2") {
          block.id = next(counters, "section", prefix, "section", 2, span);
          counters.parent = counters.section;
          counters.child = 0;
        } else if (counters.parent !== null) {
          block.id = next(
            counters,
            "child",
            prefix,
            `section-${String(counters.parent).padStart(2, "0")}`,
            2,
            span,
          );
        } else {
          block.id = next(counters, "section", prefix, "section", 2, span);
        }
        break;
      }
      case "code":
        block.id = next(counters, "code", prefix, "code-block", 3, span);
        break;
      case "table":
        block.id = next(counters, "table", prefix, "table", 3, span);
        break;
      case "list":
        for (const item of block.items) visit(source, item.blocks, counters, prefix);
        break;
      case "quote":
        visit(source, block.blocks, counters, prefix);
        break;
      case "directive": {
        block.id = next(counters, { directive: block.name }, prefix, block.name, 3, span);
        if (block.content.type === "markdown") {
          visit(source, block.content.blocks, counters, prefix);
        } else if (block.content.type === "code-entries") {
          for (const entry of block.content.entries) {
            entry.code.id = next(counters, "code", prefix, "code-block", 3, source.spanOf(entry));
          }
        }
        break;
      }
      case "paragraph":
      case "thematic-break":
        break;
    }
  }
}

export function assignIds(
  source: Source,
  block: BlockNode,
  counters: IdCounters,
  prefix: string,
): void {
  visit(source, [block], counters, prefix);
}
