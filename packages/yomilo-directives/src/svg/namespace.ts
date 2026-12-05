import {
  isAsciiAlphabeticCode,
  isAsciiAlphanumericCode,
  splitAsciiWhitespace,
  trim,
} from "../text.ts";
import { animationKind, attributeKind, collectIds, escapeAttribute } from "./attributes.ts";
import type { Kind } from "./policy.ts";
import type { ValidatedSvg } from "./types.ts";
import { fragment, timingReference, urlFragment } from "./value.ts";
import { attribute, parseXml, XmlError } from "./xml.ts";

function scopedId(ids: ReadonlyMap<string, string>, id: string): string {
  const scoped = ids.get(id);
  if (scoped === undefined)
    throw new Error(`Validated SVG references undeclared ID ${JSON.stringify(id)}`);
  return scoped;
}

function rewriteValue(kind: Kind, value: string, ids: ReadonlyMap<string, string>): string | null {
  switch (kind) {
    case "id":
      return scopedId(ids, value);
    case "href": {
      const target = fragment(value);
      if (target === null) throw new Error("Validated SVG holds an invalid fragment");
      return `#${scopedId(ids, target)}`;
    }
    case "url":
    case "paint": {
      const target = urlFragment(value);
      return target === null ? null : `url(#${scopedId(ids, target)})`;
    }
    case "id-list":
      return splitAsciiWhitespace(value)
        .map((id) => scopedId(ids, id))
        .join(" ");
    case "timing":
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
      `SVG ID prefix ${JSON.stringify(prefix)} must start with an ASCII letter and contain only ASCII letters, digits, hyphens and underscores`,
    );
  }
}

export function namespaceSvg(svg: ValidatedSvg, prefix: string): ValidatedSvg {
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
      if (kind === "animated-value" || kind === "animated-values") {
        const target = animationKind(element, targets);
        if (!target.ok) throw new Error("Validated SVG holds an invalid animation target");
        if (kind === "animated-values") {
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
