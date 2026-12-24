import type { Diagnostic, Problem } from "./diagnostic.ts";
import type { AnyDirectivePlugin, DirectivePlugin } from "./directive.ts";
import { type AppliedFix, type FixLevel, fixProblems } from "./fix.ts";
import { type PrepareOptions, prepareSegments, type RenderSegment } from "./prepare.ts";
import type { FixInput, RulePlugin } from "./rule.ts";
import { type Segment, segmentSource } from "./segment.ts";
import { type SourceSpan, spanText } from "./source.ts";
import { type Syntax, validateSyntax } from "./syntax.ts";
import { wellFormed } from "./text.ts";

export interface CheckOptions {
  readonly idPrefix?: string;
  readonly fix?: FixLevel;
}

export interface CheckResult {
  readonly source: string;
  readonly segments: Segment[];
  readonly problems: Problem[];
  readonly fixes: AppliedFix[];
}

interface Inspection {
  readonly segments: Segment[];
  readonly problems: Problem[];
}

type UnionToIntersection<U> = (U extends unknown ? (value: U) => void : never) extends (
  value: infer I,
) => void
  ? I
  : never;

export type HostOf<D extends readonly AnyDirectivePlugin[]> = UnionToIntersection<
  {
    [K in keyof D]: D[K] extends DirectivePlugin<string, infer H>
      ? unknown extends H
        ? never
        : H
      : never;
  }[number]
>;

export interface Yomilo<N extends string, H = unknown> {
  readonly syntax: Syntax;
  readonly directiveNames: readonly N[];
  check(source: string, options?: CheckOptions): CheckResult;
  prepare(
    segments: readonly Segment[],
    ...args: [unknown] extends [H] ? [options?: PrepareOptions] : [options: H & PrepareOptions]
  ): Promise<RenderSegment[]>;
}

export interface YomiloOptions<D extends readonly AnyDirectivePlugin[]> {
  readonly directives: D;
  readonly rules: readonly RulePlugin[];
  readonly linkSchemes?: readonly string[];
}

const FIX_PASSES = 10;

function unique(kind: string, names: readonly string[]): void {
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) throw new Error(`The ${kind} "${name}" is given twice`);
    seen.add(name);
  }
}

function reject(source: string, segment: Segment, diagnostics: Diagnostic[]): Segment {
  const { index, span } = segment;
  return { type: "rejected", index, span, source: spanText(source, span), diagnostics };
}

export function createYomilo<const D extends readonly AnyDirectivePlugin[]>(
  options: YomiloOptions<D>,
): Yomilo<D[number]["name"], HostOf<D>> {
  unique(
    "directive",
    options.directives.map((directive) => directive.name),
  );
  unique(
    "rule",
    options.rules.map((rule) => rule.name),
  );
  const syntax: Syntax = {
    linkSchemes: options.linkSchemes ?? [],
    directives: options.directives.map((directive) => directive.syntax),
  };
  const syntaxProblem = validateSyntax(syntax);
  if (syntaxProblem !== null) throw new Error(syntaxProblem);
  const directives = new Map(options.directives.map((directive) => [directive.name, directive]));
  const fromDiagnostic = (diagnostic: Diagnostic): Problem => ({
    plugin: null,
    code: diagnostic.code,
    message: diagnostic.message,
    span: diagnostic.span,
    related: diagnostic.related,
    fix: diagnostic.fix,
  });
  const inspect = (source: string, idPrefix: string): Inspection => {
    const text = wellFormed(source);
    const segments = segmentSource(text, syntax, idPrefix);
    const reports = new Map<number, Diagnostic[]>();
    const problems: Problem[] = [];
    const record = (
      plugin: string,
      segment: Segment | null,
      span: SourceSpan | null,
      message: string,
      fix: FixInput | undefined,
    ) => {
      const found = fix === undefined ? null : { ...fix, unsafe: fix.unsafe ?? false };
      problems.push({ plugin, code: "plugin", message, span, related: [], fix: found });
      if (segment === null || span === null) return;
      const list = reports.get(segment.index) ?? [];
      list.push({
        class: "semantic",
        code: "plugin",
        message: `${plugin}: ${message}`,
        span,
        related: [],
        fix: found,
      });
      reports.set(segment.index, list);
    };
    for (const segment of segments) {
      if (segment.type === "rejected") {
        problems.push(...segment.diagnostics.map(fromDiagnostic));
        continue;
      }
      if (segment.type === "block" && segment.node.type === "directive") {
        const directive = segment.node;
        const plugin = directives.get(directive.name);
        if (plugin === undefined) {
          throw new Error(`Undeclared directive "${directive.name}" was parsed`);
        }
        plugin.check(directive, segment.span, (span, message, fix) =>
          record(plugin.name, segment, span, message, fix),
        );
      }
      for (const rule of options.rules) {
        rule.segment?.(segment, (message, fix) =>
          record(rule.name, segment, segment.span, message, fix),
        );
      }
    }
    for (const rule of options.rules) {
      rule.body?.({ source: text, segments }, (segment, message, fix, at) =>
        record(rule.name, segment, at ?? segment?.span ?? fix?.span ?? null, message, fix),
      );
    }
    return {
      segments: segments.map((segment) => {
        const diagnostics = reports.get(segment.index);
        return diagnostics === undefined ? segment : reject(source, segment, diagnostics);
      }),
      problems,
    };
  };
  const yomilo: Yomilo<D[number]["name"], HostOf<D>> = {
    syntax,
    directiveNames: options.directives.map((directive) => directive.name),
    check(source, checkOptions) {
      const idPrefix = checkOptions?.idPrefix ?? "";
      const level = checkOptions?.fix;
      if (level === undefined) return { source, ...inspect(source, idPrefix), fixes: [] };
      const fixes: AppliedFix[] = [];
      let current = source;
      for (let pass = 0; pass < FIX_PASSES; pass += 1) {
        const inspection = inspect(current, idPrefix);
        const applied = fixProblems(current, inspection.problems, level);
        if (applied.fixes.length === 0) return { source: current, ...inspection, fixes };
        fixes.push(...applied.fixes);
        current = applied.source;
      }
      throw new Error(`The fixes did not settle after ${FIX_PASSES} passes`);
    },
    prepare(segments, ...args) {
      return prepareSegments(segments, directives, args[0] as PrepareOptions | undefined);
    },
  };
  return yomilo;
}
