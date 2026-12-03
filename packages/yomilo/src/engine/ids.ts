import { diagnostic, Failure } from "./diagnostic.ts";
import type { Source } from "./source.ts";
import type { BlockNode, IdCounters, ReferenceId, SourceSpan } from "./types.ts";

export function emptyCounters(): IdCounters {
  return { section: 0, parent: null, child: 0, code: 0, table: 0, directives: {} };
}

export function cloneCounters(counters: IdCounters): IdCounters {
  const directives: Record<string, number> = {};
  for (const name of Object.keys(counters.directives).sort()) {
    directives[name] = counters.directives[name] as number;
  }
  return { ...counters, directives };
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
        `IdNumberOverflow: ${kind} holds at most ${limit} entries. Split the document.`,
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
    switch (block.kind) {
      case "heading": {
        const heading = block.value;
        if (heading.level === "h1") {
          heading.id = null;
          counters.parent = null;
          counters.child = 0;
        } else if (heading.level === "h2") {
          heading.id = next(counters, "section", prefix, "section", 2, span);
          counters.parent = counters.section;
          counters.child = 0;
        } else if (counters.parent !== null) {
          heading.id = next(
            counters,
            "child",
            prefix,
            `section-${String(counters.parent).padStart(2, "0")}`,
            2,
            span,
          );
        } else {
          heading.id = next(counters, "section", prefix, "section", 2, span);
        }
        break;
      }
      case "code":
        block.value.id = next(counters, "code", prefix, "code-block", 3, span);
        break;
      case "table":
        block.value.id = next(counters, "table", prefix, "table", 3, span);
        break;
      case "list":
        for (const item of block.value.items) visit(source, item.blocks, counters, prefix);
        break;
      case "quote":
        visit(source, block.value.blocks, counters, prefix);
        break;
      case "directive": {
        const directive = block.value;
        directive.id = next(
          counters,
          { directive: directive.name },
          prefix,
          directive.name,
          3,
          span,
        );
        if (directive.content.kind === "blocks") {
          visit(source, directive.content.value, counters, prefix);
        } else if (directive.content.kind === "code-entries") {
          for (const entry of directive.content.value) {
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
