import { type DiagnosticBag, diagnostic, Failure, related } from "./diagnostic.ts";
import type { Source } from "./source.ts";
import { codePointLength, isAsciiDigit, isAsciiLower, isControl } from "./text.ts";
import type { Diagnostic, SourceSpan } from "./types.ts";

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
