import type {
  AttributeKind,
  ContentKind,
  Directive,
  DirectiveContent,
  DirectiveSyntax,
  Ratio,
  SourceSpan,
} from "@yomilo/wasm";

interface AttributeDeclaration {
  readonly type: AttributeKind;
  readonly required?: boolean;
}

type AttributeValue<D extends AttributeDeclaration> = D["type"] extends "boolean"
  ? boolean
  : D["type"] extends "ratio"
    ? Ratio
    : string;

type AttributeValues<A extends Record<string, AttributeDeclaration>> = {
  readonly [K in keyof A]: A[K]["type"] extends "boolean"
    ? boolean
    : A[K]["required"] extends true
      ? AttributeValue<A[K]>
      : AttributeValue<A[K]> | undefined;
};

export interface DirectiveNode<A extends Record<string, AttributeDeclaration>> {
  readonly attributes: AttributeValues<A>;
  readonly content: DirectiveContent;
}

export interface DirectiveDefinition<
  N extends string,
  A extends Record<string, AttributeDeclaration>,
> {
  readonly name: N;
  readonly content: ContentKind;
  readonly attributes: A;
  readonly id?: string;
  readonly check?: (
    node: DirectiveNode<A>,
    report: (attribute: (keyof A & string) | null, message: string) => void,
  ) => void;
}

export interface DirectivePlugin<N extends string = string> {
  readonly name: N;
  readonly syntax: DirectiveSyntax;
  readonly check: (
    directive: Directive,
    span: SourceSpan,
    report: (span: SourceSpan, message: string) => void,
  ) => void;
}

export function defineDirective<
  const N extends string,
  const A extends Record<string, AttributeDeclaration>,
>(definition: DirectiveDefinition<N, A>): DirectivePlugin<N> {
  const syntax: DirectiveSyntax = {
    name: definition.name,
    content: definition.content,
    attributes: Object.entries(definition.attributes).map(([name, declaration]) => ({
      name,
      type: declaration.type,
      required: declaration.required ?? false,
    })),
    id: definition.id ?? null,
  };
  return {
    name: definition.name,
    syntax,
    check: (directive, span, report) => {
      const check = definition.check;
      if (check === undefined) return;
      const values: Record<string, string | boolean | Ratio> = {};
      const spans = new Map<string, SourceSpan>();
      for (const attribute of directive.attributes) {
        values[attribute.name] = attribute.value.value;
        spans.set(attribute.name, attribute.span);
      }
      check(
        { attributes: values as AttributeValues<A>, content: directive.content },
        (attribute, message) =>
          report(attribute === null ? span : (spans.get(attribute) ?? span), message),
      );
    },
  };
}
