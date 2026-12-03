import type { BlockNode, Segment } from "./engine/index.ts";

export interface Body {
  readonly source: string;
  readonly segments: readonly Segment[];
  readonly complete: boolean;
}

export interface RulePlugin {
  readonly name: string;
  readonly segment?: (segment: Segment, report: (message: string) => void) => void;
  readonly body?: (body: Body, report: (segment: Segment | null, message: string) => void) => void;
}

export function defineRule<const R extends RulePlugin>(rule: R): R {
  return rule;
}

export function blockOf(segment: Segment): BlockNode | null {
  return segment.content.kind === "block" ? segment.content.value : null;
}

export function headingLevel(segment: Segment): "h1" | "h2" | "h3" | null {
  const block = blockOf(segment);
  return block?.kind === "heading" ? block.value.level : null;
}
