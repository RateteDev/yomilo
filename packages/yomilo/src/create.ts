import type { AnyDirectivePlugin, DirectivePlugin } from "./directive.js";
import { blankLineDiagnostics } from "./engine/blank-lines.ts";
import { StructureError } from "./engine/diagnostic.ts";
import { formatDocument } from "./engine/format.ts";
import { prepareSegmentValue } from "./engine/prepare.ts";
import { segmentSource } from "./engine/segment.ts";
import { checkCanonicalSource, structureSource } from "./engine/structure.ts";
import { wellFormed } from "./engine/text.ts";
import type {
  Diagnostic,
  Fix,
  RelatedLocation,
  RenderBlockNode,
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

export interface FormatResult {
  readonly formatted: string | null;
  readonly problems: Problem[];
}

export interface CanonicalResult {
  readonly canonical: boolean;
  readonly problems: Problem[];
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

export interface Yomilo<N extends string, H = unknown> {
  readonly syntax: Syntax;
  readonly directiveNames: readonly N[];
  check(source: string, options?: CheckOptions): CheckResult;
  format(source: string): FormatResult;
  checkCanonical(source: string): CanonicalResult;
  prepare(segments: readonly Segment[], host: H): Promise<RenderSegment[]>;
}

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

function applyFixes(
  source: string,
  problems: readonly Problem[],
  level: FixLevel,
): { source: string; fixes: AppliedFix[] } {
  const candidates = problems
    .flatMap((problem) =>
      problem.fix === null || (problem.fix.unsafe && level === "safe")
        ? []
        : [{ problem, fix: problem.fix }],
    )
    .sort((a, b) => a.fix.span.start.byteOffset - b.fix.span.start.byteOffset);
  const chosen: typeof candidates = [];
  for (const candidate of candidates) {
    const previous = chosen[chosen.length - 1];
    const start = candidate.fix.span.start.byteOffset;
    if (
      previous === undefined ||
      (start >= previous.fix.span.end.byteOffset && start !== previous.fix.span.start.byteOffset)
    ) {
      chosen.push(candidate);
    }
  }
  const bytes = encoder.encode(source);
  const parts: Uint8Array[] = [];
  let cursor = 0;
  for (const { fix } of chosen) {
    parts.push(bytes.slice(cursor, fix.span.start.byteOffset), encoder.encode(fix.text));
    cursor = fix.span.end.byteOffset;
  }
  parts.push(bytes.slice(cursor));
  return {
    source: parts.map((part) => decoder.decode(part)).join(""),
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
    const batch = segmentSource(text, null, "complete", syntax, idPrefix);
    const reports = new Map<number, Diagnostic[]>();
    const problems: Problem[] = blankLineDiagnostics(text, batch.segments).map(fromDiagnostic);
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
    for (const segment of batch.segments) {
      const content = segment.content;
      if (content.kind === "rejected") {
        problems.push(...content.value.diagnostics.map(fromDiagnostic));
        continue;
      }
      if (content.kind === "block" && content.value.kind === "directive") {
        const directive = content.value.value;
        const plugin = directives.get(directive.name);
        if (plugin === undefined) {
          throw new Error(`The engine returned the undeclared directive "${directive.name}"`);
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
      rule.body?.(
        { source: text, segments: batch.segments, complete: true },
        (segment, message, fix) => record(rule.name, segment, segment?.span ?? null, message, fix),
      );
    }
    const bytes = encoder.encode(source);
    return {
      segments: batch.segments.map((segment) => {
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
        const applied = applyFixes(current, inspection.problems, level);
        if (applied.fixes.length === 0) return { source: current, ...inspection, fixes };
        fixes.push(...applied.fixes);
        current = applied.source;
      }
      throw new Error(`The fixes did not settle after ${FIX_PASSES} passes`);
    },
    format(source) {
      const { problems } = yomilo.check(source);
      if (problems.length > 0) return { formatted: null, problems };
      return {
        formatted: formatDocument(structureSource(wellFormed(source), syntax)),
        problems: [],
      };
    },
    checkCanonical(source) {
      const { problems } = yomilo.check(source);
      if (problems.length > 0) return { canonical: false, problems };
      try {
        checkCanonicalSource(wellFormed(source), syntax);
        return { canonical: true, problems: [] };
      } catch (error) {
        if (!(error instanceof StructureError)) throw error;
        return { canonical: false, problems: error.diagnostics.map(fromDiagnostic) };
      }
    },
    async prepare(segments, host) {
      const visit = async (nodes: readonly RenderBlockNode[]): Promise<void> => {
        for (const node of nodes) {
          if (node.kind === "list") {
            for (const item of node.value.items) await visit(item.blocks);
          } else if (node.kind === "quote") {
            await visit(node.value.blocks);
          } else if (node.kind === "directive") {
            const plugin = directives.get(node.value.name);
            if (plugin === undefined) {
              throw new Error(`The engine returned the undeclared directive "${node.value.name}"`);
            }
            node.value.data = await plugin.prepare(node.value, { host: host as never });
            if (node.value.content.kind === "blocks") await visit(node.value.content.value);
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
