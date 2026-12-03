const ALPHANUMERIC = /^[\p{Alphabetic}\p{N}]$/u;

function isWhiteSpace(code: number): boolean {
  return (
    (code >= 0x09 && code <= 0x0d) ||
    code === 0x20 ||
    code === 0x85 ||
    code === 0xa0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000
  );
}

export function trim(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && isWhiteSpace(value.charCodeAt(start))) start += 1;
  while (end > start && isWhiteSpace(value.charCodeAt(end - 1))) end -= 1;
  return value.slice(start, end);
}

export function isAsciiWhitespaceCode(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d;
}

export function isAsciiWhitespace(ch: string): boolean {
  return ch.length === 1 && isAsciiWhitespaceCode(ch.charCodeAt(0));
}

export function isAsciiDigitCode(code: number): boolean {
  return code >= 0x30 && code <= 0x39;
}

export function isAsciiHexDigitCode(code: number): boolean {
  return isAsciiDigitCode(code) || (code >= 0x41 && code <= 0x46) || (code >= 0x61 && code <= 0x66);
}

export function isAsciiAlphanumericCode(code: number): boolean {
  return isAsciiDigitCode(code) || (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

export function isAsciiAlphabeticCode(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

export function isAlphanumeric(ch: string): boolean {
  return ALPHANUMERIC.test(ch);
}

export function isControl(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

export function asciiLowercase(value: string): string {
  return value.replace(/[A-Z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 32));
}

export function splitAsciiWhitespace(value: string): string[] {
  const parts: string[] = [];
  let start = -1;
  for (let i = 0; i < value.length; i += 1) {
    if (isAsciiWhitespaceCode(value.charCodeAt(i))) {
      if (start >= 0) parts.push(value.slice(start, i));
      start = -1;
    } else if (start < 0) {
      start = i;
    }
  }
  if (start >= 0) parts.push(value.slice(start));
  return parts;
}

export function splitMatching(value: string, separator: (ch: string) => boolean): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < value.length; i += 1) {
    if (separator(value.charAt(i))) {
      parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

export function trimStartMatching(value: string, matches: (ch: string) => boolean): string {
  let start = 0;
  while (start < value.length && matches(value.charAt(start))) start += 1;
  return value.slice(start);
}

export function stripSuffix(value: string, suffix: string): string | null {
  return value.endsWith(suffix) ? value.slice(0, value.length - suffix.length) : null;
}

export function stripPrefix(value: string, prefix: string): string | null {
  return value.startsWith(prefix) ? value.slice(prefix.length) : null;
}

export function characterCount(value: string): number {
  let count = 0;
  for (const _ of value) count += 1;
  return count;
}
