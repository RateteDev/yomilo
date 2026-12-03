import type { ValidatedSvg } from "@yomilo/wasm";
import { animationKind, attributeKind, collectIds, escapeAttribute } from "./attributes.ts";
import { checkSvg } from "./check.ts";
import type { Kind } from "./policy.ts";
import {
  debugString,
  isAsciiAlphabeticCode,
  isAsciiAlphanumericCode,
  splitAsciiWhitespace,
  trim,
  wellFormed,
} from "./text.ts";
import { fragment, timingReference, urlFragment } from "./value.ts";
import { attribute, parseXml, XmlError } from "./xml.ts";

const KEYS: readonly string[] = ["source", "elementNames", "attributeNames"];

function sameNames(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((name, index) => name === right[index]);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function revalidated(svg: ValidatedSvg): ValidatedSvg {
  const candidate: unknown = svg;
  if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
    throw new Error("invalid type, expected struct SvgData");
  }
  for (const key of Object.keys(candidate)) {
    if (!KEYS.includes(key)) {
      throw new Error(
        `unknown field \`${key}\`, expected one of \`source\`, \`elementNames\`, \`attributeNames\``,
      );
    }
  }
  const fields = candidate as Record<string, unknown>;
  if (typeof fields.source !== "string")
    throw new Error("invalid type, expected `source` to be a string");
  if (!isStringArray(fields.elementNames)) {
    throw new Error("invalid type, expected `elementNames` to be a sequence of strings");
  }
  if (!isStringArray(fields.attributeNames)) {
    throw new Error("invalid type, expected `attributeNames` to be a sequence of strings");
  }
  const result = checkSvg(fields.source);
  if (result.kind === "invalid") {
    const problem = result.value[0];
    throw new Error(`${problem?.line}:${problem?.column}: ${problem?.message}`);
  }
  if (
    !sameNames(result.value.elementNames, fields.elementNames) ||
    !sameNames(result.value.attributeNames, fields.attributeNames)
  ) {
    throw new Error("SVG vocabulary does not match its validated source");
  }
  return result.value;
}

function scopedId(ids: ReadonlyMap<string, string>, id: string): string {
  const scoped = ids.get(id);
  if (scoped === undefined)
    throw new Error(`Validated SVG references undeclared ID ${debugString(id)}`);
  return scoped;
}

function rewriteValue(kind: Kind, value: string, ids: ReadonlyMap<string, string>): string | null {
  switch (kind) {
    case "Id":
      return scopedId(ids, value);
    case "Href": {
      const target = fragment(value);
      if (target === null) throw new Error("Validated SVG holds an invalid fragment");
      return `#${scopedId(ids, target)}`;
    }
    case "Url":
    case "Paint": {
      const target = urlFragment(value);
      return target === null ? null : `url(#${scopedId(ids, target)})`;
    }
    case "IdList":
      return splitAsciiWhitespace(value)
        .map((id) => scopedId(ids, id))
        .join(" ");
    case "Timing":
      return value
        .split(";")
        .map((part) => {
          const token = trim(part);
          const parsed = timingReference(token);
          return parsed === null ? token : `${scopedId(ids, parsed[0])}${parsed[1]}`;
        })
        .join(";");
    default:
      return null;
  }
}

function checkPrefix(prefix: string): void {
  let valid = prefix.length > 0 && isAsciiAlphabeticCode(prefix.charCodeAt(0));
  for (let i = 0; valid && i < prefix.length; i += 1) {
    const code = prefix.charCodeAt(i);
    valid = isAsciiAlphanumericCode(code) || code === 0x2d || code === 0x5f;
  }
  if (!valid) {
    throw new Error(
      `SVG ID prefix ${debugString(prefix)} must start with an ASCII letter and contain only ASCII letters, digits, hyphens and underscores`,
    );
  }
}

export function namespaceSvg(input: ValidatedSvg, rawPrefix: string): ValidatedSvg {
  const svg = revalidated(input);
  const prefix = wellFormed(rawPrefix);
  checkPrefix(prefix);
  let document: ReturnType<typeof parseXml>;
  try {
    document = parseXml(svg.source);
  } catch (error) {
    if (!(error instanceof XmlError)) throw error;
    throw new Error(`Validated SVG could not be reparsed: ${error.message}`);
  }
  const ids = new Map<string, string>();
  const targets = collectIds(document);
  for (const element of document.elements) {
    const found = attribute(element, "id");
    if (found !== undefined) {
      const index = ids.size + 1;
      ids.set(found.value, `${prefix}-id-${String(index).padStart(3, "0")}`);
    }
  }
  if (ids.size === 0) return { ...svg };
  const edits: [number, number, string][] = [];
  for (const element of document.elements) {
    for (const candidate of element.attributes) {
      const kind = attributeKind(element, candidate);
      if (kind === null) throw new Error("Validated SVG holds an attribute outside the allowlist");
      const value = trim(candidate.value);
      let rewritten: string | null;
      if (kind === "AnimatedValue" || kind === "AnimatedValues") {
        const target = animationKind(element, targets);
        if (!target.ok) throw new Error("Validated SVG holds an invalid animation target");
        if (kind === "AnimatedValues") {
          let changed = false;
          const tokens = value.split(";").map((token) => {
            const replaced = rewriteValue(target.kind, trim(token), ids);
            if (replaced === null) return token;
            changed = true;
            return replaced;
          });
          rewritten = changed ? tokens.join(";") : null;
        } else {
          rewritten = rewriteValue(target.kind, value, ids);
        }
      } else {
        rewritten = rewriteValue(kind, value, ids);
      }
      if (rewritten !== null) {
        edits.push([candidate.valueStart, candidate.valueEnd, escapeAttribute(rewritten)]);
      }
    }
  }
  edits.sort((a, b) => a[0] - b[0]);
  let output = "";
  let end = 0;
  for (const [start, stop, replacement] of edits) {
    output += svg.source.slice(end, start) + replacement;
    end = stop;
  }
  output += svg.source.slice(end);
  return { ...svg, source: output };
}
