import type {
  MediaDelivery,
  RenderAttributeValue,
  RenderBlockNode,
  RenderDirective,
} from "@yomilo/wasm";
import type { Element, ElementContent, Text } from "hast";
import { normalizeEngineInlineSoftbreaks } from "./engine-inline-softbreaks.js";
import type { Diagnostic } from "./types.js";

export interface DirectiveHtmlContext {
  readonly children: ElementContent[];
  readonly diagnostics: Diagnostic[];
  sequence(name: string): number;
}

export type DirectiveHtml = (
  directive: RenderDirective,
  context: DirectiveHtmlContext,
) => ElementContent[];

export type DirectiveHtmlRenderers = Readonly<Record<string, DirectiveHtml>>;

type BlockValue<K extends Exclude<RenderBlockNode["kind"], "thematic-break">> = Extract<
  RenderBlockNode,
  { kind: K }
>["value"];
export type Inline = BlockValue<"paragraph">["content"][number];
export type Code = BlockValue<"code">;
type CodeRole = Extract<
  Code["highlighting"],
  { kind: "highlighted" }
>["value"]["tokens"][number]["role"];

export const element = (
  tagName: string,
  properties: Element["properties"] = {},
  children: ElementContent[] = [],
): Element => ({ type: "element", tagName, properties, children });
export const text = (value: string): Text => ({ type: "text", value });

export function resolveEngineMedia(delivery: MediaDelivery): string {
  const source =
    delivery.kind === "embedded"
      ? `data:${delivery.value.mediaType};base64,${delivery.value.bytes}`
      : delivery.value.reference;
  if (
    !source ||
    (delivery.kind === "embedded" && (!delivery.value.mediaType || !delivery.value.bytes))
  ) {
    throw new Error("Media delivery must contain a non-empty source");
  }
  return source;
}

export function inlineNodes(nodes: Inline[]): ElementContent[] {
  const result = buildInlineNodes(nodes);
  normalizeEngineInlineSoftbreaks(result);
  return result;
}

export function inlineText(value: string): Text {
  const node = text(value);
  normalizeEngineInlineSoftbreaks([node]);
  return node;
}

function buildInlineNodes(nodes: Inline[]): ElementContent[] {
  return nodes.map((node) => {
    switch (node.kind) {
      case "text":
        return text(node.value);
      case "code":
        return element("code", {}, [text(node.value)]);
      case "emphasis":
      case "strong":
        return element(
          node.kind === "emphasis" ? "em" : "strong",
          {},
          buildInlineNodes(node.value),
        );
      case "link":
        return element("a", { href: node.value.href }, buildInlineNodes(node.value.content));
      default:
        return unreachable(node);
    }
  });
}

export function unreachable(value: never): never {
  throw new Error(`Unsupported render node: ${JSON.stringify(value)}`);
}

// 役割はdata-code-roleだけに残し、色はテーマを読む所有CSSへ委ねる。
// 配色の差し替えでRendererやコード本文を変えずに済むようにする。
export function codePre(code: Code): Element {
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

  if (code.highlighting.kind === "highlighted") {
    // start/endはUTF-16の文字位置ではなく、UTF-8のバイト位置である。
    const bytes = Buffer.from(code.value, "utf8");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let offset = 0;
    for (const token of code.highlighting.value.tokens) {
      if (
        !Number.isInteger(token.start) ||
        !Number.isInteger(token.end) ||
        token.start < offset ||
        token.end < token.start ||
        token.end > bytes.length
      ) {
        throw new Error(`Invalid UTF-8 code token range in ${code.id}`);
      }
      append(decoder.decode(bytes.subarray(offset, token.start)));
      append(decoder.decode(bytes.subarray(token.start, token.end)), token.role);
      offset = token.end;
    }
    append(decoder.decode(bytes.subarray(offset)));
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
      dataLanguage: code.sourceLanguage,
      className: ["engine-code"],
      tabIndex: 0,
    },
    [element("code", {}, content)],
  );
}

// 本文だけの出力では、言語名とCodeGroupのラベルを読める文字として残し、操作子を足さない。
export function codeBlock(code: Code, label?: string): Element {
  const properties = {
    className: ["code-block-wrapper"],
    dataLanguage: code.sourceLanguage,
    id: code.id,
  };
  return element("div", properties, [
    element("div", { className: ["code-block-header"] }, [
      ...(label === undefined
        ? []
        : [element("span", { className: ["code-group-label"] }, [text(label)])]),
      element("span", { className: ["code-lang"] }, [text(code.sourceLanguage)]),
    ]),
    codePre(code),
  ]);
}

function attribute(directive: RenderDirective, name: string): RenderAttributeValue | undefined {
  return directive.attributes.find((item) => item.name === name)?.value;
}

function wrongKind(directive: RenderDirective, name: string, expected: string): never {
  throw new Error(`Attribute "${name}" of directive "${directive.name}" is not ${expected}`);
}

export function stringAttribute(directive: RenderDirective, name: string): string | null {
  const value = attribute(directive, name);
  if (value === undefined) return null;
  return value.kind === "string" ? value.value : wrongKind(directive, name, "a string");
}

export function booleanAttribute(directive: RenderDirective, name: string): boolean {
  const value = attribute(directive, name);
  return value?.kind === "boolean" ? value.value : wrongKind(directive, name, "a boolean");
}

export function ratioAttribute(directive: RenderDirective, name: string): string | null {
  const value = attribute(directive, name);
  if (value === undefined) return null;
  return value.kind === "ratio"
    ? `${value.value.width}/${value.value.height}`
    : wrongKind(directive, name, "a ratio");
}

type AttributeData = { [V in RenderAttributeValue as V["kind"]]: V["value"] };

export function requiredAttribute<K extends keyof AttributeData>(
  directive: RenderDirective,
  name: string,
  kind: K,
): AttributeData[K] {
  const value = attribute(directive, name);
  if (value === undefined || value.kind !== kind) return wrongKind(directive, name, `a ${kind}`);
  return (value as unknown as { value: AttributeData[K] }).value;
}
