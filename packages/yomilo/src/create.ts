import type {
  Diagnostic,
  RelatedLocation,
  RenderBlockNode,
  RenderSegment,
  Segment,
  SourceSpan,
  Syntax,
} from "@yomilo/wasm";
import type { Engine } from "@yomilo/wasm/web";
import type { AnyDirectivePlugin, DirectivePlugin } from "./directive.js";
import type { RulePlugin } from "./rule.js";

export interface Problem {
  readonly plugin: string | null;
  readonly code: string;
  readonly message: string;
  readonly span: SourceSpan | null;
  readonly related: readonly RelatedLocation[];
}

export interface FormatResult {
  readonly formatted: string | null;
  readonly problems: Problem[];
}

export interface CanonicalResult {
  readonly canonical: boolean;
  readonly problems: Problem[];
}

export interface CheckOptions {
  readonly idPrefix?: string;
}

export interface CheckResult {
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
  readonly engine: Engine;
  readonly syntax: Syntax;
  readonly directiveNames: readonly N[];
  check(source: string, options?: CheckOptions): CheckResult;
  format(source: string): FormatResult;
  checkCanonical(source: string): CanonicalResult;
  prepare(segments: readonly Segment[], host: H): Promise<RenderSegment[]>;
}

export interface YomiloOptions<D extends readonly AnyDirectivePlugin[]> {
  readonly engine: Engine;
  readonly directives: D;
  readonly rules: readonly RulePlugin[];
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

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
  const fromDiagnostic = (diagnostic: {
    readonly code: string;
    readonly message: string;
    readonly span: SourceSpan | null;
    readonly related: readonly RelatedLocation[];
  }): Problem => ({
    plugin: null,
    code: diagnostic.code,
    message: diagnostic.message,
    span: diagnostic.span,
    related: diagnostic.related,
  });
  const yomilo: Yomilo<D[number]["name"], HostOf<D>> = {
    engine: options.engine,
    syntax,
    directiveNames: options.directives.map((directive) => directive.name),
    check(source, checkOptions) {
      const batch = options.engine.segment(
        source,
        null,
        "complete",
        syntax,
        checkOptions?.idPrefix ?? "",
      );
      const reports = new Map<number, Diagnostic[]>();
      const problems: Problem[] = [];
      const record = (
        plugin: string,
        segment: Segment | null,
        span: SourceSpan | null,
        message: string,
      ) => {
        problems.push({ plugin, code: "plugin", message, span, related: [] });
        if (segment === null || span === null) return;
        const list = reports.get(segment.index) ?? [];
        list.push({
          class: "semantic",
          code: "plugin",
          message: `${plugin}: ${message}`,
          span,
          related: [],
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
          plugin.check(
            directive,
            segment.span,
            (span, message) => record(plugin.name, segment, span, message),
            options.engine,
          );
        }
        for (const rule of options.rules) {
          rule.segment?.(segment, (message) => record(rule.name, segment, segment.span, message));
        }
      }
      for (const rule of options.rules) {
        rule.body?.({ source, segments: batch.segments, complete: true }, (segment, message) =>
          record(rule.name, segment, segment?.span ?? null, message),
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
    },
    format(source) {
      const { problems } = yomilo.check(source);
      if (problems.length > 0) return { formatted: null, problems };
      return { formatted: options.engine.formatSource(source, syntax), problems: [] };
    },
    checkCanonical(source) {
      const { problems } = yomilo.check(source);
      if (problems.length > 0) return { canonical: false, problems };
      const result = options.engine.checkCanonical(source, syntax);
      return {
        canonical: result.canonical,
        problems: result.error === null ? [] : result.error.diagnostics.map(fromDiagnostic),
      };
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
            node.value.data = await plugin.prepare(node.value, {
              engine: options.engine,
              host: host as never,
            });
            if (node.value.content.kind === "blocks") await visit(node.value.content.value);
          }
        }
      };
      return Promise.all(
        segments.map(async (segment) => {
          const ready = options.engine.prepareSegment(segment);
          if (ready.content.kind === "block") await visit([ready.content.value]);
          return ready;
        }),
      );
    },
  };
  return yomilo;
}
