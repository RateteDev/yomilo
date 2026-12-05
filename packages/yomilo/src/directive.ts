import type { AttributeValue, DirectiveContent, Ratio } from "./nodes.ts";
import type { RenderDirective, RenderDirectiveContent } from "./prepare.ts";
import type { FixInput } from "./rule.ts";
import type { SourcePoint, SourceSpan } from "./source.ts";
import type { AttributeKind, ContentKind, DirectiveSyntax } from "./syntax.ts";

interface AttributeDeclaration {
  readonly type: AttributeKind;
  readonly required?: boolean;
}

type AttributeData<D extends AttributeDeclaration> = D["type"] extends "boolean"
  ? boolean
  : D["type"] extends "ratio"
    ? Ratio
    : string;

type AttributeValues<A extends Record<string, AttributeDeclaration>> = {
  readonly [K in keyof A]: A[K]["type"] extends "boolean"
    ? boolean
    : A[K]["required"] extends true
      ? AttributeData<A[K]>
      : AttributeData<A[K]> | undefined;
};

interface NamedValue {
  readonly name: string;
  readonly value: AttributeValue;
}

export type DirectiveFix =
  | { readonly value: string; readonly unsafe?: boolean }
  | {
      readonly start: number;
      readonly end: number;
      readonly text: string;
      readonly unsafe?: boolean;
    };

const encoder = new TextEncoder();

function advance(point: SourcePoint, text: string): SourcePoint {
  let { line, column } = point;
  const characters = Array.from(text);
  for (const [index, character] of characters.entries()) {
    if (character === "\n" || (character === "\r" && characters[index + 1] !== "\n")) {
      line += 1;
      column = 1;
    } else if (character !== "\r") column += 1;
  }
  return { byteOffset: point.byteOffset + encoder.encode(text).length, line, column };
}

function contentFix(
  name: string,
  content: DirectiveContent,
  fix: {
    readonly start: number;
    readonly end: number;
    readonly text: string;
    readonly unsafe?: boolean;
  },
): FixInput {
  if (content.kind !== "text") {
    throw new Error(`The directive "${name}" fixed content that is not text`);
  }
  const { value, span } = content;
  const unsafe = fix.unsafe ?? false;
  if (encoder.encode(value).length !== span.end.byteOffset - span.start.byteOffset) {
    return { span, text: value.slice(0, fix.start) + fix.text + value.slice(fix.end), unsafe };
  }
  const start = advance(span.start, value.slice(0, fix.start));
  return {
    span: { start, end: advance(start, value.slice(fix.start, fix.end)) },
    text: fix.text,
    unsafe,
  };
}

function attributeFix(span: SourceSpan, value: string, unsafe: boolean | undefined): FixInput {
  return { span, text: `"${value.replace(/[\\"]/g, "\\$&")}"`, unsafe: unsafe ?? false };
}

export interface CheckedDirective {
  readonly attributes: readonly (NamedValue & { readonly span: SourceSpan })[];
  readonly content: DirectiveContent;
}

export interface DirectiveNode<A extends Record<string, AttributeDeclaration>> {
  readonly attributes: AttributeValues<A>;
  readonly content: DirectiveContent;
}

export interface PreparedNode<A extends Record<string, AttributeDeclaration>> {
  readonly id: string;
  readonly attributes: AttributeValues<A>;
  readonly content: RenderDirectiveContent;
}

export interface PrepareContext<H> {
  readonly host: H;
}

interface DirectiveDefinition<
  N extends string,
  A extends Record<string, AttributeDeclaration>,
  H,
  T,
> {
  readonly name: N;
  readonly content: ContentKind;
  readonly attributes: A;
  readonly check?: (
    node: DirectiveNode<A>,
    report: (attribute: (keyof A & string) | null, message: string, fix?: DirectiveFix) => void,
  ) => void;
  readonly prepare?: (node: PreparedNode<A>, context: PrepareContext<H>) => T | Promise<T>;
}

export interface DirectivePlugin<N extends string = string, H = unknown, T = unknown> {
  readonly name: N;
  readonly syntax: DirectiveSyntax;
  readonly check: (
    directive: CheckedDirective,
    span: SourceSpan,
    report: (span: SourceSpan, message: string, fix?: FixInput) => void,
  ) => void;
  readonly prepare: (directive: RenderDirective, context: PrepareContext<H>) => Promise<T | null>;
}

export type AnyDirectivePlugin = DirectivePlugin<string, never, unknown>;

function values<A extends Record<string, AttributeDeclaration>>(
  attributes: readonly NamedValue[],
): AttributeValues<A> {
  const result: Record<string, string | boolean | Ratio> = {};
  for (const attribute of attributes) result[attribute.name] = attribute.value.value;
  return result as AttributeValues<A>;
}

export function defineDirective<
  const N extends string,
  const A extends Record<string, AttributeDeclaration>,
  H = unknown,
  T = null,
>(definition: DirectiveDefinition<N, A, H, T>): DirectivePlugin<N, H, T> {
  const syntax: DirectiveSyntax = {
    name: definition.name,
    content: definition.content,
    attributes: Object.entries(definition.attributes).map(([name, declaration]) => ({
      name,
      type: declaration.type,
      required: declaration.required ?? false,
    })),
  };
  return {
    name: definition.name,
    syntax,
    check: (directive, span, report) => {
      const check = definition.check;
      if (check === undefined) return;
      const spans = new Map(directive.attributes.map((item) => [item.name, item.span]));
      check(
        { attributes: values<A>(directive.attributes), content: directive.content },
        (attribute, message, fix) => {
          const target = attribute === null ? undefined : spans.get(attribute);
          if (fix === undefined) {
            report(target ?? span, message);
          } else if ("value" in fix) {
            if (target === undefined) {
              throw new Error(
                `The directive "${definition.name}" fixed an attribute it was not given`,
              );
            }
            report(target, message, attributeFix(target, fix.value, fix.unsafe));
          } else {
            report(target ?? span, message, contentFix(definition.name, directive.content, fix));
          }
        },
      );
    },
    prepare: async (directive, context) => {
      const prepare = definition.prepare;
      if (prepare === undefined) return null;
      return prepare(
        {
          id: directive.id,
          attributes: values<A>(directive.attributes),
          content: directive.content,
        },
        context,
      );
    },
  };
}
