import type { HeadingLevel } from "./nodes.ts";
import type { Segment } from "./segment.ts";
import type { SourceSpan } from "./source.ts";

export interface FixInput {
  readonly span: SourceSpan;
  readonly text: string;
  readonly unsafe?: boolean;
}

export interface Body {
  readonly source: string;
  readonly segments: readonly Segment[];
}

export interface RulePlugin {
  readonly name: string;
  readonly segment?: (segment: Segment, report: (message: string, fix?: FixInput) => void) => void;
  readonly body?: (
    body: Body,
    report: (segment: Segment | null, message: string, fix?: FixInput, at?: SourceSpan) => void,
  ) => void;
}

export function defineRule<const R extends RulePlugin>(rule: R): R {
  return rule;
}

export function headingLevel(segment: Segment): HeadingLevel | null {
  return segment.type === "block" && segment.node.type === "heading" ? segment.node.level : null;
}
