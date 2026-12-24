import type {
  AttributeValue,
  CodeRole,
  RenderCodeBlock,
  RenderDirective,
  RenderInlineNode,
} from "@yomilo/core";
import type { MediaDelivery } from "@yomilo/directives/media";
import type { Element, ElementContent, Text } from "hast";

export interface DirectiveHtmlContext {
  readonly children: ElementContent[];
  sequence(name: string): number;
}

export type DirectiveHtml = (
  directive: RenderDirective,
  context: DirectiveHtmlContext,
) => ElementContent[];

export type DirectiveHtmlRenderers = Readonly<Record<string, DirectiveHtml>>;

type Inline = RenderInlineNode;
type Code = RenderCodeBlock;

export const element = (
  tagName: string,
  properties: Element["properties"] = {},
  children: ElementContent[] = [],
): Element => ({ type: "element", tagName, properties, children });
export const text = (value: string): Text => ({ type: "text", value });

export function mediaSource(delivery: MediaDelivery): string {
  const source =
    delivery.type === "embedded"
      ? `data:${delivery.mediaType};base64,${delivery.bytes}`
      : delivery.reference;
  if (!source || (delivery.type === "embedded" && (!delivery.mediaType || !delivery.bytes))) {
    throw new Error("Media delivery must contain a non-empty source");
  }
  return source;
}

export function inlineNodes(nodes: Inline[]): ElementContent[] {
  return nodes.flatMap((node): ElementContent[] => {
    switch (node.type) {
      case "text":
        return node.value
          .split(/[ \t]*\n[ \t]*/)
          .flatMap((line, index) => (index === 0 ? [text(line)] : [element("br"), text(line)]))
          .filter((part) => part.type !== "text" || part.value !== "");
      case "code":
        return [element("code", {}, [text(node.value)])];
      case "emphasis":
      case "strong":
        return [
          element(node.type === "emphasis" ? "em" : "strong", {}, inlineNodes(node.children)),
        ];
      case "image":
        return [
          element("img", {
            src: node.src,
            alt: node.alt,
            ...(node.title === null ? {} : { title: node.title }),
          }),
        ];
      case "strikethrough":
        return [element("del", {}, inlineNodes(node.children))];
      case "link":
        return [
          element(
            "a",
            node.title === null ? { href: node.href } : { href: node.href, title: node.title },
            inlineNodes(node.children),
          ),
        ];
      default:
        return unreachable(node);
    }
  });
}

export function unreachable(value: never): never {
  throw new Error(`Unsupported render node: ${JSON.stringify(value)}`);
}

function splitsPair(value: string, index: number): boolean {
  const before = value.charCodeAt(index - 1);
  const after = value.charCodeAt(index);
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}

function codePre(code: Code): Element {
  const lines: ElementContent[][] = [[]];
  const append = (value: string, role?: CodeRole): void => {
    const parts = value.split("\n");
    for (const [index, part] of parts.entries()) {
      if (index > 0) lines.push([]);
      if (part) {
        const line = lines[lines.length - 1];
        if (!line) throw new Error("Code line is missing");
        line.push(role ? element("span", { dataCodeRole: role }, [text(part)]) : text(part));
      }
    }
  };

  if (code.tokens !== null) {
    let offset = 0;
    for (const token of code.tokens) {
      if (
        !Number.isInteger(token.start) ||
        !Number.isInteger(token.end) ||
        token.start < offset ||
        token.end < token.start ||
        token.end > code.value.length ||
        splitsPair(code.value, token.start) ||
        splitsPair(code.value, token.end)
      ) {
        throw new Error(`Invalid code token range in ${code.id}`);
      }
      append(code.value.slice(offset, token.start));
      append(code.value.slice(token.start, token.end), token.role);
      offset = token.end;
    }
    append(code.value.slice(offset));
  } else {
    append(code.value);
  }

  const content: ElementContent[] = [];
  for (const [index, line] of lines.entries()) {
    if (index > 0) content.push(text("\n"));
    content.push(element("span", { className: ["line"] }, line));
  }
  return element(
    "pre",
    {
      dataLanguage: code.language,
      className: ["code-block-body"],
      tabIndex: 0,
    },
    [element("code", {}, content)],
  );
}

export function codeBlock(code: Code, label?: string): Element {
  const properties = {
    className: ["code-block-wrapper"],
    dataLanguage: code.language,
    id: code.id,
  };
  const header = [
    ...(label === undefined
      ? []
      : [element("span", { className: ["code-group-label"] }, [text(label)])]),
    ...(code.language === null
      ? []
      : [element("span", { className: ["code-lang"] }, [text(code.language)])]),
  ];
  return element("div", properties, [
    ...(header.length === 0 ? [] : [element("div", { className: ["code-block-header"] }, header)]),
    codePre(code),
  ]);
}

function attribute(directive: RenderDirective, name: string): AttributeValue | undefined {
  return directive.attributes.find((item) => item.name === name)?.value;
}

function wrongKind(directive: RenderDirective, name: string, expected: string): never {
  throw new Error(`Attribute "${name}" of directive "${directive.name}" is not ${expected}`);
}

export function stringAttribute(directive: RenderDirective, name: string): string | null {
  const value = attribute(directive, name);
  if (value === undefined) return null;
  return typeof value === "string" ? value : wrongKind(directive, name, "a string");
}

export function booleanAttribute(directive: RenderDirective, name: string): boolean {
  const value = attribute(directive, name);
  return typeof value === "boolean" ? value : wrongKind(directive, name, "a boolean");
}

export function ratioAttribute(directive: RenderDirective, name: string): string | null {
  const value = attribute(directive, name);
  if (value === undefined) return null;
  return typeof value === "object"
    ? `${value.width}/${value.height}`
    : wrongKind(directive, name, "a ratio");
}

export function dataOf<T>(directive: RenderDirective): T {
  if (directive.data === null || directive.data === undefined) {
    throw new Error(`Directive ${directive.id} was drawn before it was prepared`);
  }
  return directive.data as T;
}
