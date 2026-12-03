import { wellFormed } from "../text.ts";

export interface JsonNumber {
  readonly unsigned: bigint | null;
}

export type JsonObject = ReadonlyMap<string, JsonValue>;

export type JsonValue = null | boolean | string | JsonNumber | readonly JsonValue[] | JsonObject;

export class JsonSyntaxError extends Error {}

const MAX_U64 = 18446744073709551615n;
const MAX_I32 = 2147483647;
const RECURSION_LIMIT = 128;

const NEWLINE = 0x0a;
const QUOTE = 0x22;
const BACKSLASH = 0x5c;

type Reason =
  | "EOF while parsing a list"
  | "EOF while parsing an object"
  | "EOF while parsing a string"
  | "EOF while parsing a value"
  | "expected `:`"
  | "expected `,` or `]`"
  | "expected `,` or `}`"
  | "expected ident"
  | "expected value"
  | "invalid escape"
  | "invalid number"
  | "number out of range"
  | "control character (\\u0000-\\u001F) found while parsing a string"
  | "key must be a string"
  | "lone leading surrogate in hex escape"
  | "trailing comma"
  | "trailing characters"
  | "unexpected end of hex escape"
  | "recursion limit exceeded";

function isDigit(byte: number | null): boolean {
  return byte !== null && byte >= 0x30 && byte <= 0x39;
}

function hexValue(byte: number): number {
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30;
  if (byte >= 0x41 && byte <= 0x46) return byte - 0x41 + 10;
  if (byte >= 0x61 && byte <= 0x66) return byte - 0x61 + 10;
  return -1;
}

class Reader {
  private index = 0;
  private remaining = RECURSION_LIMIT;
  private readonly decoder = new TextDecoder();

  constructor(private readonly bytes: Uint8Array) {}

  document(): JsonValue {
    const value = this.value();
    if (this.whitespace() !== null) this.peekError("trailing characters");
    return value;
  }

  private position(index: number): string {
    let line = 1;
    let startOfLine = 0;
    for (let at = 0; at < index; at += 1) {
      if (this.bytes[at] === NEWLINE) {
        line += 1;
        startOfLine = at + 1;
      }
    }
    return `line ${line} column ${index - startOfLine}`;
  }

  private fail(reason: Reason, index: number): never {
    throw new JsonSyntaxError(`${reason} at ${this.position(index)}`);
  }

  private error(reason: Reason): never {
    return this.fail(reason, this.index);
  }

  private peekError(reason: Reason): never {
    return this.fail(reason, Math.min(this.bytes.length, this.index + 1));
  }

  private peek(): number | null {
    return this.bytes[this.index] ?? null;
  }

  private peekOrNull(): number {
    return this.peek() ?? 0;
  }

  private next(): number | null {
    const byte = this.peek();
    if (byte !== null) this.index += 1;
    return byte;
  }

  private whitespace(): number | null {
    for (;;) {
      const byte = this.peek();
      if (byte !== 0x20 && byte !== 0x0a && byte !== 0x09 && byte !== 0x0d) return byte;
      this.index += 1;
    }
  }

  private ident(rest: string): void {
    for (const expected of rest) {
      const byte = this.next();
      if (byte === null) this.error("EOF while parsing a value");
      if (byte !== expected.charCodeAt(0)) this.error("expected ident");
    }
  }

  private value(): JsonValue {
    const byte = this.whitespace();
    if (byte === null) return this.peekError("EOF while parsing a value");
    switch (byte) {
      case 0x6e:
        this.index += 1;
        this.ident("ull");
        return null;
      case 0x74:
        this.index += 1;
        this.ident("rue");
        return true;
      case 0x66:
        this.index += 1;
        this.ident("alse");
        return false;
      case 0x2d:
        this.index += 1;
        return this.number(false, this.index - 1);
      case QUOTE:
        this.index += 1;
        return this.string();
      case 0x5b:
        return this.nested(() => this.list());
      case 0x7b:
        return this.nested(() => this.object());
    }
    if (isDigit(byte)) return this.number(true, this.index);
    return this.peekError("expected value");
  }

  private nested<T>(parse: () => T): T {
    this.remaining -= 1;
    if (this.remaining === 0) this.peekError("recursion limit exceeded");
    this.index += 1;
    const result = parse();
    this.remaining += 1;
    return result;
  }

  private list(): JsonValue {
    const items: JsonValue[] = [];
    for (let first = true; ; first = false) {
      const byte = this.whitespace();
      if (byte === null) this.peekError("EOF while parsing a list");
      if (byte === 0x5d) break;
      if (!first) {
        if (byte !== 0x2c) this.peekError("expected `,` or `]`");
        this.index += 1;
        const following = this.whitespace();
        if (following === 0x5d) this.peekError("trailing comma");
        if (following === null) this.peekError("EOF while parsing a value");
      }
      items.push(this.value());
    }
    this.index += 1;
    return items;
  }

  private object(): JsonValue {
    const entries = new Map<string, JsonValue>();
    for (let first = true; ; first = false) {
      const byte = this.whitespace();
      if (byte === null) this.peekError("EOF while parsing an object");
      if (byte === 0x7d) break;
      if (first) {
        if (byte !== QUOTE) this.peekError("key must be a string");
      } else {
        if (byte !== 0x2c) this.peekError("expected `,` or `}`");
        this.index += 1;
        const following = this.whitespace();
        if (following === 0x7d) this.peekError("trailing comma");
        if (following === null) this.peekError("EOF while parsing a value");
        if (following !== QUOTE) this.peekError("key must be a string");
      }
      this.index += 1;
      const key = this.string();
      const colon = this.whitespace();
      if (colon === null) this.peekError("EOF while parsing an object");
      if (colon !== 0x3a) this.peekError("expected `:`");
      this.index += 1;
      entries.set(key, this.value());
    }
    this.index += 1;
    return entries;
  }

  private string(): string {
    let output = "";
    for (;;) {
      const start = this.index;
      while (this.index < this.bytes.length) {
        const byte = this.bytes[this.index] as number;
        if (byte < 0x20 || byte === QUOTE || byte === BACKSLASH) break;
        this.index += 1;
      }
      if (this.index === this.bytes.length) this.error("EOF while parsing a string");
      output += this.decoder.decode(this.bytes.subarray(start, this.index));
      const byte = this.bytes[this.index] as number;
      this.index += 1;
      if (byte === QUOTE) return output;
      if (byte !== BACKSLASH) {
        this.error("control character (\\u0000-\\u001F) found while parsing a string");
      }
      output += this.escape();
    }
  }

  private nextInString(): number {
    const byte = this.next();
    if (byte === null) this.error("EOF while parsing a string");
    return byte;
  }

  private escape(): string {
    switch (this.nextInString()) {
      case QUOTE:
        return '"';
      case BACKSLASH:
        return "\\";
      case 0x2f:
        return "/";
      case 0x62:
        return "\b";
      case 0x66:
        return "\f";
      case 0x6e:
        return "\n";
      case 0x72:
        return "\r";
      case 0x74:
        return "\t";
      case 0x75:
        return this.unicodeEscape();
    }
    return this.error("invalid escape");
  }

  private hexEscape(): number {
    if (this.index + 4 > this.bytes.length) {
      this.index = this.bytes.length;
      this.error("EOF while parsing a string");
    }
    let code = 0;
    for (let offset = 0; offset < 4; offset += 1) {
      const digit = hexValue(this.bytes[this.index + offset] as number);
      if (digit < 0) {
        this.index += 4;
        this.error("invalid escape");
      }
      code = code * 16 + digit;
    }
    this.index += 4;
    return code;
  }

  private unicodeEscape(): string {
    const high = this.hexEscape();
    if (high >= 0xdc00 && high <= 0xdfff) this.error("lone leading surrogate in hex escape");
    if (high < 0xd800 || high > 0xdbff) return String.fromCharCode(high);
    for (const expected of [BACKSLASH, 0x75]) {
      const byte = this.peek();
      if (byte === null) this.error("EOF while parsing a string");
      this.index += 1;
      if (byte !== expected) this.error("unexpected end of hex escape");
    }
    const low = this.hexEscape();
    if (low < 0xdc00 || low > 0xdfff) this.error("lone leading surrogate in hex escape");
    return String.fromCharCode(high, low);
  }

  private number(positive: boolean, start: number): JsonValue {
    const first = this.next();
    if (first === null) this.error("EOF while parsing a value");
    let zero = true;
    let significand = 0n;
    let integer = true;
    if (first === 0x30) {
      if (isDigit(this.peekOrNull())) this.peekError("invalid number");
    } else if (first >= 0x31 && first <= 0x39) {
      significand = BigInt(first - 0x30);
      zero = false;
      while (isDigit(this.peekOrNull())) {
        const digit = BigInt((this.peekOrNull() as number) - 0x30);
        if (significand * 10n + digit > MAX_U64) {
          integer = false;
          while (isDigit(this.peekOrNull())) this.index += 1;
          break;
        }
        this.index += 1;
        significand = significand * 10n + digit;
      }
    } else {
      this.error("invalid number");
    }
    let float = !integer;
    if (this.peekOrNull() === 0x2e) {
      float = true;
      this.index += 1;
      const digitsStart = this.index;
      while (isDigit(this.peekOrNull())) {
        if (this.peekOrNull() !== 0x30) zero = false;
        this.index += 1;
      }
      if (this.index === digitsStart) {
        if (this.peek() === null) this.peekError("EOF while parsing a value");
        this.peekError("invalid number");
      }
    }
    if (this.peekOrNull() === 0x65 || this.peekOrNull() === 0x45) {
      float = true;
      this.exponent(zero);
    }
    const text = this.decoder.decode(this.bytes.subarray(start, this.index));
    if (float) {
      if (!Number.isFinite(Number(text))) this.error("number out of range");
      return { unsigned: null };
    }
    return { unsigned: positive ? significand : null };
  }

  private exponent(zero: boolean): void {
    this.index += 1;
    let positive = true;
    if (this.peekOrNull() === 0x2b) {
      this.index += 1;
    } else if (this.peekOrNull() === 0x2d) {
      this.index += 1;
      positive = false;
    }
    const digit = this.next();
    if (digit === null) this.error("EOF while parsing a value");
    if (!isDigit(digit)) this.error("invalid number");
    let value = digit - 0x30;
    while (isDigit(this.peekOrNull())) {
      const next = (this.peekOrNull() as number) - 0x30;
      this.index += 1;
      if (value * 10 + next > MAX_I32) {
        if (!zero && positive) this.error("number out of range");
        while (isDigit(this.peekOrNull())) this.index += 1;
        return;
      }
      value = value * 10 + next;
    }
  }
}

export function parseJson(input: string): JsonValue {
  return new Reader(new TextEncoder().encode(wellFormed(input))).document();
}
