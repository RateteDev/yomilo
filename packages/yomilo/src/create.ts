import type { AnyDirectivePlugin, DirectivePlugin } from "./directive.js";
import { applyFixes, chooseFixes } from "./engine/fix.ts";
import { prepareSegmentValue } from "./engine/prepare.ts";
import { segmentSource } from "./engine/segment.ts";
import { indexOfByte, Source } from "./engine/source.ts";
import { wellFormed } from "./engine/text.ts";
import type {
  CodeToken,
  Diagnostic,
  Fix,
  RelatedLocation,
  RenderBlockNode,
  RenderCodeBlock,
  RenderSegment,
  Segment,
  SourceSpan,
  Syntax,
} from "./engine/types.ts";
import type { FixInput, RulePlugin } from "./rule.js";

export interface Problem {
  readonly plugin: string | null;
  readonly code: string;
  readonly message: string;
  readonly span: SourceSpan | null;
  readonly related: readonly RelatedLocation[];
  readonly fix: Fix | null;
}

export interface AppliedFix {
  readonly plugin: string | null;
  readonly code: string;
  readonly message: string;
  readonly before: string;
  readonly after: string;
  readonly unsafe: boolean;
}

export type FixLevel = "safe" | "unsafe";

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

export interface PrepareOptions {
  readonly highlight?: Highlight;
}

export interface Yomilo<N extends string, H = unknown> {
  readonly syntax: Syntax;
  readonly directiveNames: readonly N[];
  check(source: string, options?: CheckOptions): CheckResult;
  prepare(
    segments: readonly Segment[],
    ...args: [unknown] extends [H] ? [options?: PrepareOptions] : [options: H & PrepareOptions]
  ): Promise<RenderSegment[]>;
}

export type Highlight = (code: {
  readonly language: string;
  readonly value: string;
}) => CodeToken[] | null;

export interface YomiloOptions<D extends readonly AnyDirectivePlugin[]> {
  readonly directives: D;
  readonly rules: readonly RulePlugin[];
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const FIX_PASSES = 10;

export function spanText(source: string, span: SourceSpan): string {
  return decoder.decode(encoder.encode(source).slice(span.start.byteOffset, span.end.byteOffset));
}

export function sourceSpan(source: string, start: number, end: number): SourceSpan {
  const index = (byte: number): number => {
    const found = indexOfByte(source, byte);
    if (found === null) throw new Error(`Byte offset ${byte} is not on a character boundary`);
    return found;
  };
  return new Source(source).span(index(start), index(end));
}

function fixOnce(
  source: string,
  problems: readonly Problem[],
  level: FixLevel,
): { source: string; fixes: AppliedFix[] } {
  const chosen = chooseFixes(
    problems.flatMap((problem) =>
      problem.fix === null || (problem.fix.unsafe && level === "safe")
        ? []
        : [{ problem, fix: problem.fix }],
    ),
    (item) => item.fix,
  );
  return {
    source: applyFixes(
      source,
      chosen.map((item) => item.fix),
    ),
    fixes: chosen.map(({ problem, fix }) => ({
      plugin: problem.plugin,
      code: problem.code,
      message: problem.message,
      before: spanText(source, fix.span),
      after: fix.text,
      unsafe: fix.unsafe,
    })),
  };
}

function unique(kind: string, names: readonly string[]): void {
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) throw new Error(`The ${kind} "${name}" is given twice`);
    seen.add(name);
  }
}

function reject(source: Uint8Array, segment: Segment, diagnostics: Diagnostic[]): Segment {
  return {
    ...segment,
    content: {
      kind: "rejected",
      value: {
        source: decoder.decode(
          source.slice(segment.span.start.byteOffset, segment.span.end.byteOffset),
        ),
        diagnostics,
      },
    },
  };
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
  const syntax: Syntax = { directives: options.directives.map((directive) => directive.syntax) };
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
      const content = segment.content;
      if (content.kind === "rejected") {
        problems.push(...content.value.diagnostics.map(fromDiagnostic));
        continue;
      }
      if (content.kind === "block" && content.value.kind === "directive") {
        const directive = content.value.value;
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
      rule.body?.({ source: text, segments }, (segment, message, fix) =>
        record(rule.name, segment, segment?.span ?? fix?.span ?? null, message, fix),
      );
    }
    const bytes = encoder.encode(source);
    return {
      segments: segments.map((segment) => {
        const diagnostics = reports.get(segment.index);
        return diagnostics === undefined ? segment : reject(bytes, segment, diagnostics);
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
        const applied = fixOnce(current, inspection.problems, level);
        if (applied.fixes.length === 0) return { source: current, ...inspection, fixes };
        fixes.push(...applied.fixes);
        current = applied.source;
      }
      throw new Error(`The fixes did not settle after ${FIX_PASSES} passes`);
    },
    async prepare(segments, ...args) {
      const prepareOptions = args[0] as (HostOf<D> & PrepareOptions) | undefined;
      const highlightCode = prepareOptions?.highlight;
      const highlight = (code: RenderCodeBlock): void => {
        if (highlightCode === undefined || code.language === null) return;
        code.tokens = highlightCode({ language: code.language, value: code.value });
      };
      const visit = async (nodes: readonly RenderBlockNode[]): Promise<void> => {
        for (const node of nodes) {
          if (node.kind === "code") {
            highlight(node.value);
          } else if (node.kind === "list") {
            for (const item of node.value.items) await visit(item.blocks);
          } else if (node.kind === "quote") {
            await visit(node.value.blocks);
          } else if (node.kind === "directive") {
            const plugin = directives.get(node.value.name);
            if (plugin === undefined) {
              throw new Error(`Undeclared directive "${node.value.name}" was parsed`);
            }
            node.value.data = await plugin.prepare(node.value, { host: prepareOptions as never });
            const content = node.value.content;
            if (content.kind === "blocks") await visit(content.value);
            if (content.kind === "code-entries") {
              for (const entry of content.value) highlight(entry.code);
            }
          }
        }
      };
      return Promise.all(
        segments.map(async (segment) => {
          const ready = prepareSegmentValue(segment);
          if (ready.content.kind === "block") await visit([ready.content.value]);
          return ready;
        }),
      );
    },
  };
  return yomilo;
}
