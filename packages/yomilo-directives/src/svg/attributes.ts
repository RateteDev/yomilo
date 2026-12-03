import { trim } from "../text.ts";
import { ANIMATABLE, animation, type Kind, kind as policyKind } from "./policy.ts";
import { fragment, numbers, transformArguments, valid } from "./value.ts";
import {
  attribute,
  lookupNamespace,
  XLINK_NAMESPACE,
  XML_NAMESPACE,
  type XmlAttribute,
  type XmlDocument,
  type XmlElement,
} from "./xml.ts";

export type Ids = Map<string, XmlElement>;

export type KindResult =
  | { readonly ok: true; readonly kind: Kind }
  | { readonly ok: false; readonly reason: string };

const ANIMATABLE_NAMES: ReadonlySet<string> = new Set(ANIMATABLE);

export function collectIds(document: XmlDocument): Ids {
  const ids: Ids = new Map();
  for (const element of document.elements) {
    const found = attribute(element, "id");
    if (found !== undefined && valid("Id", found.value) && !ids.has(found.value)) {
      ids.set(found.value, element);
    }
  }
  return ids;
}

export function attributeKind(element: XmlElement, candidate: XmlAttribute): Kind | null {
  if (candidate.namespace === null) return policyKind(element.name, candidate.name);
  if (candidate.namespace === XLINK_NAMESPACE && candidate.name === "href") {
    return policyKind(element.name, "href");
  }
  if (
    candidate.namespace === XML_NAMESPACE &&
    (candidate.name === "space" || candidate.name === "lang")
  ) {
    return "Text";
  }
  return null;
}

export function attributeName(candidate: XmlAttribute): string {
  if (candidate.namespace === XLINK_NAMESPACE) return `xlink:${candidate.name}`;
  if (candidate.namespace === XML_NAMESPACE) return `xml:${candidate.name}`;
  return candidate.name;
}

export function animationAttributeName(element: XmlElement): string | null {
  const found = attribute(element, "attributeName");
  if (found === undefined) return null;
  const name = trim(found.value);
  const colon = name.indexOf(":");
  if (colon >= 0 && name.slice(colon + 1) === "href") {
    if (lookupNamespace(element, name.slice(0, colon)) === XLINK_NAMESPACE) return "xlink:href";
  }
  return name;
}

function failure(reason: string): KindResult {
  return { ok: false, reason };
}

export function animationKind(element: XmlElement, ids: Ids): KindResult {
  let target: XmlElement;
  const href = attribute(element, "href");
  if (href !== undefined) {
    const fragmentId = fragment(trim(href.value));
    const found = fragmentId === null ? undefined : ids.get(fragmentId);
    if (found === undefined) return failure("animation target must exist within this SVG");
    target = found;
  } else {
    if (element.parent === null) return failure("animation requires a target element");
    target = element.parent;
  }
  if (animation(target.name) || target.name === "mpath") {
    return failure("animations cannot modify other animation elements");
  }
  if (element.name === "animateMotion") return { ok: true, kind: "Points" };
  const resolved = animationAttributeName(element);
  if (resolved === null) return failure("missing animation attributeName");
  if (!ANIMATABLE_NAMES.has(resolved)) {
    return failure(
      "attributeName is not a safe animation target; allowed examples: opacity, x, y, fill, stroke, transform",
    );
  }
  if (
    element.name === "animateTransform" &&
    !["transform", "gradientTransform", "patternTransform"].includes(resolved)
  ) {
    return failure(
      "animateTransform must target transform, gradientTransform, or patternTransform",
    );
  }
  let name = resolved;
  if (name === "xlink:href") {
    const original = trim((attribute(element, "attributeName") as XmlAttribute).value);
    const prefix = original.slice(0, original.indexOf(":"));
    if (lookupNamespace(element, prefix) !== XLINK_NAMESPACE) {
      return failure("xlink:href animation requires the standard xlink namespace binding");
    }
    name = "href";
  }
  const kind = policyKind(target.name, name);
  if (kind === null) return failure("attributeName is not allowed on the animation target element");
  return { ok: true, kind };
}

export function animationValue(element: XmlElement, value: string, ids: Ids): boolean {
  if (element.name === "animateTransform") {
    const type = attribute(element, "type");
    return type !== undefined && transformArguments(trim(type.value), value);
  }
  if (element.name === "animateMotion") {
    const parsed = numbers(value);
    return parsed !== null && parsed.length === 2;
  }
  const kind = animationKind(element, ids);
  return kind.ok && valid(kind.kind, value);
}

export function escapeAttribute(value: string): string {
  let output = "";
  for (const ch of value) {
    switch (ch) {
      case "&":
        output += "&amp;";
        break;
      case "<":
        output += "&lt;";
        break;
      case ">":
        output += "&gt;";
        break;
      case '"':
        output += "&quot;";
        break;
      case "'":
        output += "&apos;";
        break;
      default:
        output += ch;
    }
  }
  return output;
}
