import type {
  AttributeKind,
  AttributeValue,
  ContentKind,
  DirectiveContent,
  DirectiveSyntax,
  Ratio,
  RenderDirective,
  RenderDirectiveContent,
  SourceSpan,
} from "./engine/types.ts";
import type { FixInput } from "./rule.js";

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
    report: (
      attribute: (keyof A & string) | null,
      message: string,
      fix?: { readonly value: string; readonly unsafe?: boolean },
    ) => void,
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
          if (fix !== undefined && target === undefined) {
            throw new Error(
              `The directive "${definition.name}" fixed an attribute it was not given`,
            );
          }
          report(
            target ?? span,
            message,
            fix === undefined || target === undefined
              ? undefined
              : {
                  span: target,
                  text: `"${fix.value.replace(/[\\"]/g, "\\$&")}"`,
                  unsafe: fix.unsafe ?? false,
                },
          );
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
