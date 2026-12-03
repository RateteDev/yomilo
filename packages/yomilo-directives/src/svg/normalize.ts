import { isAsciiWhitespaceCode } from "../text.ts";
import { animationAttributeName, attributeName, escapeAttribute } from "./attributes.ts";
import {
  lookupNamespace,
  SVG_NAMESPACE,
  XLINK_NAMESPACE,
  XML_NAMESPACE,
  type XmlDocument,
  type XmlElement,
} from "./xml.ts";

type Edit = readonly [start: number, end: number, replacement: string];

export interface Normalized {
  readonly source: string;
  readonly namespaces: Set<string>;
}

function nameEnd(body: string, start: number): number {
  for (let i = start; i < body.length; i += 1) {
    const code = body.charCodeAt(i);
    if (isAsciiWhitespaceCode(code) || code === 0x3d || code === 0x2f || code === 0x3e) return i;
  }
  throw new Error("XML name delimiter was not found");
}

function escapeText(value: string): string {
  let output = "";
  for (const ch of value) {
    if (ch === "&") output += "&amp;";
    else if (ch === "<") output += "&lt;";
    else if (ch === ">") output += "&gt;";
    else output += ch;
  }
  return output;
}

function textEdits(body: string): Edit[] {
  const edits: Edit[] = [];
  let i = 0;
  while (i < body.length) {
    if (body.startsWith("<!--", i)) {
      const close = body.indexOf("-->", i + 4);
      if (close < 0) throw new Error("XML comment terminator was not found");
      edits.push([i, close + 3, ""]);
      i = close + 3;
    } else if (body.startsWith("<![CDATA[", i)) {
      const contentEnd = body.indexOf("]]>", i);
      if (contentEnd < 0) throw new Error("XML CDATA terminator was not found");
      edits.push([i, contentEnd + 3, escapeText(body.slice(i + 9, contentEnd))]);
      i = contentEnd + 3;
    } else if (body.charAt(i) === "<") {
      let quote: string | null = null;
      i += 1;
      while (i < body.length) {
        const ch = body.charAt(i);
        i += 1;
        if (quote !== null && ch === quote) quote = null;
        else if (quote === null && (ch === "'" || ch === '"')) quote = ch;
        else if (quote === null && ch === ">") break;
      }
    } else if (body.charAt(i) === ">") {
      edits.push([i, i + 1, "&gt;"]);
      i += 1;
    } else {
      i += 1;
    }
  }
  return edits;
}

function namespaceEdits(
  body: string,
  element: XmlElement,
  replaceDefault: boolean,
  edits: Edit[],
  namespaces: Set<string>,
): void {
  let i = nameEnd(body, element.start + 1);
  while (true) {
    const start = i;
    while (i < body.length && isAsciiWhitespaceCode(body.charCodeAt(i))) i += 1;
    const here = body.charAt(i);
    if (here === "/" || here === ">") break;
    const nameStart = i;
    i = nameEnd(body, i);
    const qualified = body.slice(nameStart, i);
    while (i < body.length && isAsciiWhitespaceCode(body.charCodeAt(i))) i += 1;
    i += 1;
    while (i < body.length && isAsciiWhitespaceCode(body.charCodeAt(i))) i += 1;
    const quote = body.charAt(i);
    i += 1;
    const close = body.indexOf(quote, i);
    if (close < 0) throw new Error("XML attribute closing quote was not found");
    i = close + 1;
    let keep: boolean;
    if (qualified === "xmlns") {
      const uri = lookupNamespace(element, null);
      keep = !replaceDefault && (uri === null || uri === "" || uri === SVG_NAMESPACE);
    } else if (qualified === "xmlns:xlink") {
      keep = lookupNamespace(element, "xlink") === XLINK_NAMESPACE;
    } else if (qualified === "xmlns:xml") {
      keep = lookupNamespace(element, "xml") === XML_NAMESPACE;
    } else if (qualified.startsWith("xmlns:")) {
      keep = false;
    } else {
      continue;
    }
    if (keep) namespaces.add(qualified);
    else edits.push([start, i, ""]);
  }
}

export function normalize(body: string, document: XmlDocument): Normalized {
  const root = document.root;
  const edits = textEdits(body);
  let svgPrefix = false;
  let xlink = false;
  for (const element of document.elements) {
    const openingEnd = nameEnd(body, element.start + 1);
    if (body.slice(element.start + 1, openingEnd).includes(":")) {
      svgPrefix = true;
      edits.push([element.start + 1, openingEnd, element.name]);
      const raw = body.slice(element.start, element.end);
      if (!raw.endsWith("/>")) {
        const closing = element.start + raw.lastIndexOf("</") + 2;
        edits.push([closing, nameEnd(body, closing), element.name]);
      }
    }
    for (const candidate of element.attributes) {
      const name = attributeName(candidate);
      if (body.slice(candidate.start, candidate.qnameEnd) !== name) {
        edits.push([candidate.start, candidate.qnameEnd, name]);
      }
      xlink ||= candidate.namespace === XLINK_NAMESPACE;
      if (candidate.namespace === null && candidate.name === "attributeName") {
        const resolved = animationAttributeName(element) as string;
        xlink ||= resolved === "xlink:href";
        if (resolved !== candidate.value) {
          edits.push([candidate.valueStart, candidate.valueEnd, escapeAttribute(resolved)]);
        }
      }
    }
  }
  const defaultNamespace = lookupNamespace(root, null);
  const addSvg = svgPrefix && defaultNamespace !== SVG_NAMESPACE;
  const addXlink = xlink && lookupNamespace(root, "xlink") !== XLINK_NAMESPACE;
  const namespaces = new Set<string>();
  for (const element of document.elements) {
    namespaceEdits(body, element, element === root && addSvg, edits, namespaces);
  }
  let declarations = "";
  if (addSvg) {
    declarations += ` xmlns="${SVG_NAMESPACE}"`;
    namespaces.add("xmlns");
  }
  if (addXlink) {
    declarations += ` xmlns:xlink="${XLINK_NAMESPACE}"`;
    namespaces.add("xmlns:xlink");
  }
  if (declarations.length > 0) {
    const end = nameEnd(body, root.start + 1);
    edits.push([end, end, declarations]);
  }
  edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let source = "";
  let end = 0;
  for (const [start, stop, replacement] of edits) {
    if (start < end) throw new Error("SVG normalization edits overlap");
    source += body.slice(end, start) + replacement;
    end = stop;
  }
  source += body.slice(end);
  return { source, namespaces };
}
