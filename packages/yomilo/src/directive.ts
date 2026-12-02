import type {
  ContentKind,
  Directive,
  DirectiveContent,
  DirectiveSyntax,
  SourceSpan,
} from "@yomilo/wasm";

type AttributeType = "string" | "boolean" | "reference" | "url";

interface AttributeDeclaration {
  readonly type: AttributeType;
  readonly required?: boolean;
}

type AttributeValues<A extends Record<string, AttributeDeclaration>> = {
  readonly [K in keyof A]: A[K]["type"] extends "boolean"
    ? boolean
    : A[K]["required"] extends true
      ? string
      : string | undefined;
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
  };
  return {
    name: definition.name,
    syntax,
    check: (directive, span, report) => {
      const check = definition.check;
      if (check === undefined) return;
      const values: Record<string, string | boolean> = {};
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
