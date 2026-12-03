import { SaxesParser } from "saxes";
import { debugChar, isAsciiHexDigitCode } from "../text.ts";

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
export const XLINK_NAMESPACE = "http://www.w3.org/1999/xlink";
export const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";
const XMLNS_NAMESPACE = "http://www.w3.org/2000/xmlns/";

export const MAX_NODES = 10_000;
const MAX_NAMESPACES = 0xffff;

export interface NamespaceBinding {
  readonly prefix: string | null;
  readonly uri: string;
}

export interface XmlAttribute {
  readonly namespace: string | null;
  readonly name: string;
  readonly value: string;
  readonly start: number;
  readonly end: number;
  readonly qnameEnd: number;
  readonly valueStart: number;
  readonly valueEnd: number;
}

export interface XmlElement {
  readonly namespace: string | null;
  readonly name: string;
  readonly prefix: string;
  readonly attributes: readonly XmlAttribute[];
  readonly parent: XmlElement | null;
  readonly scope: readonly NamespaceBinding[];
  readonly start: number;
  end: number;
}

export interface XmlDocument {
  readonly text: string;
  readonly elements: readonly XmlElement[];
  readonly root: XmlElement;
}

export class XmlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XmlError";
  }
}

export function attribute(element: XmlElement, name: string): XmlAttribute | undefined {
  return element.attributes.find((candidate) => candidate.name === name);
}

export function expandedAttribute(
  element: XmlElement,
  namespace: string,
  name: string,
): XmlAttribute | undefined {
  return element.attributes.find(
    (candidate) => candidate.namespace === namespace && candidate.name === name,
  );
}

export function lookupNamespace(element: XmlElement, prefix: string | null): string | null {
  return element.scope.find((binding) => binding.prefix === prefix)?.uri ?? null;
}

export function textPosition(text: string, offset: number): string {
  const end = Math.min(offset, text.length);
  let row = 1;
  let column = 1;
  for (let i = 0; i < end; ) {
    const code = text.codePointAt(i) ?? 0;
    if (code === 0x0a) {
      row += 1;
      column = 1;
    } else {
      column += 1;
    }
    i += code > 0xffff ? 2 : 1;
  }
  return `${row}:${column}`;
}

function isXmlSpace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

function isXmlChar(code: number): boolean {
  if (code < 0x20) return isXmlSpace(code);
  return code !== 0xffff && code !== 0xfffe;
}

function isAsciiNameStart(code: number): boolean {
  return (
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    code === 0x3a ||
    code === 0x5f
  );
}

function isAsciiName(code: number): boolean {
  return isAsciiNameStart(code) || (code >= 0x30 && code <= 0x39) || code === 0x2d || code === 0x2e;
}

function isNameStartCodePoint(code: number): boolean {
  if (code <= 128) return isAsciiNameStart(code);
  return (
    (code >= 0xc0 && code <= 0xd6) ||
    (code >= 0xd8 && code <= 0xf6) ||
    (code >= 0xf8 && code <= 0x2ff) ||
    (code >= 0x370 && code <= 0x37d) ||
    (code >= 0x37f && code <= 0x1fff) ||
    (code >= 0x200c && code <= 0x200d) ||
    (code >= 0x2070 && code <= 0x218f) ||
    (code >= 0x2c00 && code <= 0x2fef) ||
    (code >= 0x3001 && code <= 0xd7ff) ||
    (code >= 0xf900 && code <= 0xfdcf) ||
    (code >= 0xfdf0 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0xeffff)
  );
}

function isNameCodePoint(code: number): boolean {
  if (code <= 128) return isAsciiName(code);
  return (
    code === 0xb7 ||
    (code >= 0xc0 && code <= 0xd6) ||
    (code >= 0xd8 && code <= 0xf6) ||
    (code >= 0xf8 && code <= 0x2ff) ||
    (code >= 0x300 && code <= 0x36f) ||
    (code >= 0x370 && code <= 0x37d) ||
    (code >= 0x37f && code <= 0x1fff) ||
    (code >= 0x200c && code <= 0x200d) ||
    (code >= 0x203f && code <= 0x2040) ||
    (code >= 0x2070 && code <= 0x218f) ||
    (code >= 0x2c00 && code <= 0x2fef) ||
    (code >= 0x3001 && code <= 0xd7ff) ||
    (code >= 0xf900 && code <= 0xfdcf) ||
    (code >= 0xfdf0 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0xeffff)
  );
}

function utf8FirstByte(code: number): number {
  if (code < 0x80) return code;
  if (code < 0x800) return 0xc0 | (code >> 6);
  if (code < 0x10000) return 0xe0 | (code >> 12);
  return 0xf0 | (code >> 18);
}

function qualifiedName(prefix: string, local: string): string {
  return prefix.length === 0 ? local : `${prefix}:${local}`;
}

interface PendingAttribute {
  readonly prefix: string;
  readonly local: string;
  readonly value: string;
  readonly start: number;
  readonly end: number;
  readonly qnameLength: number;
  readonly equalsLength: number;
}

type Reference = { kind: "char"; value: string } | { kind: "entity"; name: string };

class Scanner {
  pos = 0;
  readonly end: number;
  readonly elements: XmlElement[] = [];
  private readonly open: XmlElement[] = [];
  private nodeCount = 1;
  private afterText = false;
  private tagPrefix = "";
  private tagLocal = "";
  private tagStart = 0;
  private ownNamespaces: NamespaceBinding[] = [];
  private pending: PendingAttribute[] = [];
  private readonly namespaceValues = new Set<string>();

  constructor(readonly text: string) {
    this.end = text.length;
  }

  run(): void {
    if (this.text.charCodeAt(0) === 0xfeff) this.pos = 1;
    this.rejectUnsupportedMarkup();
    this.parseMisc();
    this.skipSpaces();
    if (this.startsWith("<!DOCTYPE")) throw new XmlError("XML with DTD detected");
    this.skipSpaces();
    if (this.currentCode() === 0x3c) {
      if (this.parseElementTag()) this.parseContent();
    }
    this.parseMisc();
    if (!this.atEnd()) throw this.unknownToken();
    if (this.elements.length === 0) throw new XmlError("the document does not have a root node");
    if (this.open.length > 0) throw new XmlError("the root node was opened but never closed");
  }

  private rejectUnsupportedMarkup(): void {
    if (this.startsWith("<?xml ")) throw new XmlError("XML declarations are not supported");
  }

  private position(offset: number = this.pos): string {
    return textPosition(this.text, offset);
  }

  private unknownToken(): XmlError {
    return new XmlError(`unknown token at ${this.position()}`);
  }

  private endOfStream(): XmlError {
    return new XmlError("unexpected end of stream");
  }

  private atEnd(): boolean {
    return this.pos >= this.end;
  }

  private currentCode(): number {
    return this.text.charCodeAt(this.pos);
  }

  private currentByte(): number {
    if (this.atEnd()) throw this.endOfStream();
    return this.text.charCodeAt(this.pos);
  }

  private displayByte(offset: number = this.pos): string {
    return String.fromCharCode(utf8FirstByte(this.text.codePointAt(offset) ?? 0));
  }

  private startsWith(prefix: string): boolean {
    return this.text.startsWith(prefix, this.pos) && this.pos + prefix.length <= this.end;
  }

  private startsWithSpace(): boolean {
    return !this.atEnd() && isXmlSpace(this.currentCode());
  }

  private skipSpaces(): void {
    while (this.startsWithSpace()) this.pos += 1;
  }

  private consumeSpaces(): void {
    if (this.atEnd()) throw this.endOfStream();
    if (!this.startsWithSpace()) {
      throw new XmlError(`expected a whitespace not '${this.displayByte()}' at ${this.position()}`);
    }
    this.skipSpaces();
  }

  private consumeByte(expected: string): void {
    const current = this.currentByte();
    if (current !== expected.charCodeAt(0)) {
      throw new XmlError(
        `expected '${expected}' not '${this.displayByte()}' at ${this.position()}`,
      );
    }
    this.pos += 1;
  }

  private skipString(expected: string): void {
    if (!this.startsWith(expected)) {
      throw new XmlError(`expected '${expected}' at ${this.position()}`);
    }
    this.pos += expected.length;
  }

  private consumeChars(accept: (code: number) => boolean): string {
    const start = this.pos;
    while (this.pos < this.end) {
      const code = this.text.codePointAt(this.pos) as number;
      if (!isXmlChar(code)) {
        throw new XmlError(
          `a non-XML character ${debugChar(String.fromCodePoint(code))} found at ${this.position()}`,
        );
      }
      if (!accept(code)) break;
      this.pos += code > 0xffff ? 2 : 1;
    }
    return this.text.slice(start, this.pos);
  }

  private consumeQuote(): string {
    const code = this.currentByte();
    if (code === 0x27 || code === 0x22) {
      this.pos += 1;
      return String.fromCharCode(code);
    }
    throw new XmlError(`expected a quote not '${this.displayByte()}' at ${this.position()}`);
  }

  private consumeEquals(): void {
    this.skipSpaces();
    this.consumeByte("=");
    this.skipSpaces();
  }

  private consumeQualifiedName(): [string, string] {
    const start = this.pos;
    let splitter = -1;
    while (!this.atEnd()) {
      const code = this.currentCode();
      if (code < 128) {
        if (code === 0x3a) {
          if (splitter < 0) {
            splitter = this.pos;
            this.pos += 1;
          } else {
            throw new XmlError(`invalid name token at ${this.position(start)}`);
          }
        } else if (isAsciiName(code)) {
          this.pos += 1;
        } else {
          break;
        }
      } else {
        const point = this.text.codePointAt(this.pos) as number;
        if (!isNameCodePoint(point)) break;
        this.pos += point > 0xffff ? 2 : 1;
      }
    }
    let prefix: string;
    let local: string;
    if (splitter >= 0) {
      prefix = this.text.slice(start, splitter);
      local = this.text.slice(splitter + 1, this.pos);
    } else {
      prefix = "";
      local = this.text.slice(start, this.pos);
    }
    const startsName = (name: string): boolean => {
      const first = name.codePointAt(0);
      return first !== undefined && isNameStartCodePoint(first);
    };
    if ((prefix.length > 0 && !startsName(prefix)) || !startsName(local)) {
      throw new XmlError(`invalid name token at ${this.position(start)}`);
    }
    return [prefix, local];
  }

  private consumeName(limit: number): string | null {
    const start = this.pos;
    if (this.pos >= limit) return null;
    const first = this.text.codePointAt(this.pos) as number;
    if (!isNameStartCodePoint(first)) return null;
    this.pos += first > 0xffff ? 2 : 1;
    while (this.pos < limit) {
      const code = this.text.codePointAt(this.pos) as number;
      if (!isNameCodePoint(code)) break;
      this.pos += code > 0xffff ? 2 : 1;
    }
    return this.text.slice(start, this.pos);
  }

  private consumeReference(limit: number): Reference | null {
    if (this.pos >= limit || this.text.charCodeAt(this.pos) !== 0x26) return null;
    this.pos += 1;
    let reference: Reference;
    if (this.pos < limit && this.text.charCodeAt(this.pos) === 0x23) {
      this.pos += 1;
      let hexadecimal = false;
      if (this.pos < limit && this.text.charCodeAt(this.pos) === 0x78) {
        hexadecimal = true;
        this.pos += 1;
      }
      const start = this.pos;
      while (this.pos < limit) {
        const code = this.text.charCodeAt(this.pos);
        const accepted = hexadecimal ? isAsciiHexDigitCode(code) : code >= 0x30 && code <= 0x39;
        if (!accepted) break;
        this.pos += 1;
      }
      const digits = this.text.slice(start, this.pos);
      if (digits.length === 0) return null;
      const parsed = BigInt(`${hexadecimal ? "0x" : ""}${digits}`);
      if (parsed > 0xffffffffn) return null;
      const numeric = Number(parsed);
      const value =
        numeric > 0x10ffff || (numeric >= 0xd800 && numeric <= 0xdfff) ? 0xfffd : numeric;
      if (!isXmlChar(value)) return null;
      reference = { kind: "char", value: String.fromCodePoint(value) };
    } else {
      const name = this.consumeName(limit);
      if (name === null) return null;
      switch (name) {
        case "quot":
          reference = { kind: "char", value: '"' };
          break;
        case "amp":
          reference = { kind: "char", value: "&" };
          break;
        case "apos":
          reference = { kind: "char", value: "'" };
          break;
        case "lt":
          reference = { kind: "char", value: "<" };
          break;
        case "gt":
          reference = { kind: "char", value: ">" };
          break;
        default:
          reference = { kind: "entity", name };
      }
    }
    if (this.pos >= limit || this.text.charCodeAt(this.pos) !== 0x3b) return null;
    this.pos += 1;
    return reference;
  }

  private resolveReference(limit: number): string {
    const start = this.pos;
    const reference = this.consumeReference(limit);
    if (reference === null) {
      throw new XmlError(`malformed entity reference at ${this.position(start)}`);
    }
    if (reference.kind === "entity") {
      throw new XmlError(`unknown entity reference '${reference.name}' at ${this.position(start)}`);
    }
    return reference.value;
  }

  private parseMisc(): void {
    while (!this.atEnd()) {
      this.skipSpaces();
      if (this.startsWith("<!--")) {
        this.parseComment();
      } else if (this.startsWith("<?")) {
        throw new XmlError("processing instructions are not supported");
      } else {
        break;
      }
    }
  }

  private parseComment(): void {
    const start = this.pos;
    this.pos += 4;
    const text = this.consumeChars(
      (code) => !(code === 0x2d && this.text.startsWith("-->", this.pos)),
    );
    this.skipString("-->");
    if (text.includes("--") || text.endsWith("-")) {
      throw new XmlError(`comment at ${this.position(start)} contains '--'`);
    }
    this.resetText();
    this.appendNode();
  }

  private parseCdata(): void {
    this.pos += 9;
    this.consumeChars((code) => !(code === 0x5d && this.text.startsWith("]]>", this.pos)));
    this.skipString("]]>");
    this.appendText();
  }

  private parseText(): void {
    const start = this.pos;
    const text = this.consumeChars((code) => code !== 0x3c);
    if (text.includes(">") && text.includes("]]>")) {
      throw new XmlError(`']]>' at ${this.position()} is not allowed inside a character data`);
    }
    if (text.includes("&")) {
      const end = this.pos;
      this.pos = start;
      while (this.pos < end) {
        if (this.text.charCodeAt(this.pos) === 0x26) this.resolveReference(end);
        else this.pos += 1;
      }
      this.pos = end;
    }
    this.appendText();
  }

  private parseCloseElement(): void {
    const start = this.pos;
    this.pos += 2;
    const [prefix, local] = this.consumeQualifiedName();
    this.skipSpaces();
    this.consumeByte(">");
    const element = this.open[this.open.length - 1];
    this.resetText();
    if (element !== undefined) {
      element.end = this.pos;
      if (prefix !== element.prefix || local !== element.name) {
        throw new XmlError(
          `expected '${qualifiedName(element.prefix, element.name)}' tag, not '${qualifiedName(prefix, local)}' at ${this.position(start)}`,
        );
      }
      this.open.pop();
    }
  }

  private parseContent(): void {
    let depth = 1;
    while (depth > 0 && !this.atEnd()) {
      if (this.currentCode() !== 0x3c) {
        this.parseText();
        continue;
      }
      if (this.pos + 1 >= this.end) throw this.unknownToken();
      const next = this.text.charCodeAt(this.pos + 1);
      if (next === 0x21) {
        if (this.startsWith("<!--")) this.parseComment();
        else if (this.startsWith("<![CDATA[")) this.parseCdata();
        else throw this.unknownToken();
      } else if (next === 0x3f) {
        throw new XmlError("processing instructions are not supported");
      } else if (next === 0x2f) {
        this.parseCloseElement();
        depth -= 1;
      } else if (this.parseElementTag()) {
        depth += 1;
      }
    }
  }

  private parseElementTag(): boolean {
    const start = this.pos;
    this.pos += 1;
    const [prefix, local] = this.consumeQualifiedName();
    this.resetText();
    if (prefix === "xmlns") {
      throw new XmlError(
        `the 'xmlns' prefix is used at ${this.position(start + 1)}, but it must not be`,
      );
    }
    this.tagPrefix = prefix;
    this.tagLocal = local;
    this.tagStart = start;
    while (!this.atEnd()) {
      const hasSpace = this.startsWithSpace();
      this.skipSpaces();
      const attributeStart = this.pos;
      const code = this.currentByte();
      if (code === 0x2f) {
        this.pos += 1;
        this.consumeByte(">");
        this.finishElement(false);
        return false;
      }
      if (code === 0x3e) {
        this.pos += 1;
        this.finishElement(true);
        return true;
      }
      if (!hasSpace) this.consumeSpaces();
      const [attributePrefix, attributeLocal] = this.consumeQualifiedName();
      const qnameEnd = this.pos;
      this.consumeEquals();
      const equalsLength = this.pos - qnameEnd;
      const quote = this.consumeQuote();
      const valueStart = this.pos;
      let found = -1;
      for (let i = this.pos; i < this.end; i += 1) {
        const candidate = this.text.charCodeAt(i);
        if (candidate === quote.charCodeAt(0) || candidate === 0x3c) {
          found = i;
          break;
        }
      }
      if (found < 0) throw this.endOfStream();
      this.pos = found;
      this.checkValueCharacters(valueStart, found);
      this.consumeByte(quote);
      this.processAttribute({
        prefix: attributePrefix,
        local: attributeLocal,
        value: this.normalizeAttribute(valueStart, found),
        start: attributeStart,
        end: this.pos,
        qnameLength: Math.min(qnameEnd - attributeStart, 0xffff),
        equalsLength: Math.min(equalsLength, 0xff),
      });
    }
    return false;
  }

  private checkValueCharacters(start: number, end: number): void {
    for (let i = start; i < end; ) {
      const code = this.text.codePointAt(i) as number;
      if (!isXmlChar(code)) {
        throw new XmlError(
          `a non-XML character ${debugChar(String.fromCodePoint(code))} found at ${this.position(i)}`,
        );
      }
      i += code > 0xffff ? 2 : 1;
    }
  }

  private normalizeAttribute(start: number, end: number): string {
    const resume = this.pos;
    let output = "";
    let i = start;
    while (i < end) {
      const ch = this.text.charAt(i);
      if (ch === "&") {
        this.pos = i;
        output += this.resolveReference(end);
        i = this.pos;
        continue;
      }
      i += 1;
      if (ch === "\r" && i < end && this.text.charAt(i) === "\n") continue;
      output += ch === "\n" || ch === "\r" || ch === "\t" ? " " : ch;
    }
    this.pos = resume;
    return output;
  }

  private processAttribute(attributeToken: PendingAttribute): void {
    const { prefix, local, value, start } = attributeToken;
    if (prefix === "xmlns") {
      if (value === XMLNS_NAMESPACE) {
        throw new XmlError(
          `the 'xmlns' URI is used at ${this.position(start)}, but it must not be declared`,
        );
      }
      const isXmlUri = value === XML_NAMESPACE;
      if (local === "xml") {
        if (!isXmlUri) {
          throw new XmlError(
            `'xml' namespace prefix mapped to wrong URI at ${this.position(start)}`,
          );
        }
      } else if (isXmlUri) {
        throw new XmlError(
          `the 'xml' namespace URI is used for not 'xml' prefix at ${this.position(start)}`,
        );
      }
      if (this.ownNamespaces.some((binding) => binding.prefix === local)) {
        throw new XmlError(`namespace '${local}' at ${this.position(start)} is already defined`);
      }
      if (!isXmlUri) this.declareNamespace(local, value);
    } else if (local === "xmlns") {
      if (value === XML_NAMESPACE) {
        throw new XmlError(
          `the 'xml' namespace URI is used for not 'xml' prefix at ${this.position(start)}`,
        );
      }
      if (value === XMLNS_NAMESPACE) {
        throw new XmlError(
          `the 'xmlns' URI is used at ${this.position(start)}, but it must not be declared`,
        );
      }
      this.declareNamespace(null, value);
    } else {
      this.pending.push(attributeToken);
    }
  }

  private declareNamespace(prefix: string | null, uri: string): void {
    const key = `${prefix === null ? "-" : `+${prefix}`}\0${uri}`;
    if (!this.namespaceValues.has(key)) {
      if (this.namespaceValues.size >= MAX_NAMESPACES) {
        throw new XmlError("more than 2^16 unique namespaces were parsed");
      }
      this.namespaceValues.add(key);
    }
    this.ownNamespaces.push({ prefix, uri });
  }

  private resolveScope(parent: XmlElement | null): readonly NamespaceBinding[] {
    const own = this.ownNamespaces;
    this.ownNamespaces = [];
    if (parent === null) return own;
    if (own.length === 0) return parent.scope;
    const scope = own.slice();
    for (const binding of parent.scope) {
      if (!scope.some((candidate) => candidate.prefix === binding.prefix)) scope.push(binding);
    }
    return scope;
  }

  private finishElement(opening: boolean): void {
    const parent = this.open[this.open.length - 1] ?? null;
    const scope = this.resolveScope(parent);
    const pending = this.pending;
    this.pending = [];
    const attributes: XmlAttribute[] = [];
    for (const item of pending) {
      let namespace: string | null;
      if (item.prefix === "xml") {
        namespace = XML_NAMESPACE;
      } else if (item.prefix.length === 0) {
        namespace = null;
      } else {
        const binding = scope.find((candidate) => candidate.prefix === item.prefix);
        if (binding === undefined) {
          throw new XmlError(
            `an unknown namespace prefix '${item.prefix}' at ${this.position(item.start)}`,
          );
        }
        namespace = binding.uri;
      }
      if (
        attributes.some(
          (candidate) => candidate.namespace === namespace && candidate.name === item.local,
        )
      ) {
        throw new XmlError(
          `attribute '${item.local}' at ${this.position(item.start)} is already defined`,
        );
      }
      const valueStart = item.start + item.qnameLength + item.equalsLength + 1;
      attributes.push({
        namespace,
        name: item.local,
        value: item.value,
        start: item.start,
        end: item.end,
        qnameEnd: item.start + item.qnameLength,
        valueStart,
        valueEnd: item.end - 1,
      });
    }
    let namespace: string | null = null;
    const elementPrefix = this.tagPrefix.length === 0 ? null : this.tagPrefix;
    const binding = scope.find((candidate) => candidate.prefix === elementPrefix);
    if (binding !== undefined) {
      namespace = binding.uri;
    } else if (elementPrefix !== null) {
      throw new XmlError(
        `an unknown namespace prefix '${elementPrefix}' at ${this.position(this.tagStart + 1)}`,
      );
    }
    const element: XmlElement = {
      namespace,
      name: this.tagLocal,
      prefix: this.tagPrefix,
      attributes,
      parent,
      scope,
      start: this.tagStart,
      end: this.pos,
    };
    this.appendNode();
    this.elements.push(element);
    if (opening) this.open.push(element);
  }

  private appendNode(): void {
    if (this.nodeCount >= MAX_NODES) throw new XmlError("nodes limit reached");
    this.nodeCount += 1;
  }

  private appendText(): void {
    if (!this.afterText) this.appendNode();
    this.afterText = true;
  }

  private resetText(): void {
    this.afterText = false;
  }
}

function crossCheck(text: string, elements: readonly XmlElement[]): void {
  const parser = new SaxesParser({ xmlns: true });
  let index = 0;
  parser.on("error", (error) => {
    throw error;
  });
  parser.on("opentag", (tag) => {
    const expected = elements[index];
    index += 1;
    if (expected === undefined || tag.name !== qualifiedName(expected.prefix, expected.name)) {
      throw new Error("the element structure differs between the two XML parsers");
    }
  });
  try {
    parser.write(text).close();
  } catch (error) {
    throw new XmlError(error instanceof Error ? error.message : String(error));
  }
  if (index !== elements.length) {
    throw new XmlError("the element structure differs between the two XML parsers");
  }
}

export function parseXml(text: string): XmlDocument {
  const scanner = new Scanner(text);
  scanner.run();
  crossCheck(text, scanner.elements);
  const root = scanner.elements[0] as XmlElement;
  return { text, elements: scanner.elements, root };
}
