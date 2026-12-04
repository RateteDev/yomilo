export {
  type AppliedFix,
  type CheckOptions,
  type CheckResult,
  createYomilo,
  type FixLevel,
  type Highlight,
  type HostOf,
  type PrepareOptions,
  type Problem,
  sourceSpan,
  spanText,
  type Yomilo,
  type YomiloOptions,
} from "./create.js";
export {
  type AnyDirectivePlugin,
  type CheckedDirective,
  type DirectiveFix,
  type DirectiveNode,
  type DirectivePlugin,
  defineDirective,
  type PrepareContext,
  type PreparedNode,
} from "./directive.js";
export type * from "./engine/types.ts";
export { checkReference } from "./engine/validate.ts";
export { formatProblems } from "./problems.js";
export {
  type Body,
  blockOf,
  defineRule,
  type FixInput,
  headingLevel,
  type RulePlugin,
} from "./rule.js";
