import type { Segment } from "@yomilo/wasm";

export interface Body {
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
