import { type Diagnostic, type DiagnosticBag, diagnostic, Failure, related } from "./diagnostic.ts";
import { DIRECTIVE_CONTEXT, parse, tree } from "./markdown.ts";
import type {
  AttributeValue,
  BlockNode,
  CodeEntry,
  DirectiveAttribute,
  DirectiveContent,
  Ratio,
} from "./nodes.ts";
import { checkReferenceValue } from "./reference.ts";
import type { RawDirective } from "./scan.ts";
import type { Source, SourceSpan } from "./source.ts";
import type { AttributeKind, DirectiveSyntax, Syntax } from "./syntax.ts";
import {
  codePointLength,
  isAsciiDigit,
  isAsciiLower,
  isControl,
  normalizeLineEndings,
  trim,
} from "./text.ts";

export interface Attribute {
  value: string | null;
  nameSpan: SourceSpan;
  span: SourceSpan;
  valueSpan: SourceSpan;
  invalid: Diagnostic | null;
}

export type Attributes = Map<string, Attribute>;

function isBlankCharacter(code: number): boolean {
  return code === 32 || code === 9;
}

export function parseAttributes(
  source: Source,
  start: number,
  text: string,
  diagnostics: DiagnosticBag,
): Attributes {
  const error = (from: number, to: number, message: string): never => {
    throw new Failure(
      diagnostic(
        "invalid-syntax",
        "attribute-syntax",
        source.span(start + from, start + to),
        message,
      ),
    );
  };
  if (!text.startsWith("{") || !text.endsWith("}")) {
    return error(0, text.length, "Expected a complete attribute block");
  }
  const limit = text.length - 1;
  let index = 1;
  const values: Attributes = new Map();
  while (index < limit) {
    while (index < limit && isBlankCharacter(text.charCodeAt(index))) index += 1;
    if (index === limit) break;
    const attributeStart = index;
    if (!isAsciiLower(text.charCodeAt(index))) {
      return error(index, index + codePointLength(text, index), "Invalid attribute name");
    }
    index += 1;
    while (index < limit) {
      const code = text.charCodeAt(index);
      if (isAsciiLower(code) || isAsciiDigit(code) || code === 45) index += 1;
      else break;
    }
    const nameEnd = index;
    const name = text.slice(attributeStart, nameEnd);
    let value: string | null = null;
    let valueFrom = attributeStart;
    let valueTo = nameEnd;
    if (text.charAt(index) === "=") {
      index += 1;
      const valueStart = index;
      if (index >= limit) return error(attributeStart, index, "Missing attribute value");
      const quote = text.charAt(index);
      if (quote === "'" || quote === '"') {
        index += 1;
        let decoded = "";
        let closed = false;
        while (index < limit) {
          const character = text.charAt(index);
          if (character === quote) {
            index += 1;
            closed = true;
            break;
          }
          if (character === "\\") {
            index += 1;
            const escaped = text.charAt(index);
            if (index >= limit || !(escaped === "\\" || escaped === "'" || escaped === '"')) {
              return error(valueStart, index, "Invalid attribute escape");
            }
            decoded += escaped;
            index += 1;
          } else {
            const length = codePointLength(text, index);
            const piece = text.slice(index, index + length);
            if (isControl(piece)) {
              return error(
                valueStart,
                index + length,
                "Control characters are not allowed in attributes",
              );
            }
            decoded += piece;
            index += length;
          }
        }
        if (!closed) return error(valueStart, limit, "Unclosed attribute quote");
        value = decoded;
      } else {
        while (index < limit && !isBlankCharacter(text.charCodeAt(index))) {
          const length = codePointLength(text, index);
          const piece = text.slice(index, index + length);
          if (isControl(piece) || "{}'\"\\".includes(piece)) {
            return error(valueStart, index + length, "Invalid unquoted attribute value");
          }
          index += length;
        }
        if (index === valueStart) return error(attributeStart, index, "Missing attribute value");
        value = text.slice(valueStart, index);
      }
      valueFrom = valueStart;
      valueTo = index;
    }
    if (index < limit && !isBlankCharacter(text.charCodeAt(index))) {
      return error(
        attributeStart,
        index + codePointLength(text, index),
        "Attributes must be separated by whitespace",
      );
    }
    const attribute: Attribute = {
      value,
      nameSpan: source.span(start + attributeStart, start + nameEnd),
      span: source.span(start + attributeStart, start + index),
      valueSpan: source.span(start + valueFrom, start + valueTo),
      invalid: null,
    };
    const previous = values.get(name);
    if (previous === undefined) {
      values.set(name, attribute);
    } else {
      const duplicate = related(
        diagnostic(
          "semantic",
          "duplicate-attribute",
          attribute.nameSpan,
          `Duplicate attribute '${name}'`,
        ),
        previous.nameSpan,
        "First declaration",
      );
      diagnostics.push(duplicate);
      previous.invalid ??= duplicate;
    }
  }
  return values;
}

export function checkNames(
  attributes: Attributes,
  names: readonly string[],
  diagnostics: DiagnosticBag,
): void {
  const ordered = [...attributes.keys()].sort();
  for (const name of ordered) {
    if (!names.includes(name)) {
      diagnostics.push(
        diagnostic(
          "unsupported",
          "unknown-attribute",
          (attributes.get(name) as Attribute).nameSpan,
          `Unknown attribute '${name}'`,
        ),
      );
    }
  }
}

export function stringValue(attributes: Attributes, name: string): string | null {
  const attribute = attributes.get(name);
  if (attribute === undefined) return null;
  if (attribute.invalid !== null) throw new Failure(attribute.invalid);
  if (attribute.value === null) {
    throw new Failure(
      diagnostic(
        "semantic",
        "attribute-type",
        attribute.span,
        `Attribute '${name}' requires a string value`,
      ),
    );
  }
  return attribute.value;
}

export function requiredValue(attributes: Attributes, name: string, header: SourceSpan): string {
  const value = stringValue(attributes, name);
  if (value === null) {
    throw new Failure(
      diagnostic("semantic", "missing-attribute", header, `Missing required attribute '${name}'`),
    );
  }
  return value;
}

export function booleanValue(attributes: Attributes, name: string): boolean {
  const attribute = attributes.get(name);
  if (attribute === undefined) return false;
  if (attribute.invalid !== null) throw new Failure(attribute.invalid);
  if (attribute.value === null || attribute.value === "true") return true;
  if (attribute.value === "false") return false;
  throw new Failure(
    diagnostic(
      "semantic",
      "attribute-type",
      attribute.valueSpan,
      `Attribute '${name}' requires true or false`,
    ),
  );
}

export function valueSpan(attributes: Attributes, name: string, fallback: SourceSpan): SourceSpan {
  return attributes.get(name)?.valueSpan ?? fallback;
}

function invalidRatio(attributes: Attributes, name: string, header: SourceSpan): Failure {
  return new Failure(
    diagnostic(
      "semantic",
      "invalid-attribute-value",
      valueSpan(attributes, name, header),
      "Ratio must contain two positive integers separated by '/'",
    ),
  );
}

function ratio(attributes: Attributes, name: string, header: SourceSpan): Ratio | null {
  const value = stringValue(attributes, name);
  if (value === null) return null;
  const separator = value.indexOf("/");
  if (separator === -1) throw invalidRatio(attributes, name, header);
  const widthText = value.slice(0, separator);
  const heightText = value.slice(separator + 1);
  const digits = (text: string) =>
    [...text].every((character) => isAsciiDigit(character.charCodeAt(0)));
  if (!digits(widthText) || !digits(heightText)) throw invalidRatio(attributes, name, header);
  const parseU32 = (text: string): number => {
    if (text === "") throw invalidRatio(attributes, name, header);
    const number = Number(text);
    if (number > 4294967295) throw invalidRatio(attributes, name, header);
    return number;
  };
  const width = parseU32(widthText);
  const height = parseU32(heightText);
  if (width === 0 || height === 0) throw invalidRatio(attributes, name, header);
  let a = width;
  let b = height;
  while (b !== 0) [a, b] = [b, a % b];
  return { width: width / a, height: height / a };
}

function optionalReference(
  attributes: Attributes,
  name: string,
  header: SourceSpan,
  absolute: boolean,
): string | null {
  const value = stringValue(attributes, name);
  if (value === null) return null;
  const problem = checkReferenceValue(value, valueSpan(attributes, name, header), false, absolute);
  if (problem !== null) throw new Failure(problem);
  return value;
}

function attributeValue(
  attributes: Attributes,
  name: string,
  kind: AttributeKind,
  required: boolean,
  header: SourceSpan,
): AttributeValue | null {
  if (kind === "boolean") return { kind: "boolean", value: booleanValue(attributes, name) };
  if (required && !attributes.has(name)) requiredValue(attributes, name, header);
  switch (kind) {
    case "string": {
      const value = stringValue(attributes, name);
      return value === null ? null : { kind: "string", value };
    }
    case "ratio": {
      const value = ratio(attributes, name, header);
      return value === null ? null : { kind: "ratio", value };
    }
    case "reference": {
      const value = optionalReference(attributes, name, header, false);
      return value === null ? null : { kind: "string", value };
    }
    case "url": {
      const value = optionalReference(attributes, name, header, true);
      return value === null ? null : { kind: "string", value };
    }
  }
}

function groupEntry(
  source: Source,
  node: ReturnType<typeof tree>["nodes"][number],
  mapper: ReturnType<typeof tree>["mapper"],
  labels: Map<string, SourceSpan>,
): CodeEntry {
  const span = mapper.span(node);
  if (node.type !== "code") {
    throw new Failure(
      diagnostic(
        "semantic",
        "invalid-code-entries",
        span,
        "Code entries may contain only fenced code blocks",
      ),
    );
  }
  const trimmed = node.meta === null || node.meta === undefined ? "" : trim(node.meta);
  if (trimmed === "") {
    throw new Failure(
      diagnostic(
        "semantic",
        "missing-code-entry-label",
        span,
        "Every code entry requires a non-empty label",
      ),
    );
  }
  const label = trimmed;
  if ([...label].some(isControl)) {
    throw new Failure(
      diagnostic(
        "semantic",
        "invalid-code-entries",
        span,
        "Code entry labels cannot contain control characters",
      ),
    );
  }
  const previous = labels.get(label);
  if (previous !== undefined) {
    throw new Failure(
      related(
        diagnostic(
          "semantic",
          "duplicate-code-entry-label",
          span,
          "Code entry labels must be unique",
        ),
        previous,
        "First label",
      ),
    );
  }
  labels.set(label, span);
  const entry: CodeEntry = { label, code: mapper.code(node, true, 0) };
  return source.locate(entry, span);
}

function content(
  source: Source,
  raw: RawDirective,
  declaration: DirectiveSyntax,
  diagnostics: DiagnosticBag,
): DirectiveContent {
  const body = raw.body as { start: number; end: number };
  switch (declaration.content) {
    case "none":
      return { kind: "none" };
    case "markdown":
      return {
        kind: "blocks",
        value: parse(source, body.start, body.end, DIRECTIVE_CONTEXT, diagnostics).blocks,
      };
    case "text": {
      let start = body.start;
      let end = body.end;
      while (start < end && "\r\n".includes(source.text.charAt(start))) start += 1;
      while (end > start && "\r\n".includes(source.text.charAt(end - 1))) end -= 1;
      return {
        kind: "text",
        value: normalizeLineEndings(source.text.slice(start, end)),
        span: source.span(start, end),
      };
    }
    case "code-entries": {
      const { nodes, mapper } = tree(source, body.start, body.end, false);
      if (nodes.length === 0) {
        throw new Failure(
          diagnostic(
            "semantic",
            "invalid-code-entries",
            raw.header,
            "This directive requires at least one code block",
          ),
        );
      }
      const entries: CodeEntry[] = [];
      const labels = new Map<string, SourceSpan>();
      for (const node of nodes) {
        const entry = diagnostics.capture(() => groupEntry(source, node, mapper, labels));
        if (entry !== null) entries.push(entry.value);
      }
      return { kind: "code-entries", value: entries };
    }
  }
}

export function structureDirective(
  source: Source,
  raw: RawDirective,
  syntax: Syntax,
  diagnostics: DiagnosticBag,
): BlockNode | null {
  const declaration = syntax.directives[raw.index] as DirectiveSyntax;
  const attributes = raw.attributes;
  const header = raw.header;
  checkNames(
    attributes,
    declaration.attributes.map((attribute) => attribute.name),
    diagnostics,
  );
  const values: DirectiveAttribute[] = [];
  let complete = true;
  for (const attribute of declaration.attributes) {
    const name = attribute.name;
    const parsed = diagnostics.capture(() =>
      attributeValue(attributes, name, attribute.type, attribute.required, header),
    );
    if (parsed === null) complete = false;
    else if (parsed.value !== null) {
      values.push({ name, value: parsed.value, span: valueSpan(attributes, name, header) });
    }
  }
  const parsedContent = diagnostics.capture(() => content(source, raw, declaration, diagnostics));
  if (parsedContent === null || !complete) return null;
  const block: BlockNode = {
    kind: "directive",
    value: { name: declaration.name, id: "", attributes: values, content: parsedContent.value },
  };
  return source.locate(block, raw.span);
}
