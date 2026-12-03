import { type DiagnosticBag, diagnostic } from "./diagnostic.ts";
import type { Source } from "./source.ts";
import {
  asciiLowercase,
  codePointLength,
  isAsciiAlphabetic,
  isAsciiAlphanumeric,
  isAsciiPunctuation,
  isAsciiWhitespace,
  isControl,
  isWhitespace,
} from "./text.ts";
import type { Diagnostic, SourceSpan } from "./types.ts";

const UNSAFE_REFERENCE = "Reference must use a safe, unambiguous URI scheme";

function unsafeReference(span: SourceSpan): Diagnostic {
  return diagnostic("semantic", "unsafe-reference", span, UNSAFE_REFERENCE);
}

function referenceProblem(value: string, mailto: boolean, absolute: boolean): boolean {
  if (value === "" || value.startsWith("//")) return true;
  for (const character of value) {
    if (isControl(character) || isWhitespace(character) || character === "\\") return true;
  }
  const separator = value.search(/[/?#]/);
  const boundary = separator === -1 ? value.length : separator;
  const colon = value.indexOf(":");
  if (colon !== -1 && colon < boundary) {
    const scheme = value.slice(0, colon);
    if (!isAsciiAlphabetic(scheme.charCodeAt(0))) return true;
    for (let index = 0; index < scheme.length; index += 1) {
      const code = scheme.charCodeAt(index);
      if (!isAsciiAlphanumeric(code) && code !== 43 && code !== 45 && code !== 46) return true;
    }
    const lowered = asciiLowercase(scheme);
    if (lowered === "http" || lowered === "https") {
      const rest = value.slice(colon + 1);
      if (!rest.startsWith("//")) return true;
      const authority = rest.slice(2);
      const end = authority.search(/[/?#]/);
      if ((end === -1 ? authority : authority.slice(0, end)) === "") return true;
    } else if (!(mailto && !absolute && lowered === "mailto" && colon + 1 < value.length)) {
      return true;
    }
  } else if (absolute) {
    return true;
  }
  return false;
}

export function checkReferenceValue(
  value: string,
  span: SourceSpan,
  mailto: boolean,
  absolute: boolean,
): Diagnostic | null {
  return referenceProblem(value, mailto, absolute) ? unsafeReference(span) : null;
}

export function checkReference(value: string, absolute: boolean): string | null {
  return referenceProblem(value, false, absolute) ? UNSAFE_REFERENCE : null;
}

function unescapedClose(raw: string, from: number, delimiter: string): number | null {
  let index = from;
  while (index < raw.length) {
    const code = raw.charCodeAt(index);
    if (code === 92 && index + 1 < raw.length && isAsciiPunctuation(raw.charCodeAt(index + 1))) {
      index += 2;
    } else if (raw.charAt(index) === delimiter) {
      return index;
    } else {
      index += 1;
    }
  }
  return null;
}

function rejectedTokenEnd(raw: string, start: number): number | null {
  const remaining = raw.slice(start);
  if (remaining.startsWith("~~")) {
    let index = start + 2;
    while (index < raw.length) {
      if (
        raw.charCodeAt(index) === 92 &&
        index + 1 < raw.length &&
        isAsciiPunctuation(raw.charCodeAt(index + 1))
      ) {
        index += 2;
      } else if (raw.startsWith("~~", index)) {
        return index + 2;
      } else {
        index += codePointLength(raw, index);
      }
    }
    return null;
  }
  if (remaining.startsWith("<")) {
    const end = unescapedClose(raw, start + 1, ">");
    return end === null ? null : end + 1;
  }
  if (remaining.startsWith("![") || remaining.startsWith("[^")) {
    const close = unescapedClose(raw, start + 2, "]");
    if (close === null) return null;
    const next = raw.charAt(close + 1);
    if (next === "(") {
      const end = unescapedClose(raw, close + 2, ")");
      return end === null ? null : end + 1;
    }
    if (next === "[") {
      const end = unescapedClose(raw, close + 2, "]");
      return end === null ? null : end + 1;
    }
    return close + 1;
  }
  if (remaining.startsWith("::")) {
    const end = remaining.search(/[\r\n]/);
    return start + (end === -1 ? remaining.length : end);
  }
  let offset = 0;
  for (const character of remaining) {
    if (isWhitespace(character)) return start + offset;
    offset += character.length;
  }
  return start + remaining.length;
}

function unsupportedMessage(raw: string, index: number, insideLink: boolean): string | null {
  const next = raw.charCodeAt(index + 1);
  if (raw.startsWith("~~", index)) return "Strikethrough syntax is not supported";
  if (
    raw.charAt(index) === "<" &&
    index + 1 < raw.length &&
    (isAsciiAlphabetic(next) || next === 47 || next === 33 || next === 63 || next === 62)
  ) {
    return "HTML and JSX syntax is not supported";
  }
  if (raw.startsWith("![", index)) return "Markdown images are not supported";
  if (raw.startsWith("[^", index)) return "Footnote syntax is not supported";
  if (
    raw.startsWith("::", index) &&
    (index === 0 || isAsciiWhitespace(raw.charCodeAt(index - 1))) &&
    index + 2 < raw.length &&
    (isAsciiAlphabetic(raw.charCodeAt(index + 2)) || raw.charCodeAt(index + 2) === 58)
  ) {
    return "Directive syntax must be a standalone block";
  }
  if (
    !insideLink &&
    (raw.startsWith("http://", index) ||
      raw.startsWith("https://", index) ||
      raw.startsWith("www.", index))
  ) {
    return "Bare URLs are not supported";
  }
  return null;
}

export function textSyntax(
  source: Source,
  start: number,
  end: number,
  insideLink: boolean,
  diagnostics: DiagnosticBag,
): void {
  const raw = source.text.slice(start, end);
  let index = 0;
  while (index < raw.length) {
    const code = raw.charCodeAt(index);
    if (code === 92 && index + 1 < raw.length && isAsciiPunctuation(raw.charCodeAt(index + 1))) {
      index += 2;
      continue;
    }
    const message = unsupportedMessage(raw, index, insideLink);
    if (message !== null) {
      diagnostics.push(
        diagnostic(
          "unsupported",
          "unsupported-syntax",
          source.span(start + index, start + index + codePointLength(raw, index)),
          message,
        ),
      );
      const tokenEnd = rejectedTokenEnd(raw, index);
      if (tokenEnd === null) return;
      index = tokenEnd;
      continue;
    }
    if (code === 96 || raw.startsWith("**", index)) {
      diagnostics.push(
        diagnostic(
          "invalid-syntax",
          "invalid-inline-syntax",
          source.span(start + index, start + index + 1),
          "Unmatched inline formatting delimiter",
        ),
      );
      return;
    }
    if (code === 91) {
      const close = unescapedClose(raw, index + 1, "]");
      if (close !== null) {
        if (raw.charAt(close + 1) === "[") {
          diagnostics.push(
            diagnostic(
              "unsupported",
              "unsupported-syntax",
              source.span(start + index, start + close + 2),
              "Reference links are not supported",
            ),
          );
          const referenceEnd = unescapedClose(raw, close + 2, "]");
          if (referenceEnd === null) return;
          index = referenceEnd + 1;
          continue;
        }
        if (raw.charAt(close + 1) === "(") {
          diagnostics.push(
            diagnostic(
              "invalid-syntax",
              "invalid-inline-syntax",
              source.span(start + index, start + close + 2),
              "Invalid inline link syntax",
            ),
          );
          const destinationEnd = unescapedClose(raw, close + 2, ")");
          if (destinationEnd === null) return;
          index = destinationEnd + 1;
          continue;
        }
      }
    }
    index += codePointLength(raw, index);
  }
}
